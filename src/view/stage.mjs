import * as T from 'three';
import {MARBLES} from '../model/collection.mjs';
import {headset} from './headset.mjs';
import {atelier,CLOTH} from './atelier.mjs';
import {coord,description,PARTS,tag,token,ARROWS,ICONS,VECTORS} from '../model/plans.mjs';
import {el,setText} from '../../cabinet.mjs';

const pi=Math.PI,clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=e=>({x:e.clientX,y:e.clientY});
const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

function table3D(canvas,context){
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,powerPreference:'low-power'});
  // With a software rasterizer the static geometry can take longer than
  // the entire time for the marble to pass a socket. Repaint it on board
  // changes and project the same moving sphere independently on the trace.
  const debug=context.getExtension('WEBGL_debug_renderer_info');
  const cpu=!!debug&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(context.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  const art=atelier();
  const camera=new T.OrthographicCamera(-4,4,4,-4,.05,60),scene=new T.Scene();
  const xr=headset(renderer,scene);
  const hemi=new T.HemisphereLight(0xfff6e2,0x8c6446,1.19);
  const sun=new T.DirectionalLight(0xfff5ce,1.64);
  const bounce=new T.DirectionalLight(0xbaddff,.88);
  sun.position.set(7,10,-1);sun.target.position.set(2.5,0,2.5);
  bounce.position.set(-4,5,5);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:1,far:24});
  sun.shadow.normalBias=.018;sun.shadow.bias=-.0007;sun.shadow.radius=2.1;
  scene.add(hemi,sun,sun.target,bounce);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  let finish=0,marble=art.sphere(scene);
  const shad=new T.Mesh(new T.CircleGeometry(.14,32),new T.MeshBasicMaterial({color:0x030b10,opacity:.55,transparent:true,depthWrite:false}));
  shad.rotation.x=-pi/2;scene.add(shad);
  const parts=new Map(),dominoes=[];
  let table,signature='',w=0,h=0,pixel=0,cache=null;
  function resize(v){
    if(xr.active)return;
    cache=null;
    const {width,height,scale,angle}=v;
    const dpr=Math.min(devicePixelRatio||1,4,4096/Math.max(width,height),Math.sqrt((cpu?2.35e6:11e6)/width/height));
    if(width!==w||height!==h||dpr!==pixel){
      w=width;h=height;pixel=dpr;
      renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
      const texels=cpu?512:w*dpr>=2400?4096:w*dpr>=1400?2048:w*dpr<530?512:1024;
      if(sun.shadow.mapSize.x!==texels){
        sun.shadow.mapSize.set(texels,texels);sun.shadow.map?.dispose();sun.shadow.map=null;
      }
    }
    camera.left=-width/scale/2;camera.right=-camera.left;
    camera.top=height/scale/2;camera.bottom=-camera.top;
    camera.position.set(2.5,10*Math.cos(angle),2.5+10*Math.sin(angle));
    camera.lookAt(2.5,0,2.5);camera.updateProjectionMatrix();
  }
  function repaint(bench,contrast,choice){
    cache=null;
    if(choice!==finish){
      art.discard(marble);finish=choice;marble=art.sphere(scene,choice);
    }
    const next=bench.id+'|'+contrast;
    if(next!==signature){
      signature=next;table?.release();table=art.board(scene,bench,contrast);
    }
    const all=bench.all;
    for(const [at,p] of parts)if(!all.some(t=>t.at===at&&t.kind===p.kind)){
      art.discard(p.mesh);parts.delete(at);
    }
    for(const t of all){
      if(!parts.has(t.at)){
        const mesh=art.mechanism(scene,t,!bench.canMove(t.at));
        parts.set(t.at,{mesh,kind:t.kind});
      }
      const p=parts.get(t.at);
      p.part=t;p.mesh.rotation.y=-t.rot*pi/2;
    }
    const key=all.find(t=>t.kind==='key');
    if(key&&!dominoes.length)for(let i=0;i<4;i++)dominoes.push(art.domino(scene,i));
    else if(!key)while(dominoes.length)art.discard(dominoes.pop());
  }
  function draw(v,bench,m,still){
    const projected=cpu&&m&&!xr.active;
    if(projected){
      const stamp=String(m.collected)+'|'+m.open+'|'+[...m.flip].join('+')+'|'+
        (m.pressed===null?'idle':Math.min(3,Math.floor((m.tick-m.pressed)/14)));
      if(cache===stamp)return true;
      cache=stamp;still=true;
    }else cache=null;
    marble.visible=shad.visible=!projected;
    const ball=m?.position;
    if(m?.phase==='won'&&!m.bellTime)m.bellTime=performance.now();
    if(ball){
      marble.position.set(ball.x,ball.y+.03,ball.z);
      const q=m.rotation;marble.quaternion.set(q.x,q.y,q.z,q.w);
      shad.position.set(ball.x,.014,ball.z);shad.material.opacity=clamp(.54-ball.y*.45,.1,.52);
    }else{
      const start=bench.tiles.find(p=>p.kind==='start'),[x,z]=coord(start.at);
      marble.position.set(x,.237,z);marble.quaternion.identity();shad.position.set(x,.015,z);
    }
    const chain=m?.chain||[];
    for(const {kind,mesh,part:t} of parts.values()){
      const age=(m?.tick??0)-(m?.impacts.get(t.at)??-200);
      const pulse=still||age>39?0:Math.sin(age/39*pi);
      mesh.position.y=0;mesh.visible=true;
      if(kind==='pivot'){
        const flip=m?.flip.get(t.at)||0;
        const turn=!still&&m?.flip.has(t.at)&&age<16?pi*(1-age/16):0;
        mesh.rotation.y=-(t.rot+flip)*pi/2+turn;
      }
      if(kind==='key')for(const [i,b] of dominoes.entries()){
        if(chain[i]){
          const {p,q}=chain[i];b.position.set(p.x,p.y,p.z);b.quaternion.set(q.x,q.y,q.z,q.w);
        }else{
          const [x,z]=coord(t.at);
          b.position.set(x-.33+i*.161,.632,z-.23);b.quaternion.identity();
        }
      }
      if(kind==='star')mesh.visible=!m?.collected;
      if(kind==='spring')mesh.position.y=pulse*.123;
      if(kind==='lock'&&m?.open!=null)mesh.position.y=-.66*(still?1:Math.min(1,(m.tick-m.open)/10));
      if(kind==='bell'){
        const elapsed=m?.phase==='won'?(performance.now()-m.bellTime)/1000:1;
        mesh.rotation.z=!still&&elapsed<.62?.14*Math.sin(elapsed*48)*Math.exp(-4.8*elapsed):0;
      }
    }
    xr.render(camera);
    return !!projected;
  }
  function dispose(){
    xr.dispose();table?.release();
    for(const p of parts.values())art.discard(p.mesh);
    for(const d of dominoes)art.discard(d);
    shad.geometry.dispose();shad.material.dispose();
    sun.shadow.dispose();scene.clear();parts.clear();art.dispose();
    renderer.dispose();renderer.forceContextLoss();
  }
  return {resize,repaint,draw,dispose,xr};
}

