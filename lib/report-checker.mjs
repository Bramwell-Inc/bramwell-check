/**
 * Zero-dependency, deterministic apples-to-apples AI visibility report checker.
 *
 * Synced with https://bramwell.ai/check/ — separates matched (question, engine,
 * model, route) movement from model/route metadata changes, prompt turnover,
 * 95% paired sampling noise, and documented external answer-engine events.
 *
 * Strictly zero network calls. Makes zero claims about how any named third-party
 * vendor collects data.
 */

export const REPORT_CHECKER_VERSION = "0.2.0";

export const ENGINE_CHANGES_PAGE_URL =
  "https://machinerelations.ai/index/engine-changes";

/**
 * Verified external answer-engine events ONLY.
 * Strictly excludes index instrument switches (including 2026-12-12) and makes
 * zero claims about how any third-party product collects data.
 */
export const VERIFIED_EXTERNAL_ENGINE_EVENTS = Object.freeze([
  {
    id: "perplexity-api-citation-shift-2026-07-14",
    date: "2026-07-14",
    endDate: null,
    engine: "Perplexity",
    title: "Perplexity API citation-count shift",
    summary: "Observed step change in Perplexity API returned citation counts on 2026-07-14.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "perplexity-api-citation-shift-2026-07-31",
    date: "2026-07-31",
    endDate: null,
    engine: "Perplexity",
    title: "Perplexity API citation-count shift",
    summary: "Observed shift in Perplexity API returned citation-count distribution on 2026-07-31.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "google-ai-mode-citation-drop-2026-08-10",
    date: "2026-08-10",
    endDate: "2026-08-30",
    engine: "Google AI Mode",
    title: "Google AI Mode citation-count drop",
    summary:
      "Observed drop in Google AI Mode returned citation counts between 2026-08-10 and 2026-08-30.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "perplexity-api-citation-shift-2026-10-06",
    date: "2026-10-06",
    endDate: "2026-10-07",
    engine: "Perplexity",
    title: "Perplexity API citation-count shift",
    summary:
      "Observed shift in Perplexity API returned citation counts across 2026-10-06 and 2026-10-07.",
    eventType: "citation_shift",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "openai-gpt5-mini-retirement-2026-12-11",
    date: "2026-12-11",
    endDate: null,
    engine: "ChatGPT",
    title: "OpenAI API retirement of gpt-5-mini-2025-08-07",
    summary: "OpenAI retired API model snapshot gpt-5-mini-2025-08-07 on 2026-12-11.",
    eventType: "model_retirement",
    rolling: false,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
  {
    id: "gemini-flash-latest-model-resolutions",
    date: "2026-05-10",
    endDate: null,
    engine: "Gemini",
    title: "Gemini gemini-flash-latest model resolutions",
    summary:
      "Google Gemini's gemini-flash-latest alias resolves across upstream snapshots over time; compare exact resolved model versions when auditing Gemini windows.",
    eventType: "model_resolution",
    rolling: true,
    sourceUrl: ENGINE_CHANGES_PAGE_URL,
  },
]);

const COLUMN_ALIASES = {
  period: [
    "period",
    "snapshot_date",
    "run_date",
    "observed_at",
    "date",
    "week",
    "window",
    "batch",
    "timestamp",
    "run",
  ],
  question: [
    "prompt_text",
    "search_prompt",
    "question",
    "prompt",
    "query",
    "buyer_question",
    "topic_prompt",
    "keyword",
  ],
  engine: [
    "answer_engine",
    "ai_engine",
    "engine",
    "platform",
    "provider",
    "surface",
    "source",
  ],
  model: ["model_version", "model", "llm_model", "model_id", "engine_model"],
  route: ["route", "access_route", "collection_route", "channel", "mode", "interface"],
  mentioned: [
    "brand_mentioned",
    "brand_present",
    "mentioned",
    "is_mentioned",
    "visible",
    "visibility",
    "brand_visible",
    "named",
    "present",
    "appear",
    "appeared",
  ],
  cited: [
    "domain_cited",
    "link_citation",
    "cited",
    "is_cited",
    "citation",
    "has_citation",
    "own_domain_cited",
  ],
  rank: ["rank", "position", "mention_rank", "brand_rank"],
};

/** RFC 4180 CSV parser supporting quoted commas, escaped quotes, and UTF-8 BOM. */
export function parseCsv(input) {
  const clean = String(input).replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (clean[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records = [];
  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (key) obj[key] = values[c] ?? "";
    }
    records.push(obj);
  }
  return records;
}

export function parseInputRecords(rawText) {
  const trimmed = String(rawText ?? "").trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.filter((item) => Boolean(item && typeof item === "object"));
    }
    if (parsed && typeof parsed === "object") {
      for (const key of ["rows", "data", "results", "observations", "records", "items"]) {
        if (Array.isArray(parsed[key])) {
          return parsed[key].filter((item) => Boolean(item && typeof item === "object"));
        }
      }
    }
    return [];
  }
  return parseCsv(trimmed);
}

