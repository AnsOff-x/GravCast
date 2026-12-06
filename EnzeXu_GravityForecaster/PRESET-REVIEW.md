# Built-in preset review

Six scenarios are baked into `alt history.html`. Two are mine (`byzantium`, `ottoman`), four are Codex's
(`rome`, `napoleon`, `mongol`, `cold`). Presets are **not validated** by the connector - they go straight
to the page - so a wrong key silently paints nothing instead of raising an error. Everything below was
checked mechanically (`check-preset-keys.mjs`, `review-presets.mjs`) and then read historically.

## Mechanical findings

Vocabulary: the page's basemap uses Natural Earth **short** names (258 of them, e.g. `Republic of Serbia`);
`assets/units-index.json` uses the same names, bridged from Natural Earth admin-1 spellings by 11 aliases.
A key that is in neither list paints nothing.

| Preset | Years | Spheres | Keys | Unresolvable keys |
|---|---|---|---|---|
| `rome` | 378-1500 | 3 | 35 | **`Serbia`** |
| `napoleon` | 1815-1914 | 2 | 32 | **`Serbia`** |
| `mongol` | 1259-1700 | 2 | 29 | - |
| `cold` | 1945-1949 | **1** | 20 | **`West Germany`** |
| `byzantium` (mine) | 1453-1949 | 3 | 21 | **`Serbia`** |
| `ottoman` (mine) | 1683-1949 | 3 | 27 | **`Serbia`** |

Fix: `Serbia` -> `Republic of Serbia` (both are in the basemap; only the second one is), and in `cold`
`West Germany` -> `Germany` (which has 16 provinces of its own). `Czechia` and `North Macedonia` were
checked as well and are **correct** for the page's vocabulary - do not "fix" them into `Czech Republic`
or `Macedonia`, which are *not* in the basemap.

**Every event in every preset carries no territory change** (0 transfers). The page still draws a tick for
each year, so the timeline looks populated, but dragging the slider never moves a border. Under the
connector's current contract these are narrative milestones, which are dropped and reported as warnings -
fine for a chat answer, misleading for a showcase preset.

## Historical reading

- **`rome`** (378-1500). The western list is right for 378 (Gaul, Iberia, Britannia, the Alpine provinces).
  The eastern list puts **Tunisia and Algeria** in the East: in 378 those were the Western dioceses of
  Africa (they only became "eastern" in this branch's own story). Cyprus is an island, so it reads as a
  separate piece - expected, not a defect.
- **`napoleon`** (1815-1914). The continental list is a plausible Napoleonic victory settlement. The British
  Sphere's **Egypt is anachronistic for 1815** (Britain occupied it in 1882); the rest of that list
  (Canada, Australia, New Zealand, India, Ceylon, South Africa) is right. Seven separate pieces is correct
  for a maritime empire.
- **`mongol`** (1259-1700). **Poland and Lithuania were never part of the Mongol Empire** - the 1241
  campaign was a raid, not an annexation. Korea (vassal from 1259), Russia/Ukraine/Belarus (Golden Horde),
  Iran/Iraq (Ilkhanate) and China (Yuan) are all defensible. The second sphere, "Maritime Powers", bundles
  Japan with India and Indochina **including landlocked Laos** - a maritime power with no coast.
- **`cold`** (1945-1949). Only **one sphere** is drawn, while its own description promises "three competing
  coalitions emerge"; a Cold War map with one side is not a Cold War map. The span is four years on a
  timeline that runs to 1950. `West Germany` never resolves, so Germany is never painted.
- **`byzantium`** (mine). The premise (1453 siege fails) is sound and the three spheres all touch, which
  makes it a good test of the adjacency colouring. But the **Ottoman League already holds Egypt, Libya,
  Tunisia and Saudi Arabia at 1453**: Egypt was Mamluk until 1517, and "Saudi Arabia" is a 20th-century
  state (the Hejaz is the period-correct unit). Cyprus as a Byzantine possession in 1453 is also loose -
  it was a Lusignan kingdom.
- **`ottoman`** (mine). The 1683 list is close to the real empire (Balkans, Anatolia, Levant, Egypt, Libya,
  Tunisia, Iraq). Same **Saudi Arabia** anachronism, and the "Byzantine Republic" holding **Cyprus,
  Georgia and Armenia** in 1683 is wrong: Cyprus had been Ottoman since 1571, and Georgia/Armenia were
  Persian and Ottoman territory.

## Recommendation

Replace **`cold`** and **`mongol`** with **`ottoman`** and **`byzantium`**.

- `cold` is the weakest *territory* demo: one sphere, four years, an unresolvable key, and a subject
  (influence blocs) that a border map shows badly.
- `mongol` has the least defensible territory of the four, and its "one empire endures" idea duplicates
  `rome`, which is anchored in real Roman provinces. Between the two, keep `rome`.
- `ottoman` (1683-1949) is the canonical divergence for this tool and spans 266 years; `byzantium`
  (1453-1949) adds a three-way eastern Mediterranean map where every sphere touches every other, which is
  exactly the case the colour solver exists for.

If the modern era must stay represented, drop `napoleon` instead of `mongol` - it overlaps with `rome`
("one European hegemon") and its British Egypt is anachronistic for its start year.

**Whichever presets stay, two things are worth doing to all of them:**

1. Fix the four bad keys (`Serbia` x4, `West Germany` x1).
2. Give every preset **at least one real territory transfer**, so the timeline demonstrates what the tool
   is for instead of being a set of static maps with decorative ticks.

I can supply the two replacement presets as finished JSON (keys fixed, start-year facts corrected, real
transfers) for Codex to paste in - that keeps the HTML edit on his side, per the working agreement.
