"use strict";
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const version=require("../apps/windows/package.json").version;
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const table=read("docs/PARITY.md");
const directory="docs/versions/"+version.split("-")[0]+"/";
for(const name of ["PLAN.md","PLAN.zh-CN.md","QA.md","QA.zh-CN.md"]){
  const doc=read(directory+name);
  if(!doc.includes("PARITY.md")||name.startsWith("QA")&&!doc.startsWith("# "+version+" "))
    throw Error("Update "+directory+name);
}
const evidence=read(directory+"PARITY.md");
const ids=text=>text.split(/\r?\n/).filter(line=>line.startsWith("| RC")).map(line=>line.split("|").slice(1,-1).map(s=>s.trim()));
const required=ids(table), results=ids(evidence);
const release=process.argv.includes("--release")||!version.includes("-");
if (!evidence.startsWith("# "+version+" ") || required.length<24 || results.length!==required.length ||
    new Set(required.map(r=>r[0])).size!==required.length) throw Error("Missing or outdated cross-platform checklist");
for(const [i,[key,feature,mac,win]] of required.entries()){
  const [id,m,w,proof,scope]=results[i];
  if(scope==="LIMITED"){
    for(const name of ["QA.md","QA.zh-CN.md"]){
      const row=ids(read(directory+name)).find(r=>r[0]===key);
      if(!row?.[1]||!row[2])throw Error("Missing evidence or live limitations for "+key+" in "+name);
    }
  }
  if(key!=="RC"+String(i+1).padStart(2,"0")||!feature||!mac||!win||id!==key||!proof?.match(/^Tests\/.+Tests\.swift,apps\/windows\/tests\/.+\.test\.c?js$/)||![m,w].every(s=>s==="PASS"||(!release&&s==="OPEN")))
    throw Error("Review both platforms: "+key);
  for(const file of [mac,win,...proof.split(",")])read(file.trim());
}
console.log(version+": "+results.length+" parity rows, "+results.filter(r=>r.includes("OPEN")).length+" pending, "+results.filter(r=>r[4]==="LIMITED").length+" with live limitations");
