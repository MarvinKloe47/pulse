import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createStore} from '../../dist/core/store.js';
import {memoryStorage} from '../../dist/core/adapters.js';
import {createExerciseEngine} from '../../dist/core/exercise-engine.js';
import {fakeBackend} from '../integration/fake-supabase.mjs';
const fly='pulse:9c65fa02cf2596fff811',cable='pulse:a0dffd0c6f8798812355';
const ok=async p=>{const r=await p;assert.equal(r.ok,true,JSON.stringify(r));return r;};
async function setup(){let now=new Date('2026-12-01T12:00:00');const clock=()=>now,storage=memoryStorage(),store=await createStore({mode:'local',storage,clock}),engine=await createExerciseEngine({store,clock,cacheStorage:memoryStorage()});
 const send=(type,payload,date=store.read().today)=>store.dispatch({id:randomUUID(),revision:store.read().revision,date,type,payload});
 await ok(send('MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:true,mode:'diary'}));return {store,engine,storage,send,date:d=>now=new Date(d+'T12:00:00')};}
async function draft(s){const {sessionId}=await ok(s.engine.startSession({sportId:'gym',title:'Brust'}));await ok(s.engine.addExercises(sessionId,[fly]));const d=s.engine.drafts()[0],b=d.blocks[0];b.equipmentConfig='Maschine 04';b.sets=[{id:'done',kind:'work',done:true,kg:'35',reps:12},{id:'open1',kind:'work',done:false,kg:null,reps:null},{id:'open2',kind:'work',done:false,kg:null,reps:null}];await ok(s.engine.saveDraft(d));return d;}
test('T06 Butterfly occupied: atomic split, exact snapshots, empty replacement, unchanged template, retry and undo',async()=>{
 const s=await setup(),d=await draft(s),before=structuredClone(d.blocks[0]);const commandId=randomUUID();
 const swapped=await ok(s.engine.replaceOpenSets(d.id,before.id,cable,{id:commandId,revision:s.store.read().revision}));assert.equal(swapped.replacedSetCount,2);assert.equal(swapped.sourceBlock.equipmentConfig,'Maschine 04');assert.deepEqual(swapped.sourceBlock.sets,[before.sets[0]]);assert.equal(swapped.replacementBlock.equipmentConfig,'Kabelzug');assert.ok(swapped.replacementBlock.sets.every(x=>!x.done&&x.kg===null&&x.reps===null));assert.equal(s.engine.templates().length,0);
 const revision=s.store.read().revision;const retry=await ok(s.engine.replaceOpenSets(d.id,before.id,cable,{id:commandId,revision:1}));assert.equal(retry.replacementBlock.id,swapped.replacementBlock.id);assert.equal(s.store.read().revision,revision);
 await ok(s.send('UNDO',{token:swapped.undoToken}));assert.deepEqual(s.engine.drafts()[0].blocks,[before]);s.engine.dispose();
});
test('open values require explicit confirmation; no pending/conflicting values are lost',async()=>{
 const s=await setup(),d=await draft(s);d.blocks[0].sets[1].kg='22.5';const pending=s.engine.scheduleDraft(d,{delayMs:2000});
 const denied=await s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable);assert.equal(denied.reason,'OPEN_VALUES');await ok(pending);assert.equal(s.engine.drafts()[0].blocks[0].sets[1].kg,'22.5');
 const old=s.store.read().revision;await ok(s.engine.setFavorite(fly,true));assert.equal((await s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable,{revision:old,confirmDiscardValues:true})).code,'CONFLICT');
 const r=await ok(s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable,{confirmDiscardValues:true}));assert.equal(r.replacementBlock.sets[0].kg,null);
 const updated=s.engine.drafts()[0];updated.blocks[1].sets[0].kg='10';await ok(s.engine.saveDraft(updated));assert.equal((await s.send('UNDO',{token:r.undoToken})).code,'EXPIRED');assert.equal(s.engine.drafts()[0].blocks[1].sets[0].kg,'10');s.engine.dispose();
});
test('all-done block is a no-op; replacement before any done keeps ordering; unknown IDs rejected',async()=>{
 const s=await setup(),d=await draft(s);d.blocks[0].sets=d.blocks[0].sets.slice(0,1);await ok(s.engine.saveDraft(d));const revision=s.store.read().revision;const r=await ok(s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable));assert.equal(r.unchanged,true);assert.equal(s.store.read().revision,revision);
 d.blocks[0].sets[0].done=false;await ok(s.engine.saveDraft(d));assert.equal((await s.engine.replaceOpenSets(d.id,d.blocks[0].id,'missing')).code,'INVALID');await ok(s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable,{confirmDiscardValues:true}));assert.equal(s.engine.drafts()[0].blocks.length,1);s.engine.dispose();
});
test('curated movement variants are distinct from muscle matches; physio recommendations suppressed',async()=>{
 const s=await setup(),r=s.engine.alternatives(fly);assert.ok(r.comparable.some(x=>x.exercise.id===cable));assert.ok(r.other.some(x=>x.exercise.name==='Bankdrücken'));assert.ok(!r.comparable.some(x=>x.exercise.name==='Bankdrücken'));assert.ok(r.comparable.every(x=>x.relationship==='movement-variant'&&x.reason.includes('Armführung')));
 assert.deepEqual(s.engine.alternatives(fly,{physio:true}),{comparable:[],other:[],disabled:true});assert.equal(s.engine.alternatives(fly,{equipment:'Kabelzug'}).comparable.length,1);s.engine.dispose();
});
test('legacy ID mapping is explicit; modified devices and own same-name exercises are never merged',async()=>{
 const s=await setup();assert.equal(s.engine.getExercise('cat-butterfly').catalogId,fly);assert.ok(s.engine.alternatives('cat-butterfly').comparable.some(x=>x.exercise.id===cable));
 await ok(s.engine.saveExercise({id:'mine',name:'Butterfly',area:'Brust',equipment:'Maschine',metric:'kgReps',archived:false}));assert.equal(s.engine.alternatives('mine').comparable.length,0);
 await ok(s.engine.saveExercise({id:'cat-butterfly',name:'Eigenes Gerät',area:'Bein',equipment:'Band',metric:'reps',archived:false}));assert.equal(s.engine.getExercise('cat-butterfly').images.length,0);assert.equal(s.engine.alternatives('cat-butterfly').comparable.length,0);assert.equal(s.engine.getExercise('cat-unknown'),null);s.engine.dispose();
});
test('T09 three logged days produce calendar review, not automatic proposal; manual proposal export survives',async()=>{
 const s=await setup();for(const date of ['2026-12-01','2026-12-03','2026-12-05']){s.date(date);await ok(s.send('REST',{rest:true}));}s.date('2026-12-07');assert.equal(s.engine.trainingReview().eligible,false);s.date('2026-12-08');assert.equal(s.engine.trainingReview().eligible,true);assert.equal(s.engine.trainingReview().elapsedDays,7);assert.equal(s.engine.weekProposal().eligible,false);assert.equal((await s.engine.buildWeekProposal()).code,'INVALID');
 await ok(s.engine.buildManualWeekProposal({sourceDates:['2026-12-01','2026-12-03','2026-12-05']}));assert.equal(s.engine.weekProposal().proposal.sourceDates.length,3);assert.equal(s.store.inspectImport(s.store.exportJSON()).ok,true);assert.equal(s.engine.weekPlan().plan,null);s.engine.dispose();
});
test('history returns own snapshots and separates warmups, equipment and replacement; reload preserves split',async()=>{
 const s=await setup(),d=await draft(s);await ok(s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable));const reload=await createStore({mode:'local',storage:s.storage});assert.equal(reload.read().movement.drafts[0].blocks.length,2);reload.dispose();
 await ok(s.engine.finishSession(d.id,{minutes:30}));assert.equal(s.engine.trainingHistory().length,1);assert.equal(s.engine.exerciseHistory(fly,{equipment:'Maschine 04'})[0].workSets[0].kg,'35');assert.equal(s.engine.lastValues(cable),null);assert.equal(s.engine.exerciseHistory(fly,{equipment:'Maschine 05'}).length,0);
 const h=s.engine.trainingHistory();h[0].session.title='Changed';assert.equal(s.engine.trainingHistory()[0].session.title,'Brust');s.engine.dispose();
});

