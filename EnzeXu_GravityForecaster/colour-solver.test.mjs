// Self-test for the R7 adjacency clash resolver.
// Run: <node> colour-solver.test.mjs   (expects assets/civ6-palettes.json next to this file)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveClashes, findAdjacencyViolations, deltaE, MIN_DELTA_E } from './colour-solver.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Strip a UTF-8 BOM if present: older builds wrote one and JSON.parse rejects it.
const palette = JSON.parse(readFileSync(path.join(here, 'assets', 'civ6-palettes.json'), 'utf8').replace(/^\uFEFF/, ''));

const spheres = [
  // Basil's purple is the canonical Byzantine purple, so it outranks Trajan's Roman purple.
  { label: 'Byzantine Empire', fill: '#370065', countries: ['Greece'], pinPriority: 2 },
  { label: 'Roman Empire', fill: '#6D00CD', countries: ['Italy'], pinPriority: 1 },
  { label: 'Ottoman Empire', fill: '#156C30', countries: ['Turkey'], pinPriority: 1 },
  { label: 'Austria', fill: '#156C30', countries: ['Hungary'], pinPriority: 0 },
  { label: 'Mughal Empire', fill: '#156C30', countries: ['India'] } // same hex, NOT adjacent to anything
];
const adjacency = [
  ['Greece', 'Italy'],
  ['Turkey', 'Hungary'],
  ['Italy', 'Hungary']
];

const failures = [];
const check = (name, condition, detail = '') => {
  if (condition) console.log(`  PASS  ${name}`);
  else { console.log(`  FAIL  ${name}${detail ? ' - ' + detail : ''}`); failures.push(name); }
};

console.log('R7 adjacency clash resolver - self test\n');

console.log('pre-conditions:');
const before = findAdjacencyViolations({ spheres, adjacency, minDeltaE: MIN_DELTA_E });
check('input really does violate R7 (test is meaningful)', before.length > 0, `${before.length} violations`);
console.log(`        deltaE(#370065,#6D00CD) = ${deltaE('#370065', '#6D00CD').toFixed(1)} (floor ${MIN_DELTA_E})`);

const result = resolveClashes({ spheres, adjacency, palette, minDeltaE: MIN_DELTA_E });
const byLabel = (label) => result.spheres.find((s) => s.label === label);

console.log('\nafter solving:');
for (const sphere of result.spheres) {
  const moved = sphere.fill !== sphere.requestedFill ? ` <- was ${sphere.requestedFill}` : '';
  console.log(`        ${sphere.label.padEnd(18)} ${sphere.fill}${moved}`);
}
if (result.overrides.length) {
  console.log('\noverrides (clash ladder):');
  for (const o of result.overrides) console.log(`        ${o.sphere}: ${o.from} -> ${o.to}  [${o.step}]`);
}

console.log('\nassertions:');
const after = findAdjacencyViolations({ spheres: result.spheres, adjacency, minDeltaE: MIN_DELTA_E });
check('no adjacency violation remains', after.length === 0, JSON.stringify(after));
check('no two adjacent spheres share a hex', after.every((p) => p.kind !== 'same-hex'));
check('every adjacent pair meets the delta-E floor', after.every((p) => p.kind !== 'delta-e'));
check('no unresolved-violation report', result.violations.length === 0, JSON.stringify(result.violations));

check('non-adjacent duplicate colour is preserved (R7 is about adjacency)',
  byLabel('Mughal Empire').fill === '#156C30', `got ${byLabel('Mughal Empire').fill}`);

check('every resulting fill is a Civ VI palette hex (R13), unless derived',
  result.spheres.every((s) => palette.uniquePrimaryHexes.includes(s.fill) ||
    result.overrides.some((o) => o.sphere === s.label && o.step === 'derived')));

check('at least one sphere was moved', result.overrides.length > 0);
check('all overrides report a known ladder step',
  result.overrides.every((o) => ['pin', 'jersey', 'palette', 'derived'].includes(o.step)));
check('no override fell through to a derived colour', result.overrides.every((o) => o.step !== 'derived'));

// R8: the higher-priority pin keeps its exact hex.
check('highest-priority pin is preserved exactly (Byzantium keeps #370065)',
  byLabel('Byzantine Empire').fill === '#370065', `got ${byLabel('Byzantine Empire').fill}`);

// Identity: whoever moves should stay as close to its own colour as the constraint allows.
for (const o of result.overrides) {
  const drift = deltaE(o.from, o.to);
  check(`${o.sphere} moved by a bounded perceptual step (deltaE ${drift.toFixed(1)})`, drift <= 60,
    `moved from ${o.from} to ${o.to}`);
}

const again = resolveClashes({ spheres, adjacency, palette, minDeltaE: MIN_DELTA_E });
check('deterministic across runs',
  JSON.stringify(again.spheres.map((s) => s.fill)) === JSON.stringify(result.spheres.map((s) => s.fill)));

console.log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : failures.length + ' CHECK(S) FAILED'}`);
process.exit(failures.length === 0 ? 0 : 1);
