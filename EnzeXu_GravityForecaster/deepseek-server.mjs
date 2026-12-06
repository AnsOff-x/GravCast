// Local DeepSeek connector for the Alternate History Visualizer prototype.
//
// Holds the API key server-side, validates the model's answer against the contract
// (references/model-response-contract.md), resolves adjacency colour clashes (R7), and returns
// { scenario, colourReport, warnings } to the page.
//
//   $env:DEEPSEEK_API_KEY = (Read-Host).Trim()
//   node .\deepseek-server.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { resolveClashes, findAdjacencyViolations, MIN_DELTA_E } from './colour-solver.mjs';
import { validateScenario, estimateMaxOutputTokens, parseModelJson, mentionedNames, ensureTimelineMarker, CONTRACT_VERSION, LIMITS } from './scenario-validator.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const API_KEY = process.env.DEEPSEEK_API_KEY;
// Strip a UTF-8 BOM: a palette file written by older tooling starts with one and JSON.parse rejects it.
const paletteData = JSON.parse(
  (await readFile(path.join(here, 'assets', 'civ6-palettes.json'), 'utf8')).replace(/^\uFEFF/, '')
);
const allowedColors = new Set(paletteData.uniquePrimaryHexes.map((hex) => hex.toUpperCase()));
const colorsForPrompt = [...allowedColors].filter((hex) => !['#000000', '#181818', '#322D2D'].includes(hex));
const MAX_BODY = 12_000;
const MAX_ADJACENCY = 4_000;
const MAX_BORDER_PAIRS_IN_PROMPT = 250;

// Size the output cap from the schema's own worst case, plus headroom for thinking tokens.
// (A hardcoded 4096 was smaller than the worst-case JSON, so answers were truncated mid-object.)
// Thinking effort: 'none' disables thinking entirely, which is the default here. Thinking tokens are
// unbounded in practice and were what pushed answers past max_tokens, so this task (format a scenario
// from a supplied country list and border graph) runs without it. Raise it only together with MAX_TOKENS.
const ALLOWED_EFFORT = ['none', 'low', 'high', 'max'];
const REASONING_EFFORT = ALLOWED_EFFORT.includes(process.env.REASONING_EFFORT) ? process.env.REASONING_EFFORT : 'none';
const THINKING_ALLOWANCE_BY_EFFORT = { none: 0, low: 2000, high: 8000, max: 16000 };
const THINKING_ALLOWANCE = THINKING_ALLOWANCE_BY_EFFORT[REASONING_EFFORT];

// Size the output cap from the schema's own worst case, plus the thinking allowance for the chosen
// effort. With thinking off, max_tokens is only about the JSON, so truncation becomes unlikely rather
// than merely less likely.
const OUTPUT_ESTIMATE = estimateMaxOutputTokens();
const MAX_TOKENS = Number(process.env.MAX_TOKENS || Math.ceil(OUTPUT_ESTIMATE * 1.2 + 900 + THINKING_ALLOWANCE));
// Optional spend guard: stop answering once this many tokens have been used by this process.
// 0 (the default) disables it. Set e.g. $env:TOKEN_BUDGET = '200000' to cap a session.
const TOKEN_BUDGET = Number(process.env.TOKEN_BUDGET || 0);
const usage = { requests: 0, promptTokens: 0, cachedTokens: 0, completionTokens: 0, reasoningTokens: 0 };

