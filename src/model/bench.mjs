import {PLANS,PARTS,TYPES,SIZE,tag,description} from './plans.mjs';
import {Machine,MAX_TICK} from './machine.mjs';

export const EDITOR=['start','bell','mark','star','pit','block','key','lock'];
const validInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const atSlot=i=>validInt(i,0,SIZE**2-1);
const features=['curve','spring','pivot','start'];
const oneEach=['start','bell','key','star'];
const exact=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===fields.length&&fields.every(k=>Object.hasOwn(obj,k));
export const freeTemplate=()=>[
  {at:12,kind:'start',rot:1},{at:23,kind:'bell',rot:0},{at:14,kind:'mark',rot:0,number:1},
  {at:17,kind:'star',rot:0}
];
const remove=(tiles,at)=>tiles.filter(t=>t.at!==at);
const ordered=tiles=>{
  let n=0;
  return tiles.map(t=>t.kind==='mark'?{...t,number:++n}:t);
};
const available=(plan,parts,kind)=>plan?plan.stock[kind]-parts.filter(p=>p.kind===kind).length:36;
const initial=id=>({tiles:id===-1?freeTemplate():[],parts:id===-1?[]:structuredClone(PLANS[id].initial)});
const limit=36;
export function validate(id,board){
  if(!validInt(id,-1,PLANS.length-1)||!exact(board,['tiles','parts'])||!Array.isArray(board.parts)||!Array.isArray(board.tiles)||
    board.parts.length+board.tiles.length>limit||(id!==-1&&board.tiles.length))throw Error('Unknown machine blueprint.');
  const used=new Set(),single=new Set(),plan=PLANS[id];
  let rings=0;
  for(const [entries,fixed] of [[board.tiles,true],[board.parts,false]])for(const t of entries){
    if(!exact(t,t?.kind==='mark'?['at','kind','rot','number']:['at','kind','rot'])||
      !(fixed?EDITOR:TYPES).includes(t.kind)||!atSlot(t.at)||used.has(t.at)||
      !validInt(t.rot,0,features.includes(t.kind)?3:0)||plan&&!plan.spots.includes(t.at))throw Error('Invalid part or position.');
    used.add(t.at);
    if(oneEach.includes(t.kind)){
      if(single.has(t.kind))throw Error('A machine can have only one '+PARTS[t.kind]+'.');
      single.add(t.kind);
    }
    if(t.kind==='mark'&&(t.number!==++rings||rings>9))throw Error('Rings must be numbered from one to nine in order.');
  }
  if(plan&&TYPES.some(k=>available(plan,board.parts,k)<0))throw Error('More parts than this tray contains.');
  if(!plan&&(!single.has('start')||!single.has('bell')))throw Error('Keep one launcher and one bell on the bench.');
  return board;
}
export class Bench{
  constructor(id=0,board=initial(id)){
    this.id=id;this.plan=PLANS[id]||null;
    this.board=structuredClone(validate(id,board));
    this.history=[];this.future=[];this.trials=0;this.clues=0;
  }
  get custom(){return !this.plan}
  get tiles(){return this.plan?.tiles??this.board.tiles}
  get parts(){return this.board.parts}
  get stock(){return TYPES.filter(kind=>!this.plan||this.plan.stock[kind])}
  get rings(){return this.tiles.filter(p=>p.kind==='mark').length}
  get name(){return this.plan?.name??'Free workshop'}
  get spots(){return this.plan?.spots??Array.from({length:36},(_,i)=>i)}
  get all(){return [...this.tiles,...this.parts]}
  at(i){return this.all.find(piece=>piece.at===i)}
  left(kind){return available(this.plan,this.parts,kind)}
  canMove(i){return this.custom||this.parts.some(p=>p.at===i)}
  change(next,label){
    validate(this.id,next);
    if(JSON.stringify(next)===JSON.stringify(this.board))return false;
    this.history.push({board:this.board,label});
    if(this.history.length>72)this.history.shift();
    this.board=next;this.future.length=0;return true;
  }
  undo(){
    const entry=this.history.pop();if(!entry)return false;
    this.future.push({board:this.board,label:entry.label});
    this.board=entry.board;return true;
  }
  redo(){
    const entry=this.future.pop();if(!entry)return false;
    this.history.push({board:this.board,label:entry.label});
    this.board=entry.board;return true;
  }
  reset(){return this.change(initial(this.id),'Reset the bench')}
  rotate(i){
    const piece=this.at(i);
    if(!piece||!features.includes(piece.kind)||!this.canMove(i))throw Error('Choose a movable elbow, spring or flip rail.');
    const turn=p=>p.at!==i?p:{...p,rot:(p.rot+1)%4};
    return this.change({tiles:this.board.tiles.map(turn),parts:this.parts.map(turn)},'Rotate '+tag(i));
  }
  erase(i){
    const old=this.at(i);
    if(!old)return false;
    if(!this.canMove(i))throw Error(tag(i)+' is fixed to the board.');
    if(['start','bell'].includes(old.kind))throw Error('Move the '+PARTS[old.kind].toLowerCase()+' to another square.');
    const next={tiles:ordered(remove(this.board.tiles,i)),parts:remove(this.parts,i)};
    return this.change(next,`Remove ${PARTS[old.kind]} at ${tag(i)}`);
  }
  move(from,to){
    if(from===to)return false;
    if(!this.canMove(from)||!this.at(from)||!this.spots.includes(to)||this.at(to))throw Error('Drag a loose piece onto an empty socket.');
    const shift=p=>p.at===from?{...p,at:to}:p;
    return this.change({tiles:this.board.tiles.map(shift),parts:this.parts.map(shift)},`${tag(from)} → ${tag(to)}`);
  }
  place(at,kind,rot=0){
    if(kind==='eraser')return this.erase(at);
    if(!this.spots.includes(at))throw Error('Choose one of the brass sockets.');
    if(this.at(at))throw Error('Clear this square first or drag its part to another socket.');
    if(TYPES.includes(kind)&&this.left(kind)<=0)throw Error('No '+PARTS[kind].toLowerCase()+'s left. Move one, or undo.');
    let {tiles,parts}=this.board;
    if(oneEach.includes(kind))tiles=tiles.filter(p=>p.kind!==kind);
    const part={kind,at,rot:features.includes(kind)?rot:0};
    if(kind==='mark')part.number=this.rings+1;
    if(TYPES.includes(kind))parts=[...parts,part];
    else tiles=[...tiles,part];
    return this.change({tiles,parts},`${PARTS[kind]} at ${tag(at)}`);
  }
  hint(){
    if(!this.plan)return null;
    const extra=this.parts.find(p=>!this.plan.solution.some(q=>q.at===p.at&&q.kind===p.kind));
    if(extra)return {at:extra.at,text:`Remove the ${PARTS[extra.kind].toLowerCase()} at ${tag(extra.at)} to follow the blueprint.`};
    for(const p of this.plan.solution){
      const actual=this.at(p.at);
      if(!actual||p.rot!==actual.rot)return {at:p.at,text:`${actual?'Rotate':'Fit'} the ${description(p).toLowerCase()} at ${tag(p.at)}.`};
    }
    return {at:null,text:'The pieces match the blueprint. Launch the marble!'};
  }
  simulate(tick=0){return Machine.create(this.tiles,this.parts,tick)}
  encode(machine){
    const tick=machine?.tick||0;
    const payload={version:1,id:this.id,board:this.board,tick,trials:this.trials,clues:this.clues};
    return JSON.stringify({format:'ksu.game.save',schemaVersion:1,appId:'kinetic-relay',kind:'logical-snapshot',
      gameBuild:'kinetic-foundry-1',contentVersion:'2',payload});
  }
  static decode(text){
    if(typeof text!=='string'||text.length>65536)throw Error('Kinetic Relay file is too large.');
    const s=JSON.parse(text),p=s?.payload;
    if(!exact(s,['format','schemaVersion','appId','kind','gameBuild','contentVersion','payload'])||
      s.format!=='ksu.game.save'||s.appId!=='kinetic-relay'||s.kind!=='logical-snapshot'||s.gameBuild!=='kinetic-foundry-1'||
      s.schemaVersion!==1||s.contentVersion!=='2'||!exact(p,['version','id','board','tick','trials','clues'])||p.version!==1||
      !validInt(p.tick,0,MAX_TICK)||!validInt(p.trials,0,1e8)||!validInt(p.clues,0,1e8)||p.tick>0&&!p.trials)
      throw Error('Choose a save from Kinetic Relay, The Bell Works.');
    const bench=new Bench(p.id,p.board);
    bench.trials=p.trials;bench.clues=p.clues;
    return {bench,tick:p.tick};
  }
}
