/**
 * Opt-in live signed Engine & Route Change Log fetcher and Ed25519 verifier.
 *
 * Strictly zero npm runtime dependencies — uses only Node.js >=20 built-ins
 * (`node:crypto`, `node:fs`, and global `fetch`).
 *
 * Never imported or invoked in default offline mode unless the caller explicitly
 * opts in via `--live-engine-events` (or calls `fetchLiveEngineEvents()` directly).
 */

import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  BUNDLED_ENGINE_EVENTS_AS_OF,
  REPORT_CHECKER_VERSION,
  VERIFIED_EXTERNAL_ENGINE_EVENTS,
  canonicalizeJson,
  sanitizeEngineOnlyEvents,
} from "./report-checker.mjs";

export const DEFAULT_ENGINE_EVENTS_URLS = Object.freeze([
  "https://bramwell.ai/api/engine-changes/?scope=engine_only",
  "https://machinerelations.ai/api/mri/v2/engine-changes?scope=engine_only",
]);

export const DEFAULT_JWKS_URL = "https://bramwell.ai/.well-known/jwks.json";
export const DEFAULT_LIVE_TIMEOUT_MS = 8000;
export const LIVE_USER_AGENT = `bramwell-check/${REPORT_CHECKER_VERSION} (+https://github.com/Bramwell-Inc/bramwell-check)`;

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function assertSafeEndpointUrl(rawUrl, label = "URL") {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid ${label}: ${rawUrl}`);
  }
  if (parsed.protocol === "https:") return parsed.toString();
  if (parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname)) {
    return parsed.toString();
  }
  throw new Error(`${label} must use https:// (got ${parsed.protocol})`);
}

async function fetchJsonWithTimeout(url, timeoutMs, fetchImpl = fetch) {
  const safeUrl = assertSafeEndpointUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);

  try {
    const response = await fetchImpl(safeUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": LIVE_USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText || ""}`.trim());
    }
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("Response body was not valid JSON");
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function extractJwsFromPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;

  if (typeof payload.detached_jws === "string" && payload.detached_jws.trim()) {
    return { jws: payload.detached_jws.trim(), field: "detached_jws" };
  }

  if (payload.signature && typeof payload.signature === "object") {
    if (typeof payload.signature.jws === "string" && payload.signature.jws.trim()) {
      return { jws: payload.signature.jws.trim(), field: "signature.jws" };
    }
    if (
      payload.signature.signature &&
      typeof payload.signature.signature === "object" &&
      typeof payload.signature.signature.jws === "string" &&
      payload.signature.signature.jws.trim()
    ) {
      return { jws: payload.signature.signature.jws.trim(), field: "signature.signature.jws" };
    }
  }

  return null;
}

function buildUnsignedPayloadForDetachedJws(payload) {
  const clone = { ...payload };
  delete clone.signature;
  delete clone.detached_jws;
  return clone;
}

/**
 * Verifies an Ed25519 JWS signature attached to a live engine-changes JSON payload
 * using Node's built-in `node:crypto` (`verify(null, ...)`).
 *
 * Supports:
 * - Compact 3-part JWS (`header.payload.signature`) in `signature.signature.jws`,
 *   `signature.jws`, or `detached_jws` (e.g. `bramwell_artifact_sig_v1` envelopes).
 * - RFC 7515 / RFC 7797 detached JWS (`header..signature`) over the canonicalized
 *   unsigned JSON payload.
 *
 * Returns `{ status, verified, kid, field, reason, claims }`, where `status` is one of:
 * `"verified"`, `"missing"`, `"key_not_found"`, or `"invalid"`.
 */
