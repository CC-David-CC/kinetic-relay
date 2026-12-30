import * as T from 'three';
import {PARTS,ICONS,ARROWS,coord} from '../model/plans.mjs';

// The only coordinate system used by the mechanisms is the original 6 × 6
// table. Translate a tracked ray to those coordinates before choosing a hit.
const widths=[[-.8,.75,2.3,3.85,5.4],[-.8,.75,2.3,3.85,5.4]];
export function controls({stock,kind,rot,phase,paused,canNext,speed,muted,parts,left}){
  const tool=PARTS[kind]||'Parts';
  const tip=kind==='curve'||kind==='pivot'?ICONS[rot]:kind==='spring'?ARROWS[rot]:'';
  const action=phase==='won'?(canNext?'Next puzzle':'Finish'):phase==='running'?(paused?'Resume':'Pause'):phase==='failed'?'Retry':'Launch';
  return [
    ['part',stock.includes(kind)?tool+' '+tip+'  '+left:tool],['turn','Rotate'],['erase',kind==='eraser'?'Done':'Remove'],['undo','Undo'],['run',action],
    ['edit',parts?'Edit build':'Edit'],['step','Step'],['speed',speed+'× speed'],['mute',muted?'Unmute':'Mute'],['exit','Exit']
  ].map(([id,label],i)=>({id,label,x:widths[Math.floor(i/5)][i%5],z:6.25+Math.floor(i/5)*.72,w:1.47,d:.65}));
}
export function targetAt(x,z,buttons){
  if(x>=-.5&&x<5.5&&z>=-.5&&z<5.5)return {id:'cell',index:Math.floor(x+.5)+6*Math.floor(z+.5)};
  return buttons.find(b=>Math.abs(b.x-x)<=b.w/2&&Math.abs(b.z-z)<=b.d/2)??null;
}
export function centerTable(transform){
  const p=transform.position,o=transform.orientation;
  const forward=new T.Vector3(0,0,-1).applyQuaternion(new T.Quaternion(o.x,o.y,o.z,o.w));
  const heading=Math.hypot(forward.x,forward.z)<.001?0:Math.atan2(-forward.x,-forward.z);
  return {heading,x:p.x-Math.sin(heading)*1.04,y:p.y-.17,z:p.z-Math.cos(heading)*1.04};
}
function surface(parent,width,height,scale,x,y,z){
  const canvas=document.createElement('canvas');
  canvas.width=Math.floor(width*scale);canvas.height=Math.floor(height*scale);
  const c=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const geometry=new T.PlaneGeometry(width,height);
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
  const face=new T.Mesh(geometry,material);
  face.rotation.x=-Math.PI/2;face.position.set(x,y,z);
  parent.add(face);
  function text(value,x,z,size,color='#fff3d8',max=8){
    c.fillStyle=color;c.font='bold '+size*scale+'px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText(value,(width/2+x)*scale,(height/2+z)*scale,max*scale);
  }
  function box(x,z,w,d,bg,border){
    c.beginPath();c.roundRect((width/2+x-w/2)*scale,(height/2+z-d/2)*scale,w*scale,d*scale,.06*scale);
    c.fillStyle=bg;c.fill();c.strokeStyle=border;c.lineWidth=scale*.02;c.stroke();
  }
  return {c,text,box,clear(){c.clearRect(0,0,canvas.width,canvas.height)},commit(){map.needsUpdate=true},
    dispose(){face.removeFromParent();geometry.dispose();material.dispose();map.dispose()}};
}
function station(scene,mode,api){
  const world=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.04,60);
  if(mode==='immersive-vr')world.background=new T.Color(0x0b1f29);
  const mount=new T.Group(),board=new T.Group();
  world.add(mount);mount.add(board);board.scale.setScalar(.109);
  const table=new T.Group();table.position.set(-2.5,0,-2.5);
  board.add(table);table.add(scene);
  const bar=surface(table,8.3,1.62,144,2.5,.115,6.61);
  const top=surface(table,8.4,1.29,146,2.5,.13,-1.53);
  const rings=surface(table,6.8,6.8,124,2.5,.14,2.5);
  const cursorMaterial=new T.MeshBasicMaterial({color:0x90ffca,side:T.DoubleSide,depthTest:false,transparent:true});
  const cursorMesh=new T.RingGeometry(.126,.17,32);
  const pointers=Array.from({length:2},()=>{
    const n=new T.Mesh(cursorMesh,cursorMaterial);n.rotation.x=-Math.PI/2;n.renderOrder=102;n.visible=false;table.add(n);return n;
  });
  let anchored=false,buttons=[],signature='',lift=0;
  function center(view){
    const {heading,x,y,z}=centerTable(view.transform);
    mount.position.set(x,y+lift,z);mount.rotation.set(0,heading,0);
    board.rotation.x=.82;anchored=true;
    world.updateMatrixWorld(true);
  }
  function update(snapshot){
    const key=JSON.stringify(snapshot);
    if(key===signature)return;
    signature=key;
    const s=snapshot;
    buttons=controls(s);bar.clear();
    for(const b of buttons){
      const active=b.id==='run',x=b.x-2.5,z=b.z-6.61;
      bar.box(x,z,b.w,b.d,active?'#ffcf59':'#184050','#daa55a');
      bar.text(b.label,x,z,.203,active?'#30150d':'#fff6e4',b.w-.12);
    }
    bar.commit();top.clear();
    top.box(0,0,8.32,1.24,'#0d2d33','#ddab5d');
    top.text(s.name+'    ·    '+s.progress+' / '+s.rings.length+' rings',0,-.33,.294,'#ffe9ae',7.86);
    top.text(s.info,0,.02,.206,'#e8fbfd',7.91);
    top.text('Select a socket to fit or turn a part. Squeeze to recenter.',0,.35,.19,'#94e6e4');
    top.commit();rings.clear();
    for(let i=0;i<6;i++){
      rings.text(String.fromCharCode(65+i),i-2.5,-3.14,.21);
      rings.text(String(i+1),-3.14,i-2.5,.21);
    }
    for(const mark of s.rings){
      const [x,z]=coord(mark.at);
      rings.box(x-2.5,z-2.5,.445,.445,s.progress>=mark.number?'#06704c':'#076dab','#9bd0f2');
      rings.text(String(mark.number),x-2.5,z-2.5,.3);
    }
    rings.commit();
  }
  function project(pose){
    if(!pose||!anchored)return null;
    table.updateWorldMatrix(true,false);
    const matrix=table.matrixWorld.clone().invert().multiply(new T.Matrix4().fromArray(pose.transform.matrix));
    const ray=new T.Ray(new T.Vector3().setFromMatrixPosition(matrix),new T.Vector3(0,0,-1).transformDirection(matrix));
    return ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.115),new T.Vector3());
  }
  function act(pose){
    const point=project(pose);
    if(!point)return;
    const hit=targetAt(point.x,point.z,buttons);
    if(hit)api.action(hit);
  }
  function frame(space,frame,session){
    const view=frame.getViewerPose(space);
    if(!view)return false;
    if(!anchored)center(view);
    update(api.state());
    for(let i=0;i<pointers.length;i++){
      const n=pointers[i],source=session.inputSources[i];
      const pos=source&&project(frame.getPose(source.targetRaySpace,space));
      n.visible=!!pos&&Math.abs(pos.x-2.5)<4.22&&pos.z>-2.2&&pos.z<7.4;
      if(n.visible)n.position.copy(pos);
    }
    return true;
  }
  function dispose(){
    scene.removeFromParent();bar.dispose();top.dispose();rings.dispose();cursorMaterial.dispose();cursorMesh.dispose();
    world.clear();
  }
  return {camera,world,act,frame,dispose,recenter(){anchored=false}};
}

