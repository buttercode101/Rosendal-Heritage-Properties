import fs from "node:fs";
import assert from "node:assert/strict";

const source=fs.readFileSync("src/site.js","utf8");
function template(name,nextName){
  const startToken="export const "+name+" = String.raw`";
  const start=source.indexOf(startToken);
  assert.notEqual(start,-1,"template "+name+" exists");
  const bodyStart=start+startToken.length;
  const endToken="`;";
  const next=nextName?source.indexOf("export const "+nextName,bodyStart):source.length;
  const end=source.lastIndexOf(endToken,next);
  assert.ok(end>bodyStart,"template "+name+" closes");
  return source.slice(bodyStart,end);
}
for(const [name,next] of [["SITE_HTML","STUDIO_HTML"],["STUDIO_HTML","MANIFEST"]]){
  const html=template(name,next);
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  assert.ok(scripts.length>0,name+" contains an inline script");
  scripts.forEach((script,i)=>new Function(script));
  console.log("PASS: "+name+" inline script syntax ("+scripts.length+" script(s))");
}
