import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createStore} from '../../dist/core/store.js';
import {memoryStorage} from '../../dist/core/adapters.js';
const clock=()=>new Date('2026-12-16T12:00:00');
async function setup(){const s=await createStore({mode:'local',storage:memoryStorage(),clock});return {s,send:async(type,payload)=>{const r=await s.dispatch({id:randomUUID(),revision:s.read().revision,date:'2026-12-16',type,payload});assert.equal(r.ok,true,JSON.stringify(r));return r;}};}
test('editable plan retains other weekdays; immutable daily snapshot is independent',async()=>{
 const {s,send}=await setup();const p=s.editablePlan();p.plan.slots=[{id:'thursday',area:'evening',label:'Donnerstag',time:null,weekdays:[4]}];p.plan.active.push('evening');await send('PLAN',p);
 assert.equal(s.read().plan.slots.length,0);assert.equal(s.editablePlan().plan.slots.length,1);
 const edit=s.editablePlan();edit.plan.waterMl=2500;await send('PLAN',edit);assert.equal(s.read('2026-12-17').plan.slots[0].id,'thursday');
});
test('entry.details alias, unfinished title, explicit template metadata, SESSION_STOP and undo',async()=>{
 const {s,send}=await setup();await send('MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:true,mode:'diary'});
 const ex={id:'ex',name:'Butterfly',area:'Brust',equipment:'04',metric:'kgReps',archived:false};await send('EXERCISE_SAVE',ex);
 const session={id:'session',date:'2026-12-16',sportId:'gym',physio:false,title:'',type:'workout',startedAt:null,minutes:null,note:'',blocks:[{id:'block',exerciseId:'ex',exercise:ex,sets:[{id:'set',kind:'work',done:false,kg:null,reps:null}]}]};
 await send('SESSION_SAVE',{session});await send('SESSION_STOP',{sessionId:'session',status:'discarded'});assert.equal(s.read().movement.drafts.length,0);
 session.title='Brusttraining';session.blocks[0].sets[0]={id:'set',kind:'work',done:true,kg:'15.5',reps:10};await send('SESSION_SAVE',{session});
 await send('SESSION_FINISH',{sessionId:'session',minutes:30,saveTemplate:{id:'template',version:1,title:session.title,sportId:'gym',physio:false}});
 const e=s.read().day.entries[0];assert.deepEqual(e.details,e.session);assert.equal(e.details.title,session.title);
 const r=await send('EDIT',{entry:{...e,amount:45}});assert.equal(s.read().day.entries[0].details.minutes,45);
 await send('UNDO',{token:r.undoToken});assert.equal(s.read().day.entries[0].details.minutes,30);
 const exported=JSON.parse(s.exportJSON());assert.equal(exported.payload.days['2026-12-16'].entries[0].details,undefined);
});
test('numeric DOMException code maps to STORAGE; recoverable error never marks payload corrupt',async()=>{
 const storage=memoryStorage(),s=await createStore({mode:'local',storage,clock}),set=storage.setItem;
 storage.setItem=()=>{throw new DOMException('Quota','QuotaExceededError');};
 const r=await s.dispatch({id:randomUUID(),revision:s.read().revision,date:'2026-12-16',type:'ADD',payload:{entry:{id:randomUUID(),kind:'water',amount:500,time:null,note:''}}});
 assert.equal(r.code,'STORAGE');assert.equal(s.status().error,'STORAGE');assert.equal(s.read().error,null);assert.equal(s.read().xp,0);storage.setItem=set;
});
test('legacy supplement without quantity can be skipped without invented stock consumption',async()=>{
 const {s,send}=await setup();const edit=s.editablePlan();edit.plan.active.push('supplement');edit.plan.slots=[{id:'old',area:'supplement',label:'Alter Termin',time:null,weekdays:[1,2,3,4,5,6,7],legacy:true}];await send('PLAN',edit);
 await send('INTAKE',{slotId:'old',status:'skipped',amount:null,time:null});assert.equal(s.read().quests.supplement,true);assert.equal(s.read().products.length,0);
});
test('paused list areas are excluded from weekly planned/completed counts',async()=>{
 const {s,send}=await setup();const edit=s.editablePlan();edit.plan.active.push('evening');edit.plan.slots=[{id:'step',area:'evening',label:'Meine Routine',time:null,weekdays:[1,2,3,4,5,6,7]}];await send('PLAN',edit);
 const paused=s.editablePlan();paused.plan.active=['water'];await send('PLAN',paused);const summary=s.weekSummary();assert.equal(summary.listPlanned,0);assert.equal(summary.listCompleted,0);
});
