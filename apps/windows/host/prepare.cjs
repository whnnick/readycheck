"use strict";
const fs=require("node:fs"),path=require("node:path");
process.chdir(path.resolve(__dirname,".."));
const out="tauri-ui";
fs.rmSync(out,{force:true,recursive:true});
fs.mkdirSync(out);
for(const name of ["renderer.html","widget.html","styles.css","readycheck.png","deepseek.svg","language.js","capsule-model.js","capsule.js","dashboard.js","renderer.js"]){
  if(name.endsWith(".html")){
    const html=fs.readFileSync("src/"+name,"utf8");
    fs.writeFileSync(out+"/"+name,html.replace('<script src="./language.js">','<script src="./bridge.js"></script>\n    <script src="./language.js">'));
  }else fs.copyFileSync("src/"+name,out+"/"+name);
}
const preload=fs.readFileSync("src/preload.js","utf8");
const api=preload.indexOf("contextBridge.exposeInMainWorld");
if(api<0)throw Error("Missing ReadyCheck API");
fs.writeFileSync(out+"/bridge.js",fs.readFileSync("host/bridge.js","utf8").replace("// SHARED_API",()=>preload.slice(api)));
fs.copyFileSync(out+"/widget.html",out+"/strip.html");