function normalizeHeader(header) {
  return String(header)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function findColumn(headers, candidates) {
  const map = new Map();
  for (const h of headers) {
    map.set(normalizeHeader(h), h);
  }
  for (const candidate of candidates) {
    const exact = map.get(candidate);
    if (exact) return exact;
  }
  for (const candidate of candidates) {
    for (const [norm, orig] of map.entries()) {
      if (norm.includes(candidate)) return orig;
    }
  }
  return null;
}

/** Column-header schema detection strictly for parsing convenience. */
export function detectVendor(headers) {
  const norms = new Set(headers.map(normalizeHeader));
  if (norms.has("prompt_text") || norms.has("answer_engine") || norms.has("snapshot_date")) {
    return "profound";
  }
  if (norms.has("search_prompt") || norms.has("brand_present") || norms.has("link_citation")) {
    return "otterly";
  }
  if (norms.has("brand_mentioned") && (norms.has("domain_cited") || norms.has("prompt"))) {
    return "peec";
  }
  return "generic";
}

function normalizeQuestion(text) {
  return String(text)
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/g, "")
    .replace(/\s+/g, " ");
}

function normalizeEngine(raw) {
  const clean = String(raw ?? "").trim().toLowerCase();
  if (!clean) return "unknown";
  if (clean.includes("chatgpt") || clean.includes("openai") || clean.startsWith("gpt")) return "ChatGPT";
  if (clean.includes("claude") || clean.includes("anthropic")) return "Claude";
  if (clean.includes("perplexity") || clean.includes("sonar")) return "Perplexity";
  if (clean.includes("ai overview") || clean.includes("ai_overview") || clean.includes("aio")) {
    return "Google AI Overviews";
  }
  if (clean.includes("ai mode") || clean.includes("ai_mode")) return "Google AI Mode";
  if (clean.includes("gemini") || clean.includes("google")) return "Gemini";
  if (clean.includes("copilot") || clean.includes("bing")) return "Copilot";
  return String(raw).trim();
}

function normalizeRoute(raw) {
  const clean = String(raw ?? "").trim().toLowerCase();
  if (!clean) return "unspecified";
  if (clean.includes("api")) return "api";
  if (clean.includes("app") || clean.includes("web") || clean.includes("ui") || clean.includes("browser")) {
    return "app";
  }
  return clean;
}

function parseBooleanish(val) {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val > 0;
  if (typeof val !== "string") return null;
  const s = val.trim().toLowerCase();
  if (!s) return null;
  if (["true", "1", "yes", "y", "present", "mentioned", "cited", "visible", "pass"].includes(s)) {
    return true;
  }
  if (["false", "0", "no", "n", "absent", "none", "not_mentioned", "hidden", "fail"].includes(s)) {
    return false;
  }
  const num = Number(s.replace(/%$/, ""));
  if (!Number.isNaN(num)) return num > 0;
  return null;
}

function parseRank(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function pct(hits, total) {
  if (total === 0) return 0;
  return round1((hits / total) * 100);
}

function extractIsoDate(label) {
  const match = /(\d{4}-\d{2}-\d{2})/.exec(String(label ?? ""));
  return match ? match[1] : null;
}

/** Defensive sanitizer: drops instrument events and never permits 2026-12-12. */
export function sanitizeEngineOnlyEvents(rawList) {
  if (!Array.isArray(rawList)) return [];
  const cleaned = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const scopeFields = [item.scope, item.event_class, item.category, item.kind, item.layer]
      .filter((v) => typeof v === "string")
      .join(" ")
      .toLowerCase();
    if (scopeFields.includes("instrument")) continue;

    const date = extractIsoDate(item.date ?? item.event_date ?? item.start_date ?? item.effective_date);
    if (!date || date === "2026-12-12") continue;
    const endDate = extractIsoDate(item.endDate ?? item.end_date);
    if (endDate === "2026-12-12") continue;

    const engine = normalizeEngine(item.engine ?? item.provider ?? "");
    const title = String(item.title ?? item.headline ?? item.event ?? `${engine} external event`).trim();
    const summary = String(item.summary ?? item.description ?? item.detail ?? title).trim();

    cleaned.push({
      id: String(item.id ?? item.event_id ?? `${engine.toLowerCase()}-${date}`).trim(),
      date,
      endDate,
      engine,
      title,
      summary,
      eventType: String(item.eventType ?? item.event_type ?? "engine_update"),
      rolling: item.rolling === true || title.toLowerCase().includes("latest"),
      sourceUrl:
        typeof item.sourceUrl === "string"
          ? item.sourceUrl
          : typeof item.source_url === "string"
            ? item.source_url
            : ENGINE_CHANGES_PAGE_URL,
    });
  }
  return cleaned;
}

