# PAGE TASK - make generated borders move with the timeline

**Owner: whoever edits `alt history.html`.** The connector, the palette and the validators are already
done — do not change them.

## Problem

`regionIndexFor(name, y)` is the only place that decides which sphere owns a map country at year `y`, and
its year logic is hardcoded per preset:

```js
if(active==='rome' && ['Tunisia','Algeria'].includes(countryKey(name))){ if(y>=start&&y<439) ix=0; else if(y>=439&&y<650) ix=-1; }
```

Generated scenarios (`active` = `deepseek_...`) fall through to the static `regions[i][2]` list, so
**their borders never change when the slider moves**. The connector now returns territory deltas with
every event and validates them; nothing renders them yet.

## Data now available

`regions[i] = [label, fillHex, countriesAtStart, extent, nameChanges]`
`events[j]  = [yearString, label, description, territoryChanges]`
`territoryChanges = [[fromLabel, toLabel, [countries]], ...]`

- `regions[i][2]` is the territory **at `start`**.
- `fromLabel` / `toLabel` are sphere identities: they match `regions[i][0]` (the label at `start`), **not**
  the year-specific name from `nameChanges`.
- `fromLabel === ''` means the territory was previously unclaimed; `toLabel === ''` means it becomes
  unclaimed. Both are legal and already validated.
- Deltas are guaranteed internally consistent by `scenario-validator.mjs` (`territoryAt()` there is the
  reference implementation — mirror its semantics exactly).

## Required change

Replace the hardcoded year logic with a data-driven replay, cached per scenario:

```js
// build once when a scenario is rendered
function buildTerritoryIndex(scenario){
  const owner = new Map();                                  // countryKey -> sphere index
  scenario.regions.forEach((region, ix) => {
    for (const country of region[2]) owner.set(countryKey(country).toLowerCase(), ix);
  });
  const base = new Map(owner);
  const labelToIndex = new Map(scenario.regions.map((r, ix) => [r[0], ix]));
  const timeline = [{ year: -Infinity, snapshot: base }];
  const running = new Map(base);
  for (const [yearText, , , transfers] of scenario.events) {
    for (const [from, to, countries] of transfers) {
      for (const country of countries) {
        const key = countryKey(country).toLowerCase();
        if (to) running.set(key, labelToIndex.get(to)); else running.delete(key);
      }
    }
    timeline.push({ year: Number(yearText), snapshot: new Map(running) });
  }
  return timeline;                                          // ascending by year
}

function ownerAt(timeline, y){
  let snapshot = timeline[0].snapshot;
  for (const entry of timeline) { if (entry.year <= y) snapshot = entry.snapshot; else break; }
  return snapshot;
}
```

Then in `regionIndexFor(name, y)`: keep the existing preset branches if you like, but for scenarios
without hardcoded logic return `ownerAt(timelineFor(active), y).get(key) ?? -1`. Remember the existing

```js
if(y < scenario.start) ix = -1;   // nothing is claimed before the divergence
```

behaviour must be preserved.

Cache the timeline per scenario key (`timelineFor(active)`) — `regionIndexFor` is called per polygon per
redraw, and rebuilding it there would be a noticeable slowdown on the 250-country map.

## Also wire the name changes

`historicalRegionName(regionIndex, year)` currently returns preset-specific names. For generated
scenarios it should return the name from `regions[ix][4]` whose `[fromYear, toYear]` contains `year`
(the connector guarantees those ranges tile `start..end` exactly). Same for the label under the polity
name marker.

## Acceptance tests

A ready-to-paste, no-API-needed runbook lives in `ACCEPTANCE-delta-rendering.md` (console fixture +
probe script + visual checklist + failure triage). It registers a `deepseek_fixture` scenario and asks
the page's own `regionIndexFor()` / `historicalRegionName()` what they report at 1680, 1690, 1700, 1810,
1830 and 1900, so it needs no connector, no key and no tokens.

The same shape, for reference:

- `regions[0][2] = ['Turkey','Bulgaria','Greece','Hungary']`, `regions[1][2] = ['Austria','Czechia']`
- `events = [[1699,'Hungary changes hands', '...', [['Ottoman Federation','Habsburg Monarchy',['Hungary']]]],
             [1821,'Greece leaves', '...', [['Ottoman Federation','',['Greece']]]]]`
- `regions[0][4] = [[1683,1800,'Ottoman Federation'],[1800,1950,'Danubian Union']]`

Then check:

1. At 1690 Hungary is filled with sphere 0's colour; at 1700 it is filled with sphere 1's colour.2. At 1810 Greece is still filled with sphere 0's colour; at 1830 it is unclaimed (default land colour).
3. Before `start` no country carries a sphere colour.
4. The polity label under sphere 0 reads `Ottoman Federation` up to 1799 and `Danubian Union` from 1800.
5. Dragging the slider from `start` to `end` and back is smooth (no rebuild per frame — the timeline is
   cached) and leaves no stale fills.

## Slider bound - DONE

Verified on 2026-10-08: the timeline input is now `min="-4000" max="1950"`, so R5 is satisfied. No
further action.
