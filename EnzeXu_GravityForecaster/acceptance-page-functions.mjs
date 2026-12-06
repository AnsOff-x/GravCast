// Node-only regression test for the page's territory replay.
//
// It does NOT run a browser: it extracts the real functions from alt history.html by brace matching,
// evaluates them in a sandbox with the same globals the page provides, and runs the same probes as
// ACCEPTANCE-delta-rendering.md. That proves the ALGORITHM the page ships; it cannot prove pixels.
//
//   <node> acceptance-page-functions.mjs [path\to\alt history.html]
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = process.argv[2] || path.join(here, 'alt history.html');
const html = readFileSync(htmlPath, 'utf8').replace(/^\uFEFF/, '');

function extractFunction(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return null;
  const braceStart = src.indexOf('{', start);
  if (braceStart < 0) return null;
  let depth = 0;
  for (let i = braceStart; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

const NEEDED = ['countryKey', 'buildTerritoryIndex', 'timelineFor', 'ownerAt', 'regionIndexFor', 'historicalRegionName', 'isUnitId', 'contestedSphereIndices'];
const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' - ' + detail}`);
  if (!ok) failures.push(name);
};

console.log(`Extracting page functions from: ${htmlPath}\n`);
const sources = {};
for (const name of NEEDED) {
  const text = extractFunction(html, name);
  check(`found function ${name}()`, Boolean(text), 'not present in the page');
  if (text) {
    sources[name] = text;
    console.log(`        ${name}: ${text.length} chars extracted`);
  }
}
if (failures.length) {
  console.log('\nCannot continue without all six functions.');
  process.exit(1);
}

const FIXTURE = `scenarios.deepseek_fixture = {
  title: 'Fixture - Hungary 1699 / Greece 1821',
  desc: 'Deterministic data for acceptance testing the territory replay.',
  start: 1683, end: 1950,
  regions: [
    ['Ottoman Federation', '#156C30', ['Turkey', 'Bulgaria', 'Greece', 'Hungary'],
     'Anchored on Turkey and Bulgaria, from the Danube bend south to the Aegean and the Taurus.',
     [[1683, 1800, 'Ottoman Federation'], [1800, 1950, 'Danubian Union']]],
    ['Habsburg Monarchy', '#AEAEAE', ['Austria', 'Czechia'],
     'Along the Danube from Austria through Bohemia, facing the Ottoman frontier on the Drava.',
     [[1683, 1950, 'Habsburg Monarchy']]]
  ],
  events: [
    ['1699', 'Hungary changes hands',
      'The Ottoman Federation cedes Hungary to the Habsburg Monarchy, fixing the frontier on the Drava.',
      [['Ottoman Federation', 'Habsburg Monarchy', ['Hungary']]]],
    ['1821', 'Greece leaves',
      'Greece leaves the Ottoman Federation and becomes unclaimed along the Aegean coast.',
      [['Ottoman Federation', '', ['Greece']]]]
  ],
  reply: 'Fixture scenario for acceptance testing.'
};
territoryIndexCache.delete('deepseek_fixture');
active = 'deepseek_fixture';
scenario = scenarios.deepseek_fixture;
`;

const PROBE = `(() => {
  const expect = {
    1680: { Hungary: -1, Greece: -1 },
    1690: { Hungary: 0,  Greece: 0  },
    1700: { Hungary: 1,  Greece: 0  },
    1810: { Hungary: 1,  Greece: 0  },
    1830: { Hungary: 1,  Greece: -1 },
    1900: { Hungary: 1,  Greece: -1, Turkey: 0 }
  };
  const results = [];
  for (const yearStr of Object.keys(expect)) {
    const y = Number(yearStr);
    const got = {
      Hungary: regionIndexFor('Hungary', y),
      Greece: regionIndexFor('Greece', y),
      Turkey: regionIndexFor('Turkey', y)
    };
    for (const field of Object.keys(expect[yearStr])) {
      results.push({ year: y, field, got: got[field], want: expect[yearStr][field], ok: got[field] === expect[yearStr][field] });
    }
  }
  return {
    results,
    label1799: historicalRegionName(0, 1799),
    label1800: historicalRegionName(0, 1800),
    label1900: historicalRegionName(0, 1900),
    contestedAbsent: contestedSphereIndices('Hungary', 1690)
  };
})()`;

// Province-level fixture: ids must resolve through the unit branch, and the country fallback must still
// work for country-keyed scenarios. Declared before `script` because that array interpolates it.
const UNIT_PROBE = `(() => {
  scenarios.deepseek_units_fixture = {
    title: 'Fixture - province level', desc: 'Unit-keyed territory.',
    start: 1683, end: 1950,
    regions: [
      ['Rumelia', '#AEAEAE', ['TR-34', 'BG-22', 'HU-BU'],
       'Around Istanbul (TR-34) and Burgas (BG-22), reaching Buda (HU-BU).', [[1683, 1950, 'Rumelia']]],
      ['Danubian Union', '#156C30', ['AT-7'],
       'Anchored on Austria (AT-7) along the Danube.', [[1683, 1950, 'Danubian Union']]]
    ],
    events: [
      ['1699', 'Buda changes hands', 'Buda (HU-BU) passes to the Danubian Union.',
        [['Rumelia', 'Danubian Union', ['HU-BU']]]],
      ['1821', 'Burgas changes hands', 'Burgas (BG-22) follows.',
        [['Rumelia', 'Danubian Union', ['BG-22']]]]
    ],
    contested: { 'HU-BU': ['Rumelia', 'Danubian Union'] },
    reply: 'Province-level fixture.'
  };
  territoryIndexCache.delete('deepseek_units_fixture');
  active = 'deepseek_units_fixture';
  scenario = scenarios.deepseek_units_fixture;
  const at = (key, y) => regionIndexFor(key, y);
  return {
    looksLikeUnit: [isUnitId('TR-34'), isUnitId('DE-BY'), isUnitId('Turkey'), isUnitId('US-CA')],
    at1683: [at('TR-34', 1683), at('HU-BU', 1683), at('AT-7', 1683)],
    at1700: [at('HU-BU', 1700), at('TR-34', 1700)],
    at1830: [at('BG-22', 1830), at('TR-34', 1830)],
    beforeStart: at('TR-34', 1680),
    label1799: historicalRegionName(0, 1799),
    label1900: historicalRegionName(0, 1900),
    contested1690: contestedSphereIndices('HU-BU', 1690),
    contested1700: contestedSphereIndices('HU-BU', 1700)
  };
})()`;

const script = [
  'const scenarios = {}; const territoryIndexCache = new Map(); let active = ""; let scenario = null;',
  'let unitFeatures = []; let unitsPromise = null;', // referenced by regionIndexFor's unit branch
  ...NEEDED.map((n) => sources[n]),
  FIXTURE,
  `globalThis.__probe = ${PROBE};`,
  `globalThis.__unitProbe = ${UNIT_PROBE};`
].join('\n');

let probe;
let unitProbe;
try {
  const sandbox = { console };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox, { filename: 'page-functions.js' });
  probe = sandbox.__probe;
  unitProbe = sandbox.__unitProbe;
} catch (error) {
  console.log(`\n  FAIL  the extracted page code did not run: ${error.message}`);
  process.exit(1);
}

console.log('\nterritory ownership (what the map asks for):');
for (const r of probe.results) check(`${r.year}  ${r.field} = ${r.got} (expected ${r.want})`, r.ok);

console.log('\nname changes:');
check('label at 1799 is Ottoman Federation', probe.label1799 === 'Ottoman Federation', `got ${probe.label1799}`);
check('label at 1800 is Danubian Union', probe.label1800 === 'Danubian Union', `got ${probe.label1800}`);
check('label at 1900 is Danubian Union', probe.label1900 === 'Danubian Union', `got ${probe.label1900}`);
check('missing contested metadata yields no stripes', probe.contestedAbsent.length === 0);

// ---------------------------------------------------------------- province-level fixtures
console.log('\nprovince units:');
let unit;
try {
  unit = unitProbe;
} catch (error) {
  check('the unit probe ran', false, error.message);
}
if (unit) {
  check('isUnitId accepts ISO ids and rejects country names',
    unit.looksLikeUnit[0] && unit.looksLikeUnit[1] && !unit.looksLikeUnit[2] && unit.looksLikeUnit[3],
    JSON.stringify(unit.looksLikeUnit));
  check('at 1683 the Rumelia units are sphere 0', unit.at1683[0] === 0 && unit.at1683[1] === 0, JSON.stringify(unit.at1683));
  check('at 1683 AT-7 is sphere 1', unit.at1683[2] === 1, String(unit.at1683[2]));
  check('HU-BU switches to sphere 1 at 1700', unit.at1700[0] === 1, String(unit.at1700[0]));
  check('TR-34 stays with sphere 0 at 1700', unit.at1700[1] === 0, String(unit.at1700[1]));
  check('BG-22 switches to sphere 1 at 1830', unit.at1830[0] === 1, String(unit.at1830[0]));
  check('TR-34 stays with sphere 0 at 1830', unit.at1830[1] === 0, String(unit.at1830[1]));
  check('nothing is claimed before start', unit.beforeStart === -1, String(unit.beforeStart));
  check('unit label at 1799 is Rumelia', unit.label1799 === 'Rumelia', String(unit.label1799));
  check('unit label at 1900 keeps the sphere-zero name (Rumelia)', unit.label1900 === 'Rumelia', String(unit.label1900));
  check('HU-BU resolves to both claimant spheres at 1690', unit.contested1690.length === 2 && unit.contested1690[0] === 0 && unit.contested1690[1] === 1, JSON.stringify(unit.contested1690));
  check('HU-BU contest hatching ends after the 1699 transfer', unit.contested1700.length === 0, JSON.stringify(unit.contested1700));
}

console.log(`\n${failures.length === 0 ? 'ALL PROBES PASSED' : failures.length + ' PROBE(S) FAILED'}`);
console.log('Note: this proves the page\'s territory logic, not its pixels. Fill repainting and drag');
console.log('smoothness still need one look in a browser (or the DevTools runbook).');
process.exit(failures.length === 0 ? 0 : 1);