/**
 * Paired 95% confidence / sampling noise band (Agresti-Min +0.5 paired proportion interval).
 */
export function computePairedNoiseBand(
  matchedCount,
  realDropsCount,
  realGainsCount,
  matchedDeltaPts,
) {
  const flippedCells = realDropsCount + realGainsCount;
  if (matchedCount === 0 || matchedDeltaPts === null) {
    return {
      confidenceLevel: 0.95,
      method: "paired_agresti_min",
      matchedSampleSize: 0,
      flippedCells: 0,
      standardErrorPts: null,
      halfWidthPts: null,
      ciLowPts: null,
      ciHighPts: null,
      withinNoiseBand: null,
      summary: "Insufficient matched cells to estimate a 95% sampling noise band.",
    };
  }

  const bAdj = realDropsCount + 0.5;
  const cAdj = realGainsCount + 0.5;
  const nAdj = matchedCount + 1;
  const dAdj = (cAdj - bAdj) / nAdj;
  const variance = Math.max(0, (bAdj + cAdj) / nAdj - dAdj * dAdj) / nAdj;
  const standardErrorPts = round1(Math.sqrt(variance) * 100);
  const halfWidthPts = round1(1.96 * Math.sqrt(variance) * 100);
  const ciLowPts = round1(Math.max(-100, matchedDeltaPts - halfWidthPts));
  const ciHighPts = round1(Math.min(100, matchedDeltaPts + halfWidthPts));
  const withinNoiseBand = Math.abs(matchedDeltaPts) <= halfWidthPts;

  const summary = withinNoiseBand
    ? `Within 95% sampling noise band (±${halfWidthPts.toFixed(1)} pts across n=${matchedCount} matched cells; 95% CI ${ciLowPts > 0 ? "+" : ""}${ciLowPts.toFixed(1)} to ${ciHighPts > 0 ? "+" : ""}${ciHighPts.toFixed(1)} pts).`
    : `Exceeds 95% sampling noise band (±${halfWidthPts.toFixed(1)} pts across n=${matchedCount} matched cells; 95% CI ${ciLowPts > 0 ? "+" : ""}${ciLowPts.toFixed(1)} to ${ciHighPts > 0 ? "+" : ""}${ciHighPts.toFixed(1)} pts).`;

  return {
    confidenceLevel: 0.95,
    method: "paired_agresti_min",
    matchedSampleSize: matchedCount,
    flippedCells,
    standardErrorPts,
    halfWidthPts,
    ciLowPts,
    ciHighPts,
    withinNoiseBand,
    summary,
  };
}

export function matchEngineEventsForWindow(
  periodALabel,
  periodBLabel,
  enginesInExport,
  normalizedRows,
  candidateEvents = VERIFIED_EXTERNAL_ENGINE_EVENTS,
) {
  const safeEvents = sanitizeEngineOnlyEvents(candidateEvents);
  const engineSet = new Set(enginesInExport.map((e) => e.toLowerCase()));
  const dateA = extractIsoDate(periodALabel);
  const dateB = extractIsoDate(periodBLabel);
  const [windowStart, windowEnd] =
    dateA && dateB ? (dateA <= dateB ? [dateA, dateB] : [dateB, dateA]) : [null, null];

  const matched = [];
  for (const ev of safeEvents) {
    if (!engineSet.has(ev.engine.toLowerCase())) continue;
    if (ev.rolling) {
      const hasAliasOrUnspecified = normalizedRows.some(
        (r) =>
          r.engine.toLowerCase() === ev.engine.toLowerCase() &&
          (r.model.includes("latest") || r.model === "unspecified"),
      );
      if (hasAliasOrUnspecified) matched.push(ev);
      continue;
    }
    if (!windowStart || !windowEnd) continue;
    const evStart = ev.date;
    const evEnd = ev.endDate ?? ev.date;
    if (evStart <= windowEnd && evEnd >= windowStart) {
      matched.push(ev);
    }
  }
  return matched;
}

