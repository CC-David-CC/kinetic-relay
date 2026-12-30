import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {coord} from '../model/plans.mjs';
import {MARBLES} from '../model/collection.mjs';
import {RADIUS,ARC} from '../model/machine.mjs';

const PI=Math.PI,TAU=2*PI;
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const half=PI/2;
export const CLOTH=['#09584e','#124a68','#582846','#2d3864'];
function canvas(w,h=w){
  const picture=document.createElement('canvas');picture.width=w;picture.height=h;
  return picture.getContext('2d');
}
function studio(){
  const faces=[];
  for(let i=0;i<6;i++){
    const c=canvas(256),shade=c.createLinearGradient(0,0,0,256);
    for(const [y,color] of [[0,'#0f1c24'],[.16,'#153e4a'],[.23,'#ffbd66'],[.27,'#fff0b5'],[.32,'#502718'],[.48,'#080d13'],[.52,'#a1cad7'],[.7,'#e7dac3'],[1,'#afd9ed']])shade.addColorStop(y,color);
    c.fillStyle=shade;c.fillRect(0,0,256,256);
    if(i===3){c.fillStyle='#0f493e';c.fillRect(0,0,256,256)}
    if(i===2||i===4||i===0){
      c.fillStyle='#fffef3';
      for(let x=0;x<3;x++)for(let y=0;y<2;y++)c.fillRect(42+42*x,139+56*y,39,51);
    }
    faces.push(c.canvas);
  }
  const texture=new T.CubeTexture(faces);
  texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;return texture;
}
function tablePaint(index,spots,contrast){
  const c=canvas(1536),scale=256;
  c.fillStyle=contrast?'#07202c':CLOTH[index]||CLOTH[0];c.fillRect(0,0,1536,1536);
  const light=c.createRadialGradient(610,450,0,730,730,1100);
  light.addColorStop(0,'#d4febb23');light.addColorStop(.75,'#03122011');light.addColorStop(1,'#0906137f');
  c.fillStyle=light;c.fillRect(0,0,1536,1536);
  let state=7837;
  const random=()=>{state=state*48271%2147483647;return state/2147483647};
  for(let i=0;i<46000;i++){
    c.fillStyle=i%2?'#fffee417':'#02021011';c.fillRect(random()*1536,random()*1536,random()*6+1,1.7);
  }
  for(let i=0;i<36;i++){
    const [x,z]=coord(i);
    c.save();c.translate(scale*(x+.5),scale*(z+.5));
    if((x+z)%2===1){c.fillStyle='#051a2512';c.fillRect(-128,-128,256,256)}
    c.strokeStyle=contrast?'#eaf4e9ab':'#c9edd847';c.lineWidth=2;
    c.strokeRect(-127,-127,254,254);
    c.fillStyle='#ffeeac8a';c.fillRect(-131,-131,6,6);
    if(spots.includes(i)){
      c.beginPath();c.arc(0,0,84,0,TAU);c.setLineDash([5,13]);
      c.lineWidth=3;c.strokeStyle=contrast?'#ffffaa':'#ebca7460';c.stroke();c.setLineDash([]);
      c.shadowColor='#00121b';c.shadowOffsetY=2;c.shadowBlur=4;
      for(const [radius,tint] of [[25,'#4c3524'],[23,'#ffdc85'],[19,'#b57236'],[15,'#2b201c'],[9,'#100d0b']]){
        c.beginPath();c.arc(0,0,radius,0,TAU);c.fillStyle=tint;c.fill();
      }
    }else{
      c.fillStyle='#fff5ce4d';c.beginPath();c.arc(0,0,5,0,TAU);c.fill();
    }
    c.restore();
  }
  c.lineWidth=6;c.strokeStyle='#ecc67591';c.strokeRect(6,6,1524,1524);
  return c.canvas;
}
export function atelier(){
  const resources=new Set(),shapes=new Map(),materials=new Map();
  const keep=res=>{resources.add(res);return res};
  const env=keep(studio());
  const mat=(color,metal=0)=>{
    const key=color+'|'+metal;
    if(!materials.has(key))materials.set(key,keep(new T.MeshPhongMaterial({color,
      specular:metal?'#ebd5b5':'#422512',shininess:metal?76:22,envMap:metal?env:null,
      reflectivity:metal,combine:T.MixOperation})));
    return materials.get(key);
  };
  const flat=color=>{const id='flat'+color;if(!materials.has(id))materials.set(id,keep(new T.MeshBasicMaterial({color})));return materials.get(id)};
  const texture=pic=>{
    const m=keep(new T.CanvasTexture(pic));m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;return m;
  };
  const brass=mat('#c18234',.22),gold=mat('#eea51f',.35),dark=mat('#46231a'),edge=mat('#8d4a21'),
    wood=mat('#af5b27'),chrome=mat('#c9deff',.78),steel=mat('#375163',.23),red=mat('#bf3027',.15),
    ink=mat('#122533'),green=mat('#104f45',.085),glow=flat('#ffe493'),ivory=mat('#fff2c6');
  function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent?.add(g);return g}
  function shape(key,create){
    if(!shapes.has(key))shapes.set(key,keep(create()));
    return shapes.get(key);
  }
  function mesh(base,geometry,m,x=0,y=0,z=0){
    const n=new T.Mesh(geometry,m);
    n.position.set(x,y,z);n.castShadow=true;n.receiveShadow=true;
    base.add(n);return n;
  }
  function box(g,m,w,h,d,x,y,z,r=0){
    const geo=shape('b'+[w,h,d,r],()=>r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d));
    return mesh(g,geo,m,x,y,z);
  }
  function cyl(g,m,r,h,x,y,z,top=r){
    return mesh(g,shape('c'+[r,h,top],()=>new T.CylinderGeometry(top,r,h,r>.14?36:16)),m,x,y,z);
  }
  function globe(g,m,r,x,y,z){
    return mesh(g,shape('g'+r,()=>new T.SphereGeometry(r,r>.13?36:16,r>.13?24:10)),m,x,y,z);
  }
  function ring(g,m,r,t,x,y,z){
    const n=mesh(g,shape('r'+[r,t],()=>new T.TorusGeometry(r,t,9,40)),m,x,y,z);
    n.rotation.x=-half;return n;
  }
  function wire(g,m,key,points,r=.035){
    const geo=shape('w'+key,()=>new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(10,points.length*2),r,9,false));
    return mesh(g,geo,m);
  }
  function screw(g,x,y,z,r=.056){
    cyl(g,brass,r,.036,x,y,z);
    box(g,dark,r*1.43,.012,.018,x,y+.02,z).rotation.y=(x+z)*2.7;
  }
  // Permanently mounted parts are batched by material to keep draw calls
  // low even on the busiest workshop design.
  function combine(g){
    g.updateMatrixWorld(true);
    const inverse=g.matrixWorld.clone().invert();
    const batches=new Map();
    g.traverse(m=>{
      if(!m.isMesh)return;
      const mat=m.material;
      const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
      geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld));
      if(!batches.has(mat))batches.set(mat,[]);
      batches.get(mat).push(geo);
    });
    g.clear();
    for(const [m,arr] of batches){
      const merged=mergeGeometries(arr);
      arr.forEach(a=>a.dispose());
      mesh(g,merged,m).userData.batch=true;
    }
    return g;
  }
  function board(parent,bench,contrast){
    const base=group(parent,2.5,0,2.5);
    const cloth=texture(tablePaint(bench.plan?.group??0,bench.spots,contrast));
    const matCloth=keep(new T.MeshBasicMaterial({map:cloth}));
    const felt=mesh(base,shape('cloth',()=>new T.PlaneGeometry(6.01,6.01)),matCloth,0,-.002,0);
    felt.rotation.x=-half;
    box(base,dark,6.7,.42,6.7,0,-.255,0,.145);
    box(base,edge,6.59,.26,6.59,0,-.169,0,.11);
    for(let i=0;i<4;i++){
      const side=group(base);side.rotation.y=i*half;
      box(side,wood,6.5,.24,.3,0,-.055,-3.15,.06);
      box(side,brass,6.17,.028,.045,0,.061,-3.025,.01);
      box(side,brass,6.34,.035,.026,0,.066,-3.255,.012);
      box(side,dark,6.12,.02,.128,0,.066,-3.165,.008);
      box(side,edge,6.13,.025,.088,0,.076,-3.165,.009);
      for(let k=0;k<7;k++)screw(side,k-3,.09,-3.16,.041);
      box(side,brass,.43,.09,.43,3.116,.08,-3.116,.042);
      screw(side,3.116,.15,-3.116,.1);
    }
    combine(base);
    return {base,release(){discard(base);cloth.dispose();matCloth.dispose();resources.delete(cloth);resources.delete(matCloth)}};
  }
  function discard(object){
    object.traverse(n=>{if(n.userData.batch)n.geometry.dispose()});
    object.removeFromParent();
  }
  function arrow(g,m,y,z,scale=1){
    const a=group(g,0,y,z);
    for(const sign of [-1,1]){
      const n=box(a,m,.27,.032,.082,sign*.09,0,0,.012);n.rotation.y=sign*-.65;
    }
    a.scale.setScalar(scale);
  }
  function rosette(g,m,outer,inner,h){
    const geo=shape('star'+[outer,inner,h],()=>{
      const shape=new T.Shape();
      for(let i=0;i<=10;i++){
        const angle=PI*i/5,r=i%2?inner:outer;
        shape[i?'lineTo':'moveTo'](Math.sin(angle)*r,Math.cos(angle)*r);
      }
      return new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelThickness:.015,bevelSize:.015,bevelSegments:2});
    });
    const s=mesh(g,geo,m);s.rotation.x=-half;return s;
  }
  function mechanism(parent,t,fixed){
    const [x,z]=coord(t.at),g=group(parent,x,0,z);
    g.rotation.y=-t.rot*half;
    if(t.kind==='curve'||t.kind==='pivot'){
      const pivot=t.kind==='pivot',metal=pivot?gold:brass;
      cyl(g,dark,.442,.065,0,.027,0);cyl(g,pivot?mat('#7a3186'):fixed?steel:green,.405,.045,0,.073,0);
      ring(g,metal,.408,.023,0,.081,0);
      const path=r=>{
        const pts=[vector(ARC-r,.14,-.485)];
        for(let i=0;i<=18;i++){
          const a=i/18*half;
          pts.push(vector(ARC-r*Math.cos(a),.14,-ARC+r*Math.sin(a)));
        }
        pts.push(vector(.485,.14,-ARC+r));return pts;
      };
      const bed=wire(g,ink,'bed',path(ARC),.201);
      bed.scale.y=.33;bed.position.y=.025;
      for(const side of [-1,1]){
        const line=wire(g,metal,'lip'+side,path(ARC+.207*side),.044);
        line.position.y=.036;
        const line2=wire(g,glow,'stripe'+side,path(ARC+.114*side),.017);
        line2.position.y=-.011;
      }
      const a=group(g,-.204,.1,.206);
      if(pivot){
        cyl(a,brass,.112,.056,0,.035,0);cyl(a,red,.079,.064,0,.061,0);
        box(a,glow,.092,.015,.036,0,.1,0);
      }else if(fixed)screw(a,0,.061,0,.08);
      else globe(a,chrome,.055,0,.04,0);
    }else if(t.kind==='mark'){
      cyl(g,steel,.38,.06,0,.028,0);ring(g,brass,.341,.046,0,.08,0);
      cyl(g,mat('#1166a1'),.289,.05,0,.075,0);
      ring(g,flat('#66c7ff'),.26,.019,0,.11,0);
    }else if(t.kind==='start'){
      cyl(g,ink,.425,.062,0,.02,0);cyl(g,green,.385,.06,0,.067,0);
      ring(g,gold,.375,.027,0,.112,0);
      for(const side of [-1,1])box(g,brass,.064,.165,.57,side*.22,.134,.001,.032);
      box(g,red,.47,.145,.098,0,.155,.236,.034);
      arrow(g,glow,.14,-.36,1.03);
      arrow(g,glow,.14,-.54,.85);
    }else if(t.kind==='spring'){
      box(g,steel,.76,.1,.77,0,.045,0,.058);
      const coil=[];
      for(let i=0;i<=56;i++)coil.push(vector(.277*Math.cos(i/56*TAU*3),.096+i*.003,.277*Math.sin(i/56*TAU*3)));
      wire(g,chrome,'spring',coil,.032);
      const deck=group(g,0,.224,0);deck.rotation.x=.264;
      box(deck,red,.64,.092,.76,0,0,0,.064);
      for(const dir of [-1,1])box(deck,brass,.05,.04,.66,dir*.282,.04,0,.018);
      arrow(deck,glow,.064,-.117);arrow(deck,glow,.064,.118);
    }else if(t.kind==='bell'){
      cyl(g,dark,.468,.113,0,.056,0,.436);cyl(g,red,.419,.077,0,.135,0,.392);
      ring(g,brass,.398,.025,0,.153,0);
      const bell=shape('bell',()=>new T.LatheGeometry([[.01,.56],[.125,.539],[.232,.492],[.298,.411],[.338,.314],[.36,.26],[.403,.224],[.397,.199],[.32,.212],[.001,.2]].map(([r,h])=>new T.Vector2(r,h)),48));
      mesh(g,bell,gold);
      ring(g,brass,.335,.018,0,.326,0);ring(g,gold,.388,.019,0,.231,0);
      cyl(g,brass,.045,.116,0,.576,0);cyl(g,gold,.116,.056,0,.65,0,.092);
      globe(g,glow,.042,0,.687,0);
    }else if(t.kind==='star'){
      cyl(g,edge,.25,.054,0,.025,0);ring(g,brass,.237,.025,0,.07,0);
      rosette(g,gold,.329,.159,.071).position.y=.135;
      rosette(g,glow,.209,.103,.018).position.y=.211;
    }else if(t.kind==='key'){
      cyl(g,dark,.402,.092,0,.045,0);cyl(g,red,.333,.073,0,.117,.034);
      ring(g,glow,.252,.021,0,.16,.034);
      for(const d of [-1,1])cyl(g,steel,.046,.4,d*.402,.2,-.23);
      box(g,brass,.98,.073,.265,0,.414,-.23,.03);
    }else if(t.kind==='block'||t.kind==='lock'){
      const lock=t.kind==='lock';
      box(g,dark,.86,.38,.86,0,.19,0,.055);
      for(let i=-1;i<=1;i++)box(g,lock?red:wood,.82,.085,.26,0,.4,.269*i,.012);
      for(const s of [-1,1]){
        box(g,lock?brass:edge,.086,.498,.86,s*.325,.242,0,.028);
        for(const a of [-1,1])screw(g,s*.324,.49,a*.33,.032);
      }
      if(lock){
        const hoop=ring(g,gold,.119,.031,0,.49,-.102);hoop.scale.y=1.16;
        box(g,brass,.315,.077,.265,0,.505,.089,.025);
        cyl(g,dark,.048,.046,0,.537,.063);box(g,dark,.043,.037,.088,0,.546,.126);
      }else box(g,edge,.1,.093,.95,0,.438,0,.025).rotation.y=-.68;
    }else if(t.kind==='pit'){
      cyl(g,ink,.476,.058,0,.024,0);
      cyl(g,flat('#020713'),.376,.034,0,.061,0);
      for(let i=0;i<12;i++){
        const a=group(g);a.rotation.y=i*TAU/12;
        box(a,i%2?steel:gold,.173,.05,.075,0,.072,.421,.013);
      }
    }
    return combine(g);
  }
  function domino(parent,i){
    const g=group(parent);
    box(g,i===3?red:ivory,.054,.362,.174,0,0,0,.015);
    for(const x of [-1,1]){
      const dot=cyl(g,i===3?ivory:ink,.023,.013,x*.026,.11,0);
      dot.rotation.z=half;
    }
    return combine(g);
  }
  function sphere(parent,finish=0){
    const g=group(parent);
    const [, ,color,,,gloss]=MARBLES[finish];
    globe(g,mat(color,gloss),RADIUS,0,0,0);
    ring(g,finish===6?red:brass,RADIUS*.998,.009,0,0,0);
    ring(g,finish===6?ink:ivory,RADIUS*.935,.005,0,.05,0);
    return g;
  }
  return {board,mechanism,domino,sphere,group,discard,flat,ring,dispose(){for(const n of resources)n.dispose();resources.clear()}};
}
