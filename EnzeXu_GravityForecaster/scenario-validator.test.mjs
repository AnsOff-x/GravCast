// Self-test for the scenario contract validator + territory delta replay.
// Run: <node> scenario-validator.test.mjs   (expects assets/civ6-palettes.json next to this file)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateScenario, territoryAt, labelAt, estimateMaxOutputTokens, parseModelJson, mentionedNames, ensureTimelineMarker, LIMITS } from './scenario-validator.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const palette = JSON.parse(readFileSync(path.join(here, 'assets', 'civ6-palettes.json'), 'utf8').replace(/^\uFEFF/, ''));
const allowedColors = new Set(palette.uniquePrimaryHexes.map((h) => h.toUpperCase()));
const countryNames = new Set(['Turkey', 'Bulgaria', 'Greece', 'Hungary', 'Austria', 'Czechia', 'Serbia', 'Italy', 'France']);

const failures = [];
const check = (name, condition, detail = '') => {
  if (condition) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ' - ' + detail : ''}`); failures.push(name); }
};
const rejects = (name, mutate, expectFragment) => {
  const bad = JSON.parse(JSON.stringify(valid));
  mutate(bad);
  try {
    validateScenario(bad, countryNames, allowedColors);
    check(name, false, 'was accepted but should have been rejected');
  } catch (error) {
    check(name, !expectFragment || error.message.includes(expectFragment), `message was: ${error.message}`);
  }
};

// ---------------------------------------------------------------- a valid scenario
const valid = {
  title: 'What if the Ottomans held Hungary?',
  desc: 'A branch that keeps Ottoman Hungary intact into the nineteenth century.',
  start: 1683,
  end: 1950,
  regions: [
    ['Ottoman Federation', '#156C30',
      ['Turkey', 'Bulgaria', 'Greece', 'Hungary'],
      'Anchored on Turkey and Bulgaria, from the Danube bend south to the Aegean and the Taurus.',
      [[1683, 1800, 'Ottoman Federation'], [1800, 1950, 'Danubian Union']]],
    ['Habsburg Monarchy', '#AEAEAE',
      ['Austria', 'Czechia'],
      'Along the Danube from Austria through Bohemia, facing the Ottoman frontier on the Drava.',
      [[1683, 1950, 'Habsburg Monarchy']]]
  ],
  events: [
    [1699, 'Hungary changes hands',
      'The Ottoman Federation cedes Hungary to the Habsburg Monarchy, fixing the frontier on the Drava.',
      [['Ottoman Federation', 'Habsburg Monarchy', ['Hungary']]]],
    [1821, 'Greece leaves',
      'Greece leaves the Ottoman Federation and becomes unclaimed along the Aegean coast.',
      [['Ottoman Federation', '', ['Greece']]]]
  ],
  reply: 'This is an invented branch, not history: Ottoman Hungary survives the siege of Vienna.'
};

console.log('Scenario contract validator - self test\n');
// Mutate a copy of the valid scenario and validate it: used by both the repair and rejection checks.
// Declared here, above its first use, so the tests never hit a temporal-dead-zone error again.
const repair = (mutate) => {
  const s = JSON.parse(JSON.stringify(valid));
  mutate(s);
  return validateScenario(s, countryNames, allowedColors);
};
console.log('acceptance:');
let result = null;
try {
  result = validateScenario(valid, countryNames, allowedColors);
  check('valid scenario is accepted', true);
} catch (error) {
  check('valid scenario is accepted', false, error.message);
}
if (result) {
  check('normalised to 5 region elements and 4 event elements',
    result.scenario.regions.every((r) => r.length === 5) && result.scenario.events.every((e) => e.length === 4));
  check('no spurious warnings', result.warnings.length === 0, JSON.stringify(result.warnings));
}

// ---------------------------------------------------------------- rejections
console.log('\nrejections:');
{
  // Three events, one of them narrative-only: the milestone is dropped and the answer survives.
  const r = repair((s) => {
    s.events.push([1850, 'Bulgaria changes hands', 'Bulgaria passes to the Habsburgs.',
      [['Ottoman Federation', 'Habsburg Monarchy', ['Bulgaria']]]]);
    s.events[0] = [1699, 'Battle', 'A battle with no border change.'];
  });
  check('a narrative-only event is dropped, and the rest of the scenario survives',
    r.warnings.some((w) => w.includes('changed no territory')) && r.scenario.events.length === 2,
    JSON.stringify([r.warnings.slice(0, 1), r.scenario.events.length]));
}
{
  // Two events, one narrative-only: one real change survives, which is enough for a simple branch.
  const r = repair((s) => { s.events[0] = [1699, 'Battle', 'A battle with no border change.']; });
  check('a single surviving change is enough for a simple scenario',
    r.scenario.events.length === 1, String(r.scenario.events.length));
}
{
  // Every event narrative-only: the branch becomes static, which is allowed (the server adds a marker).
  const bad = JSON.parse(JSON.stringify(valid));
  bad.events[0] = [1699, 'Battle', 'A battle with no border change.'];
  bad.events[1] = [1821, 'Revolt', 'A revolt with no border change.'];
  const r = validateScenario(bad, countryNames, allowedColors);
  check('a scenario whose events all evaporate becomes a static branch',
    r.scenario.events.length === 0 && r.warnings.filter((w) => w.includes('changed no territory')).length === 2,
    JSON.stringify([r.scenario.events.length, r.warnings.length]));
}
{
  const r = repair((s) => {
    s.events.push([1850, 'Bulgaria changes hands', 'Bulgaria passes to the Habsburgs.',
      [['Ottoman Federation', 'Habsburg Monarchy', ['Bulgaria']]]]);
    s.events[0][3] = [];
  });
  check('an event with empty transfers is dropped too',
    r.warnings.some((w) => w.includes('changed no territory')), JSON.stringify(r.warnings.slice(0, 1)));
}
{
  const r = repair((s) => { s.events[0][3] = [['Habsburg Monarchy', '', ['Hungary']]]; });
  check('a wrong "from" label is repaired (the replay knows the real owner)',
    r.warnings.some((w) => w.includes('advisory')), JSON.stringify(r.warnings.slice(0, 2)));
  check('...and the transfer still takes effect', territoryAt(r.scenario.regions, r.scenario.events, 1700).get('hungary') === undefined);
}
{
  const r = repair((s) => {
    s.events[0][3] = [
      ['Ottoman Federation', 'Habsburg Monarchy', ['Hungary']],
      ['Habsburg Monarchy', 'Ottoman Federation', ['Hungary']]
    ];
  });
  check('a duplicate transfer in one year is ignored with a warning',
    r.warnings.some((w) => w.includes('twice in one year')), JSON.stringify(r.warnings.slice(0, 2)));
  check('...and the first transfer wins', territoryAt(r.scenario.regions, r.scenario.events, 1700).get('hungary') === 1);
}
{
  // Every event turns into a no-op (each "moves" a territory to whoever already holds it): the transfers
  // evaporate and the branch is static. That is allowed now - it just says the borders never move.
  const bad = JSON.parse(JSON.stringify(valid));
  bad.events[0][3] = [['Ottoman Federation', 'Ottoman Federation', ['Hungary']]];
  bad.events[1][3] = [['Ottoman Federation', 'Ottoman Federation', ['Greece']]];
  const r = validateScenario(bad, countryNames, allowedColors);
  check('a scenario whose transfers all evaporate becomes a static branch',
    r.scenario.events.length === 0 && r.warnings.some((w) => w.includes('changed nothing')),
    JSON.stringify([r.scenario.events.length, r.warnings.slice(0, 2)]));
}
{
  // A polity name that matches nothing is dropped with a warning; the branch survives (possibly static).
  const r = repair((s) => { s.events[0][3] = [['Ottoman Empire', 'Habsburg Monarchy', ['Hungary']]]; });
  check('an unknown polity label drops the transfer instead of failing the answer',
    r.warnings.some((w) => w.includes('does not have')) && r.scenario.events.length === 1,
    JSON.stringify([r.warnings.slice(0, 1), r.scenario.events.length]));
}
{
  // Wrong case is matched, not dropped.
  const r = repair((s) => { s.events[0][3] = [['ottoman federation', 'habsburg monarchy', ['Hungary']]]; });
  check('a wrong-case polity label is matched to the real one',
    r.scenario.events[0]?.[3]?.[0]?.[1] === 'Habsburg Monarchy' && r.warnings.some((w) => w.includes('was matched to')),
    JSON.stringify(r.scenario.events[0]?.[3] ?? r.warnings.slice(0, 2)));
}
{
  const r = repair((s) => { s.regions[1][2] = ['Austria', 'Hungary']; });
  check('a territory claimed by two spheres is accepted as contested',
    r.contested && r.contested.Hungary && r.contested.Hungary.length === 2, JSON.stringify(r.contested));
  check('...and reported as a warning',
    r.warnings.some((w) => w.includes('contested')), JSON.stringify(r.warnings.slice(0, 2)));
  check('...and the last claimant holds it in the single-owner view',
    territoryAt(r.scenario.regions, r.scenario.events, 1683).get('hungary') === 1, 'expected sphere 1');
}
{
  const bad = JSON.parse(JSON.stringify(valid));
  bad.regions[1][2] = ['Austria', 'Czechia', 'Hungary']; // now Hungary has 2 claimants
  bad.regions.push(['Third Claimant', '#004FCE', ['Hungary'], 'Also claims Hungary (see the map).', [[1683, 1950, 'Third Claimant']]]);
  bad.regions.push(['Fourth Claimant', '#F7D801', ['Hungary'], 'Also claims Hungary (see the map).', [[1683, 1950, 'Fourth Claimant']]]);
  try {
    validateScenario(bad, countryNames, allowedColors);
    check('more than three claimants on one territory is rejected', false, 'was accepted');
  } catch (error) {
    check('more than three claimants on one territory is rejected', error.message.includes('at most 3'), error.message);
  }
}
{
  // An unknown name next to valid ones is a repairable corner, not a failure.
  const r = repair((s) => { s.regions[0][2] = ['Turkey', 'Bulgaria', 'Greece', 'Hungary', 'Silesia']; });
  check('an unknown territory is dropped with a warning', r.warnings.some((w) => w.includes('Silesia')), JSON.stringify(r.warnings.slice(0, 2)));
  check('...and the sphere keeps its displayable territories',
    r.scenario.regions[0][2].join(',') === 'Turkey,Bulgaria,Greece,Hungary', r.scenario.regions[0][2].join(','));
}
{
  const bad = JSON.parse(JSON.stringify(valid));
  bad.regions[0][2] = ['Silesia', 'Atlantis'];
  try {
    validateScenario(bad, countryNames, allowedColors);
    check('a sphere with nothing displayable is rejected', false, 'was accepted');
  } catch (error) {
    check('a sphere with nothing displayable is rejected', error.message.includes('can display'), error.message);
  }
}
{
  const r = repair((s) => { s.regions[1][2] = ['Austria.', 'Czechia']; });
  check('a near-miss name with trailing punctuation is matched, not dropped',
    r.scenario.regions[1][2].join(',') === 'Austria,Czechia', r.scenario.regions[1][2].join(','));
}
{
  const r = repair((s) => { s.regions[0][1] = '#123456'; });
  check('an off-palette fill is snapped to the nearest Civ VI colour',
    r.warnings.some((w) => w.includes('not in the Civ VI palette')) && /^#[0-9A-F]{6}$/.test(r.scenario.regions[0][1]),
    JSON.stringify([r.warnings.at(-1), r.scenario.regions[0][1]]));
}
{
  const r = repair((s) => { s.start = 0; });
  check('year 0 is clamped to 1 (the timeline has no year zero)',
    r.scenario.start === 1 && r.warnings.some((w) => w.includes('no year 0')),
    JSON.stringify([r.scenario.start, r.warnings.at(-1)]));
}
{
  const r = repair((s) => { s.regions[0][3] = 'x'.repeat(LIMITS.maxExtent + 60); });
  check('an over-long extent is cut, not rejected',
    r.scenario.regions[0][3].length <= LIMITS.maxExtent && r.warnings.some((w) => w.includes('was cut to')),
    JSON.stringify([r.scenario.regions[0][3].length, r.warnings.at(-1)]));
}
{
  // An event dated outside the branch's span is pulled inside it (and the list is re-sorted if needed).
  const r = repair((s) => { s.events[1][0] = 1600; });
  const years = r.scenario.events.map((e) => Number(e[0]));
  check('an event dated outside the span is pulled inside it',
    r.warnings.some((w) => w.includes('outside')) &&
      years.every((y) => y >= r.scenario.start && y <= r.scenario.end) &&
      years.every((y, i) => i === 0 || y > years[i - 1]),
    JSON.stringify([r.scenario.start, r.scenario.end, years]));
}
{
  // Swapped or empty spans are repaired instead of refused: the timeline must stay draggable.
  const a = repair((s) => { s.start = 1900; s.end = 1900; });
  check('an empty span is widened so the timeline can be dragged',
    a.scenario.end > a.scenario.start && a.warnings.some((w) => w.includes('no span')),
    JSON.stringify([a.scenario.start, a.scenario.end]));
  const b = repair((s) => { s.start = 1900; s.end = 1800; });
  check('swapped years are swapped back',
    b.scenario.start < b.scenario.end && b.warnings.some((w) => w.includes('swapped')),
    JSON.stringify([b.scenario.start, b.scenario.end]));
}
{
  const r = repair((s) => { s.regions[0][2] = Array.from({ length: LIMITS.maxCountriesPerSphere + 5 }, () => 'Turkey'); });
  check('an over-long territory list is trimmed, not rejected',
    r.scenario.regions[0][2].length <= LIMITS.maxCountriesPerSphere && r.warnings.some((w) => w.includes('were kept')),
    JSON.stringify([r.scenario.regions[0][2].length, r.warnings.at(-1)]));
}
{
  // Unit mode gets its own, higher ceiling: 25 provinces is only a third of Turkey.
  const ids = Array.from({ length: LIMITS.maxUnitsPerSphere + 4 }, (_, i) => `TR-${String(i + 1).padStart(2, '0')}`);
  const s = {
    title: 'Unit cap', desc: 'Many province ids in one sphere.', start: 1900, end: 1950,
    regions: [
      ['Rumelia', '#156C30', ids.slice(0, LIMITS.maxUnitsPerSphere - 2), 'Around Istanbul (TR-01) and Ankara (TR-02).'],
      ['Anatolia', '#AEAEAE', [ids[LIMITS.maxUnitsPerSphere - 1], ids[LIMITS.maxUnitsPerSphere]], 'Eastern Anatolia (TR-03).']
    ],
    events: [[1901, 'A transfer', 'TR-01 changes hands.', [['Rumelia', 'Anatolia', [ids[0]]]]]],
    reply: 'An invented branch.'
  };
  try {
    const r = validateScenario(s, countryNames, allowedColors, new Set(ids));
    check('unit mode allows many more keys per sphere than country mode',
      r.scenario.regions[0][2].length === LIMITS.maxUnitsPerSphere - 2 && LIMITS.maxUnitsPerSphere > LIMITS.maxCountriesPerSphere,
      JSON.stringify([r.scenario.regions[0][2].length, LIMITS.maxUnitsPerSphere]));
  } catch (error) {
    check('unit mode allows many more keys per sphere than country mode', false, error.message);
  }
}

// ---------------------------------------------------------------- tolerant normalisation
// These used to be hard failures, which cost a whole retry every time the model left the field out.
console.log('\nnormalisation (accepted and repaired instead of rejected):');
const normalise = (mutate) => {
  const s = JSON.parse(JSON.stringify(valid));
  mutate(s);
  return validateScenario(s, countryNames, allowedColors);
};
const tilingOf = (res, ix = 0) => {
  const changes = res.scenario.regions[ix][4];
  return {
    changes,
    okStart: changes[0][0] === res.scenario.start,
    okEnd: changes[changes.length - 1][1] === res.scenario.end,
    contiguous: changes.every((c, i) => i === 0 || c[0] === changes[i - 1][1]),
    labelAtStart: changes[0][2] === res.scenario.regions[ix][0]
  };
};
{
  const t = tilingOf(normalise((s) => { s.regions[0][4] = [[1683, 1800, 'Ottoman Federation'], [1850, 1950, 'Danubian Union']]; }));
  check('a gap is filled instead of rejected', t.okStart && t.okEnd && t.contiguous, JSON.stringify(t.changes));
}
{
  const t = tilingOf(normalise((s) => { s.regions[0][4] = [[1683, 1800, 'Ottoman Federation'], [1800, 1900, 'Danubian Union']]; }));
  check('a short tail is extended to end', t.okEnd && t.contiguous, JSON.stringify(t.changes));
}
{
  const r = normalise((s) => { s.regions[0][4] = [[1683, 1800, 'Ottoman Realm'], [1800, 1950, 'Danubian Union']]; });
  const t = tilingOf(r);
  check('a first name unlike the label is replaced by the label', t.labelAtStart, JSON.stringify(t.changes));
  check('...and reported as a warning', r.warnings.some((w) => w.includes('first name change')), JSON.stringify(r.warnings));
}
{
  const r = normalise((s) => { delete s.regions[0][4]; });
  const t = tilingOf(r);
  check('missing nameChanges is accepted and defaults to one span with the label',
    t.okStart && t.okEnd && t.changes.length === 1 && t.changes[0][2] === 'Ottoman Federation', JSON.stringify(t.changes));
}
{
  const t = tilingOf(normalise((s) => { s.regions[0][4] = []; }));
  check('an empty nameChanges list is accepted', t.okStart && t.okEnd && t.changes.length === 1, JSON.stringify(t.changes));
}
{
  const r = normalise((s) => { s.regions[0][3] = 'From the Danube bend south to the Aegean.'; });
  check('an extent naming no country is accepted with a warning',
    r.warnings.some((w) => w.includes('names none of its own countries')), JSON.stringify(r.warnings));
}
// ---------------------------------------------------------------- province units
console.log('\nprovince units (unit ids as territory keys):');
const UNIT_IDS = new Set(['AT-7', 'HU-BU', 'TR-34', 'BG-22']);
const unitScenario = {
  title: 'Province level',
  desc: 'The same scenario expressed with province units.',
  start: 1683, end: 1950,
  regions: [
    ['Rumelia', '#AEAEAE', ['TR-34', 'BG-22', 'HU-BU'],
      'Around Istanbul (TR-34) and Burgas (BG-22), reaching Buda (HU-BU).', [[1683, 1950, 'Rumelia']]],
    ['Danubian Union', '#156C30', ['AT-7'],
      'Anchored on Austria (AT-7) along the Danube.', [[1683, 1950, 'Danubian Union']]]
  ],
  events: [
    [1699, 'Buda changes hands', 'Buda (HU-BU) passes from Rumelia to the Danubian Union.',
      [['Rumelia', 'Danubian Union', ['HU-BU']]]],
    [1821, 'Burgas changes hands', 'Burgas (BG-22) follows Buda into the Danubian Union.',
      [['Rumelia', 'Danubian Union', ['BG-22']]]]
  ],
  reply: 'An invented province-level branch.'
};
try {
  const r = validateScenario(unitScenario, countryNames, allowedColors, UNIT_IDS);
  check('a unit-keyed scenario validates', true);
  const at1700 = territoryAt(r.scenario.regions, r.scenario.events, 1700);
  check('unit replay moves HU-BU to sphere 1', at1700.get('hu-bu') === 1, String(at1700.get('hu-bu')));
  check('unit replay keeps TR-34 in sphere 0', at1700.get('tr-34') === 0, String(at1700.get('tr-34')));
  const at1900 = territoryAt(r.scenario.regions, r.scenario.events, 1900);
  check('unit replay moves BG-22 to sphere 1', at1900.get('bg-22') === 1, String(at1900.get('bg-22')));
  check('an extent naming its unit ids is not even warned about',
    !r.warnings.some((w) => w.includes('names none of its own')), JSON.stringify(r.warnings));
} catch (error) {
  check('a unit-keyed scenario validates', false, error.message);
}
try {
  validateScenario(unitScenario, countryNames, allowedColors, new Set(['AT-7']));
  check('a unit id outside the offered catalogue is rejected', false, 'was accepted');
} catch (error) {
  check('a unit id outside the offered catalogue is rejected', error.message.includes('can display'), error.message);
}
try {
  validateScenario(unitScenario, countryNames, allowedColors);
  check('unit ids are rejected when no catalogue was offered', false, 'was accepted');
} catch (error) {
  check('unit ids are rejected when no catalogue was offered', error.message.includes('can display'), error.message);
}

// ---------------------------------------------------------------- tolerant JSON parsing
console.log('\ntolerant JSON parsing (parseModelJson):');
const raw = JSON.stringify({ title: 'x', regions: [] });
check('plain JSON parses', parseModelJson(raw).value?.title === 'x');
check('fenced JSON parses', parseModelJson('```json\n' + raw + '\n```').value?.title === 'x');
check('prose-wrapped JSON parses', parseModelJson('Here you go:\n' + raw + '\nHope that helps!').value?.title === 'x');
const trailing = '{"title":"x","regions":[],}';
const repaired = parseModelJson(trailing);
check('a trailing comma is repaired', repaired.value?.title === 'x' && repaired.repaired === true, JSON.stringify(repaired));
const broken = '{"title":"x","regions":[["a","b"],["c" ';
const brokenResult = parseModelJson(broken);
check('truncated JSON reports an error plus an excerpt',
  Boolean(brokenResult.error) && typeof brokenResult.excerpt === 'string' && brokenResult.excerpt.length > 0,
  JSON.stringify(brokenResult));
check('an empty answer is reported', Boolean(parseModelJson('').error));

// ---------------------------------------------------------------- static (event-less) branches
console.log('\nstatic branches:');
{
  const s = JSON.parse(JSON.stringify(valid));
  s.events = [];
  try {
    const r = validateScenario(s, countryNames, allowedColors);
    check('a branch with no dated event is accepted', r.scenario.events.length === 0, String(r.scenario.events.length));
    const added = ensureTimelineMarker(r.scenario);
    check('...and gets a timeline marker for the page',
      added && r.scenario.events.length === 1 && r.scenario.events[0][3].length === 0,
      JSON.stringify(r.scenario.events));
    check('...the marker changes no territory',
      territoryAt(r.scenario.regions, r.scenario.events, 1700).get('hungary') === 0,
      'Hungary should still belong to the first sphere');
  } catch (error) {
    check('a branch with no dated event is accepted', false, error.message);
  }
}
{
  const s = JSON.parse(JSON.stringify(valid));
  s.events = [];
  const r = validateScenario(s, countryNames, allowedColors);
  check('an existing event list is not given a second marker',
    ensureTimelineMarker({ start: 1683, events: [[1699, 'x', 'y', []]] }) === false && r.scenario.events.length === 0);
}

// ---------------------------------------------------------------- event cap is a trim, not a wall
console.log('\nevent cap:');
{
  const many = JSON.parse(JSON.stringify(valid));
  many.events.push(
    [1850, 'Bulgaria changes hands', 'Bulgaria passes to the Habsburg Monarchy.', [['Ottoman Federation', 'Habsburg Monarchy', ['Bulgaria']]]],
    [1860, 'Czechia changes hands', 'Czechia passes to the Ottoman Federation.', [['Habsburg Monarchy', 'Ottoman Federation', ['Czechia']]]],
    [1870, 'Austria changes hands', 'Austria passes to the Ottoman Federation.', [['Habsburg Monarchy', 'Ottoman Federation', ['Austria']]]],
    [1880, 'Greece is reclaimed', 'Greece is claimed by the Ottoman Federation.', [['', 'Ottoman Federation', ['Greece']]]],
    [1890, 'Bulgaria changes hands again', 'Bulgaria returns to the Habsburg Monarchy.', [['Ottoman Federation', 'Habsburg Monarchy', ['Bulgaria']]]]
  );
  try {
    const r = validateScenario(many, countryNames, allowedColors);
    check(`more than ${LIMITS.maxEvents} events is trimmed, not rejected`,
      r.scenario.events.length === LIMITS.maxEvents, String(r.scenario.events.length));
    check('...and the trim is reported with the original count',
      r.warnings.some((w) => w.includes(`listed ${many.events.length} dated events`)), JSON.stringify(r.warnings.slice(0, 1)));
    check('...and the kept events still replay', territoryAt(r.scenario.regions, r.scenario.events, 1950).get('bulgaria') === 1,
      'Bulgaria should be Habsburg after the last kept transfer');
  } catch (error) {
    check(`more than ${LIMITS.maxEvents} events is trimmed, not rejected`, false, error.message);
  }
}

// ---------------------------------------------------------------- tolerant transfer shapes
console.log('\ntransfer shapes:');
{
  // [label, keys] where the label already holds the territory -> it means "releases it".
  const r = repair((s) => { s.events[0][3] = [['Ottoman Federation', ['Greece']]]; });
  const kept = r.scenario.events[0][3][0];
  check('a two-element transfer is read as a release when the label holds the territory',
    kept[1] === '' && kept[2].join() === 'Greece' && territoryAt(r.scenario.regions, r.scenario.events, 1700).get('greece') === undefined,
    JSON.stringify(kept));
}
{
  // [label, keys] where the label does not hold it -> it means "gains it".
  const r = repair((s) => { s.events[0][3] = [['Habsburg Monarchy', ['Hungary']]]; });
  const kept = r.scenario.events[0][3][0];
  check('a two-element transfer is read as a gain when the label does not hold it',
    kept[0] === 'Ottoman Federation' && kept[1] === 'Habsburg Monarchy' && territoryAt(r.scenario.regions, r.scenario.events, 1700).get('hungary') === 1,
    JSON.stringify(kept));
}
{
  // The same information as an object instead of an array.
  const r = repair((s) => { s.events[0][3] = [{ from: 'Ottoman Federation', to: 'Habsburg Monarchy', territories: ['Hungary'] }]; });
  check('an object transfer is read as [from, to, territories]',
    r.scenario.events[0][3][0][1] === 'Habsburg Monarchy' && r.warnings.some((w) => w.includes('object instead of an array')),
    JSON.stringify(r.scenario.events[0][3][0]));
}
{
  // Unusable shapes are dropped with a warning instead of failing the whole answer.
  const r = repair((s) => { s.events[0][3] = [{ nonsense: true }, ['a', 'b']]; });
  check('unusable transfers are dropped with warnings, not rejected',
    r.warnings.filter((w) => w.includes('not a usable transfer') || w.includes('names neither')).length >= 1,
    JSON.stringify(r.warnings.slice(0, 3)));
}

// ---------------------------------------------------------------- political sphere bounds
console.log('\npolitical spheres:');
{
  const one = {
    title: 'One power', desc: 'A single sphere holds the whole neighbourhood.',
    start: 1683, end: 1950,
    regions: [['Ottoman Federation', '#156C30', ['Turkey', 'Bulgaria', 'Greece', 'Hungary'],
      'From the Danube bend and the Bulgarian plain (Bulgaria) south to the Aegean, holding Hungary as a vassal; the Marmara straits are Ottoman.']],
    events: [[1700, 'Greece is released', 'The Ottoman Federation gives up Greece (Greece) in 1700.',
      [['Ottoman Federation', '', ['Greece']]]]],
    reply: 'An invented branch, not history.'
  };
  try {
    const r = validateScenario(one, countryNames, allowedColors);
    check('a single sphere is accepted', r.scenario.regions.length === 1, String(r.scenario.regions.length));
  } catch (error) {
    check('a single sphere is accepted', false, error.message);
  }
}
{
  const many = JSON.parse(JSON.stringify(valid));
  while (many.regions.length < LIMITS.maxSpheres + 1) {
    const n = many.regions.length;
    many.regions.push([`Claimant ${n}`, '#004FCE', ['Austria'], 'A claim on Austria (Austria) with no border change at all.', [[1683, 1950, `Claimant ${n}`]]]);
  }
  try {
    validateScenario(many, countryNames, allowedColors);
    check(`${LIMITS.maxSpheres + 1} spheres is rejected`, false, 'was accepted');
  } catch (error) {
    check(`${LIMITS.maxSpheres + 1} spheres is rejected`, error.message.includes('spheres'), error.message);
  }
}

// ---------------------------------------------------------------- adversarial prompt scoping
console.log('\nprompt scoping (mentionedNames):');
const pool = ['China', 'India', 'Iran', 'Turkey', 'United Kingdom', 'Italy', 'Germany', 'Japan', 'Peru', 'Chad'];
check('a plain country name is found', mentionedNames('What if Peru stayed rich?', pool).includes('Peru'));
check('an adjectival form maps to its country',
  mentionedNames('What if the Chinese warlord era never ended?', pool).join(',') === 'China',
  JSON.stringify(mentionedNames('What if the Chinese warlord era never ended?', pool)));
check('two countries are both found',
  mentionedNames('What if Iran and Turkey allied?', pool).sort().join(',') === 'Iran,Turkey',
  JSON.stringify(mentionedNames('What if Iran and Turkey allied?', pool)));
check('a short name is not matched inside another word',
  mentionedNames('What if chadian history changed?', pool).includes('Chad') === false,
  JSON.stringify(mentionedNames('What if chadian history changed?', pool)));
check('an unrelated question finds nothing', mentionedNames('What if the sea rose?', pool).length === 0);

// ---------------------------------------------------------------- delta replay
console.log('\ndelta replay (territoryAt):');
const regions = valid.regions;
const events = valid.events;
const nameOf = (map, idx) => [...map.entries()].filter(([, v]) => v === idx).map(([k]) => k).sort();
const at1683 = territoryAt(regions, events, 1683);
const at1700 = territoryAt(regions, events, 1700);
const at1900 = territoryAt(regions, events, 1900);

check('at start the Ottomans hold four countries',
  nameOf(at1683, 0).join(',') === 'bulgaria,greece,hungary,turkey', nameOf(at1683, 0).join(','));
check('in 1683 Hungary is Ottoman', at1683.get('hungary') === 0);
check('after 1699 Hungary is Habsburg', at1700.get('hungary') === 1);
check('after 1821 Greece is unclaimed', at1900.get('greece') === undefined);
check('at 1900 the Ottomans hold Turkey and Bulgaria only',
  nameOf(at1900, 0).join(',') === 'bulgaria,turkey', nameOf(at1900, 0).join(','));
check('at 1900 the Habsburgs hold Austria, Czechia, Hungary',
  nameOf(at1900, 1).join(',') === 'austria,czechia,hungary', nameOf(at1900, 1).join(','));

console.log('\nname changes (labelAt):');
check('label in 1700 is still the Ottoman Federation', labelAt(regions[0], 1700) === 'Ottoman Federation');
check('label in 1900 is the Danubian Union', labelAt(regions[0], 1900) === 'Danubian Union');
check('label of a polity without changes is stable', labelAt(regions[1], 1900) === 'Habsburg Monarchy');

// ---------------------------------------------------------------- warnings
console.log('\nsoft warnings:');
const quiet = JSON.parse(JSON.stringify(valid));
quiet.events[0][2] = 'A border settlement is reached along the river.';
const quietResult = validateScenario(quiet, countryNames, allowedColors);
check('unmentioned transferred country produces a warning, not a rejection',
  quietResult.warnings.some((w) => w.includes('Hungary')), JSON.stringify(quietResult.warnings));
const taciturn = JSON.parse(JSON.stringify(valid));
taciturn.reply = 'The empire endures.';
check('reply without a fiction disclaimer warns',
  validateScenario(taciturn, countryNames, allowedColors).warnings.some((w) => w.includes('invented')));

// ---------------------------------------------------------------- output-size budget
// The connector sizes max_tokens from estimateMaxOutputTokens(). A hardcoded 4096 was smaller than
// the schema's own worst case, so answers were truncated mid-JSON. Prove the estimate covers it.
console.log('\noutput budget:');
const manyNames = new Set();
const bigCountries = [];
for (let i = 0; i < 200; i++) { const n = `Country${String(i).padStart(3, '0')}`; manyNames.add(n); bigCountries.push(n); }
const pad = (s, n) => (s + ' '.repeat(n)).slice(0, n);
const labelOf = (r) => pad(`Polity${r}`, LIMITS.maxRegionLabel);

const maximal = {
  title: pad('T', LIMITS.maxTitle),
  desc: pad('D', LIMITS.maxDesc),
  start: -4000,
  end: 1950,
  regions: Array.from({ length: LIMITS.maxSpheres }, (_, r) => {
    const countries = bigCountries.slice(r * LIMITS.maxCountriesPerSphere, (r + 1) * LIMITS.maxCountriesPerSphere);
    return [
      labelOf(r),
      ['#156C30', '#CA1415', '#004FCE', '#F7D801', '#6D00CD'][r % 5],
      countries,
      pad(`From ${countries[0]} to the sea.`, LIMITS.maxExtent),
      // name changes must tile start..end exactly, ascending, never using year 0
      [[-4000, -1, labelOf(r)], [-1, 1950, pad(`Realm${r}`, LIMITS.maxRegionLabel)]]
    ];
  }),
  events: Array.from({ length: LIMITS.maxEvents }, (_, i) => [100 + i * 100, pad('L', LIMITS.maxEventLabel), pad('D', LIMITS.maxEventDescription), []])
};

// Five events swap the same eight countries back and forth between Polity0 and Polity1: every
// transfer is legal at the moment it happens, and no country moves twice within one year.
const swapGroup = bigCountries.slice(0, LIMITS.maxTransfersPerEvent * 2);
for (const [i, event] of maximal.events.entries()) {
  const toP1 = i % 2 === 0;
  event[3] = Array.from({ length: LIMITS.maxTransfersPerEvent }, (_, t) => [
    toP1 ? labelOf(0) : labelOf(1),
    toP1 ? labelOf(1) : labelOf(0),
    swapGroup.slice(t * 2, t * 2 + 2)
  ]);
}
maximal.reply = pad('This branch is invented, not history. ', LIMITS.maxReply);

try {
  validateScenario(maximal, manyNames, allowedColors);
  // Measure the RAW model output, not the normalised object: the validator trims padding, but a real
  // model writes real 300-character descriptions, so the padded input is the honest worst case.
  const chars = JSON.stringify(maximal).length;
  const needed = Math.ceil(chars / 3.2);
  console.log(`        maximal valid answer: ${chars} chars, ~${needed} tokens; estimator says ${estimateMaxOutputTokens()}`);
  check('a maximal legal answer validates', true);
  check('estimator covers the schema worst case', estimateMaxOutputTokens() >= needed,
    `estimator ${estimateMaxOutputTokens()} < needed ~${needed}`);
} catch (error) {
  check('a maximal legal answer validates', false, error.message);
}

console.log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : failures.length + ' CHECK(S) FAILED'}`);
process.exit(failures.length === 0 ? 0 : 1);
