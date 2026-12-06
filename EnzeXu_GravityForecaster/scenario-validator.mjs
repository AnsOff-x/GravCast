// Contract validation for generated scenarios (see the skill's references/model-response-contract.md).
//
// Enforced: explicit start/end, bounded spheres/events, Civ VI palette fills, verbatim country names,
// per-sphere territorial extent, per-sphere name changes, and - since v0.7 - territory DELTAS:
// every event must move territory, and the deltas must replay consistently.
//
// Territory is modelled as a delta from the state at `start`:
//   regions[i][2]            = the countries that polity holds AT start
//   events[j][3]             = [[fromLabel, toLabel, [countries]], ...] changes at that year
//   territory at year y      = replay of every transfer with year <= y

// Bumped whenever this file's behaviour changes. The connector prints it at startup, so a stale running
// process is visible at a glance instead of being inferred from an error message.
export const CONTRACT_VERSION = 'v0.26';

export const LIMITS = {
  // Structural caps. These are the *only* real limiter on cost, and the prompt, the worst-case estimate
  // and the connector's max_tokens are all derived from them, so widening one here is enough.
  minSpheres: 1,
  maxSpheres: 8,
  maxCountriesPerSphere: 25,   // country names are long; 25 real countries is already a great power
  maxUnitsPerSphere: 60,       // province ids are short and Turkey alone has 81 provinces
  maxClaimantsPerTerritory: 3,
  minEvents: 0,
  maxEvents: 6,
  maxNameChanges: 3,           // e.g. Empire -> Republic -> Restored
  maxTransfersPerEvent: 4,
  maxCountriesPerTransfer: 10, // "Manchuria changes hands" moves a whole region at once
  maxUnitsPerTransfer: 16, // a transfer of 16 provinces is already 'a whole region changes hands'
  // Text budgets. The user asked for detailed territorial extents, so these are generous; they cost
  // little next to the structural caps.
  maxTitle: 100,
  maxDesc: 240,
  maxExtent: 240,
  maxRegionLabel: 60,
  maxEventLabel: 90,
  maxEventDescription: 260,
  maxReply: 800,
  minYear: -4000,
  maxYear: 1950
};

/**
 * Name changes are optional: a polity that is never renamed simply keeps `label`.
 * Whatever the model sends is normalised into a gap-free tiling of start..end, so a missing, partial or
 * overlapping list becomes usable instead of costing a whole retry.
 */
function normaliseNameChanges(rawChanges, start, end, label, warnings) {
  const entries = [];
  for (const entry of rawChanges) {
    if (!Array.isArray(entry) || entry.length !== 3) { warnings.push(`Sphere ${label}: ignored a malformed name change.`); continue; }
    const from = Number(entry[0]);
    const to = Number(entry[1]);
    const name = typeof entry[2] === 'string' ? entry[2].trim() : '';
    if (!Number.isFinite(from) || !Number.isFinite(to) || !name) { warnings.push(`Sphere ${label}: ignored an incomplete name change.`); continue; }
    const f = Math.min(Math.max(from, start), end);
    const t = Math.min(Math.max(to, start), end);
    if (t <= f) { warnings.push(`Sphere ${label}: ignored a name change outside ${start}..${end}.`); continue; }
    entries.push([f, t, name]);
  }
  entries.sort((a, b) => a[0] - b[0]);

  const out = [];
  let cursor = start;
  let lastName = label;
  for (const [f, t, name] of entries) {
    const from = Math.max(f, cursor);
    if (from > cursor) out.push([cursor, from, lastName]);
    if (t > from) out.push([from, t, name]);
    cursor = Math.max(cursor, t);
    lastName = name;
  }
  if (cursor < end) out.push([cursor, end, lastName]);
  if (!out.length) out.push([start, end, label]);

  const merged = [];
  for (const [f, t, name] of out) {
    const last = merged[merged.length - 1];
    if (last && last[1] === f && last[2] === name) last[1] = t;
    else merged.push([f, t, name]);
  }
  // regions[i][0] is defined as the name at `start`, so the first range always carries the label.
  if (merged[0][2] !== label) {
    warnings.push(`Sphere ${label}: its first name change said "${merged[0][2]}"; the sphere label was used for the start of the span.`);
    merged[0][2] = label;
  }
  if (merged.length > LIMITS.maxNameChanges) {
    throw new Error(`Sphere ${label} would need ${merged.length} name changes; at most ${LIMITS.maxNameChanges} are supported.`);
  }
  return merged;
}