// WebXR owns its own animation clock. Entry and exit never destroy or clone
// the Rapier world, even if requesting permission fails or the window closes.
export function headset(renderer,scene){
  let session=null,rig=null,disposed=false,waiting=false,clock=null,callbacks=null;
  const manager=renderer.xr;
  function finish(){
    const old=callbacks;
    callbacks=null;
    manager.setAnimationLoop(null);
    clock?.abort();clock=null;
    rig?.dispose();rig=null;session=null;waiting=false;
    manager.enabled=false;
    if(old&&!disposed)old.end();
  }
  function close(){
    if(session)void session.end().catch(finish);
  }
  async function enter(mode,api,draw){
    if(waiting||session||disposed||!navigator.xr)return false;
    waiting=true;
    let requested;
    try{
      requested=await navigator.xr.requestSession(mode,{requiredFeatures:['local']});
      if(disposed||!api.alive()){await requested.end();waiting=false;return false}
      session=requested;callbacks=api;clock=new AbortController();
      const listen=(type,fn)=>session.addEventListener(type,fn,{signal:clock.signal});
      manager.enabled=true;manager.setReferenceSpaceType('local');
      rig=station(scene,mode,api);
      listen('squeeze',()=>rig?.recenter());
      listen('visibilitychange',()=>{if(session.visibilityState!=='visible')api.pause()});
      listen('select',event=>{
        const space=manager.getReferenceSpace();
        if(!space||!rig||session.visibilityState!=='visible'||!api.alive())return;
        rig.act(event.frame.getPose(event.inputSource.targetRaySpace,space));
      });
      manager.setAnimationLoop((time,frame)=>{
        if(!rig||!frame||!session)return;
        if(!api.alive()){close();return}
        const space=manager.getReferenceSpace();
        if(!space||session.visibilityState!=='visible'||!rig.frame(space,frame,session)){api.pause();return}
        api.advance(time);draw();
      });
      listen('end',()=>queueMicrotask(finish));
      await manager.setSession(requested);
      waiting=false;
      return !!session;
    }catch(error){
      if(requested)await requested.end().catch(()=>{});
      finish();throw error;
    }
  }
  return {enter,close,get active(){return !!session||waiting},get ready(){return !!session&&!!rig},
    render(camera){if(rig&&manager.isPresenting)renderer.render(rig.world,rig.camera);else if(!session)renderer.render(scene,camera)},
    dispose(){disposed=true;close();finish()}};
}
