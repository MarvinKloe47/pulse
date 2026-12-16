import {localAdapter,supabaseAdapter} from './adapters.js';
import {clone,fail,assert,localDate,validDate,uuid,empty,dayEmpty,entryValid,freezePlan,quests,totalXP,validateState} from './model.js';

export async function createStore({mode,config,storage,client,clock=()=>new Date()}={}) {
  assert(['local','supabase'].includes(mode),'CONFIG');
  const adapter=mode==='local'?localAdapter(storage):await supabaseAdapter(config,client);
  let row=null, uid=mode==='local'?'local':null, epoch=0, undo=null, raw=null, queue=Promise.resolve();
  let state={mode,auth:mode==='local'?'local':'signedOut',email:null,phase:'loading',error:null};
  const listeners=new Set(), today=()=>localDate(clock());
  const emit=()=>{ for(const fn of listeners) { try{fn();}catch{} } };
  const status=(patch)=>{state={...state,...patch};emit();};
  const locked=fn=>mode==='local'&&globalThis.navigator?.locks?globalThis.navigator.locks.request('pulse2-write',fn):fn();
  const serial=fn=>{const task=queue.then(()=>locked(fn));queue=task.catch(()=>{});return task;};
  const checkRow=r=>{assert(r.schema_version===1 && Number.isSafeInteger(r.revision)&&r.revision>=1,'CORRUPT');validateState(r.payload);return r;};
  const errorResult=e=>{const code=e.code??(e instanceof SyntaxError?'CORRUPT':mode==='local'?'STORAGE':'NETWORK');status({phase:code==='CONFLICT'?'conflict':code==='NETWORK'?'offline':'ready',error:code});return {ok:false,code};};
  async function load() {
    const token=epoch, user=uid; if(!user) return {ok:false,code:'AUTH'};
    status({phase:'loading',error:null});
    try {
      let r=await adapter.load(user);
      if(token!==epoch) return {ok:false,code:'AUTH'};
      if(!r) {r=await adapter.insert({user_id:user,revision:1,schema_version:1,payload:empty()}); if(!r) r=await adapter.load(user);}
      if(token!==epoch) return {ok:false,code:'AUTH'};
      row=checkRow(r);status({phase:'ready',error:null});return {ok:true};
    }catch(e){if(token!==epoch)return {ok:false,code:'AUTH'};row=null;return errorResult(e);}
  }
  function read(date=today()) {
    assert(validDate(date));
    if(!row) return {revision:0,date,today:today(),error:state.error??'AUTH',profile:null,plan:null,day:null,quests:{},xp:0,level:1,levelXP:0,streak:0,badges:[]};
    const p=row.payload,d=clone(p.days[date]??{...dayEmpty(),plan:freezePlan(p,date)}),xp=totalXP(p);
    d.waterMl=d.entries.filter(e=>e.kind==='water').reduce((s,e)=>s+e.amount,0);
    d.proteinG=d.entries.filter(e=>e.kind==='protein').reduce((s,e)=>s+e.amount,0);
    d.minutes=d.entries.filter(e=>['training','sport','physio'].includes(e.kind)).reduce((s,e)=>s+e.amount,0);
    return clone({revision:row.revision,date,today:today(),error:state.error,profile:d.profile??p.profile,plan:d.plan??freezePlan(p,date),day:d,quests:quests({...p,days:{...p.days,[date]:d}},date),xp,level:1+Math.floor(xp/500),levelXP:xp%500,streak:0,badges:[],products:p.products,movement:p.movement,alerts:[]});
  }
  async function dispatch(command) { return serial(async()=>{
    const token=epoch;
    try {
      assert(uid,'AUTH'); assert(row,'CORRUPT');
      const c=clone(command); assert(uuid(c.id)&&Number.isSafeInteger(c.revision));
      if(row.payload.commandIds.includes(c.id)) return {ok:true,revision:row.revision,xpDelta:0,undoToken:null};
      assert(c.revision===row.revision,'CONFLICT');assert(validDate(c.date));assert(c.date<=today(),'FUTURE');
      const before=clone(row),p=clone(row.payload), data=c.payload??{};
      const d=p.days[c.date]??=({...dayEmpty(),plan:freezePlan(p,c.date),profile:clone(p.profile)});
      if(c.type==='ADD') {entryValid(data.entry);assert(!d.entries.some(e=>e.id===data.entry.id));assert(!d.rest||['water','protein'].includes(data.entry.kind),'CONFLICT');d.entries.push({...data.entry,createdAt:clock().toISOString(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});}
      else if(c.type==='DELETE') {assert(d.entries.some(e=>e.id===data.entryId));d.entries=d.entries.filter(e=>e.id!==data.entryId);}
      else if(c.type==='EDIT') {entryValid(data.entry);const i=d.entries.findIndex(e=>e.id===data.entry.id);assert(i>=0);d.entries[i]=data.entry;}
      else if(c.type==='UNDO') {assert(undo&&data.token===undo.token&&undo.revision===row.revision&&clock().getTime()-undo.at<=10000,'EXPIRED');Object.assign(p,clone(undo.payload));}
      else fail('INVALID');
      p.commandIds.push(c.id);validateState(p);
      status({phase:'saving',error:null});
      let saved;
      try {saved=await adapter.save({...row,payload:p,revision:row.revision+1},row.revision);}
      catch(e) {const actual=await adapter.load(uid);if(actual?.payload.commandIds.includes(c.id))saved=actual;else {if(actual)row=checkRow(actual);throw e;}}
      if(token!==epoch)return {ok:false,code:'AUTH'};
      if(!saved) {row=checkRow(await adapter.load(uid));fail('CONFLICT');}
      row=checkRow(saved);
      const undoToken=c.type==='UNDO'?null:c.id;
      undo=undoToken?{token:undoToken,revision:row.revision,at:clock().getTime(),payload:before.payload}:null;
      status({phase:'ready',error:null});return {ok:true,revision:row.revision,xpDelta:totalXP(row.payload)-totalXP(before.payload),undoToken};
    }catch(e){if(token!==epoch)return {ok:false,code:'AUTH'};return errorResult(e);}
  }); }
  const api={status:()=>clone(state),read,dispatch,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},refresh:()=>serial(load),
    week(date=today()){assert(validDate(date));const start=new Date(`${date}T12:00:00`);start.setDate(start.getDate()-(start.getDay()||7)+1);return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return read(localDate(d));});},
    async signIn(email,password){assert(mode==='supabase','CONFIG');epoch++;row=null;undo=null;uid=null;status({auth:'signedOut',email:null,phase:'loading',error:null});const token=epoch;try{const session=await adapter.signIn(email,password);if(token!==epoch)return {ok:false,code:'AUTH'};assert(session?.user,'AUTH');uid=session.user.id;status({auth:'signedIn',email:session.user.email});return await serial(load);}catch(e){return errorResult(e);}},
    async signOut(){epoch++;row=null;undo=null;uid=null;status({auth:'signedOut',email:null,phase:'ready',error:null});try{if(mode==='supabase')await adapter.signOut();return {ok:true};}catch(e){return errorResult(e);}},
    exportJSON(){assert(row,'CORRUPT');return JSON.stringify({format:'pulse',schemaVersion:1,payload:row.payload},null,2);},
    dispose(){listeners.clear();}
  };
  if(mode==='local') await serial(load);
  else {try {const s=await adapter.session();if(s?.user){uid=s.user.id;state.auth='signedIn';state.email=s.user.email;await serial(load);}else status({phase:'ready'});}catch(e){errorResult(e);}}
  return api;
}
