# PAGE TASK - province-level territory (unit ids as keys)

**Owner: whoever edits `alt history.html`.** The connector already supports this; the page does not yet.

## What is already done (do not change)

- `assets/units.geojson` - **4.2 MB**, 4,596 province polygons, `properties = { id, name, country }`,
  ids are ISO-3166-2 (`DE-BY`, `TR-34`, `US-CA`), geometry simplified to ~2.2 km.
- `assets/units-index.json` - **0.4 MB**, the same units as `{ id, name, country, lat, lon }` plus a
  `countries` map (country name -> unit ids) and the alias table between Natural Earth country names and
  the basemap's names.
- The connector can emit a **province-level scenario** when started with `$env:UNIT_LEVEL = '1'`:
  `regions[i][2]` then holds unit ids instead of country names, and `events[j][3]` transfers name unit
  ids. It is a second, scoped model call (the country-level scenario stays the first pass), and the
  response's `colourReport.territory` says `province units` when it was used.
- The connector also adds **intra-country adjacency** itself: two spheres holding different provinces of
  one country are treated as neighbours for the colour solver. No page work needed for that.

## What the page must do

1. **Load the units lazily.** Do not add 4.2 MB to every visit: fetch `assets/units.geojson` only when a
   scenario actually contains unit ids (or when the user asks for province detail).
2. **Resolve both vocabularies.** `regionIndexFor(name, y)` and the fill loop must accept a country name
   *or* a unit id. A cheap test: `/^[A-Z]{2}-[A-Z0-9]{1,3}$/` matches unit ids. Keep the existing country
   path untouched so presets and country-level scenarios behave exactly as they do now.
3. **Draw unit polygons for unit-keyed scenarios.** Same painting code as today, one polygon per unit,
   coloured by the sphere that owns it at the current year. Country-keyed scenarios keep drawing country
   polygons.
4. **Anchor polity labels on the union of the sphere's units** (largest component), reusing the existing
   largest-polygon anchor logic on a FeatureCollection built from those units.
5. **Keep the legend and markers unchanged** - they read `regions[i][0]`/`[1]`, which do not change.

## Acceptance

Register this fixture in the console (or as a temporary preset) and check the map at 1690 / 1700:

```js
scenarios.deepseek_units_fixture = {
  title: 'Fixture - province level',
  desc: 'Unit-keyed territory for acceptance testing.',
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
  reply: 'Province-level fixture.'
};
territoryIndexCache.delete('deepseek_units_fixture');
renderScenario('deepseek_units_fixture');
```

Expected: `TR-34` and `BG-22` keep the Rumelia colour at every year; `HU-BU` switches to the Danubian
green at 1699; `AT-7` stays Danubian; before 1683 nothing is coloured. `acceptance-page-functions.mjs`
already covers the equivalent logic at country level - extend it with this fixture rather than checking
by eye only.

## Caveats to state in the UI or docs

- admin-1 provinces are **modern** subdivisions, so this is *finer granularity*, not *historically exact
  borders*: "Silesia" is spread across modern Polish and Czech provinces.
- Before `UNIT_LEVEL=1` is enabled, nothing changes for the user; the page must land first, because a
  unit-keyed scenario drawn with the country renderer would colour nothing.
- Cost note: unit level adds a **second model call** per question (roughly double the tokens), because
  the province catalogue cannot fit in the first prompt alongside the country list.
