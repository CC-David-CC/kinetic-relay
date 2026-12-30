// Coordinates are physical, with +X to the right and +Z toward the near edge.
export const SIZE=6;
export const FACE=['north','east','south','west'];
export const VECTORS=[[0,-1],[1,0],[0,1],[-1,0]];
export const TYPES=['curve','spring','pivot'];
export const PARTS={curve:'Elbow',spring:'Spring',pivot:'Flip rail',eraser:'Remove',
  start:'Launcher',bell:'Bell',mark:'Ring',pit:'Pit',lock:'Gate',key:'Trigger',star:'Rosette',block:'Block'};
export const ICONS=['└','┌','┐','┘'];
export const ARROWS=['↑','→','↓','←'];
export const coord=i=>[i%SIZE,Math.floor(i/SIZE)];
export const tag=i=>String.fromCharCode(65+i%SIZE)+(1+Math.floor(i/SIZE));
export function cell(n){
  if(!/^[A-F][1-6]$/.test(n))throw Error('Bad coordinate '+n);
  return n.charCodeAt(0)-65+SIZE*(+n[1]-1);
}
export const addresses=words=>words?words.split(' ').map(cell):[];
export function facing(a,b){
  const [x,z]=coord(a),[u,v]=coord(b);
  if((x===u)===(z===v))throw Error('Not in a row or column. '+tag(a)+' → '+tag(b));
  return u>x?1:u<x?3:v<z?0:2;
}
export function ports(r){return [r,(r+1)%4]}
export function bend(a,b){
  const r=[0,1,2,3].find(r=>ports(r).includes(a)&&ports(r).includes(b)&&a!==b);
  if(r==null)throw Error('A bend must turn a corner');
  return r;
}
export function description(piece){
  const {kind,rot}=piece;
  if(kind==='spring'||kind==='start')return PARTS[kind]+' facing '+FACE[rot];
  if(kind==='curve'||kind==='pivot')return PARTS[kind]+' '+FACE[rot]+' to '+FACE[(rot+1)%4];
  return PARTS[kind];
}
export const GROUPS=[
  {name:'The apprentice',story:'A letter from the clockmaker asks for one small favor. Ring the brass bell before the workshop opens.'},
  {name:'The spring house',story:'The floorboards have gone missing. Wind the red springs and send the marble over the gaps.'},
  {name:'The night shift',story:'The shutters are locked. Trip the little dominoes to lift the gates.'},
  {name:'The grand machine',story:'The tower clock has stopped. A rail that turns itself is the last piece of the clockmaker’s design.'}
];
// A reference route is level-design data used by the blueprint hints and the
// engineering tests. The running machine only sees the player's actual build.
const drafts=[
 ['First Bell','A2 D2 D6','B2 D4','D5','Tap D2 to bend the marble south. The open ends must face west and south.',{spots:'D2'}],
 ['Round the bend','B6 B2 F2','B4 E2','C2','Rotate the elbow on B2 until it joins south and east.',{spots:'B2 B1 B3 C3 C1',preset:'B2'}],
 ['Wide return','A5 E5 E2 B2','C5 E3 C2','D2','Two elbows make a U. First aim north. The second elbow sends the ball west.',{spots:'D5 E5 F5 E1 E2 F2 D2 F3'}],
 ['The long arm','F1 B1 B5 E5 E3','D1 B3 C5','E4','Follow the rings in order. The brass screw marks a fixed bend.',{fixed:'B1',block:'C3 D3 F4'}],
 ['Bobbin run','A6 C6 C2 F2 F5 D5','B6 C4 D2 F4','E5','Thread the two right corners. Keep the far side of each elbow open.',{block:'A3 B3 D3 E3 B5',extra:1}],
 ['Mind the gap','A3 F3','B3','E3','Fit an east-facing spring at C3. It will lift the ball across D3.',{pits:'D3',jumps:'C3',spots:'C3 A2 C2 C4'}],
 ['Flying lesson','C6 C1 F1','C5 C2 E1','D1','Use the last solid tile before the pit. Only a spring pointing along the route works.',{pits:'C3',jumps:'C4',block:'E4 E5 B5'}],
 ['Split landing','F5 A5 A2 E2','E5 B5 A4 D2','A3','A spring can throw the marble straight into a waiting elbow.',{pits:'C5 C2',jumps:'D5 B2',block:'B4 C4 D3 E3'}],
 ['The drawbridge','A2 F2 F5 B5 B4','B2 E2 F4 D5','C5','Go all the way around the well. A spring is only useful immediately before a gap.',{pits:'D2',jumps:'C2',block:'C3 D3 E3 C4 D4 E4',extra:2}],
 ['Aerial mail','E6 E1 A1 A5 C5 C2','E5 E2 B1 A3 B5','D1','The final landing is the bell itself. The blue arch can be crossed from either direction.',{pits:'E3 C3',jumps:'E4 C4',fixed:'A1'}],
 ['Trip the latch','A4 C4 C1 F1','B4 C2','E1','The copper treadle topples the dominoes. Only the last domino releases the gate.',{key:'C3',lock:'D1',block:'B2 B3 D3 E3'}],
 ['Back stairs','F6 B6 B2 E2 E5 C5','D6 B4 C2 E4','D5','Visit the treadle before you attempt the barred channel.',{key:'B5',lock:'D2',block:'C3 D3 A4 D4',fixed:'E2'}],
 ['The hidden key','A1 F1 F4 B4 B6 E6','C1 D4 B5 D6','E4','The switch is tucked in the far corner. Aim the first bend down the outside edge.',{key:'E1',lock:'C4',pits:'F3',jumps:'F2',block:'B2 C2 A3 D3 D5'}],
 ['Two shutters','A6 D6 D2 F2 F5 B5 B1','B6 D3 E2 E5 B3','B4','One falling chain releases both shutters. You may pass over your own route.',{key:'D4',lock:'F4 C5',block:'A4 C3 E1 A2',extra:1}],
 ['Midnight express','C6 C1 F1 F6 E6 E3 A3 A5','C5 D1 F5 E4','A4','Save a pair of elbows for the little hairpin in the lower right.',{key:'C2',lock:'F2 B3',pits:'C3 F4',jumps:'C4 F3 D3',fixed:'C1',block:'A1 B5 D5'}],
 ['Second thoughts','A3 C3 C1 F1 F3 C3 C6','B3 D1 E3 C5','C4','Use a flip rail at C3. After the first turn, it swivels to serve the other two sides.',{fixed:'C1 F1 F3',block:'B4 E4 E5 A5',spots:'C3 C2 D3 D4 B2'}],
 ['Crooked key','B1 B4 F4 F6 B6 B4 A4','B2 D4 D6 C6','E6','The loop must come back to the flip rail from its opposite side.',{key:'B3',lock:'C4',block:'D2 E2 E5 A5',fixed:'F6'}],
 ['Clockwise','F2 C2 C5 A5 A2 C2 C1','E2 C4 B5','D2','Make a counterweight loop on the left. The north opening should appear on the return.',{key:'C3',lock:'B2',pits:'A3',jumps:'A4'}],
 ['The escapement','E6 E3 A3 A1 E1 E3 F3','E5 B3 B1','D1','Approach the flip rail from below, then join it again from above.',{pits:'C3',jumps:'D3',key:'C1',lock:'E2',block:'A4 C5 B5'}],
 ['Grand circuit','A4 D4 D1 B1 B6 D6 D4 F4 F1 E1 E6','C4 D2 C1 D5 F3 E5','C6','Build the upper loop first, then send the marble out to the far side and back across the machine.',{key:'B5',lock:'F2',pits:'B3',jumps:'B2'}]
];
// Place takeoff plates on clear, straight cells. These more elaborate routes
// cross their own path, but an occupied elbow cannot also hold a spring.
function definition(id,[name,route,ring,star,tip,opts]){
  const way=addresses(route),start=way[0],bell=way.at(-1);
  const solution=[],used=new Set();
  for(let i=1;i<way.length-1;i++){
    const slot=way[i];
    const rot=bend(facing(slot,way[i-1]),facing(slot,way[i+1]));
    const before=solution.find(p=>p.at===slot);
    if(before){
      if((before.rot+2)%4!==rot)throw Error('Bad flip in '+name);
      before.kind='pivot';
      continue;
    }
    solution.push({at:slot,kind:'curve',rot});
  }
  for(const slot of addresses(opts.jumps)){
    const i=way.findIndex((a,i)=>{
      const b=way[i+1];
      if(b==null||slot===a||slot===b)return false;
      const [x,z]=coord(slot),[u,v]=coord(a),[p,q]=coord(b);
      return Math.min(u,p)<=x&&x<=Math.max(u,p)&&Math.min(v,q)<=z&&z<=Math.max(v,q);
    });
    if(i<0)throw Error('Missing takeoff on '+name+' '+tag(slot));
    solution.push({at:slot,kind:'spring',rot:facing(way[i],way[i+1])});
  }
  const fixed=addresses(opts.fixed),preset=addresses(opts.preset);
  const tiles=[
    {kind:'start',at:start,rot:facing(start,way[1])},{kind:'bell',at:bell,rot:0},
    ...['mark','key','lock','block','pit','star'].flatMap(k=>
      addresses(({mark:ring,key:opts.key,lock:opts.lock,block:opts.block,pit:opts.pits,star})[k]).map((at,n)=>({kind:k,at,rot:0,...(k==='mark'?{number:n+1}:{})}))),
    ...solution.filter(t=>fixed.includes(t.at))
  ];
  for(const t of tiles){
    if(used.has(t.at))throw Error('Duplicate at '+tag(t.at)+' in '+name);
    used.add(t.at);
  }
  const parts=solution.filter(p=>!fixed.includes(p.at));
  if(parts.some(p=>used.has(p.at)||!TYPES.includes(p.kind)))throw Error('Occupied part in '+name);
  const spots=opts.spots?addresses(opts.spots).filter(i=>!used.has(i)):
    Array.from({length:SIZE*SIZE},(_,i)=>i).filter(i=>!used.has(i));
  if(parts.some(p=>!spots.includes(p.at)))throw Error('Unbuildable '+name);
  const stock=Object.fromEntries(TYPES.map(k=>[k,parts.filter(p=>p.kind===k).length+(k==='curve'?(opts.extra||0):0)]));
  return {id,name,group:Math.floor(id/5),tip,tiles,spots,stock,solution:parts,par:parts.length,
    initial:parts.filter(t=>preset.includes(t.at)).map(t=>({...t,rot:(t.rot+3)%4}))};
}
export const PLANS=drafts.map((d,i)=>definition(i,d));
export function item(tiles,kind){return tiles.find(t=>t.kind===kind)}
export function token(t){
  if(!t)return '';
  return t.kind==='mark'?String(t.number):t.kind==='curve'?ICONS[t.rot]:t.kind==='pivot'?'⟳':t.kind==='start'||t.kind==='spring'?ARROWS[t.rot]:
    ({block:'×',lock:'⊠',key:'⚙',pit:'○',bell:'♬',star:'★'})[t.kind];
}