const send = (res, status, data) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store'
  };
  const origin = res.req.headers.origin;
  if (origin === 'null' || (origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
};

// Static part first, dynamic lists last, so DeepSeek's context cache can reuse the prefix.
const SYSTEM_PROMPT = `Create a plausible but clearly fictional alternate-history scenario for a map prototype.
Return one JSON object only, with exactly these keys: title, desc, start, end, regions, events, reply.

start and end are the scenario's own years: start is the point of divergence, end is the last year the
scenario is defined for. Integers only, negative means BC, never 0, never beyond ${LIMITS.maxYear}, and end > start.

regions is an array of ${LIMITS.minSpheres}-${LIMITS.maxSpheres} entries. Each entry is exactly five elements:
  [label, fillHex, countries, extent, nameChanges]
  - label: the polity's name as it reads at start (max ${LIMITS.maxRegionLabel} characters).
  - fillHex: one of the supplied Civilization VI palette hexes; keep iconic colours (Byzantine purple,
    Ottoman green, French blue, British red, US navy, imperial Chinese yellow, Roman red).
  - countries: 1-${LIMITS.maxCountriesPerSphere} names copied verbatim from the supplied list. This is the
    territory the polity holds AT start; later changes are expressed only in the events.
  - extent: max ${LIMITS.maxExtent} characters describing where its borders run. Use the supplied names plus
    seas, rivers, mountain ranges and straits as anchors, e.g. "from the Danube bend south to the
    Aegean, holding Thrace and western Anatolia". Name at least one of its own entries.
  - nameChanges: optional. Omit it (or pass []) when the polity is never renamed - the label then holds
    for the whole span. Otherwise 1-${LIMITS.maxNameChanges} entries [fromYear, toYear, name] covering start..end.

Each territory key may appear in at most one region at the start year - never give the same country to
two regions. A coastal enclave inside another polity cannot be expressed at this granularity: give such
a region its own separate country, or leave that region out. Keep every polity geographically coherent:
its territories should touch each other, and only cite places that actually border each other.

events is an array of ${LIMITS.minEvents}-${LIMITS.maxEvents} entries. EVERY entry marks a year in which territory changes hands:
  [year, label, description, territoryChanges]
  - year: inside start..end, strictly increasing, one entry per change year.
  - label: max ${LIMITS.maxEventLabel} characters naming the change, e.g. "Silesia changes hands".
  - description: max ${LIMITS.maxEventDescription} characters. Name the territories that moved and the border line
    involved, e.g. "Prussia takes Silesia from Austria and fixes the frontier on the Oder."
  - territoryChanges: 1-${LIMITS.maxTransfersPerEvent} entries [fromLabel, toLabel, countries].
      fromLabel = the polity losing the territory: a region label, or "" if newly claimed.
      toLabel   = the polity gaining it: a region label, or "" if the territory is abandoned.
      countries = 1-${LIMITS.maxCountriesPerTransfer} territory keys that change hands, copied verbatim.
  Do not emit an event that has no territory change, never move the same territory twice in one year, and
  never transfer territory that the losing polity does not hold in that year.

reply is at most ${LIMITS.maxReply} characters, and must say the branch is invented rather than history.

Be compact: the whole JSON must fit comfortably in a few thousand tokens. Do not pad descriptions.

Do not return geometry, coordinates, polygons or per-year borders - territory is expressed only through
the territory lists, the event territoryChanges, and the extent text.
`;

function borderSummary(adjacency) {
  if (!adjacency.length) return '(not supplied)';
  const pairs = adjacency
    .filter(([a, b]) => a && b)
    .slice(0, MAX_BORDER_PAIRS_IN_PROMPT)
    .map(([a, b]) => `${a}-${b}`);
  return pairs.join('; ');
}

/* ---------------------------------------------------------------- province units (opt-in) */

// Province-level territory: pass 1 stays country-level, then a second, scoped call refines the same
// scenario to province units. Off unless UNIT_LEVEL=1, because the page must render unit ids first.
const MAX_UNITS_IN_PROMPT = 900; // prompt tokens are cheap; only completion length risks truncation
let unitsIndex = null;
try {
  unitsIndex = JSON.parse((await readFile(path.join(here, 'assets', 'units-index.json'), 'utf8')).replace(/^\uFEFF/, ''));
} catch { /* unit mode simply stays unavailable */ }
const unitById = new Map((unitsIndex?.units || []).map((u) => [u.id, u]));
// Every id the page can actually draw. The scoped catalogue sent to the model is a prompt-size trick,
// NOT the set of legal answers - validating against the scoped subset dropped perfectly good ids.
const ALL_UNIT_IDS = new Set((unitsIndex?.units || []).map((u) => u.id));

/* ---------------------------------------------------------------- runtime settings
 * Three ways to change a setting, in precedence order:
 *   1. the request body from the page (body.unitLevel / reasoningEffort / maxTokens / tokenBudget)
 *   2. connector-config.json next to this file - re-read on every request, so edits apply immediately
 *   3. environment variables (UNIT_LEVEL, REASONING_EFFORT, MAX_TOKENS, TOKEN_BUDGET)
 * Settings 1 and 2 exist so nobody has to restart the connector with the right $env: set.
 */
const CONFIG_PATH = path.join(here, 'connector-config.json');
// What gets written on first run: deliberately WITHOUT unitLevel, so an explicitly set UNIT_LEVEL
// environment variable still works. Add "unitLevel": true here to make province territory the default.
const CONFIG_TEMPLATE = {
  _readme: 'Edit this file while the connector runs - it is re-read on every request. Precedence: request from the page > this file > environment variable > built-in default. Add "unitLevel": true to default to province territory, or "reasoningEffort": "low|high|max" to enable thinking (the token budget follows automatically).',
  reasoningEffort: 'none',
  maxTokens: 0,
  tokenBudget: 0
};
const CONFIG_DEFAULTS = CONFIG_TEMPLATE;
try {
  if (!existsSync(CONFIG_PATH)) writeFileSync(CONFIG_PATH, JSON.stringify(CONFIG_TEMPLATE, null, 2) + '\n');
} catch { /* a read-only folder just means no config file */ }

let configCache = { mtimeMs: 0, data: CONFIG_DEFAULTS };
function loadConfig() {
  try {
    const stat = statSync(CONFIG_PATH);
    if (configCache.mtimeMs === stat.mtimeMs) return configCache.data;
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, 'utf8').replace(/^\uFEFF/, ''));
    configCache = { mtimeMs: stat.mtimeMs, data: { ...CONFIG_DEFAULTS, ...parsed } };
  } catch {
    configCache = { mtimeMs: 0, data: CONFIG_DEFAULTS };
  }
  return configCache.data;
}