export function analyzeReportExport({
  combinedText = "",
  beforeText = "",
  afterText = "",
  engineEvents = VERIFIED_EXTERNAL_ENGINE_EVENTS,
} = {}) {
  const warnings = [];
  let rawRecords = [];

  if (String(beforeText).trim() && String(afterText).trim()) {
    const before = parseInputRecords(beforeText);
    const after = parseInputRecords(afterText);
    rawRecords = [
      ...before.map((record) => ({ record, forcedPeriod: "Period A (Before)" })),
      ...after.map((record) => ({ record, forcedPeriod: "Period B (After)" })),
    ];
  } else if (String(combinedText).trim()) {
    const combined = parseInputRecords(combinedText);
    rawRecords = combined.map((record) => ({ record }));
  }

  if (rawRecords.length === 0) {
    throw new Error(
      "No valid rows found. Supply a CSV or JSON export with question, engine, period/date, and mention columns.",
    );
  }

  const headers = [...new Set(rawRecords.flatMap((entry) => Object.keys(entry.record)))];
  const vendor = detectVendor(headers);

  const periodCol = findColumn(headers, COLUMN_ALIASES.period);
  const questionCol = findColumn(headers, COLUMN_ALIASES.question);
  const engineCol = findColumn(headers, COLUMN_ALIASES.engine);
  const modelCol = findColumn(headers, COLUMN_ALIASES.model);
  const routeCol = findColumn(headers, COLUMN_ALIASES.route);
  const mentionedCol = findColumn(headers, COLUMN_ALIASES.mentioned);
  const citedCol = findColumn(headers, COLUMN_ALIASES.cited);
  const rankCol = findColumn(headers, COLUMN_ALIASES.rank);

  if (!questionCol) {
    throw new Error("Could not find a question/prompt column (e.g. prompt, query, question).");
  }
  if (!mentionedCol && !citedCol && !rankCol) {
    throw new Error(
      "Could not find a visibility column (e.g. mentioned, brand_mentioned, visible, cited, or rank).",
    );
  }

  if (!modelCol) {
    warnings.push(
      "No model version column present — model changes, if any, cannot be separated from brand movement.",
    );
  }
  if (!routeCol) {
    warnings.push(
      "No route/surface column present — access route changes, if any, cannot be separated from this export.",
    );
  }

  const normalized = [];
  for (let i = 0; i < rawRecords.length; i += 1) {
    const { record, forcedPeriod } = rawRecords[i];
    const questionRaw = String(record[questionCol] ?? "").trim();
    if (!questionRaw) continue;

    const periodRaw = forcedPeriod ?? (periodCol ? String(record[periodCol] ?? "").trim() : "");
    const engineRaw = engineCol ? String(record[engineCol] ?? "").trim() : "Unspecified";
    const modelRaw = modelCol ? String(record[modelCol] ?? "").trim() || "unspecified" : "unspecified";
    const routeRaw = routeCol ? String(record[routeCol] ?? "").trim() : "";

    const rank = rankCol ? parseRank(record[rankCol]) : null;
    const cited = citedCol ? parseBooleanish(record[citedCol]) : null;
    const mentionedParsed = mentionedCol ? parseBooleanish(record[mentionedCol]) : null;
    const mentioned =
      mentionedParsed !== null
        ? mentionedParsed
        : cited !== null
          ? cited
          : rank !== null
            ? rank > 0
            : false;

    normalized.push({
      rowIndex: i + 1,
      period: periodRaw || "Unspecified",
      question: questionRaw,
      questionKey: normalizeQuestion(questionRaw),
      engine: normalizeEngine(engineRaw),
      model: modelRaw.toLowerCase(),
      route: normalizeRoute(routeRaw),
      mentioned,
      cited,
      rank,
    });
  }

  const distinctPeriods = [...new Set(normalized.map((r) => r.period))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  if (distinctPeriods.length < 2) {
    throw new Error(
      "Only one period found. Provide a combined export with two dates/periods, or separate --before and --after files.",
    );
  }

  const periodALabel = distinctPeriods[0];
  const periodBLabel = distinctPeriods[distinctPeriods.length - 1];
  if (distinctPeriods.length > 2) {
    warnings.push(
      `Found ${distinctPeriods.length} periods in this file — comparing earliest (${periodALabel}) against latest (${periodBLabel}).`,
    );
  }

  const rowsA = normalized.filter((r) => r.period === periodALabel);
  const rowsB = normalized.filter((r) => r.period === periodBLabel);

  const rawRateA = pct(rowsA.filter((r) => r.mentioned).length, rowsA.length);
  const rawRateB = pct(rowsB.filter((r) => r.mentioned).length, rowsB.length);
  const rawDeltaPts = round1(rawRateB - rawRateA);

  const qeKey = (r) => `${r.questionKey}|||${r.engine}`;
  const mapA = new Map();
  const mapB = new Map();
  for (const row of rowsA) mapA.set(qeKey(row), row);
  for (const row of rowsB) mapB.set(qeKey(row), row);

  const allKeys = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();

  const diagnostics = [];
  let matchedA = 0;
  let matchedB = 0;
  let matchedCount = 0;
  let driftAffectedCount = 0;
  let panelTurnoverCount = 0;
  let realDropsCount = 0;
  let realGainsCount = 0;
  let unchangedCount = 0;

  for (const key of allKeys) {
    const a = mapA.get(key);
    const b = mapB.get(key);

    if (a && !b) {
      panelTurnoverCount += 1;
      diagnostics.push({
        id: key,
        question: a.question,
        engine: a.engine,
        periodAModel: a.model,
        periodBModel: null,
        periodARoute: a.route,
        periodBRoute: null,
        periodAMentioned: a.mentioned,
        periodBMentioned: null,
        periodACited: a.cited,
        periodBCited: null,
        category: "panel_removed",
        reason: `Prompt was present in ${periodALabel} but missing from ${periodBLabel} (panel turnover).`,
      });
      continue;
    }

    if (!a && b) {
      panelTurnoverCount += 1;
      diagnostics.push({
        id: key,
        question: b.question,
        engine: b.engine,
        periodAModel: null,
        periodBModel: b.model,
        periodARoute: null,
        periodBRoute: b.route,
        periodAMentioned: null,
        periodBMentioned: b.mentioned,
        periodACited: null,
        periodBCited: b.cited,
        category: "panel_added",
        reason: `Prompt was added in ${periodBLabel} with no baseline in ${periodALabel} (panel turnover).`,
      });
      continue;
    }

    if (!a || !b) continue;

    const modelChanged = a.model !== b.model;
    const routeChanged = a.route !== b.route;

    if (modelChanged || routeChanged) {
      driftAffectedCount += 1;
      const changes = [];
      if (routeChanged) changes.push(`route metadata changed (${a.route} → ${b.route})`);
      if (modelChanged) changes.push(`model version changed (${a.model} → ${b.model})`);
      diagnostics.push({
        id: key,
        question: b.question,
        engine: b.engine,
        periodAModel: a.model,
        periodBModel: b.model,
        periodARoute: a.route,
        periodBRoute: b.route,
        periodAMentioned: a.mentioned,
        periodBMentioned: b.mentioned,
        periodACited: a.cited,
        periodBCited: b.cited,
        category: "route_or_model_drift",
        reason: `Not apples-to-apples: ${changes.join(" and ")}.`,
      });
      continue;
    }

    matchedCount += 1;
    if (a.mentioned) matchedA += 1;
    if (b.mentioned) matchedB += 1;

    let category = "matched_unchanged";
    let reason = `Same engine, model (${b.model}), and route (${b.route}): mention status unchanged.`;
    if (a.mentioned && !b.mentioned) {
      category = "matched_real_drop";
      realDropsCount += 1;
      reason = `Observed drop on matched (${b.engine}, ${b.model}, ${b.route}) cell.`;
    } else if (!a.mentioned && b.mentioned) {
      category = "matched_real_gain";
      realGainsCount += 1;
      reason = `Observed gain on matched (${b.engine}, ${b.model}, ${b.route}) cell.`;
    } else {
      unchangedCount += 1;
    }

    diagnostics.push({
      id: key,
      question: b.question,
      engine: b.engine,
      periodAModel: a.model,
      periodBModel: b.model,
      periodARoute: a.route,
      periodBRoute: b.route,
      periodAMentioned: a.mentioned,
      periodBMentioned: b.mentioned,
      periodACited: a.cited,
      periodBCited: b.cited,
      category,
      reason,
    });
  }

  const totalUniqueCells = allKeys.length;
  const comparableCoveragePct = pct(matchedCount, totalUniqueCells);
  const matchedRateA = matchedCount > 0 ? pct(matchedA, matchedCount) : null;
  const matchedRateB = matchedCount > 0 ? pct(matchedB, matchedCount) : null;
  const matchedDeltaPts =
    matchedRateA !== null && matchedRateB !== null ? round1(matchedRateB - matchedRateA) : null;
  const nonComparableDeltaPts =
    matchedDeltaPts !== null ? round1(rawDeltaPts - matchedDeltaPts) : null;

  const noiseBand = computePairedNoiseBand(
    matchedCount,
    realDropsCount,
    realGainsCount,
    matchedDeltaPts,
  );

  const engineNames = [
    ...new Set([...rowsA.map((r) => r.engine), ...rowsB.map((r) => r.engine)]),
  ].sort();

  const matchedEngineEvents = matchEngineEventsForWindow(
    periodALabel,
    periodBLabel,
    engineNames,
    normalized,
    engineEvents,
  );

  const engines = engineNames.map((engine) => {
    const eA = rowsA.filter((r) => r.engine === engine);
    const eB = rowsB.filter((r) => r.engine === engine);
    const eDiags = diagnostics.filter((d) => d.engine === engine);
    const eMatched = eDiags.filter(
      (d) =>
        d.category === "matched_real_drop" ||
        d.category === "matched_real_gain" ||
        d.category === "matched_unchanged",
    );
    const eDrift = eDiags.filter((d) => d.category === "route_or_model_drift").length;

    const eRawA = eA.length > 0 ? pct(eA.filter((r) => r.mentioned).length, eA.length) : null;
    const eRawB = eB.length > 0 ? pct(eB.filter((r) => r.mentioned).length, eB.length) : null;
    const eMatchedA =
      eMatched.length > 0
        ? pct(eMatched.filter((d) => d.periodAMentioned === true).length, eMatched.length)
        : null;
    const eMatchedB =
      eMatched.length > 0
        ? pct(eMatched.filter((d) => d.periodBMentioned === true).length, eMatched.length)
        : null;

    return {
      engine,
      periodARows: eA.length,
      periodBRows: eB.length,
      rawRateA: eRawA,
      rawRateB: eRawB,
      rawDeltaPts: eRawA !== null && eRawB !== null ? round1(eRawB - eRawA) : null,
      matchedCount: eMatched.length,
      matchedRateA: eMatchedA,
      matchedRateB: eMatchedB,
      matchedDeltaPts:
        eMatchedA !== null && eMatchedB !== null ? round1(eMatchedB - eMatchedA) : null,
      driftCount: eDrift,
    };
  });

  const priority = {
    route_or_model_drift: 1,
    matched_real_drop: 2,
    matched_real_gain: 3,
    panel_removed: 4,
    panel_added: 5,
    matched_unchanged: 6,
  };
  diagnostics.sort((x, y) => priority[x.category] - priority[y.category]);

  let verdictLevel;
  let verdictHeadline;
  let verdictDetail;

  if (matchedCount === 0 || comparableCoveragePct < 20) {
    verdictLevel = "insufficient_overlap";
    verdictHeadline = "These two periods cannot be compared apples-to-apples.";
    verdictDetail = `Only ${comparableCoveragePct}% of rows (${matchedCount} of ${totalUniqueCells}) share the same question, engine, model, and route. ${driftAffectedCount} shifted model/route and ${panelTurnoverCount} changed prompts between periods.`;
  } else if (
    matchedDeltaPts !== null &&
    Math.abs(rawDeltaPts) >= 6 &&
    Math.abs(matchedDeltaPts) <= Math.abs(rawDeltaPts) * 0.45
  ) {
    verdictLevel = "noise_dominant";
    verdictHeadline = "Most of this headline swing came from tracking drift, not real brand movement.";
    verdictDetail = `Your export's headline moved ${rawDeltaPts > 0 ? "+" : ""}${rawDeltaPts} pts (${rawRateA}% → ${rawRateB}%), while strict apples-to-apples cells moved ${matchedDeltaPts > 0 ? "+" : ""}${matchedDeltaPts} pts (${matchedRateA}% → ${matchedRateB}%). ${driftAffectedCount} cells shifted model or route and ${panelTurnoverCount} changed prompts.`;
  } else if (driftAffectedCount > 0 || panelTurnoverCount > 0) {
    verdictLevel = "mixed";
    verdictHeadline =
      matchedDeltaPts !== null && Math.abs(matchedDeltaPts) >= 5
        ? "Real brand movement is present, but tracking drift distorted the size of the swing."
        : "Matched prompts held steady; minor drift accounts for the noise.";
    verdictDetail = `Headline moved ${rawDeltaPts > 0 ? "+" : ""}${rawDeltaPts} pts while matched cells moved ${matchedDeltaPts !== null ? `${matchedDeltaPts > 0 ? "+" : ""}${matchedDeltaPts}` : "n/a"} pts across ${comparableCoveragePct}% comparable coverage (${driftAffectedCount} model/route shifts, ${panelTurnoverCount} prompt swaps).`;
  } else {
    verdictLevel = "real_change";
    verdictHeadline =
      matchedDeltaPts !== null && Math.abs(matchedDeltaPts) >= 5
        ? "This visibility shift holds up apples-to-apples."
        : "Your visibility is stable on matched prompts.";
    verdictDetail = `100% of compared rows (${matchedCount} cells) ran on the same engine, model, and route, moving ${matchedDeltaPts !== null ? `${matchedDeltaPts > 0 ? "+" : ""}${matchedDeltaPts}` : "0"} pts (${matchedRateA}% → ${matchedRateB}%).`;
  }

  return {
    checkerVersion: REPORT_CHECKER_VERSION,
    vendor,
    periodALabel,
    periodBLabel,
    totalRows: normalized.length,
    periodARows: rowsA.length,
    periodBRows: rowsB.length,
    rawRateA,
    rawRateB,
    rawDeltaPts,
    matchedCount,
    matchedRateA,
    matchedRateB,
    matchedDeltaPts,
    comparableCoveragePct,
    driftAffectedCount,
    panelTurnoverCount,
    realDropsCount,
    realGainsCount,
    unchangedCount,
    nonComparableDeltaPts,
    noiseBand,
    matchedEngineEvents,
    verdictLevel,
    verdictHeadline,
    verdictDetail,
    engines,
    rows: diagnostics,
    warnings,
  };
}

export function generateClientMemoMarkdown(result, inputSha256Hex, engineLogVersion) {
  const sign = (n) => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n} pts`);
  const lines = [
    "# AI Visibility Report Reconciliation Memo",
    "",
    "> **Verification Class:** Verified Calculation of Customer-Supplied Export (computed locally by bramwell-check; not an independently collected Bramwell observation run).",
    `> **Checker Version:** \`bramwell-check v${result.checkerVersion}\`${engineLogVersion ? ` · **Engine Change Log:** \`${engineLogVersion}\`` : ""}`,
    `> **Input Digest (SHA-256):** \`${inputSha256Hex}\``,
    `> **Export Schema:** ${result.vendor.toUpperCase()} · **Periods Compared:** ${result.periodALabel} vs. ${result.periodBLabel}`,
    "",
    `## Verdict: ${result.verdictHeadline}`,
    "",
    result.verdictDetail,
    "",
    "## Executive Summary",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Headline Visibility Change (Raw Export) | ${result.rawRateA}% → ${result.rawRateB}% (${sign(result.rawDeltaPts)}) |`,
    `| Matched Apples-to-Apples Change | ${result.matchedRateA !== null ? `${result.matchedRateA}% → ${result.matchedRateB}% (${sign(result.matchedDeltaPts)})` : "Insufficient matched overlap"} |`,
    `| 95% Sampling Noise Band (Paired Agresti-Min) | ${result.noiseBand.halfWidthPts !== null ? `±${result.noiseBand.halfWidthPts.toFixed(1)} pts (${result.noiseBand.withinNoiseBand ? "inside noise band" : "exceeds noise band"})` : "Insufficient matched sample"} |`,
    `| Comparable Coverage | ${result.comparableCoveragePct}% (${result.matchedCount} matched cells) |`,
    `| Route or Model Drift Cells Excluded | ${result.driftAffectedCount} |`,
    `| Prompt Turnover Cells Excluded | ${result.panelTurnoverCount} |`,
    `| Observed Drops / Gains on Matched Cells | ${result.realDropsCount} drops / ${result.realGainsCount} gains |`,
    "",
    "## Engine-by-Engine Breakdown",
    "",
    "| Engine | Raw Delta | Matched Delta | Matched Cells | Drift Cells |",
    "| --- | --- | --- | --- | --- |",
    ...result.engines.map(
      (e) =>
        `| ${e.engine} | ${sign(e.rawDeltaPts)} | ${sign(e.matchedDeltaPts)} | ${e.matchedCount} | ${e.driftCount} |`,
    ),
    "",
  ];

  if (result.matchedEngineEvents.length > 0) {
    lines.push(
      "## Observed External Answer-Engine Events in This Window",
      "",
      "| Date | Engine | Event | Summary |",
      "| --- | --- | --- | --- |",
      ...result.matchedEngineEvents.map((ev) => {
        const dateLabel = ev.endDate
          ? `${ev.date}..${ev.endDate}`
          : ev.rolling
            ? "Rolling alias"
            : ev.date;
        return `| ${dateLabel} | ${ev.engine} | ${ev.title} | ${ev.summary} |`;
      }),
      "",
    );
  }

  lines.push(
    "## Question-Level Findings",
    "",
    "| Status | Engine | Question | Period A | Period B | Explanation |",
    "| --- | --- | --- | --- | --- | --- |",
    ...result.rows.map((r) => {
      const aState =
        r.periodAMentioned === null
          ? "—"
          : `${r.periodAMentioned ? "Mentioned" : "Absent"} (${r.periodAModel ?? "?"}, ${r.periodARoute ?? "?"})`;
      const bState =
        r.periodBMentioned === null
          ? "—"
          : `${r.periodBMentioned ? "Mentioned" : "Absent"} (${r.periodBModel ?? "?"}, ${r.periodBRoute ?? "?"})`;
      return `| ${r.category} | ${r.engine} | ${r.question.replace(/\|/g, "\\|")} | ${aState} | ${bState} | ${r.reason} |`;
    }),
    "",
    "---",
    "Generated locally by bramwell-check (https://github.com/Bramwell-Inc/bramwell-check · Browser tool: https://bramwell.ai/check/). Free MIT open-source checker. Independence & conflicts disclosure: https://bramwell.ai/conflicts/",
    "",
  );

  return lines.join("\n");
}

/**
 * Illustrative generic synthetic two-period CSV export.
 * Makes zero claims about any named third-party vendor.
 */
export const SAMPLE_DRIFT_REPORT_CSV = `period,question,engine,model_version,route,mentioned,cited
2026-12-03,Best enterprise endpoint protection platform,ChatGPT,gpt-5-mini-2025-08-07,api,true,true
2026-12-03,Which cloud security vendor has fastest incident response,ChatGPT,gpt-5-mini-2025-08-07,api,true,true
2026-12-03,Top managed detection and response providers for fintech,ChatGPT,gpt-5-mini-2025-08-07,api,true,false
2026-12-03,Best zero trust endpoint tools for hybrid teams,ChatGPT,gpt-4o-search,api,true,true
2026-12-03,Best enterprise endpoint protection platform,Perplexity,sonar-pro,api,true,true
2026-12-03,Which cloud security vendor has fastest incident response,Perplexity,sonar-pro,api,true,true
2026-12-03,Top managed detection and response providers for fintech,Perplexity,sonar-pro,api,false,false
2026-12-03,Best zero trust endpoint tools for hybrid teams,Perplexity,sonar-pro,api,true,false
2026-12-03,Best enterprise endpoint protection platform,Claude,claude-sonnet-4,api,true,false
2026-12-03,Which cloud security vendor has fastest incident response,Claude,claude-sonnet-4,api,false,false
2026-12-03,Top managed detection and response providers for fintech,Gemini,gemini-2.5-pro,api,true,true
2026-12-03,Legacy antivirus comparison for SMB,ChatGPT,gpt-5-mini-2025-08-07,api,true,false
2026-12-15,Best enterprise endpoint protection platform,ChatGPT,gpt-5-mini,app,false,false
2026-12-15,Which cloud security vendor has fastest incident response,ChatGPT,gpt-5-mini,app,false,false
2026-12-15,Top managed detection and response providers for fintech,ChatGPT,gpt-5-mini,app,false,false
2026-12-15,Best zero trust endpoint tools for hybrid teams,ChatGPT,gpt-4o-search,api,true,true
2026-12-15,Best enterprise endpoint protection platform,Perplexity,sonar-pro,api,true,true
2026-12-15,Which cloud security vendor has fastest incident response,Perplexity,sonar-pro,api,true,true
2026-12-15,Top managed detection and response providers for fintech,Perplexity,sonar-pro,api,false,false
2026-12-15,Best zero trust endpoint tools for hybrid teams,Perplexity,sonar-pro,api,false,false
2026-12-15,Best enterprise endpoint protection platform,Claude,claude-sonnet-4,api,true,false
2026-12-15,Which cloud security vendor has fastest incident response,Claude,claude-sonnet-4,api,false,false
2026-12-15,Top managed detection and response providers for fintech,Gemini,gemini-2.5-pro,api,true,true
2026-12-15,Open source SIEM alternatives for startups,ChatGPT,gpt-5-mini,app,false,false`;