const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** The palette fill closest to an arbitrary hex, by plain RGB distance - good enough to snap a near miss. */
function nearestColor(hex, allowed) {
  const rgb = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim());
    return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
  };
  const want = rgb(hex);
  if (!want) return null;
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of allowed) {
    const have = rgb(candidate);
    if (!have) continue;
    const distance = (want[0] - have[0]) ** 2 + (want[1] - have[1]) ** 2 + (want[2] - have[2]) ** 2;
    if (distance < bestDistance) { bestDistance = distance; best = candidate; }
  }
  return best;
}

// Adjectival forms, so "the Chinese warlord era" scopes to China rather than to nothing.
const ADJECTIVES = {
  chinese: 'China', russian: 'Russia', ottoman: 'Turkey', turkish: 'Turkey', persian: 'Iran',
  iranian: 'Iran', japanese: 'Japan', korean: 'South Korea', indian: 'India', german: 'Germany',
  french: 'France', british: 'United Kingdom', english: 'United Kingdom', spanish: 'Spain',
  portuguese: 'Portugal', dutch: 'Netherlands', mongol: 'Mongolia', mongolian: 'Mongolia',
  egyptian: 'Egypt', roman: 'Italy', italian: 'Italy', greek: 'Greece', polish: 'Poland',
  swedish: 'Sweden', mexican: 'Mexico', brazilian: 'Brazil', american: 'United States of America',
  vietnamese: 'Vietnam', thai: 'Thailand', burmese: 'Myanmar', afghan: 'Afghanistan',
  ethiopian: 'Ethiopia', arab: 'Saudi Arabia', habsburg: 'Austria', austrian: 'Austria',
  byzantine: 'Turkey', saxon: 'Germany', prussian: 'Germany', bohemian: 'Czechia'
};

/**
 * Which of the supplied names does this question mention? Used to scope province units to the countries
 * a scenario is actually about, so a unit-level answer can start from provinces instead of waiting for a
 * country-level first pass (which cannot split one country between factions).
 */
export function mentionedNames(prompt, names) {
  const text = String(prompt || '').toLowerCase();
  const list = [...names];
  const found = new Set();
  for (const name of list) {
    const needle = String(name).toLowerCase();
    if (needle.length < 4) continue;
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(text)) found.add(name);
  }
  for (const [adjective, country] of Object.entries(ADJECTIVES)) {
    if (!new RegExp(`(^|[^a-z])${adjective}([^a-z]|$)`).test(text)) continue;
    if (list.includes(country)) found.add(country);
  }
  return [...found];
}

/**
 * Parse the model's answer, tolerating the three ways it realistically goes wrong.
 * Returns { value } on success, or { error, position, excerpt } - the excerpt is what the connector
 * logs, because "unexpected token at position 1600" is useless without seeing the characters.
 */
export function parseModelJson(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'the model returned an empty answer' };
  let source = text.trim();

  const fence = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) source = fence[1].trim();

  const first = source.indexOf('{');
  const last = source.lastIndexOf('}');
  if (first > 0 || (last >= 0 && last < source.length - 1)) {
    if (first >= 0 && last > first) source = source.slice(first, last + 1);
  }

  try {
    return { value: JSON.parse(source) };
  } catch (firstError) {
    const repaired = source.replace(/,\s*([}\]])/g, '$1'); // trailing commas
    if (repaired !== source) {
      try { return { value: JSON.parse(repaired), repaired: true }; } catch { /* keep the original error */ }
    }
    const position = Number((firstError.message.match(/position (\d+)/) || [])[1] ?? 0);
    return {
      error: firstError.message,
      position,
      excerpt: source.slice(Math.max(0, position - 160), position + 160)
    };
  }
}