export function verifyEngineEventsSignature(payload, jwks) {
  const extracted = extractJwsFromPayload(payload);
  if (!extracted) {
    return {
      status: "missing",
      verified: false,
      kid: null,
      field: null,
      reason: "No JWS signature present in payload",
      claims: null,
    };
  }

  const parts = extracted.jws.split(".");
  if (parts.length !== 3) {
    return {
      status: "invalid",
      verified: false,
      kid: null,
      field: extracted.field,
      reason: "Malformed JWS: expected 3 dot-separated segments",
      claims: null,
    };
  }

  const [protectedB64, payloadB64, signatureB64] = parts;
  if (!protectedB64 || !signatureB64 || !BASE64URL_RE.test(protectedB64) || !BASE64URL_RE.test(signatureB64)) {
    return {
      status: "invalid",
      verified: false,
      kid: null,
      field: extracted.field,
      reason: "Malformed JWS: invalid base64url header or signature segment",
      claims: null,
    };
  }
  if (payloadB64 !== "" && !BASE64URL_RE.test(payloadB64)) {
    return {
      status: "invalid",
      verified: false,
      kid: null,
      field: extracted.field,
      reason: "Malformed JWS: invalid base64url payload segment",
      claims: null,
    };
  }

  let header;
  try {
    header = JSON.parse(Buffer.from(protectedB64, "base64url").toString("utf8"));
  } catch {
    return {
      status: "invalid",
      verified: false,
      kid: null,
      field: extracted.field,
      reason: "Malformed JWS: protected header is not valid JSON",
      claims: null,
    };
  }

  if (!header || typeof header !== "object" || header.alg !== "EdDSA") {
    return {
      status: "invalid",
      verified: false,
      kid: typeof header?.kid === "string" ? header.kid : null,
      field: extracted.field,
      reason: `Unsupported JWS algorithm "${String(header?.alg ?? "")}"; only EdDSA (Ed25519) is accepted`,
      claims: null,
    };
  }

  const kid = typeof header.kid === "string" && header.kid.trim() ? header.kid.trim() : null;
  const allKeys = Array.isArray(jwks?.keys) ? jwks.keys : [];
  const candidateKeys = allKeys.filter(
    (k) =>
      k &&
      typeof k === "object" &&
      k.kty === "OKP" &&
      k.crv === "Ed25519" &&
      typeof k.x === "string" &&
      (!k.use || k.use === "sig") &&
      (!kid || k.kid === kid),
  );

  if (candidateKeys.length === 0) {
    return {
      status: "key_not_found",
      verified: false,
      kid,
      field: extracted.field,
      reason: kid
        ? `No matching Ed25519 public key found in JWKS for kid "${kid}"`
        : "No Ed25519 public keys found in JWKS",
      claims: null,
    };
  }

  const isDetached = payloadB64 === "";
  let signingInput;
  if (isDetached) {
    const canonicalUnsigned = canonicalizeJson(buildUnsignedPayloadForDetachedJws(payload));
    if (header.b64 === false) {
      signingInput = Buffer.concat([
        Buffer.from(`${protectedB64}.`, "ascii"),
        Buffer.from(canonicalUnsigned, "utf8"),
      ]);
    } else {
      const detachedPayloadB64 = Buffer.from(canonicalUnsigned, "utf8").toString("base64url");
      signingInput = Buffer.from(`${protectedB64}.${detachedPayloadB64}`, "ascii");
    }
  } else {
    signingInput = Buffer.from(`${protectedB64}.${payloadB64}`, "ascii");
  }

  const signatureBytes = Buffer.from(signatureB64, "base64url");
  let verifiedKey = null;

  for (const jwk of candidateKeys) {
    try {
      const publicKey = createPublicKey({ key: jwk, format: "jwk" });
      if (verify(null, signingInput, publicKey, signatureBytes)) {
        verifiedKey = jwk;
        break;
      }
    } catch {
      // Ignore malformed individual JWK entries and try remaining candidates.
    }
  }

  if (!verifiedKey) {
    return {
      status: "invalid",
      verified: false,
      kid,
      field: extracted.field,
      reason: "Ed25519 cryptographic signature verification failed",
      claims: null,
    };
  }

  let claims = null;
  if (!isDetached) {
    try {
      claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    } catch {
      return {
        status: "invalid",
        verified: false,
        kid: verifiedKey.kid ?? kid,
        field: extracted.field,
        reason: "Signed JWS payload is not valid JSON",
        claims: null,
      };
    }

    if (claims && typeof claims === "object") {
      if (
        typeof claims.payload_sha256 === "string" &&
        typeof payload.payload_sha256 === "string" &&
        claims.payload_sha256.toLowerCase() !== payload.payload_sha256.toLowerCase()
      ) {
        return {
          status: "invalid",
          verified: false,
          kid: verifiedKey.kid ?? kid,
          field: extracted.field,
          reason: "Signed payload_sha256 does not match response payload_sha256",
          claims,
        };
      }

      const artifactSha = payload.signature?.artifact?.payload_sha256;
      if (
        typeof claims.payload_sha256 === "string" &&
        typeof artifactSha === "string" &&
        claims.payload_sha256.toLowerCase() !== artifactSha.toLowerCase()
      ) {
        return {
          status: "invalid",
          verified: false,
          kid: verifiedKey.kid ?? kid,
          field: extracted.field,
          reason: "Signed payload_sha256 does not match signature artifact payload_sha256",
          claims,
        };
      }

      if (
        typeof claims.artifact_id === "string" &&
        typeof payload.change_log_id === "string" &&
        claims.artifact_id !== payload.change_log_id
      ) {
        return {
          status: "invalid",
          verified: false,
          kid: verifiedKey.kid ?? kid,
          field: extracted.field,
          reason: "Signed artifact_id does not match response change_log_id",
          claims,
        };
      }

      if (
        typeof claims.as_of_date === "string" &&
        typeof payload.as_of_date === "string" &&
        claims.as_of_date !== payload.as_of_date
      ) {
        return {
          status: "invalid",
          verified: false,
          kid: verifiedKey.kid ?? kid,
          field: extracted.field,
          reason: "Signed as_of_date does not match response as_of_date",
          claims,
        };
      }

      if (typeof claims.engine_events_sha256 === "string" && Array.isArray(payload.engine_events)) {
        const computedEventsSha = createHash("sha256")
          .update(canonicalizeJson(payload.engine_events), "utf8")
          .digest("hex");
        if (claims.engine_events_sha256.toLowerCase() !== computedEventsSha) {
          return {
            status: "invalid",
            verified: false,
            kid: verifiedKey.kid ?? kid,
            field: extracted.field,
            reason: "Signed engine_events_sha256 does not match payload engine_events digest",
            claims,
          };
        }
      }
    }
  }

  return {
    status: "verified",
    verified: true,
    kid: verifiedKey.kid ?? kid,
    field: extracted.field,
    reason: null,
    claims,
  };
}