function runtimeSettings(body = {}) {
  const config = loadConfig();
  const effort = [body.reasoningEffort, config.reasoningEffort, process.env.REASONING_EFFORT, 'none']
    .find((v) => ALLOWED_EFFORT.includes(v)) || 'none';
  const maxTokens = [body.maxTokens, config.maxTokens, Number(process.env.MAX_TOKENS)]
    .map(Number)
    .find((v) => Number.isFinite(v) && v > 0) ||
    Math.ceil(OUTPUT_ESTIMATE * 1.2 + 900 + THINKING_ALLOWANCE_BY_EFFORT[effort]);
  const tokenBudget = [body.tokenBudget, config.tokenBudget, Number(process.env.TOKEN_BUDGET)]
    .map(Number)
    .find((v) => Number.isFinite(v) && v >= 0) || 0;
  const wantsUnits = [body.unitLevel, config.unitLevel, process.env.UNIT_LEVEL === '1' ? true : undefined]
    .find((v) => typeof v === 'boolean') || false;
  return {
    unitLevel: wantsUnits && Boolean(unitsIndex),
    effort,
    maxTokens,
    tokenBudget,
    configPath: CONFIG_PATH
  };
}

// Unit mode is decided per request by runtimeSettings(), so no startup constant is needed here.

function unitsOfCountries(countries) {
  const ids = [];
  for (const country of countries) {
    for (const id of unitsIndex.countries[country] || []) ids.push(id);
  }
  return [...new Set(ids)];
}

function unitCatalogue(ids) {
  const byCountry = new Map();
  for (const id of ids) {
    const unit = unitById.get(id);
    if (!unit) continue;
    if (!byCountry.has(unit.country)) byCountry.set(unit.country, []);
    byCountry.get(unit.country).push(`${unit.id} ${unit.name}`);
  }
  return [...byCountry.entries()].map(([country, list]) => `${country}: ${list.join('; ')}`).join('\n');
}

