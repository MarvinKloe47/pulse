import {test,expect} from '@playwright/test';

test('real exercise engine persists draft and timer, serves licensed images and works offline',async({page,context})=>{
 const external=[];page.on('request',r=>{if(/wger|githubusercontent/.test(r.url()))external.push(r.url());});
 await page.goto('/?mode=local');
 const result=await page.evaluate(async()=>{
  const {createStore}=await import('/dist/core/store.js');
  const {createExerciseEngine}=await import('/dist/core/exercise-engine.js');
  const store=await createStore({mode:'local'}),engine=await createExerciseEngine({store});
  const assert=r=>{if(!r.ok)throw Error(JSON.stringify(r));return r;};
  assert(await store.dispatch({id:crypto.randomUUID(),revision:store.read().revision,date:store.read().today,type:'MOVEMENT_SETTINGS',payload:{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:true,mode:'diary'}}));
  const id=engine.search({query:'Butterfly'}).items[0].id;
  assert(await engine.setFavorite(id,true));const session=assert(await engine.startSession({sportId:'gym',title:'Browsertraining'}));
  assert(await engine.addExercises(session.sessionId,[id,id]));
  assert(await engine.scheduleDraft({...engine.drafts()[0],note:'PRIVATE_BROWSER_DRAFT'},{delayMs:5}));
  assert(await engine.startRestTimer(session.sessionId,120));
  const image=engine.search({limit:100}).items.find(e=>e.images.length)?.images[0]??engine.search({offset:100,limit:100}).items.find(e=>e.images.length)?.images[0];
  const loaded=await new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(img.naturalWidth>0);img.onerror=()=>resolve(false);img.src=image.url;});
  const result={count:engine.catalogStatus().count,id,loaded,privateCache:localStorage.getItem('pulse-public-exercise-catalog-v1').includes('PRIVATE_BROWSER_DRAFT')};
  engine.dispose();store.dispose();return result;
 });
 expect(result.count).toBe(675);expect(result.loaded).toBe(true);expect(result.privateCache).toBe(false);
 await page.reload();
 const resumed=await page.evaluate(async()=>{
  const {createStore}=await import('/dist/core/store.js');const {createExerciseEngine}=await import('/dist/core/exercise-engine.js');
  window.exerciseStore=await createStore({mode:'local'});window.exerciseEngine=await createExerciseEngine({store:window.exerciseStore});
  const d=exerciseEngine.drafts()[0];return {note:d.note,blocks:d.blocks.length,favorites:exerciseEngine.favorites(),timer:exerciseEngine.restTimer(d.id)};
 });
 expect(resumed.note).toBe('PRIVATE_BROWSER_DRAFT');expect(resumed.blocks).toBe(1);expect(resumed.favorites).toContain(result.id);expect(resumed.timer.running).toBe(true);
 await context.setOffline(true);
 const offline=await page.evaluate(async()=>({refresh:await exerciseEngine.refreshCatalog(),count:exerciseEngine.search({query:'bench press'}).total}));
 expect(offline.refresh.ok).toBe(false);expect(offline.count).toBeGreaterThan(0);expect(external).toEqual([]);
});

test('two real tabs retain autosave input after refresh and reject concurrent overwrite',async({page,context})=>{
 await page.goto('/?mode=local');
 const sessionId=await page.evaluate(async()=>{
  const {createStore}=await import('/dist/core/store.js'),{createExerciseEngine}=await import('/dist/core/exercise-engine.js');
  window.exerciseStore=await createStore({mode:'local'});window.exerciseEngine=await createExerciseEngine({store:exerciseStore});
  const settings=await exerciseStore.dispatch({id:crypto.randomUUID(),revision:exerciseStore.read().revision,date:exerciseStore.read().today,type:'MOVEMENT_SETTINGS',payload:{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:false,mode:'diary'}});if(!settings.ok)throw Error(settings.code);
  const created=await exerciseEngine.startSession({sportId:'gym',title:'Parallel'});if(!created.ok)throw Error(created.code);
  return created.sessionId;
 });
 const other=await context.newPage();await other.goto('/?mode=local');
 await page.evaluate(()=>{window.savedDraftPromise=exerciseEngine.scheduleDraft({...exerciseEngine.drafts()[0],note:'FIRST_TAB_INPUT'},{delayMs:2000});});
 const written=await other.evaluate(async()=>{
  const {createStore}=await import('/dist/core/store.js');const s=await createStore({mode:'local'}),d=s.read().movement.drafts[0];d.note='SECOND_TAB_COMMIT';
  const r=await s.dispatch({id:crypto.randomUUID(),revision:s.read().revision,date:d.date,type:'SESSION_SAVE',payload:{session:d}});s.dispose();return r;
 });expect(written.ok).toBe(true);
 const conflict=await page.evaluate(async id=>{
  await exerciseStore.refresh();const result=await exerciseEngine.flushDraft(id);return {result,promise:await savedDraftPromise,pending:exerciseEngine.pendingDraft(id)?.note,persisted:exerciseEngine.drafts()[0].note};
 },sessionId);
 expect(conflict.result.code).toBe('CONFLICT');expect(conflict.promise.code).toBe('CONFLICT');expect(conflict.pending).toBe('FIRST_TAB_INPUT');expect(conflict.persisted).toBe('SECOND_TAB_COMMIT');
});