/**
 * Worst-case size of a *valid* answer, in tokens, derived from LIMITS.
 * The connector uses this to size `max_tokens` so a legal answer can never be truncated - an earlier
 * fixed cap of 4096 was smaller than the schema's own worst case, so answers were cut in half.
 */
export function estimateMaxOutputTokens() {
  const L = LIMITS;
  const charsPerKey = 14;      // "United Kingdom", with quotes and a comma
  const charsPerUnit = 9;      // "TR-34",
  const sphereKeys = Math.max(L.maxCountriesPerSphere * charsPerKey, L.maxUnitsPerSphere * charsPerUnit);
  const transferKeys = Math.max(L.maxCountriesPerTransfer * charsPerKey, L.maxUnitsPerTransfer * charsPerUnit);
  const regionChars = L.maxRegionLabel + 8 + sphereKeys + L.maxExtent + L.maxNameChanges * 32;
  const transferChars = 2 * L.maxRegionLabel + transferKeys;
  const eventChars = L.maxEventLabel + L.maxEventDescription + L.maxTransfersPerEvent * transferChars;
  const totalChars = L.maxTitle + L.maxDesc + L.maxReply +
    L.maxSpheres * regionChars + L.maxEvents * eventChars + 200; // + JSON punctuation
  return Math.ceil(totalChars / 3.2); // JSON is token-dense: roughly 3.2 characters per token
}

/**
 * Validate and normalise one model response.
 *
 * Territory keys may be either page country names (`France`) or province unit ids (`FR-08`); pass the
 * unit ids that were offered to the model as `unitIds` to enable the finer vocabulary.
 *
 * @returns {{scenario: object, warnings: string[]}} throws on a hard violation.
 */
/**
 * The page's timeline reads `scenario.events[0]`, so an event-less branch would break it. Give such a
 * branch one honest marker at the divergence year: it changes no territory, it just says out loud what
 * the model claimed - that the borders stay put. Returns true when a marker was added.
 */
export function ensureTimelineMarker(scenario) {
  if (!scenario || (scenario.events && scenario.events.length)) return false;
  scenario.events = [[
    String(scenario.start),
    'The divergence',
    'No territory changes after this point in the branch: the borders stay as drawn.',
    []
  ]];
  return true;
}

