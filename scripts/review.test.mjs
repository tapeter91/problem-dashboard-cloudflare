import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, solvedDays } from '../public/review.js';

test('only completed original items qualify, including repeated aliases just once', () => {
  const item = {problem_id:'a',title:'A',done:true};
  const data = {days:[{learning_day:1,items:[item,{...item,done:false}]},
    {learning_day:2,items:[{...item,problem_id:'b',title:'Alias'}]}],
    problems:{a:{},b:{}},redo_schedule:{tasks:[{done:true}]}};
  const groups = solvedDays(data,()=>({leetcode:'same'})).map(d=>d.items);
  assert.deepEqual(groups.map(g=>g.length),[1,1]);
  for (const mode of ['each','total','all']) assert.equal(draw(groups,mode,5).length,1);
});

test('per-day draw fills possible quotas even with shared questions and sparse days', () => {
  const groups = [['A','B','C'],['A','B'],[],['D','E']].map((keys,day)=>keys.map(key=>({key,day})));
  for (let n=0;n<50;n++) {
    const set = draw(groups,'each',2);
    assert.equal(new Set(set.map(i=>i.key)).size,5);
    assert.ok(groups.every((_,day)=>set.filter(i=>i.day===day).length<=2));
    assert.equal(draw(groups,'total',3).length,3);
    assert.equal(draw(groups,'all',1).length,5);
  }
  assert.deepEqual(draw([],'total',5),[]);
});
