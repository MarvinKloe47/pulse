import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createStore} from '../../dist/core/store.js';
import {memoryStorage} from '../../dist/core/adapters.js';
import {createExerciseEngine} from '../../dist/core/exercise-engine.js';
import {fakeBackend} from '../integration/fake-supabase.mjs';
import data from '../../dist/core/data/catalog-data.js';
const ok=async promise=>{const r=await promise;assert.equal(r.ok,true,JSON.stringify(r));return r;};
async function setup(){
 let now=new Date('2026-12-01T12:00:00');const storage=memoryStorage(),cache=memoryStorage(),clock=()=>now;
 const store=await createStore({mode:'local',storage,clock}),engine=await createExerciseEngine({store,cacheStorage:cache,clock});
 const send=(type,payload,date=store.read().date)=>store.dispatch({id:randomUUID(),revision:store.read().revision,date,type,payload});
 await ok(send('MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:true,mode:'diary'}));
 return {store,engine,storage,cache,clock,send,setDate:d=>now=new Date(d+'T12:00:00'),advance:ms=>now=new Date(now.getTime()+ms)};
}
test('licensed catalog includes all 62 original presets, offline names, sources and local-only images',async()=>{
 const s=await setup();assert.equal(s.engine.catalogStatus().count,675);assert.equal(data.entries.filter(e=>e.source.provider==='pulse').length,62);
 const original=execFileSync('git',['show','2b93cda1934f2d6b36a09c0c523e33226aac7755:dist/ui/views-movement.js'],{encoding:'utf8'}),presets=[];
 for(const group of original.matchAll(/group\('([^']+)',\s*`([^`]+)`\);/g))for(const line of group[2].trim().split('\n')){
  const [name,equipment,aliases,metric='kgReps']=line.trim().split('|');presets.push({name,equipment,metric,area:group[1],aliases});
 }
 assert.equal(presets.length,62);for(const [i,preset] of presets.entries()){const e=data.entries[i];assert.deepEqual([e.name,e.equipment,e.metric,e.muscleGroup],[preset.name,preset.equipment,preset.metric,preset.area]);assert.ok(e.searchTerms.includes(preset.aliases));}
 assert.ok(data.entries.every(e=>e.secondaryMuscles.every(m=>typeof m==='string'&&m.trim())));
 assert.equal(s.engine.search({query:'butterfly',muscleGroup:'Brust'}).items[0].name,'Butterfly');assert.ok(s.engine.search({query:'bench press'}).total>0);assert.ok(s.engine.search({query:'Rucken'}).total>0);assert.ok(s.engine.search({query:'Rücken'}).total>0);
 const images=data.entries.flatMap(e=>e.images);assert.equal(images.length,24);
 for(const image of images){assert.ok(image.license&&image.sourceUrl);assert.ok((await readFile(new URL('../../dist/core/'+image.url,import.meta.url))).length>0);}
 const manifest=JSON.parse(await readFile(new URL('../../dist/core/data/catalog-manifest.json',import.meta.url),'utf8'));
 const raw=(await readFile(new URL('../../dist/core/data/catalog.json',import.meta.url),'utf8')).trimEnd();assert.equal(createHash('sha256').update(raw).digest('hex'),manifest.normalizedSha256);
 const first=s.engine.search({limit:1}).items[0];first.name='mutation';assert.notEqual(s.engine.getExercise(first.id).name,'mutation');s.engine.dispose();
});
test('all catalog entries can be selected and persisted by the common data validator',async()=>{
 const s=await setup(),session=await ok(s.engine.startSession({sportId:'gym',title:'Katalogprüfung'}));
 for(let offset=0;offset<data.entries.length;offset+=100)await ok(s.engine.addExercises(session.sessionId,data.entries.slice(offset,offset+100).map(e=>e.id)));
 assert.equal(s.engine.drafts()[0].blocks.length,675);assert.equal(s.store.read().movement.exercises.length,675);assert.equal(s.store.read().xp,0);s.engine.dispose();
});
test('favorites, custom descriptions and deduplicated multi-selection persist without public health cache',async()=>{
 const s=await setup(),id=s.engine.search({query:'Butterfly',limit:1}).items[0].id;
 await ok(s.engine.setFavorite(id,true));await ok(s.engine.saveExercise({id:'mine',name:'Eigene Übung',area:'Schulter',equipment:'Band',metric:'reps',archived:false,description:'PRIVATE_ENGINE_MARKER'}));
 const session=await ok(s.engine.startSession({sportId:'gym'})),commandId=randomUUID();await ok(s.engine.addExercises(session.sessionId,[id,'mine',id],{id:commandId}));await ok(s.engine.addExercises(session.sessionId,[id,'mine',id],{id:commandId}));assert.equal(s.engine.drafts()[0].blocks.length,2);
 assert.equal(s.engine.search({favoritesOnly:true}).total,1);assert.throws(()=>s.engine.selection(['unknown']),{code:'INVALID'});
 const reloaded=await createStore({mode:'local',storage:s.storage,clock:s.clock}),other=await createExerciseEngine({store:reloaded,cacheStorage:s.cache,clock:s.clock});assert.deepEqual(other.favorites(),[id]);assert.equal(other.getExercise('mine').description,'PRIVATE_ENGINE_MARKER');
 assert.ok(!s.cache.getItem('pulse-public-exercise-catalog-v1').includes('PRIVATE_ENGINE_MARKER'));assert.ok(!s.store.exportJSON().includes('data/images/'));s.engine.dispose();other.dispose();
});
test('debounced draft, persisted rest timer, timestamp duration and template restart keep values separate',async()=>{
 const s=await setup(),created=await ok(s.engine.startSession({sportId:'gym',title:'Training'})),id=created.sessionId;
 await ok(s.engine.addExercises(id,[s.engine.search({query:'Butterfly',limit:1}).items[0].id]));let draft=s.engine.drafts()[0],revision=s.store.read().revision;
 const a=s.engine.scheduleDraft({...draft,note:'a'},{delayMs:1000}),b=s.engine.scheduleDraft({...draft,note:'latest',minutes:100},{delayMs:1000});await ok(s.engine.flushDraft(id));await ok(a);await ok(b);assert.equal(s.store.read().revision,revision+1);assert.equal(s.engine.drafts()[0].note,'latest');
 await ok(s.engine.startRestTimer(id,120));s.advance(45000);assert.equal(s.engine.restTimer(id).remainingSeconds,75);assert.equal(s.engine.duration(id).elapsedSeconds,45);
 const reload=await createStore({mode:'local',storage:s.storage,clock:s.clock}),resumed=await createExerciseEngine({store:reload,cacheStorage:s.cache,clock:s.clock});assert.equal(resumed.restTimer(id).remainingSeconds,75);s.advance(100000);assert.equal(resumed.restTimer(id).running,false);resumed.dispose();
 await ok(s.engine.stopRestTimer(id));draft=s.engine.drafts()[0];draft.blocks[0].sets[0]={id:'done',kind:'work',done:true,kg:'15.5',reps:10};await ok(s.engine.saveDraft(draft));
 await ok(s.engine.finishSession(id,{minutes:30,saveTemplate:{id:'template',version:1,title:'Training',sportId:'gym',physio:false}}));assert.equal(s.engine.volume({sessionId:id}).volumeKgReps,'155');assert.equal(s.store.read().xp,50);
 const next=await ok(s.engine.startSession({templateRef:{id:'template',version:1}}));const fresh=s.engine.drafts().find(d=>d.id===next.sessionId);assert.equal(fresh.blocks[0].sets[0].kg,null);assert.equal(fresh.blocks[0].sets[0].done,false);assert.equal(fresh.pain,null);assert.equal(s.engine.recent()[0].lastUsed.sessionId,id);s.engine.dispose();
});
test('history and personal bests strictly separate equipment, metric, warmups and draft values',async()=>{
 const s=await setup();await ok(s.engine.saveExercise({id:'own',name:'Butterfly',area:'Brust',equipment:'Maschine 04',metric:'kgReps',archived:false}));
 async function finish(equipment,sets){const start=await ok(s.engine.startSession({sportId:'gym',title:'Brust'}));await ok(s.engine.addExercises(start.sessionId,['own']));const d=s.engine.drafts().find(d=>d.id===start.sessionId);d.blocks[0].equipmentConfig=equipment;d.blocks[0].sets=sets;await ok(s.engine.saveDraft(d));await ok(s.engine.finishSession(start.sessionId,{minutes:20}));return start.sessionId;}
 const first=await finish('Maschine 04',[{id:'a',kind:'work',done:true,kg:'10.125',reps:8},{id:'b',kind:'work',done:true,kg:'9.5',reps:10},{id:'warm',kind:'warmup',done:true,kg:'999',reps:99}]);
 s.setDate('2026-12-02');const second=await finish('Maschine 05',[{id:'c',kind:'work',done:true,kg:'100',reps:10}]);
 assert.equal(s.engine.volume({sessionId:first}).volumeKgReps,'176');assert.equal(s.engine.volume().volumeKgReps,'1176');assert.equal(s.engine.personalBests('own').maxWeightKg,'10.125');assert.equal(s.engine.personalBests('own').maxSetVolumeKgReps,'95');assert.equal(s.engine.lastValues('own').sessionId,first);assert.equal(s.engine.lastValues('own',{equipment:'Maschine 05'}).sessionId,second);assert.equal(s.engine.personalBests('own',{metric:'holdSec'}).maxWeightKg,null);
 const entry=s.store.read().day.entries.find(e=>e.id===second);await ok(s.send('DELETE',{entryId:entry.id}));assert.equal(s.engine.personalBests('own',{equipment:'Maschine 05'}).maxWeightKg,null);s.engine.dispose();
});
test('offline refresh and broken/quota cache preserve usable bundled catalog; search never sends queries',async()=>{
 const s=await setup();let requests=[];const e=await createExerciseEngine({store:s.store,cacheStorage:memoryStorage(),fetcher:async(url,options)=>{requests.push({url,options});throw Error('offline');}});
 e.search({query:'PRIVATE_PAIN_QUERY'});assert.equal(requests.length,0);assert.equal((await e.refreshCatalog()).code,'NETWORK');assert.equal(e.catalogStatus().count,675);assert.equal(e.catalogStatus().offline,true);assert.ok(!requests[0].url.includes('PRIVATE'));assert.equal(requests[0].options.credentials,'omit');
 const cache=memoryStorage();cache.setItem('pulse-public-exercise-catalog-v1','{broken');const fallback=await createExerciseEngine({store:s.store,cacheStorage:cache});assert.equal(fallback.catalogStatus().count,675);e.dispose();fallback.dispose();s.engine.dispose();
 const quota=await createExerciseEngine({store:s.store,cacheStorage:{getItem:()=>null,setItem(){throw Error('quota');}}});assert.equal(quota.catalogStatus().error,'CACHE_FULL');assert.equal(quota.search({query:'Butterfly'}).total>0,true);quota.dispose();
});
test('queued draft conflict does not silently rebase or retry and manual resolution is explicit',async()=>{
 const s=await setup(),session=await ok(s.engine.startSession({sportId:'gym',title:'Entwurf'})),other=await createStore({mode:'local',storage:s.storage,clock:s.clock});
 const pending=s.engine.scheduleDraft({...s.engine.drafts()[0],note:'mine'},{delayMs:1000});const theirs=other.read().movement.drafts[0];theirs.note='other';await ok(other.dispatch({id:randomUUID(),revision:other.read().revision,date:other.read().date,type:'SESSION_SAVE',payload:{session:theirs}}));
 await ok(s.store.refresh()); // A background reload must not rebase the queued edit.
 assert.equal((await s.engine.flushDraft(session.sessionId)).code,'CONFLICT');assert.equal((await pending).code,'CONFLICT');assert.equal(s.engine.pendingDraft(session.sessionId).note,'mine');assert.equal(s.store.read().movement.drafts[0].note,'other');
 const merged={...s.store.read().movement.drafts[0],note:'reviewed'};await ok(s.engine.saveDraft(merged,{revision:s.store.read().revision}));assert.equal(s.engine.drafts()[0].note,'reviewed');s.engine.dispose();
});

test('engine command undo, stale revisions and non-weight records retain exact semantics',async()=>{
 const s=await setup(),id=s.engine.search({query:'Butterfly',limit:1}).items[0].id;
 const favorite=await ok(s.engine.setFavorite(id,true));await ok(s.send('UNDO',{token:favorite.undoToken}));assert.deepEqual(s.engine.favorites(),[]);
 const revision=s.store.read().revision;await ok(s.engine.setFavorite(id,true));assert.equal((await s.engine.setFavorite(id,false,{revision})).code,'CONFLICT');assert.deepEqual(s.engine.favorites(),[id]);
 await ok(s.engine.saveExercise({id:'run',name:'Lauf',area:'Ausdauer',equipment:'Bahn',metric:'distanceTime',archived:false}));
 const {sessionId}=await ok(s.engine.startSession({sportId:'gym',title:'Lauf'})),addId=randomUUID(),finishId=randomUUID();await ok(s.engine.addExercises(sessionId,['run'],{id:addId}));const d=s.engine.drafts()[0];d.blocks[0].sets=[{id:'run-work',kind:'work',done:true,seconds:300,metres:1000},{id:'run-warm',kind:'warmup',done:true,seconds:10,metres:1000}];await ok(s.engine.saveDraft(d));await ok(s.engine.finishSession(sessionId,{minutes:10},{id:finishId}));
 const finishedRevision=s.store.read().revision;assert.equal((await ok(s.engine.finishSession(sessionId,{minutes:10},{id:finishId}))).xpDelta,0);await ok(s.engine.addExercises(sessionId,['run'],{id:addId}));assert.equal(s.store.read().revision,finishedRevision);
 const stopped=await ok(s.engine.startSession({sportId:'gym',title:'Abbruch'})),stopId=randomUUID();await ok(s.engine.discardSession(stopped.sessionId,{id:stopId}));const stoppedRevision=s.store.read().revision;await ok(s.engine.discardSession(stopped.sessionId,{id:stopId}));assert.equal(s.store.read().revision,stoppedRevision);
 const best=s.engine.personalBests('run');assert.equal(best.fastestPaceSecondsPerKm,300);assert.equal(best.maxSeconds,300);assert.equal(best.maxMetres,1000);assert.equal(best.maxWeightKg,null);assert.equal(s.engine.volume({sessionId}).volumeKgReps,null);assert.equal(s.engine.duration(sessionId).elapsedSeconds,600);s.engine.dispose();
});
test('extended state is Supabase-adapter compatible and logout cancels scheduled private draft',async()=>{
 const backend=fakeBackend(),options={mode:'supabase',config:{url:'https://test.invalid',publishableKey:'sb_publishable_fake'},client:backend.client()};
 const store=await createStore(options);await ok(store.signIn('a@example.invalid','test-password'));const engine=await createExerciseEngine({store,cacheStorage:memoryStorage()});await ok(store.dispatch({id:randomUUID(),revision:store.read().revision,date:store.read().date,type:'MOVEMENT_SETTINGS',payload:{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:false,mode:'diary'}}));
 const id=engine.search({query:'Butterfly',limit:1}).items[0].id;await ok(engine.setFavorite(id,true));const session=await ok(engine.startSession({sportId:'gym',title:'Cloud compatibility'}));await ok(engine.addExercises(session.sessionId,[id]));await ok(engine.startRestTimer(session.sessionId,90));
 const second=await createStore({...options,client:backend.client()});await ok(second.signIn('a@example.invalid','test-password'));assert.deepEqual(second.read().movement.favorites,[id]);assert.equal(second.read().movement.drafts[0].restTimer.seconds,90);
 const pending=engine.scheduleDraft({...engine.drafts()[0],note:'do not transfer'},{delayMs:1000});await ok(store.signOut());assert.equal((await pending).code,'AUTH');await ok(store.signIn('b@example.invalid','test-password'));assert.equal(engine.drafts().length,0);assert.deepEqual(engine.favorites(),[]);engine.dispose();
});
test('seven documented days gate proposal, preserve physio approval, edited plan and source conflicts',async()=>{
 const s=await setup();await ok(s.engine.saveExercise({id:'gymex',name:'Brust',area:'Brust',equipment:'04',metric:'kgReps',archived:false}));await ok(s.engine.saveExercise({id:'phyex',name:'Wade',area:'Wade',equipment:'Matte',metric:'reps',archived:false}));
 async function training(physio=false,type='workout'){
  const start=await ok(s.engine.startSession({sportId:physio?null:'gym',physio,title:physio?'Physio':'Brusttraining',type}));await ok(s.engine.addExercises(start.sessionId,[physio?'phyex':'gymex']));const d=s.engine.drafts()[0];d.blocks[0].sets=[{id:randomUUID(),kind:'work',done:true,...(physio?{reps:15}:{kg:'20',reps:10})}];if(physio)d.pain={leftBefore:0,rightBefore:null};await ok(s.engine.saveDraft(d));await ok(s.engine.finishSession(d.id,{minutes:15}));
 }
 await training();for(let n=2;n<=6;n++){s.setDate(`2026-12-0${n}`);if(n===3)await training(true,'therapy');else if(n===5)await training(false,'match');else await ok(s.send('REST',{rest:true}));}
 assert.equal(s.engine.weekProposal().eligible,false);s.setDate('2026-12-07');await ok(s.send('ADD',{entry:{id:randomUUID(),kind:'water',amount:250,time:null,note:''}}));assert.equal(s.engine.weekProposal().eligible,false);
 s.setDate('2026-12-08');await ok(s.send('REST',{rest:true}));const xp=s.store.read().xp;await ok(s.engine.buildWeekProposal());let proposed=s.engine.weekProposal().proposal;assert.equal(proposed.items.find(i=>i.physio).selected,false);assert.ok(!JSON.stringify(proposed).includes('leftBefore'));assert.ok(proposed.items.every(i=>i.blocks.every(b=>b.sets===undefined)));
 let items=structuredClone(proposed.items);items.find(i=>i.sourceDate==='2026-12-08').weekday=1;items.find(i=>i.physio).selected=true;
 assert.equal((await s.engine.activateWeekPlan({proposalId:proposed.id,items,effectiveFrom:'2026-12-14'})).code,'INVALID');items.find(i=>i.physio).physioApproved=true;
 await ok(s.engine.saveWeekProposal({proposalId:proposed.id,items}));const id=randomUUID();await ok(s.engine.activateWeekPlan({proposalId:proposed.id,items,effectiveFrom:'2026-12-14'},{id}));await ok(s.engine.activateWeekPlan({proposalId:proposed.id,items,effectiveFrom:'2026-12-14'},{id}));assert.equal(s.store.read().xp,xp);assert.equal(s.engine.weekPlan('2026-12-14').occurrences.filter(i=>i.physio).length,1);assert.equal(s.store.read('2026-12-15').day.entries.length,0);
 await ok(s.send('MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:false,mode:'diary'}));assert.equal(s.engine.weekPlan('2026-12-14').occurrences.filter(i=>i.physio).length,0);await ok(s.send('MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:true,mode:'diary'}));assert.equal(s.engine.weekPlan('2026-12-14').occurrences.filter(i=>i.physio).length,0);
 const first=s.store.read('2026-12-01').day.entries[0];await ok(s.send('EDIT',{entry:{...first,amount:20}},'2026-12-01'));assert.equal(s.engine.weekProposal().stale,true);assert.equal((await s.engine.activateWeekPlan({proposalId:proposed.id,items,effectiveFrom:'2026-12-21',replaceConfirmed:true})).code,'CONFLICT');
 const exported=s.store.exportJSON();assert.equal(s.store.inspectImport(exported).ok,true);await ok(s.send('RESET',{confirm:true,targetAccount:'local'}));await ok(s.send('IMPORT',{json:exported,confirm:true,targetAccount:'local'}));assert.equal(s.engine.favorites().length,0);assert.equal(s.engine.weekPlan('2026-12-14').plan.id,id);s.engine.dispose();
});
