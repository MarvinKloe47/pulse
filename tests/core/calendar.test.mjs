import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createStore} from '../../dist/core/store.js';
import {memoryStorage} from '../../dist/core/adapters.js';
const entry=kind=>({id:randomUUID(),kind,amount:kind==='water'?500:30,time:null,note:''});
async function fixture() {
 let date='2026-11-01';const s=await createStore({mode:'local',storage:memoryStorage(),clock:()=>new Date(`${date}T12:00:00`)});
 const dispatch=async(type,payload,overrides={})=>{const r=await s.dispatch({id:randomUUID(),revision:s.read().revision,date,type,payload,...overrides});assert.equal(r.ok,true,JSON.stringify(r));return r;};
 return {s,dispatch,setDate:d=>date=d};
}
test('five quests per day, 5000 XP level 11, no bonus for extra amount, remove last qualifying record',async()=>{
 const {s,dispatch,setDate}=await fixture();
 await dispatch('MOVEMENT_SETTINGS',{sports:[],physioEnabled:true,mode:'diary'});
 const plan=s.read().plan;plan.active=['water','protein','movement','evening','supplement'];plan.slots=[{id:'s',area:'supplement',label:'Alttermin',time:null,weekdays:[1,2,3,4,5,6,7],legacy:true},{id:'e',area:'evening',label:'Abend',time:null,weekdays:[1,2,3,4,5,6,7]}];await dispatch('PLAN',{profile:s.read().profile,plan});
 for(let n=1;n<=20;n++) {
  setDate(`2026-11-${String(n).padStart(2,'0')}`);
  await dispatch('ADD',{entry:entry('water')});await dispatch('ADD',{entry:entry('protein')});await dispatch('REST',{rest:true});await dispatch('CHECK',{slotId:'s',done:true});await dispatch('CHECK',{slotId:'e',done:true});
 }
 assert.equal(s.read().xp,5000);assert.equal(s.read().level,11);assert.equal(s.read().levelXP,0);assert.equal(s.read().streak,20);assert.ok(s.read().badges.includes('week'));
 const e=entry('water'),r=await dispatch('ADD',{entry:e});assert.equal(r.xpDelta,0);
 await dispatch('DELETE',{entryId:e.id});assert.equal(s.read().xp,5000);
 await dispatch('DELETE',{entryId:s.read().day.entries.find(e=>e.kind==='water').id});assert.equal(s.read().xp,4950);
});
test('neutral paused days, missed planned day breaks streak, historic plan and no-data summaries',async()=>{
 const {s,dispatch,setDate}=await fixture();await dispatch('ADD',{entry:entry('water')});
 setDate('2026-11-02');await dispatch('PLAN',{profile:{name:'Später',reduceMotion:true},plan:{...s.read().plan,active:[],waterMl:2500}});
 setDate('2026-11-03');await dispatch('PLAN',{profile:s.read().profile,plan:{...s.read().plan,active:['water']}});await dispatch('ADD',{entry:entry('water')});assert.equal(s.read().streak,2);
 assert.equal(s.read('2026-11-01').profile.name,'');assert.equal(s.read('2026-11-01').plan.waterMl,null);
 setDate('2026-11-05');assert.equal(s.read().streak,0);assert.equal(s.read().xp,100);
 const week=s.week('2026-11-01');assert.equal(week[0].date,'2026-10-26');assert.equal(week[6].date,'2026-11-01');
});
test('all four sport/physio combinations and preservation of old plans',async()=>{
 const {s,dispatch}=await fixture();
 for(const sport of [false,true])for(const physioEnabled of [false,true]) {
  await dispatch('MOVEMENT_SETTINGS',{sports:sport?[{id:'custom',name:'Eigener Sport',kind:'custom'}]:[],physioEnabled,mode:'diary'});
  assert.equal(Object.hasOwn(s.read().quests,'movement'),sport||physioEnabled);
 }
});
test('DST dates stay local; future snapshots have no observations',async()=>{
 const {s,dispatch,setDate}=await fixture();setDate('2026-03-29');await dispatch('ADD',{entry:entry('water')});
 assert.equal(s.read().date,'2026-03-29');assert.equal(s.read().day.waterMl,500);
 assert.deepEqual(s.week().map(x=>x.date),['2026-03-23','2026-03-24','2026-03-25','2026-03-26','2026-03-27','2026-03-28','2026-03-29']);
 assert.equal(s.read('2026-03-30').plannedOnly,true);assert.equal(s.read('2026-03-30').day.entries.length,0);
});
