// How precise can this tool be below country level, country by country?
//
// Reads the same assets/units-index.json the connector uses, so the answer matches what the model can
// actually be given. Writes UNIT-COVERAGE.md next to this file and prints a summary.
//
//   <node> analyze-unit-coverage.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const index = JSON.parse(readFileSync(path.join(here, 'assets', 'units-index.json'), 'utf8').replace(/^\uFEFF/, ''));

const rows = Object.entries(index.countries)
  .map(([country, ids]) => ({ country, count: ids.length, ids }))
  .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));

const tierOf = (n) => (n >= 20 ? 'fine' : n >= 10 ? 'good' : n >= 5 ? 'coarse' : n >= 2 ? 'very coarse' : 'country-level only');
const tiers = { fine: [], good: [], coarse: [], 'very coarse': [], 'country-level only': [] };
for (const row of rows) tiers[tierOf(row.count)].push(row);

const totalUnits = index.units.length;
const totalCountries = rows.length;
const median = rows.map((r) => r.count).sort((a, b) => a - b)[Math.floor(rows.length / 2)];

const lines = [];
const say = (s = '') => { lines.push(s); console.log(s); };

say(`# Province-level coverage, country by country`);
say();
say(`Source: \`assets/units-index.json\` (Natural Earth admin-1 10m, merged by id) - the same file the`);
say(`connector quotes to the model. ${totalUnits} units across ${totalCountries} countries; median ${median} units`);
say(`per country. A country with \`1\` unit behaves exactly like country-level territory: the "province" is the`);
say(`whole country, so nothing finer can be drawn for it.`);
say();
say(`| Tier | Units | Countries | What it means |`);
say(`|---|---|---|---|`);
say(`| fine | 20+ | ${tiers.fine.length} | provinces/states are a real second level |`);
say(`| good | 10-19 | ${tiers.good.length} | usable sub-country detail |`);
say(`| coarse | 5-9 | ${tiers.coarse.length} | a few big regions only |`);
say(`| very coarse | 2-4 | ${tiers['very coarse'].length} | barely better than the country itself |`);
say(`| country-level only | 1 | ${tiers['country-level only'].length} | **no sub-country precision at all** |`);
say();
for (const tier of ['fine', 'good', 'coarse', 'very coarse', 'country-level only']) {
  const list = tiers[tier];
  say(`## ${tier} (${list.length})`);
  say();
  say(list.map((r) => `${r.country} (${r.count})`).join(' - '));
  say();
}
say(`## Full table`);
say();
say(`| Country | Units | Example ids |`);
say(`|---|---|---|`);
for (const row of rows) say(`| ${row.country} | ${row.count} | ${row.ids.slice(0, 4).join(', ')} |`);
say();
say(`## Name differences between this list and the page's basemap`);
say();
const aliases = index.aliases || index.countryAliases || null;
if (aliases) {
  for (const [from, to] of Object.entries(aliases)) say(`- \`${from}\` -> \`${to}\``);
} else {
  say(`(no alias table found in the index)`);
}
say();
writeFileSync(path.join(here, 'UNIT-COVERAGE.md'), lines.join('\n'));
console.log(`\nwrote UNIT-COVERAGE.md (${rows.length} countries, ${totalUnits} units)`);
console.log(`tiers: fine ${tiers.fine.length}, good ${tiers.good.length}, coarse ${tiers.coarse.length}, very coarse ${tiers['very coarse'].length}, country-level only ${tiers['country-level only'].length}`);
console.log(`\nfine (20+): ${tiers.fine.map((r) => `${r.country} ${r.count}`).join(', ')}`);
console.log(`\ncountry-level only (1 unit): ${tiers['country-level only'].map((r) => r.country).join(', ')}`);
