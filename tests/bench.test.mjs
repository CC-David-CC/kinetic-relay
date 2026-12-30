import test from 'node:test';
import assert from 'node:assert/strict';
import {Bench,validate} from '../src/model/bench.mjs';
import {cell,PLANS,TYPES,tag} from '../src/model/plans.mjs';
import {Machine,MAX_TICK,HZ,medals} from '../src/model/machine.mjs';

const finish=m=>{while(m.phase==='running')m.step();return m};
const solve=p=>new Bench(p.id,{tiles:[],parts:p.solution});
const stats=m=>[m.phase,m.progress,m.collected,m.tick,m.position,m.rotation,m.contacts,m.open,m.visited,
  m.track.length,[...m.flip],m.chain.map(({p,q})=>[p.x,p.y,p.z,q.x,q.y,q.z,q.w])];

test('a preset can be removed, saved, reopened and reset',()=>{
  const b=new Bench(1),start=b.encode();
  b.erase(cell('B2'));const saved=b.encode();
  const {bench}=Bench.decode(saved);
  assert.equal(bench.parts.length,0);bench.reset();assert.equal(bench.encode(),start);
  bench.undo();assert.equal(bench.encode(),saved);
  bench.redo();assert.equal(bench.encode(),start);
});
test('moves are atomic and bounded by socket and tray limits',()=>{
  const b=new Bench(2),before=b.encode();
  for(const fn of [()=>b.erase(cell('A5')),()=>b.rotate(cell('A5')),()=>b.move(cell('A5'),cell('C2')),
    ()=>b.place(cell('A1'),'curve'),()=>b.place(cell('E5'),'pivot'),()=>b.place(cell('E5'),'mark')]){
    assert.throws(fn);assert.equal(b.encode(),before);
  }
  assert.ok(b.place(cell('E5'),'curve',0));
  assert.ok(b.move(cell('E5'),cell('F5')));
  assert.ok(b.place(cell('E2'),'curve',2));
  assert.throws(()=>b.place(cell('D5'),'curve'));
  assert.throws(()=>b.move(cell('F5'),cell('E2')));
  assert.equal(b.left('curve'),0);
  for(let i=0;i<88;i++)b.rotate(cell('E2'));
  assert.equal(b.history.length,72);
  b.undo();b.erase(cell('F5'));assert.equal(b.redo(),false);
});
test('custom machines keep a bell and launcher, renumber rings and move a unique switch',()=>{
  const b=new Bench(-1);
  assert.throws(()=>b.erase(12));assert.throws(()=>b.erase(23));
  b.place(0,'mark');b.place(1,'mark');b.erase(0);
  assert.equal(b.at(1).number,2);
  b.place(2,'start',2);b.rotate(2);
  assert.equal(b.at(12),undefined);assert.equal(b.at(2).rot,3);
  b.place(3,'key');b.place(4,'key');assert.equal(b.at(3),undefined);
  b.move(4,5);assert.equal(b.at(5).kind,'key');
  assert.deepEqual(Bench.decode(b.encode()).bench.board,b.board);
});
test('fresh launch can only fire once and step is a fixed 120 Hz',async()=>{
  const m=await new Bench().simulate();
  try{
    assert.equal(HZ,120);assert.equal(m.tick,0);m.step();assert.equal(m.tick,0);
    assert.equal(m.launch(),true);assert.equal(m.launch(),false);m.step();assert.equal(m.tick,1);
    finish(m);assert.equal(m.phase,'failed');assert.equal(m.launch(),false);
    const after=stats(m);m.step();assert.deepEqual(stats(m),after);
  }finally{m.dispose();m.dispose()}
});
test('rejects foreign, invalid, unbounded and inconsistent checkpoints before changing state',async()=>{
  const b=new Bench(3);
  const original=b.encode();
  for(const change of [
    s=>s.appId='pocket-rally',s=>s.kind='raw',s=>s.gameBuild='other',s=>s.schemaVersion=4,
    s=>s.payload.id=20,s=>s.payload.tick=-1,s=>s.payload.tick=1,s=>s.payload.tick=1.2,
    s=>s.payload.tick=MAX_TICK+1,s=>s.payload.trials=1e12,s=>s.payload.clues=-2,
    s=>s.payload.board.tiles.push({kind:'start',rot:1,at:4}),
    s=>s.payload.board.parts=[{kind:'curve',rot:1,at:89}],s=>s.payload.board.parts='text',
    s=>s.payload.world='fake',s=>s.payload=null]){
    const doc=JSON.parse(original);change(doc);
    assert.throws(()=>Bench.decode(JSON.stringify(doc)));assert.equal(b.encode(),original);
  }
  assert.throws(()=>Bench.decode(''));
  assert.throws(()=>Bench.decode(' '.repeat(65537)));
  await assert.rejects(()=>b.simulate(MAX_TICK+1));
  await assert.rejects(()=>b.simulate(MAX_TICK),/finish time/);
});
test('custom machine slots are unique and numbered in order',()=>{
  const b=new Bench(-1);
  const bad=structuredClone(b.board);bad.tiles.push(bad.tiles[0]);
  assert.throws(()=>validate(-1,bad));
  bad.tiles.pop();bad.tiles[2].number=2;
  assert.throws(()=>validate(-1,bad));
});
test('blueprint advice terminates with a playable solution on every board',async()=>{
  for(const p of PLANS){
    const b=new Bench(p.id);
    let count=0;
    while(b.hint().at!==null){
      const slot=b.hint().at,part=p.solution.find(t=>t.at===slot);
      assert.ok(++count<100);
      if(b.at(slot))b.rotate(slot);else b.place(slot,part.kind,part.rot);
    }
    assert.equal(b.history.length>0,true);
    const m=await b.simulate();m.launch();
    try{assert.equal(medals(finish(m),p.par),3,p.name)}finally{m.dispose()}
  }
});
test('an airborne sphere skips a ring underneath it and cannot win',async()=>{
  const marks=[{kind:'start',at:0,rot:1},{kind:'mark',at:2,number:1,rot:0},{kind:'bell',at:5,rot:0}];
  const m=await Machine.create(marks,[{kind:'spring',at:1,rot:1}]);m.launch();
  try{
    finish(m);assert.equal(m.progress,0);assert.match(m.reason,/ring 1/);
    assert.ok(m.track.some(p=>p.y>.72&&Math.abs(p.x-2)<.32));
    assert.equal(medals(m,3),0);
  }finally{m.dispose()}
});
test('ring order and the transverse coordinate cannot be bypassed',async()=>{
  for(const [at,pattern] of [[9,/Ring 1/],[4,/Ring 1/]]){
    const m=await Machine.create([{kind:'start',at:0,rot:1},{kind:'mark',at,number:1,rot:0},
      {kind:'mark',at:3,number:2,rot:0},{kind:'bell',at:5,rot:0}]);
    try{m.launch();finish(m);assert.match(m.reason,pattern);assert.equal(m.progress,0)}
    finally{m.dispose()}
  }
});
test('the door stays solid until the last physical hinge has moved',async()=>{
  const plan=PLANS.find(p=>p.tiles.some(t=>t.kind==='key')&&p.tiles.some(t=>t.kind==='lock'));
  const withheld=await Machine.create(plan.tiles.filter(t=>t.kind!=='key'),plan.solution);
  try{withheld.launch();finish(withheld);assert.equal(withheld.phase,'failed');assert.match(withheld.reason,/switch/)}
  finally{withheld.dispose()}
  const m=await solve(plan).simulate();m.launch();
  try{
    while(m.phase==='running'&&m.open===null)m.step();
    assert.ok(m.open>m.pressed);assert.ok(Math.abs(m.chain[3].q.z)>.26);
    finish(m);assert.equal(m.phase,'won');
  }finally{m.dispose()}
});
for(const p of PLANS)test('mid-flight replay restores '+p.name+' exactly',async()=>{
  const b=solve(p),a=await b.simulate();let c;
  b.trials=4;b.clues=2;a.launch();
  try{
    while(a.tick<115&&a.phase==='running')a.step();
    const json=b.encode(a),loaded=Bench.decode(json);
    c=await loaded.bench.simulate(loaded.tick);
    assert.equal(loaded.bench.encode(c),json);assert.deepEqual(stats(c),stats(a));
    assert.equal(c.events.length,0);
    assert.deepEqual(stats(finish(c)),stats(finish(a)));
    for(const kind of TYPES)assert.ok(loaded.bench.left(kind)>=0);
    assert.equal(a.phase,'won',tag(a.lastHome));
  }finally{a.dispose();c?.dispose()}
});
