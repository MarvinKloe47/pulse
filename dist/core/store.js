import {localAdapter,supabaseAdapter} from './adapters.js';
import {clone,fail,assert,localDate,validDate,uuid,empty,dayEmpty,freezePlan,quests,totalXP,achievements,versionAt} from './model.js';
import {validateState} from './validation.js';
import {applyCommand,alerts,sessionFromTemplate,sessionFromPrevious} from './commands.js';
import {parseImport,migratePulse1} from './import.js';
import {localLock} from './local-lock.js';

export async function createStore({mode,config,storage,client,clock=()=>new Date()}={}) {
  assert(['local','supabase'].includes(mode),'CONFIG');
  const adapter=mode==='local'?localAdapter(storage):await supabaseAdapter(config,client);
  let row=null, uid=mode==='local'?'local':null, epoch=0, undo=null, raw=null, pending=null, backup=null, queue=Promise.resolve(), authQueue=Promise.resolve();
  const authSerial=fn=>{const task=authQueue.then(fn);authQueue=task.catch(()=>{});return task;};
  let state={mode,auth:mode==='local'?'local':'signedOut',email:null,phase:'loading',error:null};
  const listeners=new Set(), today=()=>localDate(clock());
  const emit=()=>{ for(const fn of listeners) { try{fn();}catch{} } };
  const status=(patch)=>{state={...state,...patch};emit();};
  const locked=fn=>mode==='local'?localLock(fn):fn();
  const serial=fn=>{const task=queue.then(()=>locked(fn));queue=task.catch(()=>{});return task;};
  const checkRow=r=>{try{assert(r&&r.user_id===uid&&r.schema_version===1 && Number.isSafeInteger(r.revision)&&r.revision>=1);validateState(r.payload);return r;}catch{fail('CORRUPT');}};
  const errorResult=e=>{
    const known=['AUTH','EMAIL_UNCONFIRMED','CONFIG','FORBIDDEN','INVALID','FUTURE','CONFLICT','STORAGE','CORRUPT','EXPIRED','STOCK_LOW','NETWORK'];
    const code=known.includes(e.code)?e.code:e instanceof SyntaxError?'CORRUPT':mode==='local'?'STORAGE':'NETWORK';
    if(code==='CORRUPT'){row=null;if(mode==='local'){try{raw=adapter.storage.getItem('pulse2')??raw;}catch{}}}
    status({phase:code==='CONFLICT'?'conflict':code==='NETWORK'?'offline':'ready',error:code});return {ok:false,code};
  };
  async function load() {
    const token=epoch, user=uid; if(!user) return {ok:false,code:'AUTH'};
    status({phase:'loading',error:null});
    try {
      if(mode==='local')raw=adapter.storage.getItem('pulse2')??adapter.storage.getItem('pulse1');
      let r=await adapter.load(user);
      if(token!==epoch) return {ok:false,code:'AUTH'};
      if(!r) {
        const legacy=mode==='local'?adapter.storage.getItem('pulse1'):null;
        const payload=legacy===null?empty():migratePulse1(JSON.parse(legacy),today());
        if(!payload.planHistory.length)payload.planHistory.push({effectiveFrom:today(),profile:clone(payload.profile),plan:clone(payload.plan)});
        r=await adapter.insert({user_id:user,revision:1,schema_version:1,payload});
        if(!r) r=await adapter.load(user);
        else if(mode==='local')assert(JSON.stringify(checkRow(r).payload)===JSON.stringify(payload),'CORRUPT');
      }
      if(token!==epoch) return {ok:false,code:'AUTH'};
      row=checkRow(r);status({phase:'ready',error:null});return {ok:true};
    }catch(e){if(token!==epoch)return {ok:false,code:'AUTH'};if(e.code!=='NETWORK')row=null;if(e.code==='INVALID')e.code='CORRUPT';return errorResult(e);}
  }
  function read(date=today()) {
    assert(validDate(date));
    if(!row) return {revision:0,date,today:today(),error:state.error??'AUTH',profile:null,plan:null,day:null,quests:{},xp:0,level:1,levelXP:0,streak:0,badges:[]};
    const p=row.payload,d=clone(p.days[date]??{...dayEmpty(),plan:freezePlan(p,date),profile:versionAt(p,date).profile}),xp=totalXP(p);
    d.waterMl=d.entries.filter(e=>e.kind==='water').reduce((s,e)=>s+e.amount,0);
    d.proteinG=d.entries.filter(e=>e.kind==='protein').reduce((s,e)=>s+e.amount,0);
    d.minutes=d.entries.filter(e=>['training','sport','physio'].includes(e.kind)).reduce((s,e)=>s+e.amount,0);
    for(const e of d.entries)if(e.session)e.details=clone(e.session);
    const plan=d.plan??freezePlan(p,date);
    const progress=(kind,total,target)=>({total,target,remaining:target===null?null:Math.max(0,target-total),ratio:target===null?null:Math.min(1,total/target),reached:target===null?null:total>=target,recorded:d.entries.some(e=>e.kind===kind)});
    const xpHistory=Object.keys(p.days).sort().reverse().filter(day=>p.days[day].xpEligible!==false).flatMap(day=>Object.entries(quests(p,day)).filter(([,done])=>done).map(([area])=>({date:day,area,xp:50})));
    return clone({revision:row.revision,date,today:today(),error:null,profile:d.profile??p.profile,plan,day:d,quests:quests(p,date),xp,level:1+Math.floor(xp/500),levelXP:xp%500,...achievements(p,today()),xpHistory,progress:{water:progress('water',d.waterMl,plan.waterMl),protein:progress('protein',d.proteinG,plan.proteinG)},products:p.products,movement:p.movement,alerts:alerts(p),plannedOnly:date>today()});
  }
  async function dispatch(command) { return serial(async()=>{
    const token=epoch, user=uid;
    try {
      assert(uid,'AUTH');
      const c=clone(command); assert(uuid(c.id)&&Number.isSafeInteger(c.revision));pending=c;
      if(!row) {
        assert(mode==='local'&&['RESET','IMPORT'].includes(c.type),'CORRUPT');
        assert(c.payload?.confirm===true&&c.payload.targetAccount==='local');
        const payload=c.type==='IMPORT'?parseImport(c.payload.json,today()).payload:empty();
        const serialized=JSON.stringify({user_id:'local',revision:1,schema_version:1,payload:validateState(payload)});
        if(raw!==null)adapter.storage.setItem('pulse2-backup',raw);
        adapter.storage.setItem('pulse2',serialized);row=checkRow(await adapter.load(uid));
        if(c.type==='RESET')await adapter.clearLegacy();
        pending=null;status({phase:'ready',error:null});return {ok:true,revision:1,xpDelta:0,undoToken:null};
      }
      if(row.payload.commandIds.includes(c.id)) {pending=null;return {ok:true,revision:row.revision,xpDelta:0,undoToken:null};}
      assert(c.revision===row.revision,'CONFLICT');assert(validDate(c.date));assert(c.date<=today(),'FUTURE');
      assert(c.date===today()||!c.openedOn||c.openedOn===today()||c.payload?.confirmDate===true,'CONFLICT');
      const before=clone(row);let p=clone(row.payload); const data=c.payload??{};
      if(c.type==='RESET'&&mode==='supabase') {
        assert(data.confirm===true&&data.targetAccount===user);status({phase:'saving',error:null});
        let removed;
        try {removed=await adapter.remove(user,before.revision);}
        catch(e) {if(token!==epoch)return {ok:false,code:'AUTH'};const actual=await adapter.load(user);if(actual)throw e;removed=before;}
        if(token!==epoch)return {ok:false,code:'AUTH'};
        if(!removed){const actual=await adapter.load(user);if(token!==epoch)return {ok:false,code:'AUTH'};row=actual?checkRow(actual):null;fail('CONFLICT');}
        epoch++;uid=null;row=null;undo=null;pending=null;backup=null;raw=null;
        status({auth:'signedOut',email:null,phase:'ready',error:null});
        // Deletion is confirmed even if ending the SDK session subsequently fails.
        try{await authSerial(()=>adapter.signOut());}catch{status({error:'NETWORK',phase:'offline'});}
        return {ok:true,revision:0,xpDelta:-totalXP(before.payload),undoToken:null};
      }
      if(c.type==='UNDO') {
        assert(undo&&data.token===undo.token&&undo.revision===row.revision&&clock().getTime()-undo.at<=10000,'EXPIRED');
        const processed=p.commandIds;p=clone(undo.payload);p.commandIds=processed;
      } else if(c.type==='IMPORT'||c.type==='RESET') {
        assert(data.confirm===true&&data.targetAccount===uid);
        if(c.type==='IMPORT') {const imported=parseImport(data.json,today());p=imported.payload;backup=clone(before.payload);await adapter.backup?.(before);}
        else p=empty();
        p.commandIds=[...new Set([...before.payload.commandIds,...p.commandIds])];
      } else p=applyCommand(p,c,{today:today(),now:clock(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});
      if(!p.planHistory.length)p.planHistory.push({effectiveFrom:today(),profile:clone(p.profile),plan:clone(p.plan)});
      p.commandIds.push(c.id);validateState(p);
      assert(token===epoch,'AUTH');status({phase:'saving',error:null});
      let saved;
      try {saved=await adapter.save({...before,payload:p,revision:before.revision+1},before.revision);}
      catch(e) {
        if(token!==epoch)return {ok:false,code:'AUTH'};
        const actual=await adapter.load(user);
        if(token!==epoch)return {ok:false,code:'AUTH'};
        if(actual?.payload.commandIds.includes(c.id))saved=actual;else {if(actual)row=checkRow(actual);throw e;}
      }
      if(token!==epoch)return {ok:false,code:'AUTH'};
      if(!saved) {
        const actual=await adapter.load(user);if(token!==epoch)return {ok:false,code:'AUTH'};row=actual?checkRow(actual):null;
        if(actual?.payload.commandIds.includes(c.id)){pending=null;undo=null;status({phase:'ready',error:null});return {ok:true,revision:row.revision,xpDelta:0,undoToken:null};}
        fail('CONFLICT');
      }
      row=checkRow(saved);
      if(c.type==='RESET'){backup=null;await adapter.clearLegacy?.();}
      const currentCommit=row.revision===before.revision+1;
      const undoToken=!currentCommit||['UNDO','RESET','IMPORT'].includes(c.type)?null:c.id;
      undo=undoToken?{token:undoToken,revision:row.revision,at:clock().getTime(),payload:before.payload}:null;
      pending=null;status({phase:'ready',error:null});return {ok:true,revision:row.revision,xpDelta:currentCommit?totalXP(row.payload)-totalXP(before.payload):0,undoToken};
    }catch(e){if(token!==epoch)return {ok:false,code:'AUTH'};return errorResult(e);}
  }); }
  const api={status:()=>clone(state),read,dispatch,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},refresh:()=>serial(load),
    editablePlan(){assert(row,'AUTH');return clone({profile:row.payload.profile,plan:row.payload.plan});},
    week(date=today()){assert(validDate(date));const start=new Date(`${date}T12:00:00`);start.setDate(start.getDate()-(start.getDay()||7)+1);return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return read(localDate(d));});},
    async signUp(email,password) {
      if(mode!=='supabase'||uid||state.phase==='loading')return {ok:false,code:'AUTH'};
      if(typeof email!=='string'||!email.trim()||typeof password!=='string'||password.length<8)
        return {ok:false,code:'INVALID'};
      const token=++epoch;
      status({phase:'loading',error:null});
      try {
        const {data,error}=await authSerial(()=>adapter.client.auth.signUp({email:email.trim(),password}));
        if(token!==epoch)return {ok:false,code:'AUTH'};
        if(error){
          const code=error.status===429?'RATE_LIMIT':
            error.code==='signup_disabled'?'SIGNUP_DISABLED':
            error.code==='weak_password'?'WEAK_PASSWORD':
            error.code==='email_address_invalid'?'INVALID_EMAIL':
            error.code==='email_address_not_authorized'?'MAIL_RESTRICTED':
            error.status===0||error.status>=500||error.name==='AuthRetryableFetchError'?'NETWORK':'SIGNUP_FAILED';
          status({phase:'ready',error:code});
          return {ok:false,code};
        }
        if(!data?.session?.user){
          status({phase:'ready',error:null});
          return {ok:true,confirmationRequired:true};
        }
        uid=data.session.user.id;
        status({auth:'signedIn',email:data.session.user.email});
        return await serial(load);
      }catch{
        if(token!==epoch)return {ok:false,code:'AUTH'};
        status({phase:'ready',error:'NETWORK'});
        return {ok:false,code:'NETWORK'};
      }
    },
    async signIn(email,password){if(mode!=='supabase')return {ok:false,code:'CONFIG'};epoch++;row=null;undo=null;raw=null;pending=null;backup=null;uid=null;status({auth:'signedOut',email:null,phase:'loading',error:null});const token=epoch;try{const session=await authSerial(()=>adapter.signIn(email,password));if(token!==epoch)return {ok:false,code:'AUTH'};assert(session?.user,'AUTH');uid=session.user.id;status({auth:'signedIn',email:session.user.email});return await serial(load);}catch(e){if(token!==epoch)return {ok:false,code:'AUTH'};return errorResult(e);}},
    async signOut(){epoch++;row=null;undo=null;raw=null;pending=null;backup=null;uid=null;status({auth:'signedOut',email:null,phase:'ready',error:null});try{if(mode==='supabase')await authSerial(()=>adapter.signOut());return {ok:true};}catch(e){return errorResult(e);}},
    exportJSON(){if(!row){assert(raw!==null,'CORRUPT');return raw;}return JSON.stringify({format:'pulse',schemaVersion:1,payload:row.payload},null,2);},
    inspectImport(json){try{const {payload,...summary}=parseImport(json,today());return {ok:true,...summary,targetAccount:uid,targetEmail:state.email,requiresConfirmation:true,privacyNotice:'Enthält persönliche Daten. Sicherung privat aufbewahren.'};}catch{return {ok:false,code:'INVALID'};}},
    importTarget:()=>({id:uid,email:state.email}),
    pending:()=>clone(pending),
    discardPending(){pending=null;emit();},
    weekSummary(date=today()) {
      assert(row,'AUTH');
      const days=api.week(date).filter(s=>!s.plannedOnly);
      const plannedSlots=s=>s.day.plan.slots.filter(slot=>s.plan.active.includes(slot.area));
      return {
        days:days.map(s=>({date:s.date,waterMl:s.day.entries.some(e=>e.kind==='water')?s.day.waterMl:null,proteinG:s.day.entries.some(e=>e.kind==='protein')?s.day.proteinG:null,completed:Object.values(s.quests).filter(Boolean).length,planned:Object.keys(s.quests).length})),
        minutes:Object.fromEntries(['training','sport','physio'].map(kind=>[kind,days.reduce((sum,s)=>sum+s.day.entries.filter(e=>e.kind===kind).reduce((n,e)=>n+e.amount,0),0)])),
        restDays:days.filter(s=>s.day.rest).length,physioDays:days.filter(s=>s.day.entries.some(e=>e.kind==='physio')).length,
        listCompleted:days.reduce((n,s)=>n+plannedSlots(s).filter(slot=>s.day.checked.includes(slot.id)||s.day.intakes.some(i=>i.slotId===slot.id&&i.status==='skipped')).length,0),
        listPlanned:days.reduce((n,s)=>n+plannedSlots(s).length,0)
      };
    },
    exportBackup(){assert(backup,'INVALID');return JSON.stringify({format:'pulse',schemaVersion:1,payload:backup},null,2);},
    sessionFromTemplate(templateRef,options){assert(row,'AUTH');const t=row.payload.movement.templates.find(t=>t.id===templateRef.id&&t.version===templateRef.version);assert(t);return sessionFromTemplate(t,options);},
    sessionFromPrevious(sourceDate,sessionId,options){assert(row,'AUTH');const s=row.payload.days[sourceDate]?.entries.find(e=>e.id===sessionId)?.session;assert(s);return sessionFromPrevious(s,options);},
    dispose(){epoch++;row=null;undo=null;raw=null;pending=null;backup=null;listeners.clear();for(const off of cleanup)off();adapter.client?.auth.stopAutoRefresh();}
  };
  if(mode==='local') await serial(load);
  else {try {const s=await adapter.session();if(s?.user){uid=s.user.id;state.auth='signedIn';state.email=s.user.email;await serial(load);}else status({phase:'ready'});}catch(e){errorResult(e);}}
  const cleanup=[];
  if(mode==='supabase'&&adapter.client.auth.onAuthStateChange) {
    const {data}=adapter.client.auth.onAuthStateChange((event,session)=>{
      if(uid&&(event==='SIGNED_OUT'||event==='TOKEN_REFRESHED'&&session?.user?.id!==uid)) {
        epoch++;uid=null;row=null;undo=null;pending=null;backup=null;status({auth:'signedOut',email:null,phase:'ready',error:null});
      }
    });
    cleanup.push(()=>data.subscription.unsubscribe());
  }
  if(globalThis.addEventListener) {
    const on=(target,event,fn)=>{target.addEventListener(event,fn);cleanup.push(()=>target.removeEventListener(event,fn));};
    const refresh=()=>{if(uid)void api.refresh();};
    on(globalThis,'focus',refresh);
    if(globalThis.document)on(document,'visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
    on(globalThis,'beforeunload',event=>{if(pending){event.preventDefault();event.returnValue='';}});
    if(mode==='local')on(globalThis,'storage',e=>{if(e.key==='pulse2')refresh();});
    let lastDay=today();const tick=setInterval(()=>{if(today()!==lastDay){lastDay=today();undo=null;emit();}},1000);cleanup.push(()=>clearInterval(tick));
  }
  return api;
}