/**
 * Fetches Bramwell's live canonical `engine_only` Engine & Route Change Log,
 * strictly strips `instrument_events` / `customer_report_applicable === false` / 2026-12-12,
 * verifies any attached Ed25519 JWS signature against Bramwell's JWKS (or `--jwks-file`),
 * and falls back cleanly to the bundled offline snapshot on transient errors or invalid signatures.
 */
export async function fetchLiveEngineEvents(options = {}) {
  const {
    url = null,
    urls = null,
    jwksFile = null,
    jwksUrl = DEFAULT_JWKS_URL,
    timeoutMs = DEFAULT_LIVE_TIMEOUT_MS,
    fetchImpl = fetch,
  } = options;

  const candidateUrls = url
    ? [url]
    : Array.isArray(urls) && urls.length > 0
      ? urls
      : DEFAULT_ENGINE_EVENTS_URLS;

  const errors = [];
  let payload = null;
  let fetchedUrl = null;

  for (const candidateUrl of candidateUrls) {
    try {
      const data = await fetchJsonWithTimeout(candidateUrl, timeoutMs, fetchImpl);
      const rawEvents = Array.isArray(data) ? data : data?.engine_events;
      if (!Array.isArray(rawEvents)) {
        throw new Error("Payload missing engine_events array");
      }
      payload = data;
      fetchedUrl = candidateUrl;
      break;
    } catch (err) {
      errors.push(`${candidateUrl}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (!payload) {
    return {
      source: "bundled_fallback",
      events: VERIFIED_EXTERNAL_ENGINE_EVENTS,
      changeLogId: null,
      asOfDate: BUNDLED_ENGINE_EVENTS_AS_OF,
      endpointUrl: null,
      verified: false,
      signatureKid: null,
      tampered: false,
      warning: `Could not fetch live engine events (${errors.join("; ")}); falling back to bundled ${BUNDLED_ENGINE_EVENTS_AS_OF} snapshot.`,
    };
  }

  // Strictly extract engine_events only (never instrument_events) and sanitize defensively.
  const rawEvents = Array.isArray(payload) ? payload : payload.engine_events;
  const sanitizedEvents = sanitizeEngineOnlyEvents(rawEvents);
  const changeLogId =
    !Array.isArray(payload) && typeof payload.change_log_id === "string"
      ? payload.change_log_id
      : null;
  const asOfDate =
    !Array.isArray(payload) && typeof payload.as_of_date === "string" ? payload.as_of_date : null;

  const extractedSig = extractJwsFromPayload(payload);
  if (!extractedSig) {
    return {
      source: "live_unverified",
      events: sanitizedEvents,
      changeLogId,
      asOfDate,
      endpointUrl: fetchedUrl,
      verified: false,
      signatureKid: null,
      tampered: false,
      warning: "Live engine events payload did not include a JWS signature; proceeding as live_unverified.",
    };
  }

  let jwks = null;
  try {
    if (jwksFile) {
      jwks = JSON.parse(readFileSync(jwksFile, "utf8"));
    } else {
      jwks = await fetchJsonWithTimeout(jwksUrl, timeoutMs, fetchImpl);
    }
  } catch (err) {
    return {
      source: "live_unverified",
      events: sanitizedEvents,
      changeLogId,
      asOfDate,
      endpointUrl: fetchedUrl,
      verified: false,
      signatureKid: null,
      tampered: false,
      warning: `Could not load JWKS to verify live engine events signature (${err instanceof Error ? err.message : String(err)}); proceeding as live_unverified.`,
    };
  }

  const verification = verifyEngineEventsSignature(payload, jwks);

  if (verification.status === "verified") {
    return {
      source: "live_verified",
      events: sanitizedEvents,
      changeLogId,
      asOfDate,
      endpointUrl: fetchedUrl,
      verified: true,
      signatureKid: verification.kid,
      tampered: false,
      warning: null,
    };
  }

  if (verification.status === "key_not_found") {
    return {
      source: "live_unverified",
      events: sanitizedEvents,
      changeLogId,
      asOfDate,
      endpointUrl: fetchedUrl,
      verified: false,
      signatureKid: verification.kid,
      tampered: false,
      warning: `${verification.reason}; proceeding as live_unverified.`,
    };
  }

  // Cryptographically invalid signature or tampered digest: reject live payload and fall back safely.
  return {
    source: "bundled_fallback",
    events: VERIFIED_EXTERNAL_ENGINE_EVENTS,
    changeLogId: null,
    asOfDate: BUNDLED_ENGINE_EVENTS_AS_OF,
    endpointUrl: fetchedUrl,
    verified: false,
    signatureKid: verification.kid,
    tampered: true,
    warning: `Live engine events signature verification failed (${verification.reason}); rejected live payload and fell back to bundled ${BUNDLED_ENGINE_EVENTS_AS_OF} snapshot.`,
  };
}
