import {assert,integer,text,validDate,entryValid,empty,uuid} from './model.js';
export const id = s => text(s,100)&&s.length>0;
const bool = v => typeof v==='boolean';
export const unique = arr => Array.isArray(arr)&&arr.length<=100000&&new Set(arr.map(x=>x&&typeof x==='object'?x.id:x)).size===arr.length;
const keys = (v,allowed) => {assert(v&&typeof v==='object'&&!Array.isArray(v));assert(Object.keys(v).every(k=>allowed.includes(k)));};
export function noCredentials(v,depth=0) {
 assert(depth<40);if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)) {
  assert(!/^(password|access_token|refresh_token|service_role|secret|publishableKey|authorization|__proto__|constructor|prototype)$/i.test(k));noCredentials(x,depth+1);
 }
}
export function decimal(v,unit,nullable=true) {
 if(v===null&&nullable)return null;
 assert(typeof v==='string'&&/^(0|[1-9]\d{0,8})(\.\d{1,3})?$/.test(v));
 const parts=v.split('.'), n=Number(parts[0])*1000+Number((parts[1]??'').padEnd(3,'0'));
 assert(!['Kapsel','Tablette'].includes(unit)||n%1000===0);return n;
}
export const decimalString = n => String(n/1000);
export function productValid(p) {
 keys(p,['id','kind','name','brand','form','labelText','source','strengthText','unit','pack','stock','stockSince','lowAt','warnDays','archived']);
 assert(id(p.id)&&['care','supplement'].includes(p.kind)&&text(p.name,100)&&p.name.trim());
 for(const k of ['brand','form','labelText','source','strengthText']) assert(text(p[k],k==='labelText'?4000:500));
 assert((p.kind==='care'&&p.unit===null)||['g','ml','Kapsel','Tablette'].includes(p.unit));
 for(const k of ['pack','stock','lowAt']) decimal(p[k],p.unit);
 assert(p.stockSince===null||validDate(p.stockSince));assert(p.warnDays===null||integer(p.warnDays,365,0));assert(bool(p.archived));
}
export function profileValid(p) { keys(p,['name','reduceMotion','setupComplete']);assert(text(p.name,100)&&bool(p.reduceMotion));assert(p.setupComplete===undefined||bool(p.setupComplete)); }
const timeValid = t => t===null||typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const schedule = s => {assert(timeValid(s.time)&&unique(s.weekdays)&&s.weekdays.every(w=>integer(w,7)));};
export function planValid(p,products,{frozen=false}={}) {
 keys(p,['waterMl','proteinG','active','slots','routines']);
 for(const k of ['waterMl','proteinG'])assert(p[k]===null||integer(p[k]));
 assert(unique(p.active)&&p.active.every(a=>['water','protein','supplement','movement','evening'].includes(a)));
 assert(unique(p.slots));p.routines??=[];assert(unique(p.routines));
 const all=new Set();
 for(const s of p.slots) {
  keys(s,['id','area','label','time','weekdays','productId','amount','required','productName','unit','legacy','title','note','seconds']);
  assert(id(s.id)&&!all.has(s.id));all.add(s.id);assert(['evening','supplement'].includes(s.area)&&text(s.label,100));
  if(!frozen) schedule(s);
  if(s.productId!=null)assert(products.some(x=>x.id===s.productId));
  if(s.amount!=null) {const product=products.find(x=>x.id===s.productId);assert(product?.kind==='supplement');assert(decimal(s.amount,product.unit,false)>0);}
 }
 for(const r of p.routines) {
  keys(r,['id','name','time','weekdays','steps']);
  assert(id(r.id)&&text(r.name,100)&&r.name.trim());schedule(r);assert(unique(r.steps)&&r.steps.some(s=>s.required));
  for(const s of r.steps) {
   keys(s,['id','title','productId','productName','note','seconds','required']);
   // Frozen plans contain materialized routine slots with the same stable step IDs.
   assert(id(s.id)&&(frozen||!all.has(s.id)));all.add(s.id);
   assert(text(s.title,100)&&s.title.trim()&&text(s.note)&&bool(s.required));
   assert(s.productId===null||products.some(p=>p.id===s.productId));
   assert(s.productName===undefined||s.productName===null||text(s.productName,100));
   assert(s.seconds===null||integer(s.seconds,86400));
  }
 }
}
export function exerciseValid(e) {
 keys(e,['id','name','area','equipment','metric','archived','catalogId','nameDe','nameEn','searchTerms','muscleGroup','secondaryMuscles','description','descriptionEn','source','licenses','translationStatus','metricSource']);assert(id(e.id)&&text(e.name,100)&&e.name.trim()&&text(e.area,100)&&text(e.equipment,100)&&bool(e.archived));
 assert(['kgReps','reps','holdSec','durationSec','distanceTime'].includes(e.metric));
 for(const field of ['catalogId','nameDe','nameEn','muscleGroup','translationStatus','metricSource'])if(e[field]!==undefined)assert(text(e[field],200));
 for(const field of ['description','descriptionEn'])if(e[field]!==undefined)assert(text(e[field],12000));
 for(const field of ['searchTerms','secondaryMuscles'])if(e[field]!==undefined)assert(Array.isArray(e[field])&&e[field].length<=100&&e[field].every(s=>text(s,1000)));
 if(e.source!==undefined){keys(e.source,['provider','id','url','version']);for(const field of ['provider','id','url','version'])assert(text(e.source[field],2000));assert(safeURL(e.source.url));}
 if(e.licenses!==undefined){assert(Array.isArray(e.licenses)&&e.licenses.length<=10);for(const l of e.licenses){keys(l,['name','url','author','sourceUrl','modified']);assert(text(l.name,200)&&text(l.author,2000)&&safeURL(l.url)&&safeURL(l.sourceUrl)&&bool(l.modified));}}
}
function safeURL(s){try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&s.length<=2000;}catch{return false;}}
export function blocksValid(blocks,exercises,{session=false,finish=false}={}) {
 assert(Array.isArray(blocks)&&blocks.length<=1000);
 const setIds=new Set();
 const blockIds=new Set();
 for(const b of blocks) {
  keys(b,['id','exerciseId','exercise','side','targets','pause','equipmentConfig','setCount',...(session?['sets']:[])]);
  if(b.id!==undefined){assert(id(b.id)&&!blockIds.has(b.id));blockIds.add(b.id);}
  assert(id(b.exerciseId)&&exercises.some(e=>e.id===b.exerciseId));exerciseValid(b.exercise);
  assert(b.exercise.id===b.exerciseId);
  if(b.side!=null)assert(['left','right','both'].includes(b.side));
  if(b.equipmentConfig!=null)assert(text(b.equipmentConfig,100));
  if(b.setCount!==undefined)assert(integer(b.setCount,100));
  if(b.pause!=null)assert(integer(b.pause,86400,0));
  if(b.targets!=null){keys(b.targets,['kg','reps','seconds','metres']);if(b.targets.kg!=null)decimal(b.targets.kg,'kg',false);for(const k of ['reps','seconds','metres'])if(b.targets[k]!=null)assert(integer(b.targets[k],999999));}
  if(session) {
   assert(Array.isArray(b.sets));
   for(const s of b.sets) {
    keys(s,['id','kind','done','kg','reps','seconds','metres']);
    assert(id(s.id)&&!setIds.has(s.id));setIds.add(s.id);assert(['warmup','work'].includes(s.kind)&&bool(s.done));
    if(s.kg!=null)decimal(s.kg,'kg',false);
    for(const k of ['reps','seconds','metres'])if(s[k]!=null)assert(integer(s[k],999999));
    if((finish||s.done)&&s.done) {
     const metric=b.exercise.metric;
     if(metric==='kgReps')assert(s.kg!=null&&s.reps!=null);
     if(metric==='reps')assert(s.reps!=null);
     if(['holdSec','durationSec','distanceTime'].includes(metric))assert(s.seconds!=null);
     if(metric==='distanceTime')assert(s.metres!=null);
    }
   }
  }
 }
}
export function settingsValid(s) {
 keys(s,['sports','physioEnabled','mode']);
 assert(s&&unique(s.sports)&&bool(s.physioEnabled)&&s.mode==='diary');
 for(const x of s.sports){keys(x,['id','name','kind']);assert(id(x.id)&&text(x.name,100)&&x.name.trim()&&['gym','football','endurance','custom'].includes(x.kind));}
}
export function templateValid(t,movement) {
 keys(t,['id','version','title','sportId','physio','blocks','confirmedPhysio']);
 assert(id(t.id)&&integer(t.version)&&text(t.title,100)&&t.title.trim()&&bool(t.physio));
 assert(t.physio?t.sportId===null:id(t.sportId));
 if(t.physio)assert(t.confirmedPhysio===true);
 blocksValid(t.blocks,movement.exercises);
}
export function sessionValid(s,movement) {
 keys(s,['id','date','templateRef','occurrenceId','sportId','physio','title','type','startedAt','minutes','blocks','pain','note','restTimer']);
 assert(id(s.id)&&validDate(s.date)&&text(s.title,100)&&bool(s.physio));
 assert(['workout','practice','match','individual','therapy'].includes(s.type));
 assert(s.physio?s.sportId===null:id(s.sportId));
 assert(s.minutes===null||integer(s.minutes,1440));assert(text(s.note));
 assert(s.startedAt===null||typeof s.startedAt==='string'&&!isNaN(Date.parse(s.startedAt)));
 assert(s.occurrenceId==null);if(s.templateRef!=null){keys(s.templateRef,['id','version']);assert(movement.templates.some(t=>t.id===s.templateRef.id&&t.version===s.templateRef.version));}
 if(s.pain)for(const k of Object.keys(s.pain)) {assert(['leftBefore','rightBefore','leftAfter','rightAfter'].includes(k));assert(s.pain[k]===null||integer(s.pain[k],10,0));}
 if(s.restTimer!=null){const t=s.restTimer;keys(t,['id','startedAt','endsAt','seconds']);assert(id(t.id)&&integer(t.seconds,3600));assert(typeof t.startedAt==='string'&&typeof t.endsAt==='string'&&Number.isFinite(Date.parse(t.startedAt))&&Date.parse(t.endsAt)-Date.parse(t.startedAt)===t.seconds*1000);}
 blocksValid(s.blocks,movement.exercises,{session:true});
}
export function weekItemsValid(items,m){
 assert(unique(items)&&items.length<=100);
 for(const i of items){
  keys(i,['id','sourceDate','sourceId','weekday','title','kind','sportId','physio','selected','physioApproved','blocks','time','disabledFrom']);
  assert(id(i.id)&&(i.sourceDate===null||validDate(i.sourceDate))&&(i.sourceId===null||id(i.sourceId))&&integer(i.weekday,7)&&text(i.title,100)&&i.title.trim());
  assert(['session','rest'].includes(i.kind)&&bool(i.physio)&&bool(i.selected)&&bool(i.physioApproved)&&timeValid(i.time));
  assert(i.sportId===null||id(i.sportId));if(i.physio)assert(i.sportId===null);
  if(i.kind==='rest')assert(!i.physio&&i.sportId===null&&i.blocks.length===0);
  if(i.disabledFrom!==undefined)assert(validDate(i.disabledFrom));blocksValid(i.blocks,m.exercises);
 }
}
function weekStateValid(m){
 m.favorites??=[];m.weekProposal??=null;m.weekPlan??=null;m.weekPlanHistory??=[];assert(unique(m.favorites)&&m.favorites.every(id));assert(Array.isArray(m.weekPlanHistory)&&m.weekPlanHistory.length<=1000);
 if(m.weekProposal){const p=m.weekProposal;keys(p,['id','sourceRevision','sourceFingerprint','sourceDates','items','createdAt']);assert(id(p.id)&&Number.isSafeInteger(p.sourceRevision)&&text(p.sourceFingerprint,200)&&unique(p.sourceDates)&&p.sourceDates.length>=1&&p.sourceDates.length<=7&&p.sourceDates.every(validDate));assert(typeof p.createdAt==='string'&&Number.isFinite(Date.parse(p.createdAt)));weekItemsValid(p.items,m);}
 for(const p of [...m.weekPlanHistory,...(m.weekPlan?[m.weekPlan]:[])]){keys(p,['id','sourceProposalId','effectiveFrom','validUntil','items','createdAt']);assert(id(p.id)&&id(p.sourceProposalId)&&validDate(p.effectiveFrom)&&(p.validUntil==null||validDate(p.validUntil))&&typeof p.createdAt==='string'&&Number.isFinite(Date.parse(p.createdAt)));weekItemsValid(p.items,m);assert(p.items.length>0&&p.items.every(i=>i.selected));}
}
export function validateState(p) {
 noCredentials(p);keys(p,['profile','plan','planHistory','products','movement','days','inventoryEvents','commandIds']);
 p.products??=[];p.inventoryEvents??=[];p.planHistory??=[];p.movement??=empty().movement;
 profileValid(p.profile);assert(unique(p.products));for(const x of p.products)productValid(x);
 planValid(p.plan,p.products);
 assert(Array.isArray(p.planHistory));let last='';
 for(const h of p.planHistory){keys(h,['effectiveFrom','profile','plan']);assert(validDate(h.effectiveFrom)&&h.effectiveFrom>last);last=h.effectiveFrom;profileValid(h.profile);planValid(h.plan,p.products);}
 const m=p.movement;m.settings??=empty().movement.settings;m.proposal??=null;settingsValid(m.settings);
 keys(m,['settings','exercises','templates','drafts','occurrences','proposal','series','favorites','weekProposal','weekPlan','weekPlanHistory']);
 for(const k of ['exercises','templates','drafts','occurrences','series'])m[k]??=[];
 assert(unique(m.exercises)&&unique(m.drafts));for(const e of m.exercises)exerciseValid(e);
 assert(Array.isArray(m.templates)&&new Set(m.templates.map(t=>`${t.id}:${t.version}`)).size===m.templates.length);
 for(const t of m.templates)templateValid(t,m);for(const s of m.drafts)sessionValid(s,m);
 // Release 1.0 does not accept dormant scheduler state via import.
 assert(m.occurrences.length===0&&m.series.length===0&&m.proposal===null);
 weekStateValid(m);
 assert(p.days&&typeof p.days==='object'&&!Array.isArray(p.days));assert(Object.keys(p.days).length<=36600);
 const entryIds=new Set();
 for(const [date,d] of Object.entries(p.days)) {
  keys(d,['entries','checked','intakes','rest','plan','profile','imported','xpEligible','planUnknown']);
  for(const k of ['imported','xpEligible','planUnknown'])if(d[k]!==undefined)assert(bool(d[k]));
  assert(validDate(date)&&unique(d.entries)&&unique(d.checked)&&bool(d.rest));d.intakes??=[];assert(Array.isArray(d.intakes));
  if(d.plan)planValid(d.plan,p.products,{frozen:true});if(d.profile)profileValid(d.profile);
  for(const e of d.entries){
   keys(e,['id','kind','amount','time','note','physio','createdAt','timezone','session']);entryValid(e);
   assert(!entryIds.has(e.id));entryIds.add(e.id);
   if(e.createdAt!==undefined)assert(typeof e.createdAt==='string'&&!isNaN(Date.parse(e.createdAt)));
   if(e.timezone!==undefined)assert(text(e.timezone,100));
   if(e.session){sessionValid(e.session,m);assert(e.session.title.trim());assert(['training','sport','physio'].includes(e.kind));assert(e.session.id===e.id&&e.session.date===date&&e.session.minutes===e.amount);}
  }
  assert(!d.rest||!d.entries.some(e=>['training','sport','physio'].includes(e.kind)));
  const slots=d.plan?.slots??[];
  assert(d.checked.every(x=>slots.some(s=>s.id===x)));
  assert(new Set(d.intakes.map(i=>i.slotId)).size===d.intakes.length);
  for(const i of d.intakes) {
   keys(i,['slotId','productId','status','amount','time','inventoryAnchor']);
   const slot=slots.find(s=>s.id===i.slotId&&s.area==='supplement');assert(slot&&(slot.productId??null)===i.productId&&['taken','skipped','open'].includes(i.status));
   if(i.productId===null){assert(slot.legacy&&i.status!=='taken'&&i.amount===null&&timeValid(i.time));continue;}
   const product=p.products.find(x=>x.id===i.productId);assert(product&&timeValid(i.time));
   if(i.inventoryAnchor!=null)assert(p.inventoryEvents.some(e=>e.id===i.inventoryAnchor&&e.productId===i.productId&&['initial','count','unknown'].includes(e.kind)));
   if(i.status==='taken')assert(decimal(i.amount,product.unit,false)>0);else assert(i.amount===null);
  }
 }
 assert(Array.isArray(p.inventoryEvents)&&p.inventoryEvents.length<=100000);
 for(const e of p.inventoryEvents){keys(e,['id','productId','date','delta','kind','slotId']);assert(id(e.id)&&p.products.some(x=>x.id===e.productId)&&validDate(e.date)&&Number.isSafeInteger(e.delta)&&['initial','add','count','unknown','intake'].includes(e.kind));}
 assert(unique(p.commandIds)&&p.commandIds.every(uuid));return p;
}
