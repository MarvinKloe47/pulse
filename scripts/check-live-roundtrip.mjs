// Opt-in append-only cloud test. Never runs migrations, SQL, DELETE, RESET,
// IMPORT, or cleanup. Existing data are compared in memory, never logged.
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createStore} from '../dist/core/store.js';
if(!process.argv.includes('--append-approved-test-entry'))throw new Error('Explicit write opt-in required');
const {options}=await import('../dist/config.local.js');
if(options.config?.url!=='https://enqennbghqoorlkcodvb.supabase.co')throw new Error('Unexpected project');
const command="$c=Import-Clixml -LiteralPath '.pulse-runtime/signup-credentials.xml'; @{email=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress";
const credential=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8'}));
let first,second,stage='initialization';
const result={date:new Date().toISOString(),project:options.config.url};
const requireOK=r=>{if(!r.ok)throw Object.assign(new Error(),{code:r.code});};
const same=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Object.assign(new Error(),{code:'PRESERVATION'});};
try{
 first=await createStore(options);stage='password login';requireOK(await first.signIn(credential.email,credential.password));result.login=true;
 const before=JSON.parse(first.exportJSON()).payload,snapshot=first.read();
 const id=randomUUID(),entryId=randomUUID();
 const note=`Pulse-Integrationstest ${id.slice(0,8)}: synthetischer Testeintrag, keine tatsächliche Aufnahme.`;
 stage='append test entry';requireOK(await first.dispatch({id,revision:snapshot.revision,date:snapshot.date,type:'ADD',payload:{entry:{id:entryId,kind:'water',amount:1,time:null,note}}}));
 const after=JSON.parse(first.exportJSON()).payload;
 for(const field of ['profile','plan','products','movement','inventoryEvents','planHistory'])same(before[field],after[field]);
 for(const [date,day] of Object.entries(before.days)){
  if(date!==snapshot.date)same(day,after.days[date]);
  else{same(day.entries,after.days[date].entries.slice(0,day.entries.length));for(const field of Object.keys(day).filter(k=>k!=='entries'))same(day[field],after.days[date][field]);}
 }
 result.write=true;result.previousDataPreserved=true;
 stage='independent login and reload';second=await createStore(options);requireOK(await second.signIn(credential.email,credential.password));
 const restored=second.read(snapshot.date).day.entries.find(e=>e.id===entryId);
 if(restored?.amount!==1||restored.note!==note)throw Object.assign(new Error(),{code:'RELOAD'});
 result.independentReload=true;
 stage='logout';requireOK(await first.signOut());if(first.read().profile!==null)throw Object.assign(new Error(),{code:'LOGOUT'});requireOK(await second.refresh());requireOK(await second.signOut());
 result.logout=true;result.testEntryRetained=true;result.testEntryId=entryId;result.testNote=note;result.ok=true;
}catch(error){result.ok=false;result.failedStep=stage;result.code=error.code??'LIVE_CHECK_FAILED';process.exitCode=1;}
finally{credential.password='';first?.dispose();second?.dispose();await writeFile('.pulse-runtime/cloud-roundtrip-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));}
