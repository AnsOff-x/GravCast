const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(`${__dirname}/alt history.html`, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const model = script.slice(script.indexOf('const fronts='), script.indexOf('function updatePoint'));
const context = { document: { getElementById: () => ({ value: '1' }) } };
vm.createContext(context);
vm.runInContext('const $=id=>document.getElementById(id);' + model, context);
vm.runInContext(`
for (const f of fronts) for (const h of [0,24,48,72]) {
  const s=shape(f,h);
  if (!contains(s,{lat:s.y,lng:s.x})) throw Error('Center missing');
  if (polygon(s,0).some(p=>p.some(v=>!Number.isFinite(v)))) throw Error('Invalid geometry');
  if (forecast({lat:s.y,lng:s.x},h)<s.type) throw Error('Overlap precedence');
  if (!contains(s,{lat:s.y,lng:s.x+360})) throw Error('Dateline continuity');
}
if (wrap(181)!==-179) throw Error('Wrapping');
if (timeLabel(72)!=='Day 4 · 00:00') throw Error('Timeline endpoint');
if (forecast({lat:85,lng:0},0)!==-1) throw Error('Ambient point');
`, context);
console.log('PASS: syntax, 32 front/time probes, overlap precedence, dateline continuity, ambient gravity, timeline endpoint');
vm.runInContext("const types=[{g:.75},{g:.30},{g:0}];" + script.slice(script.indexOf('function noise('),script.indexOf('let radarCanvas')),context);
vm.runInContext(`
for(const f of fronts)for(const h of [0,24,72]){
  const s=shape(f,h);
  for(let dx=-40;dx<=40;dx+=5){
    const value=radarStrength(s,s.y,s.x+dx);
    if(!Number.isFinite(value)||value<0||value>1-types[s.type].g+1e-9)throw Error('Radar intensity out of bounds');
    if(Math.abs(value-radarStrength(s,s.y,s.x+dx+360))>1e-9)throw Error('Radar dateline seam');
  }
  if(radarStrength(s,89,s.x)!==0)throw Error('Radar outside footprint');
}
const s=shape(fronts[2],0);
if(radarStrength(s,s.y,s.x)<=radarStrength(s,s.y,s.x+s.rx*1.5))throw Error('Missing radar core');
`,context);
console.log('PASS: radar intensity bounds, world wrapping, clear background and core falloff');
vm.runInContext(`
const values=new Set();
for(let dx=-20;dx<=20;dx+=.5){
  const p={lat:s.y,lng:s.x+dx},reading=pointReading(p,0);
  const expected=radarValue(fronts.map(f=>shape(f,0)),p.lat,p.lng);
  if(Math.abs(reading.gravity-(1-expected))>1e-9)throw Error('Point/radar mismatch');
  values.add(reading.gravity.toFixed(2));
}
if(values.size<10)throw Error('Point readings are not continuous');
visible.fill(false);
if(pointReading({lat:s.y,lng:s.x},0).gravity!==1)throw Error('Hidden layers affect reading');
visible.fill(true);
// Test bilinear sampling against a small map with a known linear projection.
map={getSize:()=>({x:100,y:100}),getCenter:()=>({lng:0}),latLngToContainerPoint:p=>({x:p[1]+50,y:50-p[0]}),containerPointToLatLng:p=>({lng:p[0]-50,lat:50-p[1]})};
const point={lat:20,lng:10},shapes=fronts.map(f=>shape(f,0));
const expected=[radarValue(shapes,20,8),radarValue(shapes,20,12)].reduce((a,b)=>a+b)/2;
if(Math.abs(pointReading(point,0).gravity-(1-expected))>1e-9)throw Error('Radar cell interpolation mismatch');
map=undefined;
`,context);
console.log('PASS: continuous point values, radar agreement, layer visibility, rendered-cell interpolation');
