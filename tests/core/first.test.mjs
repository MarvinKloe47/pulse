import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createStore} from '../../dist/core/store.js';
import {memoryStorage} from '../../dist/core/adapters.js';
test('confirmed water, reload, duplicate ID, conflict and undo',async()=>{
 const storage=memoryStorage(),s=await createStore({mode:'local',storage});
 const c={id:randomUUID(),revision:s.read().revision,date:s.read().date,type:'ADD',payload:{entry:{id:randomUUID(),kind:'water',amount:500,time:'08:00',note:''}}};
 const r=await s.dispatch(c); assert.equal(r.ok,true);assert.equal(r.xpDelta,50);assert.equal(s.read().day.waterMl,500);
 assert.equal((await s.dispatch(c)).xpDelta,0);
 const b=await createStore({mode:'local',storage});assert.equal(b.read().day.waterMl,500);
 assert.equal((await b.dispatch({...c,id:randomUUID(),revision:1})).code,'CONFLICT');
 const u=await s.dispatch({id:randomUUID(),revision:r.revision,date:c.date,type:'UNDO',payload:{token:r.undoToken}});
 assert.equal(u.ok,true);assert.equal(s.read().day.waterMl,0);assert.equal(s.read().xp,0);
});
