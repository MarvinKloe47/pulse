import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '../../dist/core/vendor/supabase.js';
import {empty,localDate} from '../../dist/core/model.js';
// NEVER load a developer .env file automatically, or print responses/session objects.
const env=process.env, url=env.PULSE_TEST_URL;
// This historical destructive disposable-project probe is NEVER enabled by
// ordinary login credentials; the current signup integration forbids deletes.
const approved=Boolean(env.PULSE_ALLOW_DISPOSABLE_DELETES==='yes'&&url&&env.PULSE_APPROVED_TEST_URL===url&&env.PULSE_TEST_KEY&&env.PULSE_A_EMAIL&&env.PULSE_A_PASSWORD&&env.PULSE_B_EMAIL&&env.PULSE_B_PASSWORD);
test('P02/P03/P09: two real sessions, anonymous denial and CAS', {skip:!approved},async()=>{
 const make=()=>createClient(url,env.PULSE_TEST_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const a=make(),b=make(),anon=make();
 let aid,bid,insertedA=false,insertedB=false;
 const assertDenied = r => assert.ok(r.error||!r.data||r.data.length===0,'Foreign operation must be denied');
 try {
  const sa=await a.auth.signInWithPassword({email:env.PULSE_A_EMAIL,password:env.PULSE_A_PASSWORD});assert.ok(!sa.error,'A login failed');aid=sa.data.user.id;
  const sb=await b.auth.signInWithPassword({email:env.PULSE_B_EMAIL,password:env.PULSE_B_PASSWORD});assert.ok(!sb.error,'B login failed');bid=sb.data.user.id;assert.notEqual(aid,bid);
  for(const client of [a,b]) {const r=await client.from('pulse_state').select('user_id');assert.ok(!r.error,'Preflight read failed');assert.equal(r.data.length,0,'Use empty disposable test accounts');}
  const payload=empty(),date=localDate();payload.days[date]={entries:[{id:randomUUID(),kind:'water',amount:500,time:'08:00',note:''}],checked:[],intakes:[],rest:false};
  const own=await a.from('pulse_state').insert({user_id:aid,payload}).select();assert.ok(!own.error,'A insert failed');insertedA=true;
  assertDenied(await b.from('pulse_state').select('*').eq('user_id',aid));
  assertDenied(await b.from('pulse_state').insert({user_id:aid,payload}).select());
  assertDenied(await b.from('pulse_state').update({revision:2,payload:{}}).eq('user_id',aid).select());
  assertDenied(await b.from('pulse_state').delete().eq('user_id',aid).select());
  assertDenied(await anon.from('pulse_state').select('*').eq('user_id',aid));
  assertDenied(await anon.from('pulse_state').insert({user_id:bid,payload}).select());
  assertDenied(await anon.from('pulse_state').update({revision:2,payload:{}}).eq('user_id',aid).select());
  assertDenied(await anon.from('pulse_state').delete().eq('user_id',aid).select());
  const other=await b.from('pulse_state').insert({user_id:bid,payload:empty()}).select();assert.ok(!other.error,'B own insert failed');insertedB=true;
  const independent=make();await independent.auth.signInWithPassword({email:env.PULSE_A_EMAIL,password:env.PULSE_A_PASSWORD});
  const reloaded=await independent.from('pulse_state').select('*').eq('user_id',aid).single();assert.ok(!reloaded.error);assert.deepEqual(reloaded.data.payload,payload);
  const writes=await Promise.all([a,independent].map(client=>client.from('pulse_state').update({revision:2,payload}).eq('user_id',aid).eq('revision',1).select()));
  assert.equal(writes.filter(r=>!r.error&&r.data.length===1).length,1);assert.equal(writes.filter(r=>!r.error&&r.data.length===0).length,1);
  const after=await a.from('pulse_state').select('*').eq('user_id',aid).single();assert.deepEqual(after.data.payload,payload);assert.equal(after.data.revision,2);
  const bAfter=await b.from('pulse_state').select('*').eq('user_id',bid).single();assert.deepEqual(bAfter.data.payload,empty());
  await independent.auth.signOut({scope:'local'});assertDenied(await independent.from('pulse_state').select('*').eq('user_id',aid));
 } finally {
  if(insertedA)await a.from('pulse_state').delete().eq('user_id',aid);
  if(insertedB)await b.from('pulse_state').delete().eq('user_id',bid);
  await a.auth.signOut({scope:'local'});await b.auth.signOut({scope:'local'});
 }
});