// Rules for a province-level answer, written to stand on their own. The single-pass path appends these to
// the normal system prompt, so nothing here may refer to "the previous scenario" - an earlier version did,
// which left the model with no schema at all in single-pass mode and it improvised by stuffing one sphere
// with every province it could name.
const UNIT_RULES = `Territory in this branch is expressed as PROVINCE UNITS, not countries.
  regions[i] = [label, fillHex, units, extent, nameChanges]   // units are ids from the catalogue below
  events[j]  = [year, label, description, territoryChanges]   // each transfer names unit ids
Rules: copy unit ids exactly as supplied - never a country name (not "China", not "Macao S.A.R.", not
"India"); if a place you want has no unit in the catalogue, leave it out rather than naming its country.
Do not invent ids. A unit belongs to at most one sphere at start; every unit a transfer moves must be
held by the losing sphere at that year; keep each sphere as contiguous as its extent says. A sphere may
hold many units - list every unit its extent really covers, and no more.`;

const UNIT_PROMPT = `You already produced a country-level alternate-history scenario, given below.
Re-express the SAME scenario with province-level territory. Return one JSON object only with exactly
these keys: title, desc, start, end, regions, events, reply.

Keep title, desc, start, end, and the number of spheres exactly as they are. Replace every country key
with provinces from the supplied catalogue, choosing the ones that match the extent you wrote.
${UNIT_RULES}`;

async function callModel(systemPrompt, userPrompt, rt) {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'deepseek-flash',
      temperature: 0.4,                 // note: has no effect while thinking mode is on
      reasoning_effort: rt.effort,
      max_tokens: rt.maxTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    }),
    signal: AbortSignal.timeout(60_000)
  });
  if (!response.ok) {
    const raw = await response.text().catch(() => '');
    let detail = '';
    try { detail = JSON.parse(raw)?.error?.message || ''; } catch { detail = raw.slice(0, 200); }
    const status = response.status;
    if (status === 402) throw new Error(`DeepSeek account has no API balance (HTTP 402). ${detail} Top up at platform.deepseek.com - a chat subscription does not include API credit.`);
    if (status === 401) throw new Error(`DeepSeek rejected the API key (HTTP 401). ${detail} Check the key in this window: it should be 35 characters and start with sk-.`);
    if (status === 403) throw new Error(`DeepSeek refused the request (HTTP 403). ${detail}`);
    if (status === 429) throw new Error('DeepSeek rate limit reached. Wait a moment and try again.');
    if (status >= 500) throw new Error(`DeepSeek is temporarily unavailable (HTTP ${status}). Try again shortly.`);
    throw new Error(`DeepSeek API returned HTTP ${status}. ${detail}`);
  }
  const payload = await response.json();
  const u = payload.usage;
  if (u) {
    usage.requests += 1;
    usage.promptTokens += u.prompt_tokens || 0;
    usage.cachedTokens += u.prompt_tokens_details?.prompt_cache_hit_tokens || 0;
    usage.completionTokens += u.completion_tokens || 0;
    usage.reasoningTokens += u.completion_tokens_details?.reasoning_tokens || 0;
    console.log(
      `[${new Date().toLocaleTimeString()}] ok - prompt ${u.prompt_tokens} tok (cached ${u.prompt_tokens_details?.prompt_cache_hit_tokens ?? 0}), ` +
      `completion ${u.completion_tokens} tok (reasoning ${u.completion_tokens_details?.reasoning_tokens ?? 0}), ` +
      `session total ${usage.promptTokens + usage.completionTokens} tok`
    );
  }
  return { payload, choice: payload.choices?.[0] };
}

