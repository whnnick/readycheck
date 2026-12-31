"use strict";
const fs=require("node:fs"),path=require("node:path");

// Never persist exception messages, request arguments, URLs or profile identifiers.
function record(directory,component,event,value=0){
  if(!directory||!["main","widget","strip","profile","backend"].includes(component)
    ||!["ready","failure","timeout","start","exit","uncaught"].includes(event))return;
  try{
    const file=path.join(directory,"startup.log");
    const line=`${new Date().toISOString()} ${component} ${event} ${Math.trunc(value)}\n`;
    const stat=fs.lstatSync(file,{throwIfNoEntry:false});
    if(stat&&(!stat.isFile()||stat.nlink!==1))return;
    if(stat&&stat.size+line.length>32768)fs.renameSync(file,file+".1");
    fs.appendFileSync(file,line);
  }catch{} // Diagnostics must never prevent startup.
}
module.exports={record};
