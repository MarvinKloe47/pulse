import {assert,clone,empty,integer,localDate,validDate} from './model.js';
import {createCatalog} from './exercise-catalog.js';
import {normalize} from './exercise-normalize.js';
import {completed,matchingBlocks,lastValues,personalBests,volume} from './exercise-stats.js';
import {findAlternatives,legacyTarget} from './exercise-alternatives.js';
import {recordedDates,occurrences,fingerprint} from './exercise-planner.js';
const uuid=()=>{
 if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
 const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
};
const extraFields=['catalogId','nameDe','nameEn','searchTerms','muscleGroup','secondaryMuscles','description','descriptionEn','source','licenses','translationStatus','metricSource'];
export async function createExerciseEngine({store,cacheStorage,fetcher,clock=()=>new Date()}={}){
 assert(store&&typeof store.dispatch==='function','CONFIG');
 const catalog=await createCatalog({cacheStorage,fetcher});let publicEntries=catalog.entries(),publicById=new Map(publicEntries.map(e=>[e.id,e]));
 let generation=0,disposed=false,queue=Promise.resolve();const pending=new Map(),flights=new Map(),conflicts=new Set(),listeners=new Set();
 const account=()=>{const s=store.status();return `${s.mode}:${s.auth}:${store.importTarget?.().id??s.email??''}`;};let currentAccount=account();
 const emit=()=>{for(const fn of listeners){try{fn();}catch{}}};
 const payload=()=>{if(store.status().auth==='signedOut')return null;try{const data=JSON.parse(store.exportJSON());return data.format==='pulse'?data.payload:null;}catch{return null;}};
 const requirePayload=()=>{const p=payload();assert(p,store.status().auth==='signedOut'?'AUTH':'CORRUPT');return p;};
 const today=()=>store.read().today;
 function cancelPending(id,code='EXPIRED'){
  const entry=pending.get(id);if(!entry)return;clearTimeout(entry.timer);pending.delete(id);for(const resolve of entry.waiters)resolve({ok:false,code});
 }
 const unsub=store.subscribe(()=>{
  if(currentAccount!==account()){generation++;currentAccount=account();for(const id of pending.keys())cancelPending(id,'AUTH');conflicts.clear();}
  emit();
 });
 function command(type,data,options={},date=today()){
  const token=generation,id=options.id??uuid(),revision=options.revision??store.read().revision;
  const task=queue.then(async()=>{
   if(disposed||token!==generation)return {ok:false,code:'AUTH'};
   try{return await store.dispatch({id,revision,date,type,payload:clone(data)});}catch(e){return {ok:false,code:typeof e.code==='string'?e.code:'INVALID'};}
  });queue=task.catch(()=>{});return task;
 }
 const guarded=fn=>async(...args)=>{try{return await fn(...args);}catch(e){return {ok:false,code:typeof e.code==='string'?e.code:'INVALID'};}};
 const wasApplied=options=>!!options?.id&&!!payload()?.commandIds.includes(options.id);
 function asPublic(e){
  const base=publicById.get(e.catalogId??legacyTarget(e.id,e)??e.id),value={...base,...clone(e)};
  return {...value,nameDe:e.nameDe??e.name,nameEn:e.nameEn??base?.nameEn??e.name,muscleGroup:e.muscleGroup??e.area??base?.muscleGroup??'',searchTerms:e.searchTerms??base?.searchTerms??[e.name],secondaryMuscles:e.secondaryMuscles??base?.secondaryMuscles??[],description:e.description??base?.description??'',descriptionEn:e.descriptionEn??base?.descriptionEn??'',images:base?.images??[],source:e.source??base?.source??{provider:'user',id:e.id,url:null,version:'1'},licenses:e.licenses??base?.licenses??[],archived:e.archived??false};
 }
 function get(id,p=payload()){const own=p?.movement.exercises.find(e=>e.id===id);if(own)return asPublic(own);const canonical=legacyTarget(id);if(canonical&&publicById.has(canonical))return {...clone(publicById.get(canonical)),id,catalogId:canonical,archived:false};return publicById.has(id)?{...clone(publicById.get(id)),archived:false}:null;}
 function toStored(e){
  const out={id:e.id,name:e.name,area:e.area??e.muscleGroup??'',equipment:e.equipment??'',metric:e.metric??'reps',archived:e.archived??false};
  for(const field of extraFields)if(e[field]!==undefined)out[field]=clone(e[field]);
  if(!out.source?.url)delete out.source;
  if(publicById.has(e.id))out.catalogId=e.id;
  return out; // public images stay in the local catalog, not user/cloud JSON
 }
 function selection(ids){assert(Array.isArray(ids)&&ids.length<=100);const p=payload();return [...new Set(ids)].map(id=>{const e=get(id,p);assert(e&&!e.archived);return e;});}
 function comparison(id,options={}){
  const e=get(id);return {...options,equipment:options.equipment??e?.equipment??'',metric:options.metric??e?.metric};
 }
 async function flush(id){
  if(flights.has(id)){const result=await flights.get(id);if(!result.ok)return result;}
  if(conflicts.has(id))return {ok:false,code:'CONFLICT'};
  const entry=pending.get(id);if(!entry)return {ok:true,unchanged:true};
  clearTimeout(entry.timer);entry.attempted=true;pending.delete(id);
  const work=command('SESSION_SAVE',{session:entry.session},entry.options,entry.session.date).then(result=>{
   if(result.code==='CONFLICT')conflicts.add(id);
   if(!result.ok&&entry.generation===generation&&!disposed){
    const queued=pending.get(id);if(queued){clearTimeout(queued.timer);for(const resolve of queued.waiters)resolve(result);queued.waiters=[];queued.timer=null;}
    else pending.set(id,{...entry,waiters:[],timer:null});
   }
   for(const resolve of entry.waiters)resolve(result);return result;
  });flights.set(id,work);
  try{return await work;}finally{if(flights.get(id)===work)flights.delete(id);}
 }
 const api={
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  catalogStatus:()=>catalog.status(),
  async refreshCatalog(){const result=await catalog.refresh();if(result.ok){publicEntries=catalog.entries();publicById=new Map(publicEntries.map(e=>[e.id,e]));}emit();return result;},
  getExercise:id=>clone(get(id)),selection:ids=>clone(selection(ids)),
  alternatives(id,filters={}){const p=payload(),e=get(id,p);assert(e&&!e.archived&&integer(filters.limit??20,100));const all=new Map(publicEntries.map(e=>[e.id,e]));for(const own of p?.movement.exercises??[])all.set(own.id,asPublic(own));return clone(findAlternatives(e,[...all.values()],filters));},
  replaceOpenSets:guarded(async(sessionId,blockId,replacementId,options={})=>{
   const commandId=options.id??uuid(),newBlockId=`${commandId}-replacement`;
   const resultBlocks=()=>{const p=payload(),s=p?.movement.drafts.find(s=>s.id===sessionId)??completed(p).find(r=>r.session.id===sessionId)?.session;return {replacementBlock:clone(s?.blocks.find(b=>b.id===newBlockId)??null),sourceBlock:clone(s?.blocks.find(b=>b.id===blockId)??null)};};
   if(wasApplied(options)){const r=await command('SESSION_REPLACE_OPEN',{},options);const blocks=resultBlocks();return {...r,...blocks,replacedSetCount:blocks.replacementBlock?.sets.length??0};}
   requirePayload();if(options.revision!==undefined&&options.revision!==store.read().revision)return {ok:false,code:'CONFLICT'};
   const flushed=await flush(sessionId);if(!flushed.ok)return flushed;const p=requirePayload(),s=p.movement.drafts.find(s=>s.id===sessionId),block=s?.blocks.find(b=>b.id===blockId);assert(block);
   const replacement=get(replacementId,p);assert(replacement&&!replacement.archived&&replacement.id!==block.exerciseId);
   const open=block.sets.filter(set=>!set.done);if(!open.length)return {ok:true,unchanged:true,revision:store.read().revision,xpDelta:0,undoToken:null,replacementBlock:null,sourceBlock:clone(block),replacedSetCount:0};
   if(!options.confirmDiscardValues&&open.some(set=>['kg','reps','seconds','metres'].some(k=>set[k]!=null)))return {ok:false,code:'CONFLICT',reason:'OPEN_VALUES',requiresConfirmation:true};
   const r=await command('SESSION_REPLACE_OPEN',{sessionId,blockId,newBlockId,exercise:toStored(replacement),confirmDiscardValues:options.confirmDiscardValues===true},{id:commandId,revision:store.read().revision},s.date);
   return r.ok?{...r,...resultBlocks(),replacedSetCount:open.length}:r;
  }),
  trainingHistory({limit=20,beforeDate}={}){assert(integer(limit,100));return clone(completed(payload()).filter(r=>!beforeDate||r.date<=beforeDate).slice(0,limit).map(({date,session})=>({date,session})));},
  exerciseHistory(id,{limit=20,...options}={}){assert(integer(limit,100));return clone(matchingBlocks(payload(),id,comparison(id,options)).slice(0,limit).map(({date,session,block})=>({date,sessionId:session.id,title:session.title,equipment:block.equipmentConfig??block.exercise.equipment,exercise:block.exercise,workSets:block.sets.filter(s=>s.done&&s.kind==='work'),warmupSets:block.sets.filter(s=>s.done&&s.kind==='warmup')})));},
  trainingReview(){const p=payload(),dates=p?recordedDates(p,today()):[],firstDate=dates[0]??null,elapsedDays=firstDate?Math.round((Date.parse(today()+'T12:00:00Z')-Date.parse(firstDate+'T12:00:00Z'))/86400000):0;return {eligible:elapsedDays>=7,firstDate,elapsedDays,recordedDates:dates,sessions:clone(completed(p).filter(r=>r.date<=today()).map(({date,session})=>({date,session})))};},
  buildManualWeekProposal:guarded(({sourceDates},options={})=>{assert(Array.isArray(sourceDates)&&sourceDates.length>=1&&sourceDates.length<=7);const id=options.id??uuid();return command('WEEK_PROPOSAL_BUILD',{proposalId:id,sourceDates},{...options,id});}),
  search({query='',muscleGroup,equipment,metric,favoritesOnly=false,limit=30,offset=0}={}){
   assert(typeof query==='string'&&query.length<=500&&integer(limit,100)&&integer(offset,1000000,0));
   const state=payload(),own=state?.movement.exercises??[],merged=new Map(publicEntries.map(e=>[e.id,e]));for(const e of own)merged.set(e.id,asPublic(e));
   const terms=normalize(query).split(' ').filter(Boolean),favorites=new Set(state?.movement.favorites??[]),rank=[];
   for(const raw of merged.values()){
    if(raw.archived||favoritesOnly&&!favorites.has(raw.id))continue;const e=raw.muscleGroup!==undefined?raw:asPublic(raw);
    if(muscleGroup&&normalize(e.muscleGroup)!==normalize(muscleGroup)||equipment&&!normalize(e.equipment).includes(normalize(equipment))||metric&&e.metric!==metric)continue;
    const name=normalize(e.name),english=normalize(e.nameEn),haystack=normalize([e.name,e.nameEn,e.muscleGroup,e.equipment,...e.secondaryMuscles,...e.searchTerms].join(' '));
    if(!terms.every(t=>haystack.includes(t)))continue;
    const term=normalize(query),score=term?(name===term?0:name.startsWith(term)?1:english===term?2:normalize(e.muscleGroup)===term?3:4):0;
    rank.push({e,score});
   }
   rank.sort((a,b)=>a.score-b.score||a.e.name.localeCompare(b.e.name,'de')||a.e.id.localeCompare(b.e.id));
   return {items:clone(rank.slice(offset,offset+limit).map(x=>x.e)),total:rank.length,offset,limit};
  },
  filters(){const all=[...publicEntries,...(payload()?.movement.exercises??[]).map(asPublic)].filter(e=>!e.archived);const unique=k=>[...new Set(all.map(e=>e[k]))].sort((a,b)=>a.localeCompare(b,'de'));return {muscleGroups:unique('muscleGroup'),equipment:unique('equipment'),metrics:unique('metric')};},
  favorites:()=>clone(payload()?.movement.favorites??[]),
  setFavorite:guarded(async(id,favorite,options)=>{assert(typeof favorite==='boolean'&&(get(id)||favorite===false));for(const sessionId of new Set([...pending.keys(),...flights.keys()])){const r=await flush(sessionId);if(!r.ok)return r;}return command('EXERCISE_FAVORITE',{exerciseId:id,favorite},options);}),
  recent({limit=20}={}){assert(integer(limit,100));const seen=new Set(),items=[];for(const r of completed(payload()))for(const b of r.session.blocks){if(seen.has(b.exerciseId))continue;seen.add(b.exerciseId);items.push({...asPublic(b.exercise),lastUsed:{date:r.date,sessionId:r.session.id,equipment:b.equipmentConfig??b.exercise.equipment}});if(items.length>=limit)return clone(items);}return clone(items);},
  saveExercise:guarded(async(exercise,options={})=>{requirePayload();const id=exercise.id??options.id??uuid(),old=get(id),e=toStored({...old,...clone(exercise),id});const r=await command('EXERCISE_SAVE',e,options);return r.ok?{...r,exerciseId:id}:r;}),
  addExercises:guarded(async(sessionId,ids,options={})=>{
   if(wasApplied(options))return {...await command('SESSION_ADD_EXERCISES',{},options),sessionId};
   const flushed=await flush(sessionId);if(!flushed.ok)return flushed;
   const p=requirePayload(),s=p.movement.drafts.find(s=>s.id===sessionId);assert(s);
   const exercises=selection(ids).map(toStored);assert(exercises.length>0);const id=options.id??uuid();
   const r=await command('SESSION_ADD_EXERCISES',{sessionId,exercises,blockIds:exercises.map((_,i)=>`${id}-b${i}`)},{...options,id},s.date);return r.ok?{...r,sessionId}:r;
  }),
  startSession:guarded(async(params={},options={})=>{
   const p=requirePayload(),t=params.templateRef?p.movement.templates.find(t=>t.id===params.templateRef.id&&t.version===params.templateRef.version):null;
   assert(!params.templateRef||t);const id=params.id??options.id??uuid(),physio=params.physio??t?.physio??false,date=params.date??today();
   const session={id,date,templateRef:params.templateRef??null,occurrenceId:null,sportId:physio?null:params.sportId??t?.sportId??null,physio,title:params.title??t?.title??'',type:params.type??(physio?'therapy':'workout'),startedAt:clock().toISOString(),minutes:null,note:'',pain:physio?{leftBefore:null,rightBefore:null,leftAfter:null,rightAfter:null}:null,blocks:(t?.blocks??[]).map((b,bi)=>({...clone(b),id:`${id}-b${bi}`,sets:Array.from({length:b.setCount??1},(_,si)=>({id:`${id}-b${bi}-s${si}`,kind:'work',done:false,kg:null,reps:null,seconds:null,metres:null}))}))};
   const r=await command('SESSION_SAVE',{session},options,date);return r.ok?{...r,sessionId:id}:r;
  }),
  saveDraft:guarded(async(session,options={})=>{cancelPending(session.id);conflicts.delete(session.id);const r=await command('SESSION_SAVE',{session},options,session.date);if(r.code==='CONFLICT')conflicts.add(session.id);return r;}),
  scheduleDraft(session,{delayMs=300,...options}={}){
   if(disposed||store.status().auth==='signedOut')return Promise.resolve({ok:false,code:'AUTH'});if(!session||typeof session.id!=='string')return Promise.resolve({ok:false,code:'INVALID'});if(conflicts.has(session.id))return Promise.resolve({ok:false,code:'CONFLICT'});
   if(!integer(delayMs,2000,0))return Promise.resolve({ok:false,code:'INVALID'});
   const existing=pending.get(session.id);if(existing)clearTimeout(existing.timer);
   const entry={session:clone(session),options:{...options,id:options.id??(existing&&!existing.attempted?existing.options.id:uuid()),revision:options.revision??existing?.options.revision??store.read().revision},waiters:existing?.waiters??[],generation,timer:null};
   const promise=new Promise(resolve=>entry.waiters.push(resolve));entry.timer=setTimeout(()=>{entry.attempted=true;void flush(session.id);},delayMs);pending.set(session.id,entry);return promise;
  },
  flushDraft:guarded(flush),pendingDraft:id=>clone(pending.get(id)?.session??null),
  drafts(date){return clone((payload()?.movement.drafts??[]).filter(s=>!date||s.date===date));},
  finishSession:guarded(async(id,{minutes,saveTemplate=null},options={})=>{if(wasApplied(options))return command('SESSION_FINISH',{},options);const flushed=await flush(id);if(!flushed.ok)return flushed;const s=requirePayload().movement.drafts.find(s=>s.id===id);assert(s);return command('SESSION_FINISH',{sessionId:id,minutes,saveTemplate},options,s.date);}),
  discardSession:guarded(async(id,options={})=>{if(wasApplied(options))return command('SESSION_STOP',{},options);cancelPending(id);if(flights.has(id))await flights.get(id);conflicts.delete(id);const s=requirePayload().movement.drafts.find(s=>s.id===id);assert(s);return command('SESSION_STOP',{sessionId:id,status:'discarded'},options,s.date);}),
  saveTemplate:guarded((template,options)=>command('TEMPLATE_SAVE',template,options)),
  templates(){const latest=new Map();for(const t of payload()?.movement.templates??[])if(!latest.has(t.id)||latest.get(t.id).version<t.version)latest.set(t.id,t);return clone([...latest.values()]);},
  lastValues:(id,options)=>lastValues(payload(),id,comparison(id,options)),
  personalBests:(id,options)=>personalBests(payload(),id,comparison(id,options)),
  volume:options=>volume(payload(),options),
  duration(id){const draft=payload()?.movement.drafts.find(s=>s.id===id),s=draft??completed(payload()).find(r=>r.session.id===id)?.session;if(!s)return null;const elapsedSeconds=!draft?s.minutes*60:s.startedAt===null?0:Math.max(0,Math.floor((clock().getTime()-Date.parse(s.startedAt))/1000));return {elapsedSeconds,suggestedMinutes:Math.min(1440,Math.max(1,Math.round(elapsedSeconds/60)))};},
  startRestTimer:guarded(async(id,seconds,options)=>{if(wasApplied(options))return command('REST_TIMER',{},options);assert(integer(seconds,3600));const flushed=await flush(id);if(!flushed.ok)return flushed;const s=requirePayload().movement.drafts.find(s=>s.id===id);assert(s);return command('REST_TIMER',{sessionId:id,seconds},options,s.date);}),
  stopRestTimer:guarded(async(id,options)=>{if(wasApplied(options))return command('REST_TIMER',{},options);const flushed=await flush(id);if(!flushed.ok)return flushed;const s=requirePayload().movement.drafts.find(s=>s.id===id);assert(s);return command('REST_TIMER',{sessionId:id,seconds:null},options,s.date);}),
  restTimer(id){const t=payload()?.movement.drafts.find(s=>s.id===id)?.restTimer;if(!t)return null;const remainingSeconds=Math.max(0,Math.ceil((Date.parse(t.endsAt)-clock().getTime())/1000));return {running:remainingSeconds>0,remainingSeconds,endsAt:t.endsAt};},
  weekProposal(){const p=payload();if(!p)return {eligible:false,recordedDates:[],proposal:null};const dates=recordedDates(p,today()),saved=p.movement.weekProposal;return {eligible:dates.length>=7,recordedDates:dates,proposal:clone(saved),stale:saved?fingerprint(p,saved.sourceDates)!==saved.sourceFingerprint:false};},
  buildWeekProposal:guarded(async(options={})=>{requirePayload();const id=options.id??uuid();return command('WEEK_PROPOSAL_BUILD',{proposalId:id},{...options,id});}),
  saveWeekProposal:guarded(async({proposalId,items},options)=>command('WEEK_PROPOSAL_EDIT',{proposalId,items},options)),
  activateWeekPlan:guarded(async({proposalId,items,effectiveFrom,replaceConfirmed=false},options={})=>{const id=options.id??uuid();const r=await command('WEEK_PLAN_ACTIVATE',{proposalId,items,effectiveFrom,replaceConfirmed,planId:id},{...options,id});return r.ok?{...r,planId:id}:r;}),
  weekPlan(date=today()){assert(validDate(date));const p=payload();return {plan:clone(p?.movement.weekPlan??null),occurrences:p?occurrences(p,date,today()):[]};},
  dispose(){disposed=true;generation++;for(const id of pending.keys())cancelPending(id,'AUTH');unsub();listeners.clear();}
 };
 return api;
}
