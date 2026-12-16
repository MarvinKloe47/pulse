// Explicit live UI login/read/logout probe. No screenshots, traces, password
// logs or health exports. Never clicks reset/delete/import or adds an entry.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
if(!process.argv.includes('--read-approved-account'))throw new Error('Explicit account opt-in required');
const command="$c=Import-Clixml -LiteralPath '.pulse-runtime/signup-credentials.xml'; @{email=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress";
const credential=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{encoding:'utf8'}));
const previous=JSON.parse(await readFile('.pulse-runtime/cloud-roundtrip-result.json','utf8'));
const result={date:new Date().toISOString(),browsers:[],ok:false};let browser,stage='initialization';
const key=(page,k)=>page.locator(`[data-key="${k}"]`);
try{
 for(const engine of [chromium,webkit]){
  stage=engine.name()+' login';browser=await engine.launch();const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Europe/Berlin'});
  let forbiddenRequest=false;page.on('request',r=>{if(r.method()==='DELETE'||r.url().includes('/rest/v1/rpc/'))forbiddenRequest=true;});
  page.on('dialog',d=>d.accept());await page.goto('http://127.0.0.1:5174/dist/index.html?mode=supabase');
  await key(page,'login-submit').waitFor();await key(page,'login.email').fill(credential.email);await key(page,'login.password').fill(credential.password);await key(page,'login-submit').click();
  await page.locator('[data-key="setup-later"],[data-key="plus-water"]').first().waitFor({timeout:20000});
  if(await key(page,'setup-later').count())await key(page,'setup-later').click();
  stage=engine.name()+' read persisted entry';await key(page,'open-water').click();
  await page.getByText(previous.testNote,{exact:true}).waitFor();
  stage=engine.name()+' logout';await key(page,'nav-profile').click();await key(page,'sign-out').click();await key(page,'login-submit').waitFor();
  if(await key(page,'plus-water').count())throw new Error();
  const noLocalHealth=await page.evaluate(()=>localStorage.getItem('pulse2')===null);
  if(!noLocalHealth||forbiddenRequest)throw new Error();
  result.browsers.push({browser:engine.name(),login:true,persistedEntryLoaded:true,logout:true,noLocalHealthCache:true,noDeleteOrSQL:true});
  await browser.close();browser=null;
 }
 result.ok=true;
}catch{result.failedStep=stage;result.code='LIVE_BROWSER_CHECK_FAILED';process.exitCode=1;}
finally{credential.password='';await browser?.close();await writeFile('.pulse-runtime/cloud-browser-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));}
