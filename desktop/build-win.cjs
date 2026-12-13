'use strict';
// electron-builder 26.18 ships a portable PE uninstaller extractor, but selects
// it only on Catalina. That extractor is pure Node (fs/zlib), and also works
// on Linux. Select that existing path only while generating the uninstaller.
// This preserves the stock NSIS install/uninstall script and avoids Wine.
const {build,Platform,Arch}=require('electron-builder');
const {NsisTarget}=require('app-builder-lib/out/targets/nsis/NsisTarget');
const macOS=require('app-builder-lib/out/util/macosVersion');
if(process.platform==='linux'){
 const original=NsisTarget.prototype.computeScriptAndSignUninstaller;
 NsisTarget.prototype.computeScriptAndSignUninstaller=async function(...args){
  const prior=macOS.isMacOsCatalina;
  macOS.isMacOsCatalina=()=>true;
  try{return await original.apply(this,args);}finally{macOS.isMacOsCatalina=prior;}
 };
}
build({targets:Platform.WINDOWS.createTarget(['nsis'],Arch.x64),publish:'never'}).catch(error=>{console.error(error);process.exitCode=1;});
