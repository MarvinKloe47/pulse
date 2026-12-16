import {assert,fail,clone,integer,entryValid,freezePlan,quests,versionAt,dayEmpty} from './model.js';
import {productValid,profileValid,planValid,decimal,decimalString,settingsValid,exerciseValid,templateValid,sessionValid,blocksValid} from './validation.js';
import {applyExerciseCommand} from './exercise-commands.js';

const upsert = (arr,item) => {const i=arr.findIndex(x=>x.id===item.id);if(i<0)arr.push(clone(item));else arr[i]=clone(item);};
const consumed = (i,product,date,anchor) => i?.status==='taken'&&i.inventoryAnchor===anchor&&(!product.stockSince||date>=product.stockSince)?decimal(i.amount,product.unit,false):0;
export function updateTodayPlan(p,today) {
 const d=p.days[today];if(!d)return;
 const old=clone(d.plan), completed=quests(p,today), next=freezePlan(p,today);
 // Documented slots retain their names, amount and product, even after a plan change.
 const saved=old.slots.filter(s=>d.checked.includes(s.id)||d.intakes.some(i=>i.slotId===s.id&&i.status!=='open'));
 next.slots=next.slots.map(s=>saved.find(x=>x.id===s.id)??s);next.slots.push(...saved.filter(s=>!next.slots.some(x=>x.id===s.id)));
 for(const [a,done] of Object.entries(completed))if(done&&!next.active.includes(a))next.active.push(a);
 d.plan=next;d.profile=clone(p.profile);
}
export function setPlanVersion(p,today) {
 const h={effectiveFrom:today,plan:clone(p.plan),profile:clone(p.profile)};
 p.planHistory=p.planHistory.filter(v=>v.effectiveFrom!==today);p.planHistory.push(h);p.planHistory.sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom));
}
export function applyCommand(p,c,{today,now,timezone}) {
 const v=c.payload??{}, date=c.date;
 const d=p.days[date]??=({...dayEmpty(),plan:freezePlan(p,date),profile:clone(versionAt(p,date).profile)});
 const movement=p.movement;
 switch(c.type) {
 case 'ADD': {
  entryValid(v.entry);assert(!d.entries.some(e=>e.id===v.entry.id));assert(!d.rest||['water','protein'].includes(v.entry.kind),'CONFLICT');
  d.entries.push({...clone(v.entry),createdAt:now.toISOString(),timezone});break;
 }
 case 'EDIT': {
  delete v.entry.details; // derived snapshot alias; canonical details remain in session
  entryValid(v.entry);const i=d.entries.findIndex(e=>e.id===v.entry.id);assert(i>=0);
  assert(!d.rest||['water','protein'].includes(v.entry.kind),'CONFLICT');
  const old=d.entries[i];
  if(old.session) {assert(old.kind===v.entry.kind);v.entry.session={...clone(old.session),minutes:v.entry.amount,note:v.entry.note,pain:v.entry.physio??old.session.pain};}
  d.entries[i]={...old,...clone(v.entry)};break;
 }
 case 'DELETE': {const e=d.entries.find(e=>e.id===v.entryId),draft=movement.drafts.find(s=>s.id===v.entryId&&s.date===date);assert(e||draft);d.entries=d.entries.filter(e=>e.id!==v.entryId);movement.drafts=movement.drafts.filter(s=>s.id!==v.entryId);break;}
 case 'CHECK': {
  const slot=d.plan.slots.find(s=>s.id===v.slotId);assert(slot&&typeof v.done==='boolean');
  // Only legacy supplement checks are reversible here. New intake always uses INTAKE.
  assert(slot.area==='evening'||slot.legacy===true);
  d.checked=d.checked.filter(x=>x!==v.slotId);if(v.done)d.checked.push(v.slotId);break;
 }
 case 'REST': assert(typeof v.rest==='boolean');assert(!v.rest||!d.entries.some(e=>['training','sport','physio'].includes(e.kind)),'CONFLICT');d.rest=v.rest;break;
 case 'PLAN': {
  assert(date===today);profileValid(v.profile);
  const stepIds=new Set((v.plan?.routines??[]).flatMap(r=>r.steps.map(s=>s.id)));
  v.plan.slots=v.plan.slots.filter(s=>!stepIds.has(s.id));planValid(v.plan,p.products);
  p.profile=clone(v.profile);p.plan=clone(v.plan);
  const enabled=movement.settings.sports.length||movement.settings.physioEnabled;
  p.plan.active=p.plan.active.filter(a=>a!=='movement');if(enabled)p.plan.active.push('movement');
  setPlanVersion(p,today);updateTodayPlan(p,today);break;
 }
 case 'PRODUCT_SAVE': {
  assert(date===today);productValid(v.product);const old=p.products.find(x=>x.id===v.product.id);
  if(!old&&v.product.stock!==null&&v.product.stockSince===null)v.product.stockSince=date;
  if(old) {
   const history=p.inventoryEvents.some(e=>e.productId===old.id)||Object.values(p.days).some(d=>d.intakes.some(i=>i.productId===old.id));
   assert(!history||old.unit===v.product.unit,'CONFLICT');
   assert(old.stock===v.product.stock&&old.stockSince===v.product.stockSince);
  }
  upsert(p.products,v.product);if(!old&&v.product.stock!==null)p.inventoryEvents.push({id:c.id,productId:v.product.id,date,delta:decimal(v.product.stock,v.product.unit),kind:'initial'});
  break;
 }
 case 'STOCK': {
  assert(date===today);const product=p.products.find(x=>x.id===v.productId);assert(product);
  assert(['add','count','unknown'].includes(v.mode));const old=decimal(product.stock,product.unit);
  let next=null;
  if(v.mode!=='unknown') {const n=decimal(v.amount,product.unit,false);assert(v.mode!=='add'||old!==null);next=v.mode==='add'?old+n:n;decimal(decimalString(next),product.unit,false);}
  product.stock=next===null?null:decimalString(next);
  if(v.mode!=='add')product.stockSince=date;
  p.inventoryEvents.push({id:c.id,productId:product.id,date,delta:next===null?0:next-(old??0),kind:v.mode});break;
 }
 case 'INTAKE': {
  const slot=d.plan.slots.find(s=>s.id===v.slotId&&s.area==='supplement');assert(slot);
  if(slot.legacy&&!slot.productId){
   assert(['skipped','open'].includes(v.status)&&v.amount===null);
   d.intakes=d.intakes.filter(i=>i.slotId!==slot.id);d.intakes.push({slotId:slot.id,productId:null,status:v.status,amount:null,time:v.time});
   d.checked=d.checked.filter(x=>x!==slot.id);break;
  }
  assert(slot.productId);
  const product=p.products.find(x=>x.id===slot.productId);assert(product?.kind==='supplement');assert(['taken','skipped','open'].includes(v.status));
  const anchor=[...p.inventoryEvents].reverse().find(e=>e.productId===product.id&&['initial','count','unknown'].includes(e.kind))?.id??null;
  const item={slotId:v.slotId,productId:product.id,status:v.status,amount:v.status==='taken'?v.amount:null,time:v.time,inventoryAnchor:anchor};
  if(v.status==='taken')assert(decimal(v.amount,product.unit,false)>0);else assert(v.amount===null);
  const old=d.intakes.find(i=>i.slotId===slot.id);
  const delta=consumed(old,product,date,anchor)-consumed(item,product,date,anchor);
  if(product.stock!==null) {const next=decimal(product.stock,product.unit)+delta;assert(next>=0,'STOCK_LOW');product.stock=decimalString(next);}
  d.intakes=d.intakes.filter(i=>i.slotId!==slot.id);d.intakes.push(item);
  d.checked=d.checked.filter(x=>x!==slot.id);if(v.status==='taken')d.checked.push(slot.id);
  p.inventoryEvents.push({id:c.id,productId:product.id,date,delta,kind:'intake',slotId:slot.id});break;
 }
 case 'MOVEMENT_SETTINGS': {
  assert(date===today);settingsValid(v);
  if(movement.weekPlan)for(const item of movement.weekPlan.items)if(item.physio&&!v.physioEnabled||item.kind==='session'&&!item.physio&&!v.sports.some(s=>s.id===item.sportId))item.disabledFrom??=today;
  movement.settings=clone(v);p.profile.setupComplete=true;
  p.plan.active=p.plan.active.filter(a=>a!=='movement');if(v.sports.length||v.physioEnabled)p.plan.active.push('movement');
  setPlanVersion(p,today);updateTodayPlan(p,today);break;
 }
 case 'EXERCISE_SAVE': exerciseValid(v);upsert(movement.exercises,v);break;
 case 'TEMPLATE_SAVE': {
  templateValid(v,movement);const existing=movement.templates.filter(x=>x.id===v.id);
  assert(v.version===Math.max(0,...existing.map(x=>x.version))+1,'CONFLICT');movement.templates.push(clone(v));break;
 }
 case 'SESSION_SAVE': {
  sessionValid(v.session,movement);assert(v.session.date===date);
  assert(!d.entries.some(e=>e.id===v.session.id),'CONFLICT');
  assert(!movement.drafts.some(s=>s.id===v.session.id&&s.date!==date),'CONFLICT');
  assert(v.session.physio?movement.settings.physioEnabled:movement.settings.sports.some(s=>s.id===v.session.sportId));
  upsert(movement.drafts,v.session);break;
 }
 case 'SESSION_FINISH': {
  const session=movement.drafts.find(s=>s.id===v.sessionId&&s.date===date);assert(session);
  assert(session.title.trim());
  assert(integer(v.minutes,1440));assert(!d.rest,'CONFLICT');blocksValid(session.blocks,movement.exercises,{session:true,finish:true});
  session.minutes=v.minutes;
  const kind=session.physio?'physio':movement.settings.sports.find(s=>s.id===session.sportId)?.kind==='gym'?'training':'sport';
  assert(!d.entries.some(e=>e.id===session.id),'CONFLICT');
  const e={id:session.id,kind,amount:v.minutes,time:now.toTimeString().slice(0,5),note:session.note,session:clone(session),createdAt:now.toISOString(),timezone};
  if(session.pain)e.physio=clone(session.pain);d.entries.push(e);movement.drafts=movement.drafts.filter(x=>x.id!==session.id);
  if(v.saveTemplate) {
   // Caller supplies explicit template metadata; actual values and checked sets never become targets.
   assert(typeof v.saveTemplate==='object');const t=clone(v.saveTemplate);t.blocks=session.blocks.map(({sets,...b})=>({...b,setCount:Math.max(1,Math.min(100,sets.length))}));
   templateValid(t,movement);assert(t.version===Math.max(0,...movement.templates.filter(x=>x.id===t.id).map(x=>x.version))+1,'CONFLICT');movement.templates.push(t);
  }
  break;
 }
 case 'SESSION_STOP': {
  assert(v.status==='discarded');assert(movement.drafts.some(s=>s.id===v.sessionId&&s.date===date));
  movement.drafts=movement.drafts.filter(s=>s.id!==v.sessionId);break;
 }
 default: if(!applyExerciseCommand(p,c,{today,now,timezone}))fail('INVALID');
 }
 return p;
}
export function alerts(p) {
 return p.products.filter(x=>!x.archived&&x.stock!==null&&x.lowAt!==null&&decimal(x.stock,x.unit)<=decimal(x.lowAt,x.unit)).map(x=>({productId:x.id,state:decimal(x.stock,x.unit)===0?'empty':'low',firstShortDate:null}));
}
export function sessionFromTemplate(template,{id,date,startedAt=null}) {
 return {id,date,templateRef:{id:template.id,version:template.version},sportId:template.sportId,physio:template.physio,title:template.title,type:template.physio?'therapy':'workout',startedAt,minutes:null,note:'',blocks:template.blocks.map(b=>({...clone(b),sets:[]}))};
}
export function sessionFromPrevious(session,{id,date,startedAt=null}) {
 return {...clone(session),id,date,startedAt,minutes:null,note:'',pain:undefined,blocks:session.blocks.map((b,bi)=>({...clone(b),sets:b.sets.map((s,i)=>({id:`${id}-${bi}-${i}`,kind:s.kind,done:false,kg:null,reps:null,seconds:null,metres:null}))}))};
}
