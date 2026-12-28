"use strict";
function newer(tag,current){
  if(!/^v\d+\.\d+\.\d+$/.test(tag))throw Error("version");
  const parts=current.split("-")[0].split(".").map(Number);
  for(const [i,n] of tag.slice(1).split(".").map(Number).entries()){
    if(n!==parts[i])return n>parts[i];
  }
  return current.includes("-");
}
async function check(fetch,current){
  const response=await fetch("https://api.github.com/repos/whnnick/readycheck/releases/latest",
    {credentials:"omit",redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error("unavailable");
  const data=await response.json();
  return !data.draft&&!data.prerelease&&newer(data.tag_name,current)?data.tag_name:null;
}
module.exports={newer,check};
