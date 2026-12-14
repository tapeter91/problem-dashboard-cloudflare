import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { serve } from '../src/mcp.js';
import { execute, tools } from '../src/tools.js';

function database() {
  let revision=0, document=JSON.stringify({problems:{},days:Array.from({length:28},(_,i)=>({learning_day:i+1,topic:'Practice',items:[]}))});
  return {prepare:()=>({
    first:()=>({revision,document}),
    bind:(data,rev)=>({run(){
      assert.equal(rev,revision++);
      document=data;
      return {meta:{changes:1}};
    }}),
  })};
}

test('round trip with distinct scheduled reviews, rollback, search, dates and deduplication', async()=>{
  const db=database();
  const run=(name,args={})=>execute(db,name,args);
  const a={day:6,tasks:[{title:'Test X',done:true,redo:true,neetcode_slug:'test-x'},{title:'Test Y',section:'must_solve',tag:'STANDARD'}]};
  const {result}=await run('add_tasks',a);
  assert.ok((await run('add_tasks',a)).result.every(i=>i.already_present));
  assert.equal((await run('search_tasks',{query:'test'})).tasks.length,2);
  assert.equal((await run('get_plan')).days[5].tasks.done,1);
  const id=result[1].item.id;
  await assert.rejects(run('set_task_status',{changes:[{id,done:true},{id:'missing',done:true}]}));
  assert.equal((await run('get_progress',{day:6,done:false})).days[0].tasks.length,1);
  await run('set_task_status',{changes:[{id,done:true,redo:true}]});
  const redos=(await run('get_redos',{source_day:6})).days;
  assert.deepEqual(redos.map(d=>d.day),[7,9,13]);
  const review=redos[0].redos[0];
  await run('set_redo_status',{changes:[{id:review.id,done:true}]});
  await assert.rejects(run('get_progress',{day:'today'}));
  await run('set_study_day',{day:6});
  assert.equal((await run('get_progress',{day:'tomorrow',done:true})).days[0].redos.length,1);
  await run('remove_redo',{id:review.id});
  await run('set_task_status',{changes:[{id,redo:false}]});
  assert.equal((await run('get_redos',{day:7})).days[0].redos.length,0);
  await assert.rejects(run('add_tasks',{day:1,tasks:[{title:'A',leetcode_slug:'../bad'}]}));
});

test('rejects unauthenticated access and serves MCP list and calls with writes gated',async()=>{
  const req=(method,params)=>new Request('https://example.com/mcp',{method:'POST',
    headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  const env={DB:database()};
  assert.equal((await worker.fetch(req('tools/list',{}),env)).status,503);
  assert.equal((await worker.fetch(req('tools/list',{}),{...env,ACCESS_TEAM_DOMAIN:'test.cloudflareaccess.com',ACCESS_AUDIENCE:'a',ALLOWED_EMAILS:'owner@example.org'})).status,401);
  const call=async(method,params={})=>(await (await serve(req(method,params),env)).json()).result;
  assert.equal((await call('tools/list')).tools.length,4);
  assert.ok((await call('tools/call',{name:'add_tasks',arguments:{}})).isError);
  env.MCP_WRITES_ENABLED='true';
  assert.equal((await call('tools/list')).tools.length,tools.length);
  const r=await call('tools/call',{name:'get_progress',arguments:{day:5}});
  assert.equal(JSON.parse(r.content[0].text).days[0].day,5);
});