// A projection of the same 3D positions for graphics-disabled browsers.
function tableCanvas(canvas){
  const c=canvas.getContext('2d',{alpha:true});
  if(!c)throw Error('This browser has no available drawing context.');
  const rectangle=(x,z,w,h,r,color,stroke='',thickness=.025)=>{
    c.fillStyle=color;c.beginPath();c.roundRect(x,z,w,h,r);c.fill();
    if(stroke){c.lineWidth=thickness;c.strokeStyle=stroke;c.stroke()}
  };
  const circle=(x,z,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,z,r,0,pi*2);c.fill();
  };
  function resize(v){
    const dpr=Math.min(devicePixelRatio||1,4,8192/Math.max(v.width,v.height));
    canvas.width=v.width*dpr;canvas.height=v.height*dpr;
  }
  let finish=0;
  function draw(v,b,m){
    const tilt=Math.cos(v.angle);
    c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
    c.translate(canvas.width/2,canvas.height/2);
    c.scale(v.scale*canvas.width/v.width,v.scale*tilt*canvas.height/v.height);c.translate(-2.5,-2.5);
    rectangle(-.85,-.7,6.7,6.65,.2,'#371e18');
    rectangle(-.8,-.8,6.6,6.6,.18,'#82432b','#bd8540',.06);
    rectangle(-.55,-.55,6.1,6.1,.1,CLOTH[b.plan?.group??0],'#e2b664',.04);
    c.textAlign='center';c.textBaseline='middle';c.font='bold .42px Arial';
    for(let i=0;i<36;i++){
      const [x,z]=coord(i),t=b.at(i);
      rectangle(x-.495,z-.495,.99,.99,.02,'#ffffff06','#fdfad029',.012);
      if(!t){
        if(b.spots.includes(i)){circle(x,z,.1,'#bb884b');circle(x,z,.063,'#362220')}
        continue;
      }
      c.save();c.translate(x,z);
      const k=t.kind,r=(t.rot+(m?.flip.get(i)||0))%4;
      if(k==='curve'||k==='pivot'){
        c.rotate(r*pi/2);
        circle(0,0,.44,k==='pivot'?'#863086':'#083343');
        for(const [line,color] of [[.47,'#ffd96b'],[.32,'#092933']]){
          c.beginPath();c.moveTo(0,-.53);c.lineTo(0,-.32);c.quadraticCurveTo(0,0,.32,0);c.lineTo(.53,0);
          c.lineWidth=line;c.strokeStyle=color;c.stroke();
        }
      }else if(k==='bell'){
        for(const [z,r,color] of [[.05,.44,'#3f221b'],[-.01,.4,'#c37421'],[-.075,.34,'#f7c53a'],[-.09,.28,'#ffe58a'],[-.18,.12,'#93561b']])circle(0,z,r,color);
      }else if(k==='mark')circle(0,0,.364,'#edb951');
      else if(k==='pit'){circle(0,0,.467,'#e8ac42');circle(0,0,.37,'#020912')}
      else if(k==='star'){if(!m?.collected){c.fillStyle='#ffe464';c.font='bold .61px Arial';c.fillText('★',0,0)}}
      else if(k!=='lock'||m?.open==null){
        rectangle(-.37,-.37,.74,.74,.09,k==='start'?'#176654':k==='block'?'#743b26':'#a93225','#edb44b',.034);
        c.fillStyle='#fff3d9';
        const [dx,dz]=VECTORS[r];
        c.fillText(token(t),k==='start'?dx*.4:0,k==='start'?dz*.4:0);
      }
      c.restore();
    }
    const [x,z]=coord(b.tiles.find(t=>t.kind==='start').at);
    const p=m?.position??{x,z,y:.16},y=p.z-p.y*Math.tan(v.angle);
    circle(p.x,p.z,.16,'#0006');
    const grad=c.createRadialGradient(p.x+.06,y-.07,.006,p.x,y,.16);
    const [,,base,light,dark]=MARBLES[finish];
    ['#fff',base,light,dark,'#e5effb'].forEach((k,i)=>grad.addColorStop(i/4,k));
    circle(p.x,y,.16,grad);
  }
  return {resize,draw,repaint(b,contrast,choice){finish=choice},dispose(){}};
}

