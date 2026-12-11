// Reads the bookshops, libraries and cafés of one area from OpenFreeMap's tiles (OpenStreetMap data) into a JSON file.
// Used by literary-places.py to keep places that OpenStreetMap has and Overture does not. The public Overpass servers
// refuse bulk queries often, so this reads the zoom-14 tiles instead (the only zoom that carries places).
//   node scripts/osm-places.cjs west,south,east,north out.json      (needs the @mapbox/vector-tile and pbf packages, which maplibre-gl installs)
const zlib=require("zlib"),Pbf=require("pbf").PbfReader,{VectorTile}=require("@mapbox/vector-tile"),fs=require("fs");
const z=14,n=2**z,[w,s,e,nn]=process.argv[2].split(",").map(Number);
const tx=l=>Math.floor((l+180)/360*n),ty=a=>Math.floor((1-Math.log(Math.tan(a*Math.PI/180)+1/Math.cos(a*Math.PI/180))/Math.PI)/2*n);
const out=new Map();
(async()=>{
 const rel=(await (await fetch("https://tiles.openfreemap.org/planet")).json()).tiles[0];
 let count=0;
 for(let x=tx(w);x<=tx(e);x++)for(let y=ty(nn);y<=ty(s);y++){
  const r=await fetch(rel.replace("{z}",z).replace("{x}",x).replace("{y}",y));
  if(!r.ok){console.error("tile",x,y,r.status);continue}
  let buf=Buffer.from(await r.arrayBuffer());if(buf[0]===0x1f)buf=zlib.gunzipSync(buf);
  const l=new VectorTile(new Pbf(buf)).layers.poi;if(!l)continue;
  for(let i=0;i<l.length;i++){const f=l.feature(i),p=f.properties;
   if(!p.name||!["library","cafe"].includes(p.class))continue;
   const [lng,lat]=f.toGeoJSON(x,y,z).geometry.coordinates;
   if(lng<w||lng>e||lat<s||lat>nn)continue;
   out.set(p.name+lng.toFixed(5)+lat.toFixed(5),{name:p.name,class:p.class,subclass:p.subclass,lng,lat,version:rel.match(/planet\/([^/]+)\//)[1]});
  }
  count++;await new Promise(r=>setTimeout(r,150));
 }
 fs.writeFileSync(process.argv[3],JSON.stringify([...out.values()]));
 console.log(count,"tiles",out.size,"places");
})();
