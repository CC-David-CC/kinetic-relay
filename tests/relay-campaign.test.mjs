import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Machine,medals} from '../src/model/machine.mjs';
import {PLANS,tag} from '../src/model/plans.mjs';

async function trial(plan,parts){
  const m=await Machine.create(plan.tiles,parts);
  m.launch();
  try{
    while(m.phase==='running')m.step();
    return {phase:m.phase,stars:medals(m,plan.par),tick:m.tick,reason:m.reason,path:m.visited.map(tag),progress:m.progress,events:m.events.map(e=>e.kind)};
  }finally{m.dispose()}
}
for(const plan of PLANS)test(plan.name+' requires an edit and has a working 3-star solution',async()=>{
  const blank=await trial(plan,plan.initial);
  assert.equal(blank.phase,'failed',JSON.stringify(blank));
  const solved=await trial(plan,plan.solution);
  assert.equal(solved.phase,'won',JSON.stringify(solved));
  assert.equal(solved.stars,3,JSON.stringify(solved));
  if(plan.tiles.some(t=>t.kind==='key'))assert.ok(solved.events.includes('unlock'));
  if(plan.group===3)assert.equal(solved.events.filter(e=>e==='flip').length,2);
});
