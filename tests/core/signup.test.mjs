import {createStore} from '../../dist/core/store.js';
import assert from 'node:assert/strict';
import test from 'node:test';
const config={url:'https://test.supabase.co',publishableKey:'sb_publishable_fake'};
const user={id:'12345678-1234-4123-a123-123456789012',email:'demo@example.invalid'};
const register=store=>store.signUp(user.email,'dummy-input');
function setup(signUp){
 let row=null;
 const api={select(){return api},eq(){return api},maybeSingle(){return {data:row}},insert(v){row=v;return api}};
 return createStore({mode:'supabase',config,client:{auth:{getSession:()=>({data:{session:null}}),signUp},from:()=>api}});
}
test('confirmation pending keeps profile inaccessible',async()=>{
 const store=await setup(()=>({data:{user,session:null}}));
 assert.equal((await register(store)).confirmationRequired,true);
 assert.equal(store.status().auth,'signedOut');
 assert.equal(store.read().profile,null);
});
test('immediate login initializes profile',async()=>{
 const store=await setup(()=>({data:{session:{user}}}));
 assert.equal((await register(store)).ok,true);
 assert.equal(store.status().auth,'signedIn');
 assert.ok(store.read().profile);
});
for(const [error,code] of [[{status:429},'RATE_LIMIT'],[{code:'signup_disabled'},'SIGNUP_DISABLED'],[{code:'weak_password'},'WEAK_PASSWORD'],[{code:'email_address_not_authorized'},'MAIL_RESTRICTED']]){
 test(code,async()=>{const store=await setup(()=>({error}));assert.equal((await register(store)).code,code);assert.equal(store.status().auth,'signedOut')});
}
test('network failure permits retry',async()=>{const store=await setup(()=>{throw Error()});assert.equal((await register(store)).code,'NETWORK');assert.equal(store.status().phase,'ready')});
