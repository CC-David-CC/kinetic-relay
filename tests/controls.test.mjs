import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centerTable,controls,targetAt} from '../src/view/headset.mjs';
import {MARBLES,newlyEarned,finishIndex} from '../src/model/collection.mjs';

test('physical board squares and tracked control targets never overlap',()=>{
  const hud=controls({stock:['curve'],kind:'curve',rot:0,speed:1,left:1});
  for(let index=0;index<36;index++){
    const x=index%6,z=Math.floor(index/6);
    for(const dx of [-.49,0,.49])for(const dz of [-.49,0,.49])assert.deepEqual(targetAt(x+dx,z+dz,hud),{id:'cell',index});
  }
  for(const b of hud)assert.equal(targetAt(b.x,b.z,hud)?.id,b.id);
  assert.equal(new Set(hud.map(x=>x.id)).size,hud.length);
  assert.equal(targetAt(0,5.62,hud),null);
  assert.equal(targetAt(-2,0,hud),null);
});
test('the tabletop is always in front of the viewer',()=>{
  const transform={position:{x:2,y:1.65,z:-2},orientation:{x:0,y:0,z:0,w:1}};
  const a=centerTable(transform);
  assert.ok(Math.abs(a.x-2)<.0001&&a.y<1.65&&a.z<-3);
  const b=centerTable({...transform,orientation:{x:0,y:1,z:0,w:0}});
  assert.ok(b.z> -1&&Math.abs(b.x-2)<.0001);
});
test('milestones unlock only once, with safe storage defaults',()=>{
  assert.equal(newlyEarned(0,2),-1);
  assert.equal(newlyEarned(1,3),1);
  assert.equal(newlyEarned(3,3),-1);
  assert.equal(finishIndex(-1,60),0);assert.equal(finishIndex(999,60),0);
  MARBLES.slice(1).forEach(([,cost],i)=>{
    assert.equal(finishIndex(i+1,cost-1),0);
    assert.equal(finishIndex(i+1,cost),i+1);
  });
  assert.equal(MARBLES.at(-1)[1],60);
});
