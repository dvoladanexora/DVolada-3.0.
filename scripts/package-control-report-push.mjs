import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const [source,target]=process.argv.slice(2);
if(!source||!target||source===target)throw Error('Provide source and distinct target paths');
const base=await readFile(source,'utf8');
const markers=['export default __dvoladaPushEntry.wrap(__dvoladaPushBase);','export default __dvWithTransparentLogo(__dvPreLogo);'];
const matches=markers.filter(marker=>base.split(marker).length===2);
if(matches.length!==1||!base.includes('__dvoladaPushEntry.wrap(__dvoladaPushBase)')||base.includes('__dvoladaControlReportPushEntry'))throw Error('Expected the existing Work native-push adapter and reviewed final export exactly once');
const marker=matches[0],entry=marker.slice('export default '.length,-1);
const original=await readFile('src/native-control-ui.js','utf8');
const old="1\\.0\\.3 control";
if(!original.includes(old))throw Error('Review native pairing User-Agent rule');
const pairingUi=original.replace(old,old.replace('.3','.6'));
const notificationUi=await readFile('src/native-control-report-push-ui.js','utf8');
const {outputFiles}=await build({stdin:{
 contents:`import {wrapControlReportPush} from './staging/qa-control-report-push.mjs';
 export function wrap(base){return wrapControlReportPush(base,${JSON.stringify({pairingUi,notificationUi})})}`,
 resolveDir:process.cwd()
},bundle:true,format:'iife',globalName:'__dvoladaControlReportPushEntry',write:false,minify:true});
const output=base.replace(marker,'const __dvoladaControlReportPushBase='+entry+';')+
 '\n'+outputFiles[0].text+'\nexport default __dvoladaControlReportPushEntry.wrap(__dvoladaControlReportPushBase);\n';
const compressedBytes=gzipSync(output).length;
if(compressedBytes>3*1024*1024)throw Error('Worker exceeds conservative size budget');
const sha=value=>createHash('sha256').update(value).digest('hex');
await writeFile(target,output);
await writeFile(target+'.adapter.mjs',outputFiles[0].text);
await writeFile(target+'.json',JSON.stringify({baseSha256:sha(base),outputSha256:sha(output),compressedBytes},null,2)+'\n');