/** Second pass: the same scenario, but with province units as the territory keys. */
async function refineToUnits(countryScenario, prompt, countryNames, rt) {
  const countries = [...new Set(countryScenario.regions.flatMap((r) => r[2]))];
  const ids = unitsOfCountries(countries);
  if (!ids.length) return { scenario: countryScenario, warnings: ['No province units exist for this scenario; kept country-level territory.'] };
  if (ids.length > MAX_UNITS_IN_PROMPT) {
    return { scenario: countryScenario, warnings: [`This scenario touches ${ids.length} provinces (limit ${MAX_UNITS_IN_PROMPT}); kept country-level territory.`] };
  }
  const catalogue = unitCatalogue(ids);
  const { payload, choice } = await callModel(
    UNIT_PROMPT + `\nProvinces available (id name, grouped by country):\n${catalogue}\n` +
      `\nAllowed fills: ${colorsForPrompt.join(', ')}.`,
    `Original question: ${prompt}\n\nCountry-level scenario to refine:\n${JSON.stringify({ title: countryScenario.title, desc: countryScenario.desc, start: countryScenario.start, end: countryScenario.end, regions: countryScenario.regions, events: countryScenario.events, reply: countryScenario.reply })}`,
    rt
  );
  if (choice?.finish_reason === 'length') throw new Error(`The province-level answer was cut off at ${rt.maxTokens} tokens.`);
  const refined = parseModelJson(choice?.message?.content);
  if (refined.error) throw new Error(`The province-level answer was not valid JSON (${refined.error}).`);
  const result = validateScenario(refined.value, countryNames, allowedColors, ALL_UNIT_IDS);
  result.warnings.push('Territory is province-level (unit ids), not country names.');
  return result;
}

/** Spheres holding different provinces of the same country are neighbours by construction. */
function addIntraCountryAdjacency(spheres, adjacency, warnings) {
  if (!unitsIndex) return adjacency;
  const byCountry = new Map();
  for (const [index, sphere] of spheres.entries()) {
    for (const key of sphere.countries) {
      const unit = unitById.get(key);
      if (!unit) continue;
      if (!byCountry.has(unit.country)) byCountry.set(unit.country, new Set());
      byCountry.get(unit.country).add(index);
    }
  }
  const extra = [];
  const seen = new Set(adjacency.map(([a, b]) => [a, b].sort().join('|')));
  for (const [country, spheresSet] of byCountry) {
    const list = [...spheresSet];
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = spheres[list[i]].countries[0];
        const b = spheres[list[j]].countries[0];
        const key = [a, b].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        extra.push([a, b]);
        warnings.push(`${spheres[list[i]].label} and ${spheres[list[j]].label} both hold parts of ${country}, so they are treated as neighbours.`);
      }
    }
  }
  return adjacency.concat(extra);
}

