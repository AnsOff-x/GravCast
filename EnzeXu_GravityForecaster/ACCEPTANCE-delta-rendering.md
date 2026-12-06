# Acceptance runbook - does the territory replay actually work?

**No connector and no API key are needed, and this costs zero tokens.** It is a client-side data check:
register a deterministic fixture, then ask the page's own functions what they think each country's owner
is at a given year.

Owner of `alt history.html` applies this; anyone can run it.

## 0. Open the console

Open `alt history.html` in the browser, press **F12** (or Ctrl+Shift+J), and select the **Console** tab.

## 1. Register the fixture

Paste this and press Enter:

```js
scenarios.deepseek_fixture = {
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
renderScenario('deepseek_fixture');
```

The key must start with `deepseek_` - that is the branch where the replay is used; presets keep their
hardcoded year logic.

## 2. Run the probes

Paste this; it prints a PASS/FAIL line per expectation and a table:

```js
const probeYear = (y) => {
  document.querySelector('#yearRange').value = y;
  updateMap();
  return { year: y,
    Hungary: regionIndexFor('Hungary', y),
    Greece: regionIndexFor('Greece', y),
    Turkey: regionIndexFor('Turkey', y),
    label0: historicalRegionName(0, y) };
};
const expect = {
  1680: { Hungary: -1, Greece: -1 },   // before start: nobody claims anything
  1690: { Hungary: 0,  Greece: 0  },   // Ottoman at start
  1700: { Hungary: 1,  Greece: 0  },   // Hungary moved at 1699
  1810: { Hungary: 1,  Greece: 0  },   // Greece still Ottoman
  1830: { Hungary: 1,  Greece: -1 },   // Greece unclaimed after 1821
  1900: { Hungary: 1,  Greece: -1, Turkey: 0 }
};
const rows = [1680, 1690, 1700, 1810, 1830, 1900].map(probeYear);
let failed = 0;
for (const row of rows) {
  for (const [field, want] of Object.entries(expect[row.year] || {})) {
    const ok = row[field] === want;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${row.year}  ${field} = ${row[field]} (expected ${want})`);
  }
}
console.log('names: 1799 ->', historicalRegionName(0, 1799), '| 1800 ->', historicalRegionName(0, 1800));
console.table(rows);
console.log(failed === 0 ? 'ALL PROBES PASSED' : `${failed} PROBE(S) FAILED`);
```

Expected: `ALL PROBES PASSED`, and
`names: 1799 -> Ottoman Federation | 1800 -> Danubian Union`
(1800 belongs to the *later* range - the boundary year is inclusive of the new name).

## 3. Eyeball it

With the fixture still active, drag the timeline:

| Drag to | Expect to see |
|---|---|
| 1680 | Nothing is coloured - the branch has not started |
| 1690 | Hungary is the **Ottoman green** `#156C30` |
| 1700 | Hungary has switched to the **Habsburg grey-white** `#AEAEAE` |
| 1810 | Greece is still Ottoman green |
| 1830 | Greece is back to the **neutral land colour** (no sphere tint) |
| 1799 vs 1800 | The polity label under the Ottoman sphere changes from `Ottoman Federation` to `Danubian Union` |

Then drag back and forth quickly: no stale fills should remain on any country.

## 4. If something fails

| Symptom | Likely cause |
|---|---|
| `Hungary = 0` at 1700 | The replay is not applied for the active scenario (key does not start with `deepseek_`, or `regionIndexFor` still returns the static `regions[i][2]`) |
| `Greece = -1` already at 1690 | All deltas are being applied regardless of year - the year comparison in `ownerAt`/`buildTerritoryIndex` is wrong |
| `Hungary = -1` everywhere | `regions[i][2]` is not being used as the state at `start` |
| Values correct but the map looks stale | `updateMap()` is not redrawing fills for the new key, or `countryFill` is cached from the previous scenario |
| Label never changes | `historicalRegionName()` is not reading `regions[ix][4]` for generated scenarios |
| `scenarios is not defined` | The console is not in the page's realm - reload the page and retry; if it persists, ask the page owner to expose a test hook |

Reloading the page clears the fixture and the cache.
