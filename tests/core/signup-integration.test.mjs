import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStore} from '../../dist/core/store.js';
import {fakeBackend} from '../integration/fake-supabase.mjs';
import {memoryStorage} from '../../dist/core/adapters.js';
const config={url:'https://test.invalid',publishableKey:'sb_publishable_fake'};
test('signup validates before SDK call; local mode never registers',async()=>{
 const backend=fakeBackend(),client=backend.client();let calls=0;client.auth.signUp=async()=>{calls++;return {data:{user:{id:'a'},session:null}};};
 const s=await createStore({mode:'supabase',config,client});assert.equal((await s.signUp('','12345678')).code,'INVALID');assert.equal((await s.signUp('a@example.invalid','short')).code,'INVALID');assert.equal(calls,0);
 const local=await createStore({mode:'local',storage:memoryStorage()});assert.equal((await local.signUp('a@example.invalid','dummy-input')).code,'AUTH');
});
test('pending signup does not initialize a row and concurrent double submit is rejected',async()=>{
 const backend=fakeBackend(),client=backend.client();let release;const gate=new Promise(r=>release=r);client.auth.signUp=async()=>{await gate;return {data:{session:null,user:{id:'a'}}};};
 const s=await createStore({mode:'supabase',config,client}),first=s.signUp('a@example.invalid','dummy-input');assert.equal((await s.signUp('a@example.invalid','dummy-input')).code,'AUTH');release();await first;assert.equal(backend.rows.size,0);assert.equal(s.read().day,null);
});
test('logout while signup is pending cannot restore a session or private row',async()=>{
 const backend=fakeBackend(),client=backend.client();let release;const gate=new Promise(r=>release=r);client.auth.signUp=async()=>{await gate;const login=await client.auth.signInWithPassword({email:'a@example.invalid',password:'test-password'});return {data:login.data};};
 const s=await createStore({mode:'supabase',config,client}),signup=s.signUp('a@example.invalid','dummy-input');const logout=s.signOut();release();assert.equal((await signup).code,'AUTH');await logout;assert.equal(s.status().auth,'signedOut');assert.equal((await client.auth.getSession()).data.session,null);assert.equal(backend.rows.size,0);
});
for(const [error,code] of [[{code:'email_address_invalid'},'INVALID_EMAIL'],[{status:503},'NETWORK'],[{name:'AuthRetryableFetchError'},'NETWORK'],[{status:422},'SIGNUP_FAILED']]){
 test(`signup error ${code}`,async()=>{const client=fakeBackend().client();client.auth.signUp=async()=>({error});const s=await createStore({mode:'supabase',config,client});assert.equal((await s.signUp('a@example.invalid','dummy-input')).code,code);assert.equal(s.read().profile,null);});
}
test('unconfirmed email login is explained without reporting network failure',async()=>{
 const client=fakeBackend().client();client.auth.signInWithPassword=async()=>({error:{code:'email_not_confirmed',status:400}});const s=await createStore({mode:'supabase',config,client});assert.equal((await s.signIn('a@example.invalid','dummy-input')).code,'EMAIL_UNCONFIRMED');assert.equal(s.status().phase,'ready');
});
