import {test,expect} from '@playwright/test';
test('T06 real browser engine splits Butterfly and persists empty replacement with undo protection',async({page})=>{
 await page.goto('/?mode=local');
 const result=await page.evaluate(async()=>{
  const {createStore}=await import('/dist/core/store.js'),{createExerciseEngine}=await import('/dist/core/exercise-engine.js');
  const s=await createStore({mode:'local'}),e=await createExerciseEngine({store:s});const ok=r=>{if(!r.ok)throw Error(JSON.stringify(r));return r;};
  ok(await s.dispatch({id:crypto.randomUUID(),revision:s.read().revision,date:s.read().today,type:'MOVEMENT_SETTINGS',payload:{sports:[{id:'gym',name:'Gym',kind:'gym'}],physioEnabled:true,mode:'diary'}}));
  const fly='pulse:9c65fa02cf2596fff811',replacement=e.alternatives(fly,{equipment:'Kabelzug'}).comparable[0].exercise.id;
  const {sessionId}=ok(await e.startSession({sportId:'gym',title:'Brust'}));ok(await e.addExercises(sessionId,[fly]));const d=e.drafts()[0],b=d.blocks[0];b.equipmentConfig='Maschine 04';b.sets=[{id:'done',kind:'work',done:true,kg:'35',reps:12},{id:'a',kind:'work',done:false,kg:null,reps:null},{id:'b',kind:'work',done:false,kg:null,reps:null}];ok(await e.saveDraft(d));
  const id=crypto.randomUUID(),swapped=ok(await e.replaceOpenSets(sessionId,b.id,replacement,{id}));const revision=s.read().revision;ok(await e.replaceOpenSets(sessionId,b.id,replacement,{id}));const unchanged=revision===s.read().revision;
  const edit=e.drafts()[0];edit.blocks[1].sets[0].kg='12.5';ok(await e.saveDraft(edit));const undo=await s.dispatch({id:crypto.randomUUID(),revision:s.read().revision,date:s.read().today,type:'UNDO',payload:{token:swapped.undoToken}});
  const result={swapped,unchanged,undo,retained:e.drafts()[0].blocks[1].sets[0].kg,templates:e.templates()};e.dispose();s.dispose();return result;
 });
 expect(result.swapped.sourceBlock.sets).toEqual([{id:'done',kind:'work',done:true,kg:'35',reps:12}]);expect(result.swapped.replacementBlock.sets).toHaveLength(2);expect(result.swapped.replacementBlock.sets.every(x=>x.kg===null&&x.reps===null&&!x.done)).toBe(true);expect(result.unchanged).toBe(true);expect(result.undo.code).toBe('EXPIRED');expect(result.retained).toBe('12.5');expect(result.templates).toEqual([]);
});

test('startup injects exactly one engine and cleanup disposes it; local mode and signup entry remain available',async({page})=>{
 await page.route('**/dist/core/exercise-engine.js',async route=>{
  const original=await route.fetch();let code=await original.text();code=code.replace('export async function createExerciseEngine(','async function originalCreateExerciseEngine(');
  code+='\nexport async function createExerciseEngine(options){window.engineCreated=(window.engineCreated??0)+1;const engine=await originalCreateExerciseEngine(options);const dispose=engine.dispose;engine.dispose=()=>{window.engineDisposed=(window.engineDisposed??0)+1;dispose();};return engine;}';await route.fulfill({response:original,body:code});
 });
 await page.goto('/?mode=local');await expect(page.locator('[data-key="setup-save"]')).toBeVisible();expect(await page.evaluate(()=>window.engineCreated)).toBe(1);
 await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false})));expect(await page.evaluate(()=>window.engineDisposed)).toBe(1);
});