test('conflicted scheduled input blocks swapping; independent tab values remain intact',async()=>{
 const s=await setup(),d=await draft(s),other=await createStore({mode:'local',storage:s.storage});const pending=s.engine.scheduleDraft({...d,note:'LOCAL_UNSAVED'},{delayMs:2000});const changed=other.read().movement.drafts[0];changed.note='OTHER_COMMITTED';await ok(other.dispatch({id:randomUUID(),revision:other.read().revision,date:d.date,type:'SESSION_SAVE',payload:{session:changed}}));
 assert.equal((await s.engine.replaceOpenSets(d.id,d.blocks[0].id,cable)).code,'CONFLICT');assert.equal((await pending).code,'CONFLICT');assert.equal(s.engine.pendingDraft(d.id).note,'LOCAL_UNSAVED');assert.equal(s.engine.drafts()[0].blocks.length,1);assert.equal(s.engine.drafts()[0].note,'OTHER_COMMITTED');s.engine.dispose();other.dispose();
});

test('Supabase boundary: swap network failure retains state; same ID retry writes exactly once and another client reads it',async()=>{
 const backend=fakeBackend(),options={mode:'supabase',config:{url:'https://test.invalid',publishableKey:'sb_publishable_fake'},client:backend.client()};const store=await createStore(options);await ok(store.signIn('a@example.invalid','test-password'));const engine=await createExerciseEngine({store,cacheStorage:memoryStorage()});const send=(type,payload)=>store.dispatch({id:randomUUID(),revision:store.read().revision,date:store.read().today,type,payload});await ok(send('MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:false,mode:'diary'}));const s={store,engine},d=await draft(s),id=randomUUID();backend.fail('update');assert.equal((await engine.replaceOpenSets(d.id,d.blocks[0].id,cable,{id})).code,'NETWORK');assert.equal(engine.drafts()[0].blocks.length,1);
 await ok(engine.replaceOpenSets(d.id,d.blocks[0].id,cable,{id}));const revision=store.read().revision;await ok(engine.replaceOpenSets(d.id,d.blocks[0].id,cable,{id}));assert.equal(store.read().revision,revision);
 const second=await createStore({...options,client:backend.client()});await ok(second.signIn('a@example.invalid','test-password'));assert.equal(second.read().movement.drafts[0].blocks.length,2);engine.dispose();store.dispose();second.dispose();
});
