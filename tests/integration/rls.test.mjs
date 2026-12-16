import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '../../dist/core/node_modules/@electric-sql/pglite/dist/index.js';
test('SQL migration and real PostgreSQL RLS in isolated in-memory test database',async()=>{
 const db=new PGlite(),a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
 try {
  // Supabase's auth schema is represented solely by synthetic users and auth.uid().
  await db.exec(`create role anon; create role authenticated;
   create schema auth; create table auth.users(id uuid primary key);
   insert into auth.users values ('${a}'),('${b}');
   create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema public,auth to authenticated,anon;
   grant execute on function auth.uid() to authenticated,anon;`);
  await db.exec(readFileSync(new URL('../../supabase/001_pulse_state.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../../supabase/verify_policies.sql',import.meta.url),'utf8'));
  const asUser=async uid=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');};
  await asUser(a);
  await db.query('insert into public.pulse_state(user_id,payload) values ($1,$2)',[a,{water:500}]);
  assert.equal((await db.query('select * from public.pulse_state')).rows.length,1);
  await assert.rejects(db.query('update public.pulse_state set revision=3 where user_id=$1',[a]),/revision/);
  const now=await db.query('update public.pulse_state set revision=2 where user_id=$1 and revision=1 returning revision',[a]);assert.equal(now.rows.length,1);
  const stale=await db.query('update public.pulse_state set revision=2 where user_id=$1 and revision=1 returning revision',[a]);assert.equal(stale.rows.length,0);
  await asUser(b);
  assert.equal((await db.query('select * from public.pulse_state where user_id=$1',[a])).rows.length,0);
  await assert.rejects(db.query('insert into public.pulse_state(user_id,payload) values ($1,$2)',[a,{}]),/row-level security/);
  assert.equal((await db.query('update public.pulse_state set revision=3,payload=$1 where user_id=$2 returning *',[{},a])).rows.length,0);
  assert.equal((await db.query('delete from public.pulse_state where user_id=$1 returning *',[a])).rows.length,0);
  await db.query('insert into public.pulse_state(user_id,payload) values ($1,$2)',[b,{own:true}]);
  await assert.rejects(db.query('update public.pulse_state set user_id=$1,revision=2 where user_id=$2',[a,b]));
  await db.exec('reset role; set role anon');
  for(const sql of ['select * from public.pulse_state',`insert into public.pulse_state(user_id,payload) values ('${a}','{}')`,`update public.pulse_state set revision=3 where user_id='${a}'`,`delete from public.pulse_state where user_id='${a}'`]) await assert.rejects(db.query(sql),/permission denied/);
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub','',false)");await db.exec('set role authenticated');
  assert.equal((await db.query('select * from public.pulse_state')).rows.length,0);
  await assert.rejects(db.query('insert into public.pulse_state(user_id,payload) values ($1,$2)',[a,{}]),/row-level security/);
  await asUser(a);const preserved=(await db.query('select payload,revision from public.pulse_state')).rows[0];assert.deepEqual(preserved.payload,{water:500});assert.equal(Number(preserved.revision),2);
  await db.query('delete from public.pulse_state where user_id=$1',[a]);assert.equal((await db.query('select * from public.pulse_state')).rows.length,0);
  await asUser(b);assert.deepEqual((await db.query('select payload from public.pulse_state')).rows[0].payload,{own:true});
 } finally {await db.close();}
});
