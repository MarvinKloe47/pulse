import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createStore} from '../../dist/core/store.js';
import {memoryStorage} from '../../dist/core/adapters.js';

const options=(storage=memoryStorage())=>({mode:'local',storage,clock:()=>new Date('2026-12-16T12:00:00')});
const command=(s,type,payload,date='2026-12-16',extra={})=>s.dispatch({id:randomUUID(),revision:s.read().revision,date,type,payload,...extra});
const ok=async p=>{const r=await p;assert.equal(r.ok,true,JSON.stringify(r));return r;};
const entry=(kind='water',amount=500)=>({id:randomUUID(),kind,amount,time:'08:00',note:''});
const product=(unit='g',stock='10.5')=>({id:'creatine',kind:'supplement',name:'Testprodukt',brand:'',form:'Pulver',labelText:'Selbst erfasster Etiketttext',source:'',strengthText:'',unit,pack:null,stock,stockSince:'2026-12-16',lowAt:'5',warnDays:null,archived:false});
async function setupProduct(s,p=product()) {
 await ok(command(s,'PRODUCT_SAVE',{product:p}));
 const plan=s.read().plan;plan.active.push('supplement');plan.slots=[{id:'dose',area:'supplement',label:'Morgens',time:'08:00',weekdays:[1,2,3,4,5,6,7],productId:p.id,amount:'1.5'}];
 if(p.unit==='Kapsel')plan.slots[0].amount='1';
 await ok(command(s,'PLAN',{profile:s.read().profile,plan}));
}
test('P05: decimal stock, duplicate ID, edit, withdrawal, skip, restock, reload and inventory cutoff',async()=>{
 const opts=options(),s=await createStore(opts);await setupProduct(s);
 const c={id:randomUUID(),revision:s.read().revision,date:'2026-12-16',type:'INTAKE',payload:{slotId:'dose',status:'taken',amount:'1.5',time:'09:00'}};
 await ok(s.dispatch(c));assert.equal(s.read().products[0].stock,'9');assert.equal(s.read().xp,50);
 await ok(s.dispatch(c));assert.equal(s.read().products[0].stock,'9');
 await ok(command(s,'INTAKE',{...c.payload,amount:'1'}));assert.equal(s.read().products[0].stock,'9.5');
 await ok(command(s,'INTAKE',{slotId:'dose',status:'open',amount:null,time:null}));assert.equal(s.read().products[0].stock,'10.5');assert.equal(s.read().xp,0);
 await ok(command(s,'INTAKE',{slotId:'dose',status:'skipped',amount:null,time:null}));assert.equal(s.read().products[0].stock,'10.5');assert.equal(s.read().xp,50);
 assert.equal((await command(s,'INTAKE',{...c.payload,amount:'11'})).code,'STOCK_LOW');assert.equal(s.read().products[0].stock,'10.5');
 await ok(command(s,'INTAKE',c.payload));await ok(command(s,'STOCK',{productId:'creatine',mode:'count',amount:'5'}));
 await ok(command(s,'INTAKE',{slotId:'dose',status:'open',amount:null,time:null}));assert.equal(s.read().products[0].stock,'5','No refund of consumption preceding inventory');
 await ok(command(s,'STOCK',{productId:'creatine',mode:'add',amount:'30'}));assert.equal(s.read().products[0].stock,'35');
 const reload=await createStore(opts);assert.equal(reload.read().products[0].stock,'35');assert.equal(reload.read().xp,0);
});
test('piece fractions, unit change with history, unknown stock and stock undo',async()=>{
 const s=await createStore(options());await setupProduct(s,product('Kapsel','4'));
 assert.equal((await command(s,'INTAKE',{slotId:'dose',status:'taken',amount:'0.5',time:null})).code,'INVALID');
 assert.equal(s.read().alerts[0].state,'low');
 const r=await ok(command(s,'STOCK',{productId:'creatine',mode:'add',amount:'30'}));assert.equal(s.read().products[0].stock,'34');assert.equal(s.read().alerts.length,0);
 await ok(command(s,'UNDO',{token:r.undoToken}));assert.equal(s.read().products[0].stock,'4');
 await ok(command(s,'STOCK',{productId:'creatine',mode:'unknown',amount:null}));
 await ok(command(s,'INTAKE',{slotId:'dose',status:'taken',amount:'10',time:null}));assert.equal(s.read().products[0].stock,null);
 const p=s.read().products[0];p.unit='g';assert.equal((await command(s,'PRODUCT_SAVE',{product:p})).code,'CONFLICT');
});
test('P06: routine persists progress, optional steps, XP revoked and plan history frozen',async()=>{
 const opts=options(),s=await createStore(opts);const plan=s.read().plan;plan.active.push('evening');plan.routines=[{id:'r',name:'Mein Abend',time:null,weekdays:[1,2,3,4,5,6,7],steps:[1,2,3].map(n=>({id:`step${n}`,title:`Schritt ${n}`,productId:null,productName:n===1?'Meine Pflege':null,note:'',seconds:null,required:n!==3}))}];
 await ok(command(s,'PLAN',{profile:s.read().profile,plan}));
 await ok(command(s,'CHECK',{slotId:'step1',done:true}));const reload=await createStore(opts);assert.deepEqual(reload.read().day.checked,['step1']);assert.equal(reload.read().xp,0);
 await ok(command(reload,'CHECK',{slotId:'step2',done:true}));assert.equal(reload.read().xp,50);
 await ok(command(reload,'CHECK',{slotId:'step1',done:false}));assert.equal(reload.read().xp,0);
 const before=reload.read();const next=before.plan;next.routines[0].steps[1].title='Neu';next.waterMl=2500;
 await ok(command(reload,'PLAN',{profile:before.profile,plan:next}));assert.equal(reload.read().plan.slots.find(s=>s.id==='step2').label,'Schritt 2');
});
test('P07/P08: draft, immutable template, completed session, reuse empty values and pain zero',async()=>{
 const opts=options(),s=await createStore(opts);
 await ok(command(s,'MOVEMENT_SETTINGS',{sports:[{id:'gym',name:'Fitnessstudio',kind:'gym'}],physioEnabled:true,mode:'diary'}));
 const exercise={id:'butterfly',name:'Butterfly',area:'Brust',equipment:'Maschine 04',metric:'kgReps',archived:false};
 await ok(command(s,'EXERCISE_SAVE',exercise));
 const session={id:'training1',date:'2026-12-16',sportId:'gym',physio:false,title:'Brusttraining',type:'workout',startedAt:null,minutes:null,note:'',blocks:[{exerciseId:exercise.id,exercise,side:'both',pause:null,sets:[{id:'set1',kind:'work',done:true,kg:'15.5',reps:10}]}]};
 await ok(command(s,'SESSION_SAVE',{session}));assert.equal(s.read().xp,0);
 const reloaded=await createStore(opts);assert.equal(reloaded.read().movement.drafts[0].blocks[0].sets[0].kg,'15.5');
 const finish={sessionId:'training1',minutes:30,saveTemplate:{id:'chest',version:1,title:'Brusttraining',sportId:'gym',physio:false}};
 const c={id:randomUUID(),revision:reloaded.read().revision,date:'2026-12-16',type:'SESSION_FINISH',payload:finish};await ok(reloaded.dispatch(c));await ok(reloaded.dispatch(c));
 assert.equal(reloaded.read().day.minutes,30);assert.equal(reloaded.read().xp,50);assert.equal(reloaded.read().movement.templates.length,1);
 const fresh=reloaded.sessionFromPrevious('2026-12-16','training1',{id:'training2',date:'2026-12-16'});assert.equal(fresh.blocks[0].sets[0].done,false);assert.equal(fresh.blocks[0].sets[0].kg,null);
 const fromTemplate=reloaded.sessionFromTemplate({id:'chest',version:1},{id:'training3',date:'2026-12-16'});assert.deepEqual(fromTemplate.blocks[0].sets,[]);
 await ok(command(reloaded,'ADD',{entry:{...entry('physio',15),physio:{leftBefore:0,rightBefore:null}}}));assert.equal(reloaded.read().xp,50);
 assert.equal((await command(reloaded,'ADD',{entry:{...entry('physio',15),physio:{rightBefore:11}}})).code,'INVALID');
 await ok(command(reloaded,'MOVEMENT_SETTINGS',{sports:[],physioEnabled:false,mode:'diary'}));assert.equal(reloaded.read().day.minutes,45);assert.equal(reloaded.read().xp,50);
 assert.equal((await command(reloaded,'REST',{rest:true})).code,'CONFLICT');
});
test('P10/A11: actual supplied pulse1 fixture migrates once, preserves orphan checks and original',async()=>{
 const raw=readFileSync(new URL('../../contract/pulse1.json',import.meta.url),'utf8'),storage=memoryStorage();storage.setItem('pulse1',raw);
 const s=await createStore(options(storage));const d=s.read('2026-02-03');assert.equal(d.day.waterMl,500);assert.equal(d.day.proteinG,25);assert.equal(d.day.minutes,15);assert.equal(d.day.entries[2].kind,'physio');assert.equal(d.day.checked.length,3);assert.equal(d.xp,0);assert.equal(storage.getItem('pulse1'),raw);
 const second=await createStore(options(storage));assert.deepEqual(second.read('2026-02-03'),d);
 assert.equal(second.read('2026-02-04').day.entries.length,0);
});
test('confirmed replace, target account, backup, strict import rejection, reset clears legacy',async()=>{
 const opts=options(),s=await createStore(opts);await ok(command(s,'ADD',{entry:entry()}));const exported=s.exportJSON();assert.equal(s.inspectImport(exported).ok,true);
 assert.equal((await command(s,'IMPORT',{json:exported,confirm:true,targetAccount:'wrong'})).code,'INVALID');
 const bad=JSON.parse(exported);bad.payload.days['2026-12-16'].entries[0].amount=-1;
 assert.equal(s.inspectImport(JSON.stringify(bad)).ok,false);
 assert.equal(s.inspectImport('{"password":"private"}').ok,false);
 await ok(command(s,'RESET',{confirm:true,targetAccount:'local'}));assert.equal(s.read().xp,0);
 await ok(command(s,'IMPORT',{json:exported,confirm:true,targetAccount:'local'}));assert.equal(s.read().day.waterMl,500);assert.ok(opts.storage.getItem('pulse2-backup'));
 await ok(command(s,'RESET',{confirm:true,targetAccount:'local'}));assert.equal(opts.storage.getItem('pulse2-backup'),null);assert.equal(opts.storage.getItem('pulse1'),null);
});
test('corrupt storage only permits raw export, confirmed recovery; storage quota keeps old data',async()=>{
 const storage=memoryStorage();storage.setItem('pulse2','{bad');const s=await createStore(options(storage));assert.equal(s.status().error,'CORRUPT');assert.equal(s.exportJSON(),'{bad');assert.equal(storage.getItem('pulse2'),'{bad');
 await ok(command(s,'RESET',{confirm:true,targetAccount:'local'}));assert.equal(s.read().xp,0);
 const original=storage.getItem('pulse2'),set=storage.setItem;storage.setItem=()=>{throw new Error('QuotaExceeded');};
 assert.equal((await command(s,'ADD',{entry:entry()})).code,'STORAGE');assert.equal(s.read().day.waterMl,0);assert.equal(storage.getItem('pulse2'),original);storage.setItem=set;
});
test('stale tab reloads rather than overwrites; immutable snapshots and future denial',async()=>{
 const opts=options(),a=await createStore(opts),b=await createStore(opts);await ok(command(a,'ADD',{entry:entry()}));
 const r=await command(b,'ADD',{entry:entry('protein',30)});assert.equal(r.code,'CONFLICT');assert.equal(b.read().day.waterMl,500);assert.equal(b.read().day.proteinG,0);
 const copy=a.read();copy.day.entries.length=0;assert.equal(a.read().day.entries.length,1);
 assert.equal((await command(a,'ADD',{entry:entry()},'2026-12-17')).code,'FUTURE');
});
test('XP ceiling, removing last entry, idempotency after undo, rest and midnight confirmation',async()=>{
 let now=new Date('2026-12-16T23:59:00');const s=await createStore({...options(),clock:()=>now});
 const e=entry(),c={id:randomUUID(),revision:s.read().revision,date:'2026-12-16',type:'ADD',payload:{entry:e}};
 const r=await ok(s.dispatch(c));await ok(command(s,'UNDO',{token:r.undoToken}));await ok(s.dispatch(c));assert.equal(s.read().day.waterMl,0);
 now=new Date('2026-12-17T00:01:00');
 assert.equal((await command(s,'ADD',{entry:entry()},'2026-12-16',{openedOn:'2026-12-16'})).code,'CONFLICT');
 await ok(command(s,'ADD',{entry:entry(),confirmDate:true},'2026-12-16',{openedOn:'2026-12-16'}));assert.equal(s.read().day.waterMl,0);assert.equal(s.read('2026-12-16').day.waterMl,500);
});
