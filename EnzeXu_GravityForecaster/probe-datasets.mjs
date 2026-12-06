// Probe which boundary/city datasets are reachable from this machine, and how big they are.
// Run: <node> probe-datasets.mjs
const urls = [
  ['admin1 10m (provinces, detailed)', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson'],
  ['admin1 50m (provinces, light)', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_1_states_provinces.geojson'],
  ['cities 10m (populated places)', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson'],
  ['countries (what the page uses now)', 'https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson'],
  ['admin0 10m (natural earth)', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson']
];

for (const [name, url] of urls) {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    const len = r.headers.get('content-length');
    const size = len ? (Number(len) / 1048576).toFixed(1) + ' MB' : 'size unknown';
    console.log(String(r.status).padEnd(4) + name.padEnd(36) + size);
  } catch (error) {
    console.log('ERR ' + name.padEnd(36) + error.message);
  }
}
