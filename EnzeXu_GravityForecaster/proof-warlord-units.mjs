// Proof that province ids are validated against the whole unit index, not just the scoped catalogue
// quoted to the model. Real failure this guards: a warlord scenario using CN-BJ/CN-HE/... was rejected
// because those ids were not in the small catalogue the prompt had quoted.
//
//   <node> proof-warlord-units.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateScenario } from './scenario-validator.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(path.join(here, 'assets', 'units-index.json'), 'utf8').replace(/^\uFEFF/, ''));
const ALL_UNIT_IDS = new Set(index.units.map((u) => u.id));
const countryNames = new Set(Object.keys(index.countries));

console.log(`index: ${index.units.length} units, ${countryNames.size} countries`);
const china = index.countries['China'] || [];
console.log(`China units: ${china.length} (${china.slice(0, 6).join(', ')})`);
console.log(`CN-BJ known: ${ALL_UNIT_IDS.has('CN-BJ')}   CN-HE known: ${ALL_UNIT_IDS.has('CN-HE')}`);

const warlord = {
  title: 'Warlord China',
  desc: 'Rival cliques hold Chinese provinces.',
  start: 1916,
  end: 1950,
  regions: [
    ['Zhili Clique', '#CA1415', ['CN-BJ', 'CN-TJ', 'CN-HE', 'CN-SD'],
      'Zhili holds Beijing (CN-BJ) and Hebei (CN-HE) down to Shandong (CN-SD).', [[1916, 1950, 'Zhili Clique']]],
    ['Fengtian Clique', '#012A6C', ['CN-LN', 'CN-JL', 'CN-HL'],
      'Fengtian holds Liaoning (CN-LN) and the Manchurian provinces.', [[1916, 1950, 'Fengtian Clique']]]
  ],
  events: [
    [1928, 'Shandong changes hands',
      'Shandong (CN-SD) passes from the Zhili Clique to the Fengtian Clique.',
      [['Zhili Clique', 'Fengtian Clique', ['CN-SD']]]],
    [1937, 'Liaoning changes hands',
      'Liaoning (CN-LN) passes back to the Zhili Clique.',
      [['Fengtian Clique', 'Zhili Clique', ['CN-LN']]]]
  ],
  reply: 'An invented warlord branch, not history.'
};

const failures = [];
try {
  const result = validateScenario(warlord, countryNames, new Set(['#CA1415', '#012A6C']), ALL_UNIT_IDS);
  console.log(`ACCEPTED - ${result.scenario.regions.map((r) => `${r[0]}:${r[2].length}`).join(', ')}`);
  console.log(`warnings: ${result.warnings.length ? result.warnings.join(' | ') : 'none'}`);
} catch (error) {
  failures.push(`warlord scenario rejected: ${error.message}`);
  console.log(`REJECTED - ${error.message}`);
}

// A genuinely unknown id must still be dropped (with a warning), not silently accepted.
const bogus = JSON.parse(JSON.stringify(warlord));
bogus.regions[0][2] = ['CN-BJ', 'XX-99'];
try {
  const result = validateScenario(bogus, countryNames, new Set(['#CA1415', '#012A6C']), ALL_UNIT_IDS);
  const kept = result.scenario.regions[0][2].join(',');
  const dropped = result.warnings.some((w) => w.includes('XX-99'));
  console.log(`unknown id handling: kept [${kept}] dropped-warning ${dropped}`);
  if (kept !== 'CN-BJ' || !dropped) failures.push('an unknown id was not dropped cleanly');
} catch (error) {
  failures.push(`unknown-id case threw: ${error.message}`);
}

console.log(failures.length ? `\nFAILED: ${failures.join('; ')}` : '\nALL CHECKS PASSED');
process.exit(failures.length ? 1 : 0);