async function generate(prompt, countryNames, adjacency, rt, unitScope = null) {
  const dynamic = unitScope
    ? `\nProvinces available (id name, grouped by country):\n${unitScope.text}\n` +
      `\nAllowed fills: ${colorsForPrompt.join(', ')}. Avoid #000000, #181818, #322D2D.` +
      `\nYears must stay between ${LIMITS.minYear} and ${LIMITS.maxYear}.` +
      `\nUse ${LIMITS.minSpheres}-${LIMITS.maxSpheres} spheres, at most ${LIMITS.maxUnitsPerSphere} provinces per sphere and at most ${LIMITS.maxUnitsPerTransfer} provinces in one transfer.`
    : `\nUse only these exact country names: ${[...countryNames].join(', ')}.` +
      `\nCountries that share a border (use this to keep polities contiguous): ${borderSummary(adjacency)}.` +
      `\nAllowed fills: ${colorsForPrompt.join(', ')}. Avoid #000000, #181818, #322D2D.` +
      `\nYears must stay between ${LIMITS.minYear} and ${LIMITS.maxYear}.`;
  const basePrompt = unitScope ? `${SYSTEM_PROMPT}\n${UNIT_RULES}` : SYSTEM_PROMPT;
  let correction = '';
  let temperature = 0.4; // effective only because thinking is off by default

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'deepseek-flash',
        temperature,
        reasoning_effort: rt.effort,
        max_tokens: rt.maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: basePrompt + dynamic + (correction ? `\n${correction}` : '') },
          { role: 'user', content: prompt }
        ]
      }),
      signal: AbortSignal.timeout(60_000)
    });

    if (!response.ok) {
      // Surface the real reason: the page used to collapse 401/402/403 into one unhelpful sentence.
      const raw = await response.text().catch(() => '');
      let detail = '';
      try { detail = JSON.parse(raw)?.error?.message || ''; } catch { detail = raw.slice(0, 200); }
      const status = response.status;
      if (status === 402) throw new Error(`DeepSeek account has no API balance (HTTP 402). ${detail} Top up at platform.deepseek.com - a chat subscription does not include API credit.`);
      if (status === 401) throw new Error(`DeepSeek rejected the API key (HTTP 401). ${detail} Check the key in this window: it should be 35 characters and start with sk-.`);
      if (status === 403) throw new Error(`DeepSeek refused the request (HTTP 403). ${detail}`);
      if (status === 429) throw new Error('DeepSeek rate limit reached. Wait a moment and try again.');
      if (status >= 500) throw new Error(`DeepSeek is temporarily unavailable (HTTP ${status}). Try again shortly.`);
      throw new Error(`DeepSeek API returned HTTP ${status}. ${detail}`);
    }

    const payload = await response.json();
    const u = payload.usage;
    if (u) {
      usage.requests += 1;
      usage.promptTokens += u.prompt_tokens || 0;
      usage.cachedTokens += u.prompt_tokens_details?.prompt_cache_hit_tokens || 0;
      usage.completionTokens += u.completion_tokens || 0;
      usage.reasoningTokens += u.completion_tokens_details?.reasoning_tokens || 0;
    }
    const choice = payload.choices?.[0];
    if (choice?.finish_reason === 'length') {
      const reasoning = u?.completion_tokens_details?.reasoning_tokens ?? 0;
      console.log(
        `[${new Date().toLocaleTimeString()}] TRUNCATED at ${rt.maxTokens} tokens ` +
        `(completion ${u?.completion_tokens ?? '?'}, of which reasoning ${reasoning})`
      );
      if (attempt === 1) {
        const blame = reasoning > rt.maxTokens * 0.3
          ? `${reasoning} of them were thinking tokens - set reasoningEffort to "none" in connector-config.json`
          : 'the JSON itself was too long - ask a narrower question';
        throw new Error(`The model's answer was cut off at ${rt.maxTokens} tokens: ${blame}.`);
      }
      // Do not simply ask again - ask for less, so the retry can actually fit.
      correction = 'Your previous answer was cut off. Return the complete JSON, smaller this time: at most 3 spheres, at most 3 events, at most 8 territory keys per sphere, extent under 100 characters, reply under 300 characters. Change nothing else.';
      continue;
    }

    // A malformed answer is a different failure from a contract violation, and needs different advice.
    const parsed = parseModelJson(choice?.message?.content);
    if (parsed.error) {
      console.log(`[${new Date().toLocaleTimeString()}] BAD JSON - ${parsed.error}`);
      console.log(`   around position ${parsed.position ?? '?'}: ...${parsed.excerpt ?? '(no excerpt)'}...`);
      if (attempt === 1) {
        throw new Error(
          `DeepSeek returned malformed JSON (${parsed.error}). The offending excerpt was printed in the connector console - ` +
          `if it ends mid-sentence the answer was too long, otherwise retry or lower $env:MAX_TOKENS pressure with a narrower question.`
        );
      }
      correction = `Your previous answer was not valid JSON: ${parsed.error}. Return one JSON object only - no prose, no markdown fences, no trailing commas, and every string properly quoted and escaped.`;
      temperature = 0.1; // less sampling variety on the retry
      continue;
    }
    if (parsed.repaired) console.log(`[${new Date().toLocaleTimeString()}] note - repaired a trailing comma in the model's JSON`);

    try {
      const validated = validateScenario(
        parsed.value,
        countryNames,
        allowedColors,
        unitScope ? ALL_UNIT_IDS : undefined // any drawable id, not just the ones quoted in the prompt
      );
      console.log(
        `[${new Date().toLocaleTimeString()}] ok - prompt ${u?.prompt_tokens ?? '?'} tok (cached ${usage.cachedTokens}), ` +
        `completion ${u?.completion_tokens ?? '?'} tok (reasoning ${u?.completion_tokens_details?.reasoning_tokens ?? 0}), ` +
        `session total ${usage.promptTokens + usage.completionTokens} tok`
      );
      return validated;
    } catch (error) {
      // Turn an enclave conflict into an actionable hint instead of a bare contradiction.
      const enclave = /claimed by both/i.test(error.message);
      const hint = enclave && !rt.unitLevel
        ? " Province-level territory would allow an enclave inside another polity: set \"unitLevel\": true in connector-config.json (applies without restarting)."
        : '';
      if (attempt === 1) throw new Error(`Could not validate DeepSeek's scenario: ${error.message}${hint}`);
      correction = `Your previous JSON failed validation: ${error.message} ` +
        (enclave
          ? 'Fix it by removing the duplicate claim: each territory key belongs to exactly one region. If you wanted a small coastal foothold inside another polity, either give it a different country of its own or drop that region entirely. Return corrected JSON only.'
          : 'Return corrected JSON only.');
    }
  }
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && origin !== 'null' && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return send(res, 403, { error: 'This local connector only accepts requests from localhost.' });
  }
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method === 'GET' && req.url === '/api/usage') {
    const liveSettings = runtimeSettings({});
    return send(res, 200, {
      ...usage,
      totalTokens: usage.promptTokens + usage.completionTokens,
      budget: liveSettings.tokenBudget,
      maxTokensPerRequest: liveSettings.maxTokens,
      reasoningEffort: liveSettings.effort,
      unitLevel: liveSettings.unitLevel,
      configPath: liveSettings.configPath,
      schemaWorstCaseTokens: OUTPUT_ESTIMATE
    });
  }
  if (req.method !== 'POST' || req.url !== '/api/scenario') return send(res, 404, { error: 'Not found.' });
  if (!API_KEY) {
    return send(res, 503, { error: 'DeepSeek is not configured. Set DEEPSEEK_API_KEY in the terminal before starting the connector.' });
  }
  const live = runtimeSettings({});
  if (live.tokenBudget > 0 && usage.promptTokens + usage.completionTokens >= live.tokenBudget) {
    return send(res, 429, {
      error: `Token budget reached for this connector session (${usage.promptTokens + usage.completionTokens} of ${live.tokenBudget}). Restart the connector to reset, or raise tokenBudget in connector-config.json.`
    });
  }

  try {
    const chunks = [];
    let bodySize = 0;
    for await (const chunk of req) {
      bodySize += chunk.length;
      if (bodySize > MAX_BODY) return send(res, 413, { error: 'Request is too large.' });
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 240) {
      return send(res, 400, { error: 'Enter a question of 1 to 240 characters.' });
    }
    if (!Array.isArray(body.countries) || body.countries.length < 20 || body.countries.length > 400) {
      return send(res, 400, { error: 'The map country list is unavailable. Reload the map and try again.' });
    }
    const countryNames = new Set(body.countries.filter((name) => typeof name === 'string' && name.length <= 80));

    // R7: the page sends the border graph it already computed from the loaded map.
    const adjacency = (Array.isArray(body.adjacency) ? body.adjacency : [])
      .filter((pair) => Array.isArray(pair) && pair.length === 2 &&
                        typeof pair[0] === 'string' && typeof pair[1] === 'string')
      .slice(0, MAX_ADJACENCY);

    const rt = runtimeSettings(body);

    let countryScenario;
    let warnings;
    let contested = {};
    let usedUnits = false;

    // Single pass at province level when the question names countries: a country-level first pass could
    // never split one country between factions (the warlord case), so scope the provinces to the
    // countries the question mentions and ask for provinces straight away.
    let unitScope = null;
    if (rt.unitLevel) {
      const mentioned = mentionedNames(body.prompt, countryNames);
      const scope = new Set(mentioned);
      for (const [a, b] of adjacency) {
        if (scope.has(a)) scope.add(b);
        if (scope.has(b)) scope.add(a);
      }
      const scopedIds = unitsOfCountries([...scope]);
      if (mentioned.length && scopedIds.length && scopedIds.length <= MAX_UNITS_IN_PROMPT) {
        unitScope = { ids: new Set(scopedIds), text: unitCatalogue(scopedIds) };
      }
    }

    {
      const base = await generate(body.prompt.trim(), countryNames, adjacency, rt, unitScope);
      countryScenario = base.scenario;
      warnings = base.warnings;
      contested = base.contested || {};
      if (unitScope) {
        usedUnits = true;
        warnings.push(`Territory is province-level in one pass: ${unitScope.ids.size} units around ${mentionedNames(body.prompt, countryNames).join(', ')}.`);
      }
    }

    // Otherwise the two-pass route: a country-level scenario first, then a scoped refinement.
    if (rt.unitLevel && !usedUnits) {
      try {
        const refined = await refineToUnits(countryScenario, body.prompt.trim(), countryNames, rt);
        countryScenario = refined.scenario;
        warnings = warnings.concat(refined.warnings);
        contested = refined.contested || contested;
        usedUnits = warnings.some((w) => w.includes('province-level'));
      } catch (error) {
        warnings.push(`Province-level refinement failed (${error.message}); kept country-level territory.`);
      }
    }
    const scenario = countryScenario;

    // A branch with no dated event still needs one timeline anchor for the page (it reads events[0]).
    if (ensureTimelineMarker(scenario)) {
      warnings.push('This branch changes no borders, so the timeline shows a single marker at the divergence year.');
    }

    const spheresIn = scenario.regions.map(([label, fill, countries]) => ({ label, fill, countries }));
    // Two spheres that hold different provinces of one country are neighbours even if no country-level
    // border pair says so, so the clash solver has to know about them.
    const adjacencyForSolver = addIntraCountryAdjacency(spheresIn, adjacency, warnings);

    const solved = resolveClashes({
      spheres: spheresIn,
      adjacency: adjacencyForSolver,
      palette: paletteData,
      minDeltaE: MIN_DELTA_E
    });
    scenario.regions = solved.spheres.map((sphere, i) => [
      sphere.label,
      sphere.fill,
      sphere.countries,
      scenario.regions[i][3],
      scenario.regions[i][4]
    ]);

    const colourReport = {
      minDeltaE: MIN_DELTA_E,
      territory: usedUnits ? 'province units' : 'countries',
      adjacencyPairsUsed: adjacencyForSolver.length,
      overrides: solved.overrides,
      contested: Object.keys(contested).length,
      violations: [
        ...solved.violations,
        ...findAdjacencyViolations({ spheres: solved.spheres, adjacency: adjacencyForSolver, minDeltaE: MIN_DELTA_E })
      ]
    };
    // Repairs are silent by design, so say what was repaired - otherwise a fixed answer looks identical
    // to a clean one and nobody learns the model is slipping.
    if (warnings.length) {
      console.log(`[${new Date().toLocaleTimeString()}] ${warnings.length} note(s): ${warnings.slice(0, 3).join(' | ')}${warnings.length > 3 ? ' | ...' : ''}`);
    }
    return send(res, 200, { scenario, colourReport, warnings, contested });
  } catch (error) {
    const message = error.name === 'AbortError' || error.name === 'TimeoutError'
      ? 'DeepSeek took too long to respond. Try again.'
      : error instanceof SyntaxError
        ? 'The connector received invalid JSON.'
        : error.message || 'Scenario generation failed.';
    return send(res, 502, { error: message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const key = API_KEY ? `...${API_KEY.slice(-4)} (length ${API_KEY.length})` : 'NOT SET';
  const live = runtimeSettings({});
  console.log(`DeepSeek scenario connector listening at http://127.0.0.1:${PORT}`);
  // Print what code this process actually loaded: a stale process is otherwise only visible through a
  // confusing error message (an old wording that no longer exists in the file on disk).
  console.log(`  contract ${CONTRACT_VERSION}  |  started ${new Date().toLocaleTimeString()}  |  server code ${new Date(statSync(fileURLToPath(import.meta.url)).mtime).toLocaleString()}`);
  console.log(`  API key: ${key}`);
  console.log(`  settings file: ${live.configPath}`);
  console.log(`  territory: ${live.unitLevel ? `province units (${unitsIndex.count} available)` : 'countries'}  (change "unitLevel" in the settings file, or send unitLevel from the page)${unitsIndex ? '' : ' - no unit data found'}`);
  console.log(`  reasoning effort: ${live.effort}   max_tokens: ${live.maxTokens}`);
  console.log(`  token budget: ${live.tokenBudget > 0 ? live.tokenBudget : 'unlimited'}  |  usage: GET http://127.0.0.1:${PORT}/api/usage`);
  console.log('  Settings are re-read on every request, so edits apply without restarting.');
});