export function stage(host,events,signal){
  const viewport=el('div','kr-viewport'),layer=el('div','kr-layer');
  const trace=el('canvas','kr-trace'),overlay=el('div','kr-spots'),crosshair=el('div','kr-probe');
  const v={angle:.425,width:1,height:1,scale:1};
  let canvas=el('canvas','kr-board'),graphics,webgl=false;
  const c=trace.getContext('2d');
  const opts={signal};
  let bench,machine,finish=0,still=false,contrast=false,selected=null,clue=null,trail=[],showTrace=true;
  let pan={x:0,y:0},zoom=1,cursor=0,frame=0,disposed=false;
  const css=(n,key,value)=>n.style.setProperty(key,value+'px');
  const positions=Array.from({length:36},(_,i)=>coord(i));
  const screen=(x,z,y=0)=>[v.width/2+v.scale*(x-2.5),v.height/2+v.scale*((z-2.5)*Math.cos(v.angle)-y*Math.sin(v.angle))];
  const spots=positions.map(([x,z],i)=>{
    const b=el('button','kr-cell');
    b.type='button';b.dataset.slot=tag(i);
    b.onfocus=()=>{cursor=i;roving();if(zoom>1)ensure(i)};
    b.onclick=e=>{if(!e.detail)events.tap(i)};
    overlay.append(b);return b;
  });
  const legends=Array.from({length:12},(_,i)=>{
    const n=el('b','kr-axis',i<6?String.fromCharCode(i+65):String(i-5));
    overlay.append(n);return n;
  });
  layer.append(canvas,trace,overlay,crosshair);viewport.append(layer);host.append(viewport);
  crosshair.hidden=true;
  function setup(forceCanvas=false){
    try{
      const gl=!forceCanvas&&canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
      if(!gl)throw Error('Use canvas');
      graphics=table3D(canvas,gl);webgl=true;
      canvas.addEventListener('webglcontextlost',e=>{
        if(disposed)return;
        e.preventDefault();events.suspend();graphics?.dispose();setup(true);resize();graphics.repaint(bench,contrast,finish);render();
      },{...opts,once:true});
    }catch{
      const replacement=el('canvas','kr-board');
      canvas.replaceWith(replacement);canvas=replacement;
      graphics=tableCanvas(canvas);webgl=false;
    }
    host.dataset.renderer=webgl?'WebGL':'Canvas';
  }
  function roving(){spots.forEach((n,i)=>n.tabIndex=i===cursor?0:-1)}
  function resize(){
    if(!graphics||!host.clientWidth||!host.clientHeight)return;
    v.width=host.clientWidth;v.height=host.clientHeight;
    const c=Math.cos(v.angle);
    v.scale=Math.min(v.width/6.97,v.height/(6.87*c+.77*Math.sin(v.angle)));
    graphics.resize(v);
    const ratio=Math.min(4,devicePixelRatio||1);
    trace.width=v.width*ratio;trace.height=v.height*ratio;
    for(const [i,[x,z]] of positions.entries()){
      const [u,w]=screen(x,z),b=spots[i];
      css(b,'left',u);css(b,'top',w);css(b,'width',Math.max(44,v.scale*.97));css(b,'height',Math.max(44,v.scale*c*.97));
    }
    legends.forEach((n,i)=>{
      const [x,y]=i<6?screen(i,-.655,.102):screen(-.655,i-6,.102);
      css(n,'left',x);css(n,'top',y);
    });
    css(layer,'--cell',v.scale);
    scroll();request();
  }
  function labels(){
    if(!bench)return;
    for(const [i,b] of spots.entries()){
      const t=bench.at(i),filled=t?.kind==='mark'&&machine?.progress>=t.number;
      let text=t?.kind==='mark'?String(t.number):'';
      if(t?.kind==='pivot')text='↻';
      setText(b,text);
      b.title=tag(i)+' · '+(t?description(t)+(t.number?' '+t.number:''):bench.spots.includes(i)?'Empty socket':'Plain track');
      b.setAttribute('aria-label',b.title);
      b.className='kr-cell'+(t?' kr-'+t.kind:'')+(selected===i?' kr-picked':'')+(clue===i?' kr-clue':'')+(filled?' kr-lit':'')+(machine?.fault===i?' kr-fault':'');
      b.setAttribute('aria-pressed',String(selected===i));
    }
    roving();
  }
  function line(points,ghost){
    if(points.length<2)return;
    c.beginPath();c.setLineDash(ghost?[v.scale*.07,v.scale*.095]:[]);c.lineCap='round';c.lineJoin='round';
    points.forEach(({x,y,z},i)=>c[i?'lineTo':'moveTo'](...screen(x,z,y)));
    c.strokeStyle=ghost?'#d9f4ff9e':'#fff3a4a3';
    c.lineWidth=clamp(v.scale*.048,1.45,9);c.stroke();
  }
  function steel(p){
    if(p.y<-.02)return;
    const [x,y]=screen(p.x,p.z,p.y+.027),[u,w]=screen(p.x,p.z);
    const r=.147*v.scale;
    c.save();c.setLineDash([]);
    c.fillStyle='rgba(8,18,18,'+clamp(.55-p.y*.39,.12,.52)+')';
    c.beginPath();c.ellipse(u,w,r*1.04,r*.84,0,0,2*pi);c.fill();
    const gradient=c.createRadialGradient(x+.38*r,y-.52*r,.01*r,x,y,1.09*r);
    const [,,base,light,dark]=MARBLES[finish];
    for(const [a,b] of [[0,'#fff'],[.25,base],[.55,light],[.78,dark],[1,'#f3efb6']])gradient.addColorStop(a,b);
    c.beginPath();c.arc(x,y,r,0,2*pi);c.fillStyle=gradient;c.fill();c.clip();
    const q=machine.rotation;
    c.lineWidth=r*.086;c.strokeStyle='#fff0b4c9';
    c.beginPath();c.ellipse(x,y,r,.98*r*Math.abs(1-2*q.x*q.x-2*q.z*q.z),Math.atan2(q.x,q.z),0,2*pi);c.stroke();
    c.fillStyle='#fff';c.beginPath();c.arc(x+.29*r,y-.47*r,.17*r,0,2*pi);c.fill();
    c.restore();
  }
  function render(){
    frame=0;
    if(!bench||!graphics||disposed||host.clientWidth===0||graphics.xr?.active)return;
    const projected=graphics.draw(v,bench,machine,still);
    const pos=machine?.position;
    for(const t of bench.tiles){
      if(t.kind!=='mark')continue;
      const [x,z]=positions[t.at];
      spots[t.at].classList.toggle('kr-over',!!pos&&Math.hypot(pos.x-x,pos.z-z)<.42);
    }
    const ratio=trace.width/v.width;
    c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,v.width,v.height);
    if(showTrace)line(trail,true);
    if(machine&&!still)line(machine.track.slice(-13),false);
    if(projected)steel(pos);
    if(machine?.phase==='won'&&!still){
      machine.bellTime??=performance.now();
      const elapsed=Math.min(1,(performance.now()-machine.bellTime)/610);
      if(elapsed<1)request();
      c.globalAlpha=Math.min(1,(1-elapsed)*2.6);
      const p=machine.position,[x,y]=screen(p.x,p.z,p.y);
      c.fillStyle='#fff6a8';
      for(let i=0;i<18;i++){
        const angle=i*2.4,d=v.scale*(.13+(1-(1-elapsed)**2)*(.55+(i%6)*.1));
        c.beginPath();c.arc(x+d*Math.cos(angle),y+d*Math.sin(angle),Math.max(1.5,v.scale*.029),0,pi*2);c.fill();
      }
      c.globalAlpha=1;
    }
  }
  function request(){if(!frame&&!disposed&&!graphics?.xr?.active)frame=requestAnimationFrame(render)}
  function repaint(next,m,opts){
    const changed=next!==bench||opts.contrast!==contrast||opts.finish!==finish||opts.refresh;
    finish=opts.finish;
    bench=next;machine=m;still=opts.still;contrast=opts.contrast;selected=opts.selected;
    clue=opts.clue;trail=opts.trail;showTrace=opts.showTrace;
    if(!graphics){setup();resize()}
    if(changed)graphics.repaint(bench,contrast,finish);
    labels();request();
  }
  function scroll(){
    const x=v.width*(zoom-1)/2,y=v.height*(zoom-1)/2;
    pan.x=clamp(pan.x,-x,x);pan.y=clamp(pan.y,-y,y);
    layer.style.transform=`translate(${pan.x}px,${pan.y}px) scale(${zoom})`;
  }
  function magnify(n,pos){
    const before=zoom;zoom=clamp(n,1,2.7);
    const rect=host.getBoundingClientRect();
    const x=pos?pos.x-rect.x-v.width/2:0,y=pos?pos.y-rect.y-v.height/2:0;
    pan.x=x-(x-pan.x)*zoom/before;pan.y=y-(y-pan.y)*zoom/before;scroll();events.zoom(zoom);
  }
  function ensure(i){
    const [x,y]=screen(...positions[i]);
    pan.x=(v.width/2-x)*zoom;pan.y=(v.height/2-y)*zoom;scroll();
  }
  function locate(e){
    const r=layer.getBoundingClientRect();
    const x=Math.round(2.5+((e.clientX-r.x)/zoom-v.width*.5)/v.scale);
    const z=Math.round(2.5+((e.clientY-r.y)/zoom-v.height*.5)/(v.scale*Math.cos(v.angle)));
    return x>=0&&x<6&&z>=0&&z<6?x+6*z:null;
  }
  let gesture=null;
  const pointers=new Map();
  const mark=i=>{
    crosshair.hidden=i===null;
    if(i!==null){
      const [x,y]=screen(...positions[i]);
      css(crosshair,'left',x);css(crosshair,'top',y);
      setText(crosshair,tag(i));
    }
  };
  host.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const at=locate(e);
    pointers.set(e.pointerId,point(e));
    gesture=pointers.size>1?{pinch:true}:{id:e.pointerId,at,origin:point(e),moving:false,canMove:at!=null&&bench?.at(at)&&bench.canMove(at)};
    host.setPointerCapture?.(e.pointerId);
    if(e.pointerType!=='mouse')e.preventDefault();
  },opts);
  host.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);
    if(!gesture||!old)return;
    const here=point(e);
    if(gesture.pinch){
      const second=Array.from(pointers).find(([id])=>id!==e.pointerId)?.[1];
      if(second){
        magnify(zoom*distance(here,second)/Math.max(1,distance(old,second)),middle(old,second));
        pan.x+=(here.x-old.x)*.5;pan.y+=(here.y-old.y)*.5;scroll();
      }
    }else if(gesture.moving||distance(here,gesture.origin)>7){
      gesture.moving=true;
      if(zoom>1&&!gesture.canMove){pan.x+=here.x-old.x;pan.y+=here.y-old.y;scroll()}
      else mark(locate(e));
    }
    pointers.set(e.pointerId,here);
  },opts);
  function endPointer(e){
    if(!pointers.delete(e.pointerId))return;
    const g=gesture;
    mark(null);
    if(!pointers.size)gesture=null;
    if(e.type!=='pointerup'||!g||g.pinch)return;
    const at=locate(e);
    if(at===null)return;
    cursor=at;roving();host.focus({preventScroll:true});
    if(g.moving&&g.canMove){if(g.at!==at)events.move(g.at,at)}
    else if(!g.moving||zoom===1)events.tap(at);
  }
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(evt,endPointer,opts);
  host.addEventListener('contextmenu',e=>{e.preventDefault();const i=locate(e);if(i!==null)events.erase(i)},opts);
  host.tabIndex=-1;
  function cursorKey(k){
    const delta=({arrowup:-6,w:-6,arrowdown:6,s:6,arrowleft:-1,a:-1,arrowright:1,d:1})[k];
    if(!delta)return false;
    if(!(delta===1&&cursor%6===5||delta===-1&&cursor%6===0))cursor=clamp(cursor+delta,0,35);
    spots[cursor].focus({preventScroll:true});return true;
  }
  const observe=new ResizeObserver(resize);observe.observe(host);
  return {repaint,request,labels,locate,mark,cursorKey,magnify,get cursor(){return cursor},get zoom(){return zoom},
    focus(i){
      if(Number.isInteger(i))cursor=i;
      roving();host.focus({preventScroll:true});
    },
    stopInput(){pointers.clear();gesture=null;mark(null)},
    get immersive(){return !!graphics?.xr?.active},
    get supportsXR(){return !!graphics?.xr&&!!navigator.xr?.isSessionSupported},
    leaveXR(){graphics?.xr?.close()},
    enterXR(mode,api){
      if(!graphics?.xr)return Promise.resolve(false);
      return graphics.xr.enter(mode,{...api,end(){resize();request();api.end()}},()=>{
        if(!disposed)graphics.draw(v,bench,machine,still);
      });
    },
    overhead(flat){v.angle=flat?.001:.425;resize()},
    dispose(){
      disposed=true;observe.disconnect();cancelAnimationFrame(frame);pointers.clear();
      graphics?.dispose();host.replaceChildren();
    }};
}
