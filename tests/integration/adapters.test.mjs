import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createStore} from '../../dist/core/store.js';
import {fakeBackend} from './fake-supabase.mjs';
const config={url:'https://test.invalid',publishableKey:'sb_publishable_fake'};
const make=async (backend,client=backend.client())=>createStore({mode:'supabase',config,client,clock:()=>new Date('2026-12-16T12:00:00')});
const cmd=s=>({id:randomUUID(),revision:s.read().revision,date:'2026-12-16',type:'ADD',payload:{entry:{id:randomUUID(),kind:'water',amount:500,time:'08:00',note:''}}});
test('P01/P03 SDK contract: signed out, login, invalid login, switch, logout isolation',async()=>{
 const db=fakeBackend(),s=await make(db);assert.equal(s.status().auth,'signedOut');assert.equal(s.read().profile,null);assert.equal(db.calls.length,0);
 assert.equal((await s.signIn('a@example.test','wrong')).code,'AUTH');assert.equal(db.calls.length,0);
 assert.equal((await s.signIn('a@example.test','test-password')).ok,true);assert.equal(s.read().xp,0);assert.equal((await s.dispatch(cmd(s))).ok,true);
 assert.equal(s.read().day.waterMl,500);
 await s.signOut();assert.equal(s.read().day,null);assert.equal(s.pending(),null);
 await s.signIn('b@example.test','test-password');assert.equal(s.read().day.waterMl,0);
 await s.signIn('a@example.test','test-password');assert.equal(s.read().day.waterMl,500);s.dispose();
});
test('P09 SDK contract: revision CAS, timeout after commit and repeat are idempotent',async()=>{
 const db=fakeBackend(),a=await make(db),b=await make(db);await a.signIn('a@example.test','test-password');await b.signIn('a@example.test','test-password');
 const c=cmd(a);db.fail('update',{after:true});const saved=await a.dispatch(c);assert.equal(saved.ok,true);assert.equal(saved.xpDelta,50);assert.equal(db.rows.get('a').revision,2);
 assert.equal((await a.dispatch(c)).xpDelta,0);
 const stale=await b.dispatch(cmd(b));assert.equal(stale.code,'CONFLICT');assert.equal(b.read().day.waterMl,500);
 assert.ok(db.calls.filter(c=>c.op==='update').every(c=>c.filters.some(([k])=>k==='revision')&&c.filters.some(([k])=>k==='user_id')));
});
test('P09 SDK contract: failed write retains confirmed state and pending command, no local fallback',async()=>{
 const db=fakeBackend(),s=await make(db);await s.signIn('a@example.test','test-password');const c=cmd(s);
 db.fail('update');const failed=await s.dispatch(c);assert.equal(failed.code,'NETWORK');assert.equal(s.status().phase,'offline');assert.equal(s.read().day.waterMl,0);assert.equal(s.read().xp,0);assert.equal(s.pending().id,c.id);
 const r=await s.dispatch(c);assert.equal(r.ok,true);assert.equal(s.read().day.waterMl,500);assert.equal(s.pending(),null);
});
test('read failure never initializes an empty cloud profile',async()=>{
 const db=fakeBackend(),s=await make(db);db.fail('read');assert.equal((await s.signIn('a@example.test','test-password')).code,'NETWORK');assert.equal(db.rows.size,0);assert.equal(db.calls.some(x=>x.op==='insert'),false);
 assert.equal((await s.refresh()).ok,true);assert.equal(db.rows.size,1);
});
test('late read after logout cannot restore private data',async()=>{
 const db=fakeBackend(),s=await make(db);await s.signIn('a@example.test','test-password');await s.dispatch(cmd(s));
 const release=db.holdNextRead(),read=s.refresh();await new Promise(r=>setImmediate(r));await s.signOut();release();assert.equal((await read).code,'AUTH');assert.equal(s.read().day,null);assert.equal(s.status().auth,'signedOut');
});
test('createStore rejects implicit mode, privileged keys and extra config fields',async()=>{
 await assert.rejects(createStore(),{code:'CONFIG'});
 for(const bad of [{url:'https://test.invalid',publishableKey:'sb_secret_no'},{...config,password:'no'},{...config,url:'http://test.invalid'}]) await assert.rejects(createStore({mode:'supabase',config:bad}),{code:'CONFIG'});
});
test('late timeout reconciliation never offers undo that could erase a newer revision',async()=>{
 const db=fakeBackend(),s=await make(db);await s.signIn('a@example.test','test-password');
 db.afterUpdate=row=>{db.afterUpdate=null;row.revision++;row.payload.days['2026-12-16'].entries.push({id:randomUUID(),kind:'protein',amount:30,time:null,note:'newer edit'});row.payload.commandIds.push(randomUUID());};
 db.fail('update',{after:true});const r=await s.dispatch(cmd(s));assert.equal(r.ok,true);assert.equal(r.revision,3);assert.equal(r.undoToken,null);assert.equal(r.xpDelta,0);assert.equal(s.read().day.proteinG,30);
});
test('logout waits for outstanding SDK login and clears its eventual session',async()=>{
 const db=fakeBackend(),client=db.client(),original=client.auth.signInWithPassword;let release;
 const held=new Promise(r=>release=r);client.auth.signInWithPassword=async args=>{await held;return original(args);};
 const s=await make(db,client),login=s.signIn('a@example.test','test-password');await new Promise(r=>setImmediate(r));const logout=s.signOut();release();assert.equal((await login).code,'AUTH');await logout;
 assert.equal((await client.auth.getSession()).data.session,null);assert.equal(s.status().auth,'signedOut');assert.equal(s.read().day,null);
});
test('confirmed cloud RESET deletes only own expected revision and ends local session',async()=>{
 const db=fakeBackend(),a=await make(db),b=await make(db);await a.signIn('a@example.test','test-password');await b.signIn('b@example.test','test-password');await a.dispatch(cmd(a));
 const r=await a.dispatch({...cmd(a),type:'RESET',payload:{confirm:true,targetAccount:'a'}});assert.equal(r.ok,true);assert.equal(r.revision,0);assert.equal(db.rows.has('a'),false);assert.equal(db.rows.has('b'),true);assert.equal(a.status().auth,'signedOut');assert.equal(a.read().day,null);
 const call=db.calls.find(c=>c.op==='delete');assert.deepEqual(call.filters,[['user_id','a'],['revision',2]]);
});
