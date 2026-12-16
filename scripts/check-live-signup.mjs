// Explicit opt-in; no migration, SQL, DELETE, reset, or existing payload write.
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {createStore} from '../dist/core/store.js';
if(!process.argv.includes('--register-approved-email'))throw new Error('Explicit registration opt-in required');
const {options}=await import('../dist/config.local.js');
if(options.config?.url!=='https://enqennbghqoorlkcodvb.supabase.co')throw new Error('Unexpected project');
const script="$c=Import-Clixml -LiteralPath '.pulse-runtime/signup-credentials.xml'; @{email=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress";
const credential=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8'}));
const store=await createStore(options);
try{
 const result=await store.signUp(credential.email,credential.password);
 const safe={date:new Date().toISOString(),ok:result.ok,code:result.code??null,confirmationRequired:result.confirmationRequired??false,auth:store.status().auth,project:options.config.url};
 await writeFile('.pulse-runtime/signup-result.json',JSON.stringify(safe,null,2));
 console.log(JSON.stringify(safe));
}finally{credential.password='';store.dispose();}