export function validateScenario(value, countryNames, allowedColors, unitIds = null) {
  const warnings = [];
  // Notes about things the *tool's* limits forced (text cut, year clamped, colour snapped). They are
  // collected here by the small helpers below and merged into `warnings` at the end.
  const notes = [];
  if (!isPlainObject(value)) throw new Error('The model did not return a scenario object.');

  // Key resolution: exact match first, then a forgiving match that ignores case, surrounding spaces and
  // trailing punctuation ("Macao S.A.R." -> "Macao S.A.R"). Unknown keys are dropped with a warning
  // rather than failing the whole answer - a missing corner of the map is not a reason to show an error.
  const placeByLower = new Map();
  for (const name of countryNames) placeByLower.set(name.toLowerCase(), name);
  if (unitIds) for (const id of unitIds) placeByLower.set(id.toLowerCase(), id);
  const normalizeKey = (raw) => String(raw).trim().replace(/[.\s]+$/, '');
  const resolveKey = (raw) => {
    if (countryNames.has(raw) || (unitIds && unitIds.has(raw))) return raw;
    const trimmed = normalizeKey(raw);
    if (countryNames.has(trimmed) || (unitIds && unitIds.has(trimmed))) return trimmed;
    return placeByLower.get(trimmed.toLowerCase()) || null;
  };
  const dropped = new Map(); // raw key -> how many times it appeared
  const noteDropped = (raw) => dropped.set(raw, (dropped.get(raw) || 0) + 1);

  // Over-long text is the tool's own budget, not a mistake worth failing an answer over: cut it and say
  // so. Only a missing required field still stops validation, because there is nothing to fall back on.
  const text = (v, field, max) => {
    if (typeof v !== 'string' || !v.trim()) {
      throw new Error(`Missing ${field} (expected 1-${max} characters).`);
    }
    const trimmed = v.trim();
    if (trimmed.length > max) {
      notes.push(`${field} was ${trimmed.length} characters and was cut to ${max}.`);
      return `${trimmed.slice(0, max - 1).trimEnd()}\u2026`;
    }
    return trimmed;
  };
  // A year the timeline cannot show is clamped to the horizon rather than refused - the tool's range is
  // 4000 BC to 1950 AD and there is no year zero, so those are the only sensible interpretations.
  const year = (v, field) => {
    if (!Number.isInteger(v)) throw new Error(`Invalid ${field}; use an integer year, never 0.`);
    let clamped = v;
    if (clamped === 0) clamped = 1;
    if (clamped < LIMITS.minYear) clamped = LIMITS.minYear;
    if (clamped > LIMITS.maxYear) clamped = LIMITS.maxYear;
    if (clamped !== v) notes.push(`${field} ${v} was clamped to ${clamped} (the timeline runs from 4000 BC to 1950 AD and has no year 0).`);
    return clamped;
  };

  let start = year(value.start, 'start year');
  let end = year(value.end, 'end year');
  // A span has to exist for the timeline to be draggable (the page divides by `end - start`), but the
  // model's two numbers are both repairable: swapped years are swapped back, and an empty span is widened.
  if (end < start) {
    notes.push(`The end year ${end} came before the start year ${start}; they were swapped.`);
    [start, end] = [end, start];
  }
  if (end === start) {
    const widened = Math.max(LIMITS.minYear, end - 50);
    notes.push(`The scenario had no span (start = end = ${start}); the start was moved back to ${widened} so the timeline can be dragged.`);
    start = widened;
  }
  if (end === start) {
    const widened = Math.min(LIMITS.maxYear, start + 50);
    notes.push(`The scenario had no span at the edge of the timeline; the end was moved forward to ${widened}.`);
    end = widened;
  }

  // ---------------------------------------------------------------- spheres
  if (!Array.isArray(value.regions) || value.regions.length < LIMITS.minSpheres || value.regions.length > LIMITS.maxSpheres) {
    throw new Error(`A scenario needs ${LIMITS.minSpheres} to ${LIMITS.maxSpheres} political spheres.`);
  }
  const assignedCountries = new Map(); // country(lower) -> label (last claimant wins; see `contested`)
  const contested = new Map();          // country (display form) -> [labels], for territories with 2+ claimants
  const regions = value.regions.map((region, index) => {
    if (!Array.isArray(region) || region.length < 3) {
      throw new Error(`Sphere ${index + 1} must be [label, fillHex, countries, extent] (nameChanges optional).`);
    }
    // A missing extent is a description the map does not need; a missing label or fill is not repairable.
    if (region.length < 4 || typeof region[3] !== 'string' || !region[3].trim()) {
      notes.push(`Sphere ${index + 1} has no territorial extent description; the label is used instead.`);
      region = [region[0], region[1], region[2], String(region[0] ?? '')];
    }
    const label = text(region[0], `sphere ${index + 1} label`, LIMITS.maxRegionLabel);
    let color = text(region[1], `sphere ${index + 1} color`, 9).toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(color) || !allowedColors.has(color)) {
      // Snap to the nearest Civ VI fill instead of refusing: the palette rule (R13) is about where the
      // colour comes from, and a near miss is one this validator can resolve on its own.
      const nearest = nearestColor(color, allowedColors);
      if (!nearest) throw new Error(`Sphere ${label} must use a fill from the Civ VI palette.`);
      notes.push(`Sphere ${label} asked for ${color}, which is not in the Civ VI palette; ${nearest} (the nearest) was used.`);
      color = nearest;
    }

    // Province ids get their own, higher ceiling: 25 country names is a great power, but 25 provinces is
    // only a third of Turkey - and a sphere with too many keys is trimmed, not refused.
    const keysPerSphere = unitIds ? LIMITS.maxUnitsPerSphere : LIMITS.maxCountriesPerSphere;
    const keyWord = unitIds ? 'provinces' : 'countries';
    if (!Array.isArray(region[2]) || region[2].length < 1) {
      throw new Error(`Sphere ${label} needs at least one ${keyWord.replace(/ies$/, 'y')}.`);
    }
    if (region[2].length > keysPerSphere) {
      notes.push(`Sphere ${label} listed ${region[2].length} ${keyWord}; only the first ${keysPerSphere} were kept.`);
      region = [region[0], region[1], region[2].slice(0, keysPerSphere), region[3], region[4]];
    }
    const rawKeys = [...new Set(region[2].map((name) => text(name, 'territory key', 80)))];
    const countries = [];
    for (const raw of rawKeys) {
      const resolved = resolveKey(raw);
      if (resolved) {
        if (resolved !== raw) warnings.push(`Sphere ${label}: "${raw}" was matched to "${resolved}".`);
        if (!countries.includes(resolved)) countries.push(resolved);
      } else {
        noteDropped(raw);
        warnings.push(`Sphere ${label}: "${raw}" is not a territory the map can display and was dropped.`);
      }
    }
    if (!countries.length) {
      throw new Error(`Sphere ${label} names no territory the map can display (dropped: ${rawKeys.join(', ')}).`);
    }
    for (const country of countries) {
      const key = country.toLowerCase();
      const claimants = contested.get(country) || [];
      if (claimants.length >= LIMITS.maxClaimantsPerTerritory) {
        throw new Error(
          `Territory ${country} is claimed by ${claimants.length + 1} spheres at the start year ` +
          `(${[...claimants, label].join(', ')}); at most ${LIMITS.maxClaimantsPerTerritory} are supported.`
        );
      }
      claimants.push(label);
      contested.set(country, claimants);
      // Last claimant wins for the plain single-owner view (and matches the page's own resolution), while
      // the full claimant list travels separately so the map can hatch it.
      assignedCountries.set(key, label);
      if (claimants.length > 1) {
        warnings.push(`${country} is claimed by ${claimants.join(' and ')} at the start year, so it is a contested territory.`);
      }
    }

    const extent = text(region[3], `sphere ${label} extent`, LIMITS.maxExtent);
    if (!countries.some((country) => extent.toLowerCase().includes(country.toLowerCase()))) {
      warnings.push(`Sphere ${label}: the extent names none of its own countries, so it cannot be checked against the map.`);
    }

    // Name changes are optional - see normaliseNameChanges(). Missing means "never renamed".
    const nameChanges = normaliseNameChanges(
      Array.isArray(region[4]) ? region[4] : [],
      start, end, label, warnings
    );
    if (!Array.isArray(region[4])) warnings.push(`Sphere ${label}: no name changes supplied; assumed the name holds for the whole span.`);

    return [label, color, countries, extent, nameChanges];
  });

  const labelSet = new Set(regions.map((r) => r[0]));
  // Case/space-insensitive lookup, so a transfer naming "ottoman federation" still finds its polity.
  const labelByLower = new Map(regions.map((r) => [String(r[0]).toLowerCase(), r[0]]));

  // ---------------------------------------------------------------- events (territory deltas)
  // A branch may legitimately have no dated event: "what if the warlord era never ended?" describes a
  // condition that persists, so it is one map with no border changes. Zero events are allowed here; the
  // server adds a marker event so the page's timeline (which reads events[0]) still has something to show.
  if (value.events !== undefined && !Array.isArray(value.events)) {
    throw new Error('events must be an array of [year, label, description, territoryChanges].');
  }
  // Over the cap is trimmed, not rejected: an answer with one extra milestone is still usable, and the
  // replay absorbs a dropped early transfer (a later `from` then just disagrees with the derived owner,
  // which is already repaired). The warning names what was kept so nothing disappears silently.
  const rawEvents = value.events || [];
  if (rawEvents.length > LIMITS.maxEvents) {
    warnings.push(
      `The answer listed ${rawEvents.length} dated events; only the first ${LIMITS.maxEvents} were kept ` +
      `(the branch still replays correctly because a missing earlier transfer is repaired).`
    );
  }
  const events = rawEvents.slice(0, LIMITS.maxEvents).map((event, index) => {
    if (!Array.isArray(event) || event.length < 3) {
      throw new Error(`Event ${index + 1} must be [year, label, description, territoryChanges].`);
    }
    let eventYear = year(Number(event[0]), `event ${index + 1} year`);
    // An event outside the branch's span is pulled inside it: the alternative is losing a border change
    // the model did describe, and the span itself was already widened above where that was needed.
    if (eventYear < start || eventYear > end) {
      const clampedYear = Math.min(Math.max(eventYear, start), end);
      notes.push(`Event ${index + 1} was dated ${eventYear}, outside ${start}..${end}; it was moved to ${clampedYear}.`);
      eventYear = clampedYear;
    }
    const eventLabel = text(event[1], `event ${index + 1} label`, LIMITS.maxEventLabel);
    const description = text(event[2], `event ${index + 1} description`, LIMITS.maxEventDescription);

    // A milestone with no territory change is a timeline tick that draws nothing. Drop it (keeping its
    // text in the warnings, which the UI shows) instead of failing an otherwise good answer.
    const rawTransfers = Array.isArray(event[3]) ? event[3] : [];
    if (!rawTransfers.length) {
      warnings.push(`Event ${eventYear} ("${eventLabel}") changed no territory and was left off the timeline: ${description}`);
      return null;
    }
    if (rawTransfers.length > LIMITS.maxTransfersPerEvent) {
      warnings.push(`Event ${eventYear} listed ${rawTransfers.length} transfers; only the first ${LIMITS.maxTransfersPerEvent} were kept.`);
    }
    const transfers = rawTransfers.slice(0, LIMITS.maxTransfersPerEvent).map((transfer, t) => {
      const where = `Event ${index + 1} transfer ${t + 1}`;
      // Accept the shapes a model actually emits instead of failing the answer on one of them:
      //   [from, to, [keys]]      the contract
      //   {from, to, territories} the same thing as an object
      //   [label, [keys]]         a two-element slip - the replay infers whether it means a gain or a release
      let shape = Array.isArray(transfer) ? transfer : null;
      if (!shape && transfer && typeof transfer === 'object') {
        const from = transfer.fromLabel ?? transfer.from ?? transfer.loser ?? transfer.losingPolity ?? '';
        const to = transfer.toLabel ?? transfer.to ?? transfer.gainer ?? transfer.gainingPolity ?? '';
        const keys = transfer.countries ?? transfer.territories ?? transfer.keys ?? transfer.territory ?? transfer.regions;
        if (typeof from === 'string' || typeof to === 'string') {
          warnings.push(`${where} was an object instead of an array; it was read as [fromLabel, toLabel, territories].`);
          shape = [from, to, keys];
        }
      }
      let from = '';           // the losing side: '' = nobody named it
      let to = '';             // the gaining side
      let inferFrom = false;   // true when the model named only one side; the replay resolves the other
      let keys = null;
      if (shape && shape.length >= 3) {
        from = typeof shape[0] === 'string' ? shape[0].trim() : '';
        to = typeof shape[1] === 'string' ? shape[1].trim() : '';
        keys = shape[2];
      } else if (shape && shape.length === 2 && Array.isArray(shape[1])) {
        // [label, keys]: keep the label and let the replay decide whether it gains or releases them.
        const label = typeof shape[0] === 'string' ? shape[0].trim() : '';
        if (!label) {
          warnings.push(`${where} named no polity and was dropped: ${JSON.stringify(transfer)}`);
          return null;
        }
        warnings.push(`${where} was missing one side; "${label}" was taken as the polity that changes, and the replay worked out the other side from who holds the territory.`);
        to = label;
        inferFrom = true;
        keys = shape[1];
      } else {
        warnings.push(`${where} was not a usable transfer and was dropped: ${JSON.stringify(transfer)}`);
        return null;
      }

      // Resolve both polity labels: exact first, then case/space-insensitive. A non-empty label that still
      // matches nothing makes the transfer unusable - dropped with a warning, because a typo'd polity name
      // is the same class of slip as everything else this validator repairs rather than rejects.
      const matchLabel = (value) => {
        if (!value) return '';
        if (labelSet.has(value)) return value;
        const near = labelByLower.get(value.toLowerCase());
        if (near) {
          warnings.push(`${where}: the polity "${value}" was matched to "${near}".`);
          return near;
        }
        return null;
      };
      const resolvedTo = matchLabel(to);
      if (resolvedTo === null) {
        warnings.push(`${where} gains territory for a polity this scenario does not have ("${to}") and was dropped.`);
        return null;
      }
      to = resolvedTo;
      if (!inferFrom) {
        const resolvedFrom = matchLabel(from);
        if (resolvedFrom === null) {
          warnings.push(`${where} loses territory for a polity this scenario does not have ("${from}") and was dropped.`);
          return null;
        }
        from = resolvedFrom;
      }
      if (!from && !to && !inferFrom) {
        warnings.push(`${where} names neither a losing nor a gaining polity and was dropped.`);
        return null;
      }
      if (typeof keys === 'string') keys = [keys];
      if (!Array.isArray(keys) || keys.length < 1) {
        warnings.push(`${where} names no territory and was dropped: ${JSON.stringify(transfer)}`);
        return null;
      }
      const keysPerTransfer = unitIds ? LIMITS.maxUnitsPerTransfer : LIMITS.maxCountriesPerTransfer;
      if (keys.length > keysPerTransfer) {
        warnings.push(`${where} listed ${keys.length} territories; only the first ${keysPerTransfer} were kept.`);
        keys = keys.slice(0, keysPerTransfer);
      }
      const rawKeys = [...new Set(keys.map((name) => text(name, 'transferred territory', 80)))];
      const countries = [];
      for (const raw of rawKeys) {
        const resolved = resolveKey(raw);
        if (!resolved) {
          noteDropped(raw);
          warnings.push(`Event ${index + 1}: "${raw}" is not a territory the map can display and was dropped from this transfer.`);
          continue;
        }
        if (resolved !== raw) warnings.push(`Event ${index + 1}: "${raw}" was matched to "${resolved}".`);
        if (!countries.includes(resolved)) countries.push(resolved);
        if (!description.toLowerCase().includes(resolved.toLowerCase())) {
          warnings.push(`Event ${eventYear}: description does not mention the transferred territory ${resolved}.`);
        }
      }
      if (!countries.length) return null; // the whole transfer was undisplayable
      return [from, to, countries, inferFrom];
    }).filter(Boolean);

    return [String(eventYear), eventLabel, description, transfers];
  }).filter(Boolean);

  if (events.length < LIMITS.minEvents) {
    throw new Error(`Only ${events.length} event(s) mention territory the map can display; at least ${LIMITS.minEvents} are required.`);
  }

  // A few unknown names are a repaired corner of the map; mostly-unknown names mean the answer is
  // off-vocabulary and rendering it half-empty would be worse than asking again.
  const droppedCount = [...dropped.values()].reduce((total, n) => total + n, 0);
  if (dropped.size && droppedCount > 6 && droppedCount > (assignedCountries.size + droppedCount) * 0.3) {
    throw new Error(
      `The answer used ${dropped.size} territory name(s) this map cannot display ` +
      `(${[...dropped.keys()].slice(0, 5).join(', ')}), so it was rejected instead of drawn half-empty.`
    );
  }
  for (const [raw, count] of dropped) {
    if (count > 1) warnings.push(`"${raw}" appeared ${count} times and was dropped every time.`);
  }

  // Chronological order is information the validator already has, so events listed out of order are
  // sorted rather than refused, and two events sharing a year keep the first (the timeline wants one tick
  // per year). Both are repairs, not failures.
  if (events.some((event, i) => i && Number(event[0]) < Number(events[i - 1][0]))) {
    notes.push('The dated events were listed out of order; they were sorted by year.');
    events.sort((a, b) => Number(a[0]) - Number(b[0]));
  }
  for (let i = events.length - 1; i > 0; i -= 1) {
    if (Number(events[i][0]) === Number(events[i - 1][0])) {
      notes.push(`Two events were dated ${events[i][0]}; "${events[i - 1][1]}" was kept and "${events[i][1]}" was dropped.`);
      events.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- replay the deltas
  // `from` is advisory: the replay already knows who holds a territory, so a wrong or redundant "from"
  // is repaired and warned about instead of failing the whole answer. This matters because the model
  // has to simulate the timeline in its head, which it does imperfectly - a bookkeeping slip should not
  // cost two API calls and an error message.
  const owner = new Map(assignedCountries); // territory(lower) -> label
  const keptEvents = [];
  for (const [yearText, eventLabel, description, transfers] of events) {
    const eventYear = Number(yearText);
    const movedThisYear = new Set();
    const keptTransfers = [];
    for (const [fromLabel, toLabel, countries, inferFrom] of transfers) {
      const keptKeys = [];
      let resolvedFrom = fromLabel;
      let resolvedTo = toLabel;
      for (const country of countries) {
        const key = country.toLowerCase();
        const current = owner.get(key) || '';
        if (movedThisYear.has(key)) {
          warnings.push(`Event ${eventYear}: ${country} was moved twice in one year; the second mention was ignored.`);
          continue;
        }
        let from = fromLabel;
        let to = toLabel;
        if (inferFrom) {
          // The model wrote only one side. If that polity already holds the territory the slip meant
          // "releases it", otherwise it meant "gains it" - the territories themselves are unambiguous.
          if (current === to) { from = to; to = ''; }
          else { from = current; }
          resolvedFrom = from;
          resolvedTo = to;
        }
        if (current === to) {
          warnings.push(`Event ${eventYear}: ${country} is already held by ${to || 'nobody'}; that transfer changed nothing and was dropped.`);
          continue;
        }
        if (from && current !== from) {
          warnings.push(`Event ${eventYear}: ${country} was held by ${current || 'nobody'}, not "${from}"; the actual owner was used (the "from" label is advisory).`);
        }
        movedThisYear.add(key);
        if (to) owner.set(key, to);
        else owner.delete(key);
        keptKeys.push(country);
      }
      if (keptKeys.length) keptTransfers.push([resolvedFrom, resolvedTo, keptKeys]);
    }
    if (!keptTransfers.length) {
      warnings.push(`Event ${eventYear} ("${eventLabel}") no longer moves any territory and was dropped.`);
      continue;
    }
    keptEvents.push([yearText, eventLabel, description, keptTransfers]);
  }
  if (keptEvents.length < LIMITS.minEvents) {
    throw new Error(
      `After resolving contradictory transfers only ${keptEvents.length} event(s) remain, but at least ` +
      `${LIMITS.minEvents} are required - the events must describe distinct territory changes.`
    );
  }

  const reply = text(value.reply, 'chat reply', LIMITS.maxReply);
  if (!/invent|fictional|not history|alternate/i.test(reply)) {
    warnings.push('The chat reply does not say that the branch is invented.');
  }

  return {
    scenario: {
      title: text(value.title, 'title', LIMITS.maxTitle),
      desc: text(value.desc, 'description', LIMITS.maxDesc),
      start,
      end,
      regions,
      events: keptEvents,
      reply
    },
    // Territories claimed by more than one sphere at `start`. The page draws these hatched in the
    // claimants' colours; until it does, `assignedCountries` (last claimant wins) gives one colour.
    contested: Object.fromEntries([...contested].filter(([, labels]) => labels.length > 1)),
    warnings: [...warnings, ...notes]
  };
}

/**
 * Territory at a given year: countries of each sphere, as Map(country -> sphere index).
 * This is the reference algorithm the page needs in order to draw moving borders.
 */
export function territoryAt(regions, events, year) {
  const owner = new Map();
  regions.forEach((region, index) => {
    for (const country of region[2]) owner.set(country.toLowerCase(), index);
  });
  const indexByLabel = new Map(regions.map((region, index) => [region[0], index]));
  for (const [yearText, , , transfers] of events) {
    if (Number(yearText) > year) break; // events are sorted
    for (const [from, to, countries] of transfers) {
      for (const country of countries) {
        const key = country.toLowerCase();
        if (to) owner.set(key, indexByLabel.get(to));
        else owner.delete(key);
      }
    }
  }
  return owner;
}

/** Label of a sphere at a given year, following its name changes. */
export function labelAt(region, year) {
  for (const [from, to, name] of region[4]) {
    if (year >= from && year <= to) return name;
  }
  return region[0];
}
