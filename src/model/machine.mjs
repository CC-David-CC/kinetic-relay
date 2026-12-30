import * as R from '@dimforge/rapier3d-compat';
import {coord,ports,item,tag,SIZE,FACE,VECTORS,TYPES} from './plans.mjs';

export const HZ=120,MAX_TICK=HZ*29,RADIUS=.143,SPEED=2.5;
export const G=12,ARC=.32,STEP=1/HZ;
const vec=(x,y,z)=>({x,y,z});
const up=(v)=>vec(0,v,0);
const vector=(dir,v)=>vec(VECTORS[dir][0]*v,0,VECTORS[dir][1]*v);
const safe=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
let pending;
export const initPhysics=()=>pending??=R.init();

export function medals(machine,par){
  if(machine.phase!=='won')return 0;
  return 1+Number(machine.collected)+Number(machine.parts.length<=par);
}
function segments(tiles){
  // Merge neighboring floor strips. Only unbridged pits are open.
  const strips=[];
  for(let z=0;z<SIZE;z++){
    let start=0;
    for(let x=0;x<=SIZE;x++){
      if(x!==SIZE&&!tiles.some(t=>t.kind==='pit'&&t.at===z*SIZE+x))continue;
      if(start<x)strips.push([start,x,z]);
      start=x+1;
    }
  }
  return strips;
}
export class Machine {
  static async create(tiles,parts=[],tick=0){
    await initPhysics();
    if(!safe(tick,0,MAX_TICK))throw Error('Trial time is outside the mechanism range.');
    const m=new Machine(tiles,parts);
    if(tick){
      m.launch();
      while(m.tick<tick&&m.phase==='running')m.step();
      m.events.length=0;
      if(m.tick!==tick){m.dispose();throw Error('The saved trial passed its finish time.')}
    }
    return m;
  }
  constructor(tiles,parts){
    this.parts=structuredClone(parts);
    this.tiles=structuredClone([...tiles,...parts]);
    this.start=item(tiles,'start');this.bell=item(tiles,'bell');
    if(!this.start||!this.bell)throw Error('The machine needs a launcher and a bell.');
    this.dir=this.start.rot;
    this.tick=0;this.phase='ready';this.reason='';this.fault=null;
    this.events=[];this.contacts=0;this.progress=0;this.collected=!item(tiles,'star');
    this.count=tiles.filter(t=>t.kind==='mark').length;this.flip=new Map();
    this.sensors=[];this.bars=[];this.dominoes=[];this.turn=null;
    this.pressed=null;this.open=null;this.lastHome=this.start.at;
    this.track=[];this.visited=[];this.impacts=new Map();
    const world=this.world=new R.World(up(-G));
    world.timestep=STEP;world.numSolverIterations=8;
    const [x,z]=coord(this.start.at);
    const marble=R.RigidBodyDesc.dynamic().setTranslation(x,RADIUS+.001,z).setCcdEnabled(true).setCanSleep(false);
    this.body=world.createRigidBody(marble);
    this.ball=world.createCollider(R.ColliderDesc.ball(RADIUS).setFriction(0).setRestitution(.015).setDensity(7.7),this.body);
    for(const [a,b,j] of segments(tiles)){
      world.createCollider(R.ColliderDesc.cuboid((b-a)*.5,.12,.5).setTranslation((a+b-1)*.5,-.12,j).setFriction(0));
    }
    for(const t of this.tiles){
      const [u,v]=coord(t.at);
      if(t.kind==='block'||t.kind==='lock'){
        const c=world.createCollider(R.ColliderDesc.cuboid(.413,.54,.413).setTranslation(u,.46,v));
        this.bars.push({t,c});
      }else if(t.kind==='pit'||t.kind==='start')continue;
      else {
        // Sphere / short vertical cylinder intersection, with real height.
        // An airborne marble cannot score a ring by crossing its X coordinate.
        const rail=t.kind==='curve'||t.kind==='pivot';
        const radius=rail?ARC-RADIUS:t.kind==='bell'?.21:t.kind==='spring'?.015:.15;
        const c=world.createCollider(R.ColliderDesc.cylinder(.115,radius).setTranslation(u,.125,v).setSensor(true));
        this.sensors.push({t,c,active:false});
        if(t.kind==='key')this.makeChain(u,v);
      }
    }
    this.track.push(this.position);
  }
  makeChain(x,z){
    // A small enclosed bank of four upright dominoes sits above the treadle.
    // The key imparts energy to the first only. The fourth opens the shutters.
    const w=this.world;
    const base=w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,.45,z-.23));
    for(let i=0;i<4;i++){
      const b=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x-.33+.161*i,.632,z-.23)
        .setCanSleep(false));
      w.createCollider(R.ColliderDesc.cuboid(.027,.181,.087).setFriction(.3).setDensity(2.6),b);
      const pin=R.JointData.revolute(vec(-.33+.161*i+.027,0,0),vec(.027,-.181,0),vec(0,0,1));
      w.createImpulseJoint(pin,base,b,true).setLimits(-Math.PI*0.5,0);
      this.dominoes.push(b);
    }
  }
  get position(){
    const {x,y,z}=this.body.translation();
    return {x,y,z};
  }
  get rotation(){
    const {x,y,z,w}=this.body.rotation();
    return {x,y,z,w};
  }
  get chain(){
    return this.dominoes.map(d=>({p:d.translation(),q:d.rotation()}));
  }
  emit(kind,at,value=0){
    this.events.push({kind,at,tick:this.tick,value});
    this.impacts.set(at,this.tick);
  }
  velocity(dir){
    const v=vector(dir,SPEED);
    this.body.setLinvel(v,true);
    this.body.setAngvel(vec(v.z/RADIUS,0,-v.x/RADIUS),true);
  }
  launch(){
    if(this.phase!=='ready')return false;
    this.phase='running';this.velocity(this.dir);
    this.emit('launch',this.start.at);
    return true;
  }
  fail(text,at){
    if(this.phase!=='running')return;
    this.phase='failed';this.reason=text;this.fault=at;
    this.emit('miss',at??this.lastHome);
  }
  bend(t){
    const [u,v]=coord(t.at),flip=this.flip.get(t.at)||0;
    const rot=(t.rot+flip)%4;
    const entry=(this.dir+2)%4;
    if(!ports(rot).includes(entry)){
      this.fail(`The rail at ${tag(t.at)} needs an opening to the ${FACE[entry]}.`,t.at);return;
    }
    const exit=ports(rot).find(side=>side!==entry);
    const here=this.position;
    const radius=Math.hypot(here.x-u,here.z-v);
    const a=vector(entry,1),b=vector(exit,1);
    // The curved guide constrains the marble to an arc, tangent on entry
    // and exit. Outside the guide Rapier integrates a free dynamic sphere.
    this.turn={t,a,b,u,v,exit,radius,elapsed:0,duration:Math.max(1,Math.round(radius*Math.PI*.5/SPEED*HZ))};
    this.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true);
    this.emit('bank',t.at);
  }
  driveRail(){
    const tr=this.turn;
    tr.elapsed++;
    const phi=Math.PI*.5*tr.elapsed/tr.duration;
    const s=1-Math.sin(phi),c=1-Math.cos(phi);
    this.body.setNextKinematicTranslation(vec(tr.u+tr.radius*(tr.a.x*s+tr.b.x*c),
      RADIUS+.001,tr.v+tr.radius*(tr.a.z*s+tr.b.z*c)));
  }
  exitRail(){
    const {exit,t}=this.turn;
    this.dir=exit;
    this.body.setBodyType(R.RigidBodyType.Dynamic,true);
    this.velocity(exit);
    this.turn=null;
    if(t.kind==='pivot'){
      this.flip.set(t.at,(2+(this.flip.get(t.at)||0))%4);
      this.emit('flip',t.at);
    }
  }
  touch(t){
    this.contacts++;this.visited.push(t.at);
    const pos=tag(t.at);
    if(t.kind==='curve'||t.kind==='pivot')this.bend(t);
    else if(t.kind==='spring'){
      if(this.dir!==t.rot){this.fail(`Turn the spring at ${pos} to face ${FACE[this.dir]}.`,t.at);return}
      // Land just short of the next safe square, with time for a new bend.
      const v=vector(this.dir,SPEED);
      this.body.setLinvel({...v,y:G*1.79/(2*SPEED)},true);
      this.emit('spring',t.at);
    }else if(t.kind==='key'&&this.pressed===null){
      this.pressed=this.tick;
      this.dominoes[0].setLinvel(vec(2.72,.405,0),true);
      this.dominoes[0].setAngvel(vec(0,0,-15),true);
      this.emit('key',t.at);
    }else if(t.kind==='mark'){
      if(t.number===this.progress+1){
        this.progress++;this.emit('ring',t.at,t.number);
      }else if(t.number>this.progress+1){
        this.fail(`Ring ${this.progress+1} must light before ring ${t.number}.`,t.at);
      }
    }else if(t.kind==='star'&&!this.collected){
      this.collected=true;this.emit('star',t.at);
    }else if(t.kind==='bell'){
      if(this.progress!==this.count)this.fail(`The bell needs ring ${this.progress+1} first.`,t.at);
      else{
        this.phase='won';this.emit('bell',t.at);
        this.reason='All rings lit. The bell is singing!';
      }
    }
  }
  step(){
    if(this.phase!=='running')return;
    this.tick++;
    if(this.turn)this.driveRail();
    this.world.step();
    if(this.turn&&this.turn.elapsed>=this.turn.duration)this.exitRail();
    if(this.pressed!==null&&this.open===null&&Math.abs(this.dominoes.at(-1).rotation().z)>.26){
      this.open=this.tick;
      for(const {t,c} of this.bars)if(t.kind==='lock')c.setEnabled(false);
      this.emit('unlock',item(this.tiles,'key').at);
    }
    const p=this.position;
    if(this.tick%3===0)this.track.push(p);
    for(const b of this.bars){
      if(b.t.kind==='lock'&&this.open!==null)continue;
      let hit=false;
      this.world.contactPair(this.ball,b.c,manifold=>{if(manifold.numContacts())hit=true});
      if(hit){
        this.contacts++;
        this.fail(b.t.kind==='lock'?'Trip the copper domino switch before the gate.':`A wooden block stops the marble at ${tag(b.t.at)}.`,b.t.at);break;
      }
    }
    for(const sensor of this.sensors){
      const contact=this.world.intersectionPair(this.ball,sensor.c);
      if(sensor.active){
        const [u,v]=coord(sensor.t.at);
        if(Math.hypot(p.x-u,p.z-v)<.46)continue;
      }
      if(contact&&!sensor.active&&!this.turn&&this.phase==='running')this.touch(sensor.t);
      sensor.active=contact;
    }
    const x=Math.round(p.x),z=Math.round(p.z);
    if(x>=0&&x<SIZE&&z>=0&&z<SIZE)this.lastHome=x+z*SIZE;
    if(p.y<-.14){
      const t=this.tiles.find(t=>t.kind==='pit'&&t.at===this.lastHome);
      this.fail(t?`The marble fell at ${tag(t.at)}. Wind a spring one square before the gap.`:'The marble fell past the rim. Turn before the edge.',this.lastHome);
    }else if(Math.min(p.x,p.z)<-.63||Math.max(p.x,p.z)>SIZE-.37){
      this.fail(`Off the edge near ${tag(this.lastHome)}. Add a turn earlier in the run.`,this.lastHome);
    }else if(this.tick>=MAX_TICK)this.fail('The mechanism is looping. Try a different exit.',this.lastHome);
    if(this.phase!=='running')this.track.push(p);
  }
  dispose(){
    if(!this.world)return;
    this.world.free();this.world=null;
  }
}
