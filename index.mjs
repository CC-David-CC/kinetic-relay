import './style.css';
import {el,setText,button,tool,check,pane,journal,Mixer,bindWindow,soundPanel,syncSound} from './cabinet.mjs';
import {folio} from './folio.mjs';
import {stage} from './src/view/stage.mjs';
import {Bench,EDITOR} from './src/model/bench.mjs';
import {HZ,medals,initPhysics} from './src/model/machine.mjs';
import {GROUPS,PLANS,PARTS,TYPES,ICONS,ARROWS,tag,description} from './src/model/plans.mjs';
import {MARBLES,finishIndex,newlyEarned} from './src/model/collection.mjs';
import {sounds} from './src/audio/workshop.mjs';

const stack=(...nodes)=>{const n=el('div','cd-stack');n.append(...nodes);return n};
const row=(...nodes)=>{const n=el('div','cd-row');n.append(...nodes);return n};
const go=(text,fn)=>button(text,fn,'cd-primary');
const h=text=>el('h3','',text),p=text=>el('p','',text),note=text=>el('p','cd-note',text);
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const units=(n,s)=>n+' '+s+(n===1?'':'s');
const tsec=t=>(t/HZ).toFixed(2)+' s';
const title='Kinetic Relay',id='kinetic-relay';
const baseDirection=kind=>kind==='spring'||kind==='start'?1:kind==='pivot'?3:2;
const picture={start:'➜',bell:'♟',mark:'①',key:'▥',lock:'▣',pit:'◉',star:'★',block:'■',pivot:'↻',eraser:'×'};
const TOOLTIP={
  start:'The arrow points along the launch direction.',bell:'Reach the brass bell after every ring.',
  mark:'Light each numbered blue ring in order.',star:'Collect the gold rosette for a bonus star.',
  block:'A wooden obstacle stops the marble.',pit:'A hole in the board. Use a spring to jump across.',
  lock:'This gate opens after the last domino falls.',key:'Roll over the red plate to trip the dominoes.',
  curve:'An elbow joins two sides. Tap again to rotate it.',spring:'Match the arrow to the direction of travel. Place it one square before a pit.',
  pivot:'A flip rail turns through 180° after each visit.',eraser:'Tap a loose part to put it back in the tray.'
};

export function mount(host){
  const root=el('div','window-content kinetic-relay'),shell=el('div','ks-cd kr-shell');
  root.dataset.game=id;root.append(shell);
  const ctrl=new AbortController(),{signal}=ctrl,store=journal(host,id);
  const audio=new Mixer(store),fx=sounds(audio);
  const cover=el('main','cd-home'),play=el('main','kr-play');
  const desk=el('div','kr-desk'),mounting=el('div','kr-mount');
  const heading=el('header','kr-header'),stamp=el('div','kr-stamp'),name=el('h2'),sub=el('div','kr-sub');
  stamp.append(sub,name);
  const tape=el('div','kr-tape'),timer=el('b','kr-time'),rings=el('div','kr-rings');
  tape.append(rings,timer);
  const tools=el('div','kr-tools'),help=tool('help','Guide',()=>guide()),sound=tool('sound','Mute',()=>audio.toggle());
  const settings=tool('settings','Options',()=>options()),menu=tool('menu','Game menu',()=>pauseMenu());
  const zoomBtn=button('+',()=>{board.magnify(board.zoom>1?1:1.62);paintHud()},'cd-icon kr-zoom');
  const hintBtn=button('Hint',giveHint,'kr-hint');
  const shelfButton=tool('trophy','Marble collection',()=>collection());
  tools.append(zoomBtn,hintBtn,shelfButton,help,sound,settings,menu);
  heading.append(stamp,tape);
  const side=el('aside','kr-side'),tips=el('div','kr-direction'),what=el('strong'),detail=el('span');
  tips.setAttribute('role','status');tips.append(what,detail);
  const tray=el('div','kr-tray'),edit=el('div','kr-edit');
  const undo=tool('back','Undo',()=>retrace(false)),redo=tool('back','Redo',()=>retrace(true));redo.classList.add('kr-redo');
  const rotate=button('Rotate',rotatePart),remove=button('Remove',removePart);
  const toolsMore=button('More parts',customParts);
  edit.append(undo,redo,rotate,remove,toolsMore);
  const box=el('div','kr-manual'),countLabel=el('div','cd-sub','Parts tray');
  const status=el('div','kr-score'),flick=el('div','kr-events');
  const action=el('div','kr-action'),launch=go('Launch marble',toggleRun),adjust=button('Edit build',()=>backToBench());
  const slow=button('1×',changeSpeed),step=button('Step',single),reset=tool('reset','Reset puzzle',confirmReset);
  action.append(reset,adjust,step,slow,launch);
  side.append(tips,countLabel,tray,edit,box,status,flick);
  desk.append(mounting,side);play.append(heading,desk,action);
  const toast=el('div','cd-toast');toast.hidden=true;toast.setAttribute('role','status');
  shell.append(cover,play,tools,toast);
  const dialog=pane(shell);
  let bench=null,machine=null,onBoard=false,paused=true,disposed=false,busy=false;
  let kind='curve',rot=2,selected=null,clue=null,trail=[],lastText='',speed=1,saveTimer=0,noticeTimer=0;
  let frame=0,last=0,elapsed=0,beat=0,sequence=0;
  let flat=store.read('flat')===true,showTrace=store.read('trace')!==false;
  const board=stage(mounting,{tap,move,erase,suspend,zoom:syncZoom},signal);
  function syncZoom(z){
    setText(zoomBtn,z>1?'−':'+');zoomBtn.title=z>1?'Fit board':'Zoom in';
    zoomBtn.setAttribute('aria-label',zoomBtn.title);
  }
  const saves=folio({host,signal,dialog,title,game:'kineticRelay',serialize:()=>bench.encode(machine),prepare,
    canSave:()=>!!bench,pause:stop,afterLoad(){write(true);if(machine?.phase==='won')result();else pauseMenu()}});
  const live=()=>!disposed&&!signal.aborted&&saves.current();
  const active=()=>live()&&onBoard&&!dialog.visible&&!saves.busy&&!busy;
  const unbind=bindWindow(shell,signal,audio,suspend);
  const recovery=()=>{
    try{const text=store.read('quick');if(text){Bench.decode(text);return text}}catch{/* Invalid local recovery stays out of the menu. */}
    return null;
  };
  function write(now=false){
    clearTimeout(saveTimer);if(!bench||!live())return;
    const commit=()=>{if(live()&&bench)store.write('quick',bench.encode(machine))};
    if(now)commit();else saveTimer=setTimeout(commit,120);
  }
  function changed(){saves.mark();write()}
  function record(i){
    const data=store.read('score',{})?.[i];
    return data&&[1,2,3].includes(data.stars)&&Number.isInteger(data.tick)&&data.tick>0&&
      Number.isInteger(data.parts)&&data.parts>=0?data:null;
  }
  function tally(){return PLANS.reduce((total,p)=>total+(record(p.id)?.stars||0),0)}
  let finish=finishIndex(store.read('finish'),tally()),reward=-1;
  function collection(back=dialog.hide){
    const score=tally();
    const body=stack(h('★ '+score+' / 60'),note('Earn stars by ringing the bell, collecting the rosette and building at par. Every marble rolls the same way.'));
    for(const [i,[name,cost,color,light,dark]] of MARBLES.entries()){
      const owned=cost<=score;
      const b=button('',()=>{
        finish=i;store.write('finish',finish);fx.clink(.88+i*.055);
        if(onBoard)refresh(true);collection(back);
        if(dialog.panel.contains(document.activeElement))dialog.panel.querySelector('[aria-pressed=true]')?.focus();
      },'kr-finish');
      const gem=el('span');
      gem.style.background='radial-gradient(circle at 68% 23%,white 2%, '+color+' 26%, '+light+' 45%, '+dark+' 78%, '+color+')';
      b.append(gem,el('b','',name),el('span','',!owned?cost+' ★':i===finish?'In play':'Select'));
      b.disabled=!owned;b.setAttribute('aria-pressed',String(i===finish));body.append(b);
    }
    dialog.show('Marble collection',body,back);
  }
  function announce(text){
    clearTimeout(noticeTimer);setText(toast,text);toast.hidden=false;
    noticeTimer=setTimeout(()=>toast.hidden=true,2180);
  }
  function sync(){syncSound(shell,audio,sound);if(onBoard)refresh(true)}
  audio.onchange=sync;
  function show(on){
    onBoard=on;cover.hidden=on;play.hidden=!on;
    shell.classList.toggle('kr-bench',on);
    menu.hidden=zoomBtn.hidden=!on;settings.hidden=help.hidden=shelfButton.hidden=on;
    hintBtn.hidden=!on||bench?.custom;
  }
  function stop(){
    paused=true;cancelAnimationFrame(frame);frame=0;last=0;fx.stop();
    if(onBoard)paintHud();
  }
  function suspend(){
    if(!live())return;
    board.stopInput();stop();write(true);
    if(onBoard&&!dialog.visible&&!saves.busy&&!busy&&!board.immersive)pauseMenu();
  }
  function releaseMachine(){
    stop();machine?.dispose();machine=null;elapsed=0;last=0;sequence++;
  }
  function main(){
    if(!live())return;
    stop();write(true);dialog.hide();show(false);void audio.play('escapement');
    const text=el('h1','kr-brand');
    text.append(el('span','','Kinetic'),el('span','','Relay'));
    const logo=el('div','kr-logo');logo.append(text,el('strong','','The Bell Works'));
    const buttons=el('div','cd-home-menu'),resume=bench||recovery();
    if(resume)buttons.append(go('Continue',continueGame));
    buttons.append(button(resume?'Puzzles':'Play puzzles',()=>resume?book():nextNew(),resume?'':'cd-primary'));
    if(!resume)buttons.append(button('Choose puzzle',()=>book()));
    buttons.append(button('Free workshop',()=>fresh(-1)),button('Game files',()=>saves.show()),button('How to play',()=>guide()));
    cover.replaceChildren(logo,buttons);
    if(tally())cover.append(el('div','cd-menu-hint',`★ ${tally()} / 60   ·   ${PLANS.filter(p=>record(p.id)).length} of 20 solved`));
    for(const b of buttons.children)b.setAttribute('aria-label',b.textContent);
    buttons.firstElementChild.focus({preventScroll:true});
  }
  async function prepare(text){
    const {bench:b,tick}=Bench.decode(text);
    const m=tick?await b.simulate(tick):null;
    return {commit(){enter(b,m)},dispose(){m?.dispose()}};
  }
  async function continueGame(){
    if(bench){
      show(true);dialog.hide();refresh(true);void audio.play('movement');
      if(machine?.phase==='won')result();return;
    }
    if(busy)return;
    busy=true;
    try{
      const candidate=await prepare(recovery());
      if(live())candidate.commit();else candidate.dispose();
      if(machine?.phase==='won')result();
    }catch(e){announce(e.message)}
    finally{busy=false}
  }
  function enter(b,m=null){
    releaseMachine();dialog.hide();toast.hidden=true;
    bench=b;machine=m;reward=-1;selected=null;clue=null;lastText='';trail=[];
    kind=b.stock[0]||'curve';rot=baseDirection(kind);
    if(b.id===0&&!b.parts.length)clue=b.plan.solution[0].at;
    if(b.id===1)clue=b.parts[0]?.at??null;
    show(true);board.overhead(flat);board.magnify(1);refresh(true);board.focus(clue??0);
    void audio.play('movement');warmPhysics();
  }
  function fresh(id){
    if(!live()||busy||saves.busy)return;
    saves.detach();enter(new Bench(id));changed();
    if(id===-1)announce('Tap More parts to change the course.');
  }
  function nextNew(){
    const first=PLANS.find(t=>!record(t.id));
    if(first)fresh(first.id);else book();
  }
  function book(group=bench?.plan?.group??Math.floor((PLANS.find(p=>!record(p.id))?.id||0)/5),back=dialog.hide){
    stop();
    const pages=row();
    for(let i=0;i<4;i++){
      const n=button('Book '+(i+1),()=>book(i,back),i===group?'cd-primary':'');
      n.setAttribute('aria-pressed',String(i===group));pages.append(n);
    }
    const list=stack(pages,h(GROUPS[group].name),note(GROUPS[group].story));
    for(const plan of PLANS.filter(p=>p.group===group)){
      const best=record(plan.id);
      const b=button('',()=>fresh(plan.id),'kr-book');
      b.append(el('span','',plan.id+1+'. '+plan.name),el('b','',stars(best?.stars||0)));
      b.title=best?`Best build · ${best.parts} parts · ${tsec(best.tick)}`:'Play this puzzle';
      list.append(b);
    }
    list.append(note(`${tally()} / 60 stars  ·  Ring the bell, collect the rosette and meet the parts target.`));
    dialog.show('Puzzle book',list,back);
  }
  function guide(back=dialog.hide){
    stop();
    dialog.show('How to play',stack(
      h('From marble to bell'),p('Light the blue rings in number order, then strike the brass bell. The launcher arrow shows the first direction. The gold star is an optional rosette.'),
      h('Build on brass sockets'),p('Choose a part and tap a socket, or drag from the tray. Tap a loose part again to turn it. Drag it between sockets or select it and press Remove. Fixed rails have a brass screw.'),
      h('The parts'),p('┐   Elbows join two neighboring sides. Empty squares carry the marble straight on.'),
      p('➜   Put a red spring one square before a pit. Its arrow must point along the route.'),
      p('▥   Roll over the domino switch. When the last tile falls, the striped gates open.'),
      p('↻   A purple flip rail turns halfway around after use. Approach from the other side on your return.'),
      h('Inspect a trial'),p('Pause and step forward, or switch speed. Edit build restores your pieces and draws the path from the last attempt. Hints have no penalty.'),
      h('Keyboard & touch'),p('Move with arrows or WASD. Enter places or rotates a part. R rotates, Delete removes, Space launches or pauses, . steps, E edits and Esc opens the menu. Undo with Ctrl+Z and redo with Ctrl+Y. Pinch to zoom. Drag an empty area to pan.'),
      h('Headset preview'),p('On supported devices, use the game menu to enter VR or AR. Select sockets with a controller ray. Select the parts button to cycle the tray. Squeeze to center the table. Exit to use Files.'),
      h('Build your own'),p('In Free workshop, open More parts to move the bell, aim the launcher or place obstacles and numbered rings. Save a complete machine with Game files.'),
      go('Got it',back)),back);
  }
  function options(back=dialog.hide){
    stop();const body=soundPanel(audio);
    body.append(check('Top-down view',flat,value=>{flat=value;store.write('flat',flat);board.overhead(flat)}),
      check('Previous path',showTrace,value=>{showTrace=value;store.write('trace',value);refresh()}),
      note('Quick resume · '+store.location),
      button('Credits',()=>dialog.show('The Bell Works',stack(p('Two original movements, Escapement and Movement, were created with OpenAI Sound. The moving marble, springs, dominoes and bell use real-time audio synthesis.'),
        p('The workshop paintings were made with OpenAI image generation. The tabletop is built from original 3D geometry with Three.js and Rapier. Lettering uses Alfa Slab One.'),button('Back',()=>options(back))),()=>options(back))));
    dialog.show('Options',body,back);
  }
  function pauseMenu(){
    if(!onBoard||disposed)return;
    stop();write(true);
    const resume=()=>{dialog.hide();audio.unlock();if(machine?.phase==='running')run()};
    const body=stack(h(bench.name),note(`${bench.trials} ${bench.trials===1?'trial':'trials'}   ·   Quick resume in ${store.location.toLowerCase()}`),
      go('Resume',resume),row(button('Game files',()=>saves.show(pauseMenu)),button('Options',()=>options(pauseMenu))),
      row(button('Choose puzzle',()=>book(undefined,pauseMenu)),button('How to play',()=>guide(pauseMenu))),row(button('Marbles',()=>collection(pauseMenu)),button('Title screen',main)));
    if(board.supportsXR){
      const shelf=row();body.append(shelf);
      for(const mode of ['immersive-vr','immersive-ar']){
        void navigator.xr.isSessionSupported(mode).then(yes=>{
          if(yes&&live()&&shelf.isConnected)shelf.append(button(mode==='immersive-vr'?'Enter VR':'Enter AR',()=>void present(mode)));
        }).catch(()=>{});
      }
    }
    dialog.show('Paused',body,()=>dialog.hide());
  }
  async function present(mode){
    if(!active()&&!dialog.visible||!live()||!onBoard||busy||saves.busy)return;
    stop();dialog.hide();
    try{
      await board.enterXR(mode,{
        alive:()=>live()&&onBoard,
        end(){
          if(!live())return;
          stop();write(true);
          if(machine?.phase==='won')result();else if(onBoard)pauseMenu();
        },
        advance(now){if(!paused)tick(now)},
        pause(){if(!paused)stop()},
        state:()=>{
          const queued=bench.stock.includes(kind);
          return {name:bench.name,kind,rot,stock:bench.stock,paused,muted:audio.options.muted,speed,
            canNext:!bench.custom&&bench.id<PLANS.length-1,phase:machine?.phase??'build',
            parts:bench.parts.length,left:queued?(bench.custom?'∞':bench.left(kind)):'',
            info:detail.textContent,progress:machine?.progress??0,rings:bench.tiles.filter(t=>t.kind==='mark')};
        },
        action(hit){
          if(!active())return;
          audio.unlock();
          if(hit.id==='exit'){board.leaveXR();return}
          if(hit.id==='run'){
            if(machine?.phase==='won'){
              if(!bench.custom&&bench.id<PLANS.length-1)fresh(bench.id+1);else board.leaveXR();
            }else toggleRun();
          }else if(hit.id==='cell')tap(hit.index);
          else if(hit.id==='step')single();
          else if(hit.id==='speed')changeSpeed();
          else if(hit.id==='edit'&&machine)backToBench();
          else if(hit.id==='mute')audio.toggle();
          else if(paused){
            if(hit.id==='turn')rotatePart();
            if(hit.id==='part')pick(bench.stock[(bench.stock.indexOf(kind)+1)%bench.stock.length]);
            if(hit.id==='erase')removePart();
            if(hit.id==='undo')retrace(false);
          }
        }
      });
    }catch(e){
      if(!live())return;
      if(!dialog.visible)pauseMenu();
      dialog.panel.append(note('Unable to enter the headset. '+e.message));
    }
  }
  function giveHint(){
    if(bench.custom)return;
    if(machine?.phase==='running')stop();
    const tip=bench.hint(),problem=bench.plan;
    const body=stack(h(problem.name),p(problem.tip),
      note('Blue rings in order · '+units(problem.par,'part')+' for par · Find the gold rosette'),
      go('Show next step',()=>{
        bench.clues++;dialog.hide();if(machine)backToBench();
        clue=tip.at;lastText=tip.text;changed();refresh();
      }));
    dialog.show('The clockmaker’s hint',body);
  }
  function customParts(){
    const list=el('div','kr-custom');
    for(const k of EDITOR){
      const b=button(picture[k]+'  '+PARTS[k],()=>{dialog.hide();pick(k)});
      b.title=TOOLTIP[k];list.append(b);
    }
    dialog.show('Workshop parts',stack(note('Choose a part, then tap an empty square. The launcher, bell, rosette and switch each move as one piece.'),list,
      note('Rings are numbered in placement order. Remove an earlier ring to renumber the others.')));
  }
  function pick(k){
    if(machine)backToBench();
    selected=null;clue=null;lastText=TOOLTIP[k];kind=k;rot=baseDirection(kind);
    refresh();
  }
  function editAction(fn,i){
    if(!active())return;
    if(machine?.phase==='running'&&!paused){announce('Pause or edit the build first.');return}
    if(machine)backToBench();
    try{
      const change=fn();
      if(!change)return;
      selected=i;clue=null;lastText='';fx.clink(1.07);
      if(i!==null&&bench.at(i)&&TYPES.includes(bench.at(i).kind))kind=bench.at(i).kind;
      changed();refresh(true);
    }catch(e){lastText=e.message;refresh()}
  }
  function tap(i){
    if(!active())return;
    if(machine?.phase==='running'&&!paused)return;
    if(machine)backToBench();
    const t=bench.at(i);
    if(kind==='eraser'){erase(i);return}
    if(t){
      if(bench.canMove(i)&&[...TYPES,'start'].includes(t.kind)){
        editAction(()=>bench.rotate(i),i);return;
      }
      selected=i;clue=null;lastText=TOOLTIP[t.kind];refresh();return;
    }
    editAction(()=>bench.place(i,kind,rot),i);
  }
  function move(from,to){editAction(()=>bench.move(from,to),to)}
  function erase(i){editAction(()=>bench.erase(i),null)}
  function rotatePart(){
    if(selected!=null&&bench.at(selected))editAction(()=>bench.rotate(selected),selected);
    else if([...TYPES,'start'].includes(kind)){
      rot=(rot+1)%4;lastText=description({kind,rot});fx.clink(1.22);refresh();
    }
  }
  function removePart(){
    if(selected!==null&&bench.at(selected))erase(selected);
    else pick(kind==='eraser'?bench.stock[0]:'eraser');
  }
  function retrace(redo){
    editAction(()=>redo?bench.redo():bench.undo(),null);
  }
  function confirmReset(){
    stop();
    const reset=()=>{dialog.hide();backToBench();trail=[];editAction(()=>bench.reset(),null);refresh(true)};
    if(!bench.parts.length&&!bench.custom&&!bench.plan.initial.length){reset();return}
    dialog.show('Reset puzzle?',stack(p('Restore the starting layout. Undo can bring back the current build.'),row(button('Cancel',dialog.hide),go('Reset puzzle',reset))));
  }
  function backToBench(){
    if(machine)trail=machine.track.slice();
    releaseMachine();selected=null;clue=null;lastText='';refresh(true);changed();
  }
  function changeSpeed(){
    speed=speed===1?.5:speed===.5?2:1;
    paintHud();
  }
  function warmPhysics(){void initPhysics().catch(()=>announce('Physics could not start. Reopen this game.'))}
  async function start(pausedAfter){
    if(!active())return;
    busy=true;clearTimeout(saveTimer);
    const guard=++sequence;
    try{
      const candidate=await bench.simulate();
      if(!live()||guard!==sequence||!onBoard){candidate.dispose();return}
      machine=candidate;reward=-1;
      bench.trials++;machine.launch();machine.step();playEffects();
      selected=clue=null;lastText='';elapsed=0;changed();refresh(true);
      if(!pausedAfter&&!audio.paused&&!dialog.visible&&(!document.hidden||board.immersive))run();
    }catch(e){announce('Launch failed. '+e.message)}
    finally{busy=false}
  }
  function run(){
    if(machine?.phase!=='running'||!live()||dialog.visible)return;
    paused=false;last=0;paintHud();cancelAnimationFrame(frame);if(!board.immersive)frame=requestAnimationFrame(tick);
  }
  function toggleRun(){
    if(!active())return;
    if(machine?.phase==='won'){result();return}
    if(machine?.phase==='failed')backToBench();
    if(!machine){void start(false);return}
    if(paused)run();else{stop();write(true)}
  }
  function single(){
    if(!active())return;
    if(!machine){void start(true);return}
    stop();if(machine.phase!=='running')return;
    machine.step();playEffects();changed();afterStep();
  }
  function playEffects(){
    for(const e of machine.events)fx.play(e);
    if(machine.events.length)board.labels();
    machine.events.length=0;
  }
  function tick(now){
    frame=0;
    if(paused||!active()||document.hidden&&!board.immersive){stop();return}
    if(last)elapsed+=Math.min(.16,(now-last)/1000)*speed;
    last=now;
    const before=machine.tick;
    while(elapsed>=1/HZ&&machine.phase==='running'){
      machine.step();elapsed-=1/HZ;
    }
    if(before!==machine.tick){
      playEffects();fx.roll(machine.position,speed);
      if(machine.tick-beat>=HZ||beat>machine.tick){beat=machine.tick;changed()}
      afterStep();
    }
    if(!paused&&!board.immersive)frame=requestAnimationFrame(tick);
  }
  function afterStep(){
    board.request();
    if(machine.phase!=='running'){
      stop();changed();write(true);refresh();
      if(machine.phase==='won'){
        award();
        if(board.immersive)return;
        const guard=sequence;
        winTimer=setTimeout(()=>{if(live()&&guard===sequence&&onBoard&&!dialog.visible&&!board.immersive)result()},audio.options.reduced?80:640);
      }
    }else paintHud(true);
  }
  let winTimer=0;
  function award(){
    const plan=bench.plan,n=medals(machine,plan?.par??36);
    if(plan){
      const prior=record(plan.id);
      if(!prior||prior.stars<n||prior.stars===n&&(prior.parts>bench.parts.length||prior.parts===bench.parts.length&&prior.tick>machine.tick)){
        const rec=store.read('score',{}),before=tally();
        store.write('score',{...rec,[plan.id]:{stars:n,tick:machine.tick,parts:bench.parts.length}});
        reward=newlyEarned(before,tally());
      }
    }
  }
  function result(){
    if(machine?.phase!=='won'||!onBoard)return;
    stop();clearTimeout(winTimer);
    const plan=bench.plan,n=medals(machine,plan?.par??36);
    award();
    const end=plan?.id===PLANS.length-1;
    const body=stack(el('div','kr-medal',stars(n)),h(bench.name),
      p(`${units(bench.rings,'ring')}  ·  ${units(bench.parts.length,'part')}  ·  ${tsec(machine.tick)}  ·  ${machine.contacts} contacts`));
    if(!bench.custom){
      body.append(note((machine.collected?'Rosette collected':'Try routing through the gold rosette')+'  ·  '+(bench.parts.length<=plan.par?'At or under par':'Par is '+plan.par+' parts')));
      if(reward>0){
        const prize=reward;
        body.append(button('New marble · '+MARBLES[prize][0],()=>collection(result),'kr-prize'));
      }
      if(end)body.append(p(`The workshop clock starts again. You earned ${tally()} of 60 stars.`),go('Puzzle book',()=>book()));
      else body.append(go('Next puzzle',()=>fresh(plan.id+1)));
    }else body.append(go('Save machine',()=>saves.show(result)));
    body.append(row(button('Replay',()=>{dialog.hide();backToBench();void start(false)}),
      button('Edit build',()=>{dialog.hide();backToBench()}),button('Title screen',main)));
    dialog.show(end?'The grand bell rings!':'Bell rung!',body);
  }
  const choices=new Map();
  const diagnosis=el('span','kr-engraving'),meter=el('div','kr-indicators');
  const chip=el('div','kr-meter'),logTitle=el('div','cd-sub','Bench notes'),ledger=el('ol');
  const camera=el('canvas','kr-camera');
  const scope=el('div','kr-scope');
  scope.append(el('div','cd-sub','Side view'),camera);
  flick.append(logTitle,ledger);
  box.append(diagnosis,meter);status.append(chip);
  side.append(scope);
  function partFace(k,r){
    return k==='spring'?ARROWS[r]:k==='pivot'||k==='curve'?ICONS[r]:picture[k];
  }
  function buildPart(k){
    const n=button('',()=>pick(k),'kr-part');
    n.dataset.part=k;n.title=TOOLTIP[k];
    const face=el('span','kr-symbol'),total=el('small');
    face.setAttribute('aria-hidden','true');
    n.append(face,el('span','',PARTS[k]),total);
    let drag=null,cancelClick=false;
    n.addEventListener('pointerdown',e=>{
      if(!active()||e.button||!e.isPrimary)return;
      cancelClick=false;drag={x:e.clientX,y:e.clientY,id:e.pointerId};
      n.setPointerCapture?.(e.pointerId);
    },{signal});
    n.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      if(drag.moved||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8){
        drag.moved=true;board.mark(board.locate(e));
      }
    },{signal});
    for(const type of ['pointerup','pointercancel','lostpointercapture'])n.addEventListener(type,e=>{
      if(drag?.id!==e.pointerId)return;
      const d=drag;drag=null;board.mark(null);
      if(d.moved&&e.type==='pointerup'){
        cancelClick=true;
        const i=board.locate(e);
        if(i!==null&&active()){
          if(k!==kind)pick(k);
          editAction(()=>bench.place(i,kind,rot),i);
        }
      }
    },{signal});
    n.addEventListener('click',e=>{if(cancelClick&&e.detail){cancelClick=false;e.stopImmediatePropagation()}},{signal,capture:true});
    tray.append(n);choices.set(k,{n,face,total});
  }
  for(const k of TYPES)buildPart(k);
  function sideView(){
    if(!scope.offsetWidth)return;
    const width=camera.clientWidth,height=camera.clientHeight,ratio=Math.min(4,devicePixelRatio||1);
    if(!(height>0&&width>0))return;
    const c=camera.getContext('2d');
    if(camera.width!==Math.round(width*ratio)||camera.height!==Math.round(height*ratio)){
      camera.width=Math.round(width*ratio);camera.height=Math.round(height*ratio);
    }
    c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,width,height);
    const step=(width-10)/6,y=height*.79;
    const xCoord=x=>5+(x+.5)*step;
    c.fillStyle='#bf8845';
    const i=machine?.lastHome??bench.tiles.find(t=>t.kind==='start').at;
    const z=Math.floor(i/6),across=(machine?.dir??bench.tiles.find(t=>t.kind==='start').rot)%2===1;
    for(let j=0;j<6;j++){
      const tile=bench.at(across?j+z*6:i%6+j*6);
      if(tile?.kind==='pit')continue;
      c.fillStyle='#cda767';c.fillRect(xCoord(j)-step*.48,y,step*.96,6);
      if(tile?.kind==='block'||tile?.kind==='lock'&&machine?.open==null){
        c.fillStyle='#d96e46';c.fillRect(xCoord(j)-step*.38,y-step*.63,.76*step,.63*step);
      }
    }
    const pos=machine?.position??{x:i%6,z,y:.143};
    c.fillStyle='#f9ffff';c.beginPath();c.arc(xCoord(across?pos.x:pos.z),y-step*pos.y,.143*step,0,Math.PI*2);c.fill();
    c.fillStyle='#abd3cf';c.font='bold '+Math.floor(height*.17)+'px monospace';
    c.fillText(across?'Row '+(z+1):'Column '+tag(i)[0],6,height*.23);
  }
  function paintHud(quick=false){
    if(!bench)return;
    const m=machine,trial=!!m,pending=m?.phase==='running',locked=pending&&!paused;
    const won=m?.phase==='won',failed=m?.phase==='failed';
    const progress=m?.progress||0;
    setText(timer,tsec(m?.tick||0));
    setText(rings,'◉ '+progress+' / '+bench.rings+(m?.collected?'   ★':''));
    setText(chip,`Trial ${bench.trials}   ·   ${m?.contacts||0} contacts   ·   ${m?.tick||0} ticks`);
    sideView();
    if(quick)return;
    shell.dataset.phase=locked?'rolling':pending?'paused':m?.phase??'build';
    setText(name,(bench.custom?'':(bench.id+1)+'. ')+bench.name);
    setText(sub,bench.custom?'The Bell Works':GROUPS[bench.plan.group].name);
    setText(launch,won?'Results':failed?'Retry':!trial?'Launch marble':paused?'Resume':'Pause');
    setText(slow,speed+'×');slow.title='Change simulation speed';
    syncZoom(board.zoom);
    step.disabled=won||failed;step.title='Advance one physics step';
    adjust.hidden=!trial;reset.hidden=trial;
    const obj=selected!=null?bench.at(selected):null;
    rotate.disabled=locked||!(obj?bench.canMove(selected)&&[...TYPES,'start'].includes(obj.kind):[...TYPES,'start'].includes(kind));
    undo.disabled=locked||!bench.history.length;redo.disabled=locked||!bench.future.length;
    undo.title=bench.history.length?'Undo '+bench.history.at(-1).label:'Undo';
    redo.title=bench.future.length?'Redo '+bench.future.at(-1).label:'Redo';
    remove.disabled=locked||!!obj&&(!bench.canMove(selected)||['start','bell'].includes(obj.kind));
    remove.setAttribute('aria-pressed',String(kind==='eraser'));
    setText(remove,kind==='eraser'?'Done':'Remove');
    toolsMore.hidden=!bench.custom;toolsMore.disabled=locked;
    for(const [k,{n,face,total}] of choices){
      n.hidden=!bench.stock.includes(k);
      n.disabled=locked;
      n.setAttribute('aria-pressed',String(k===kind));
      const direction=k===kind?rot:baseDirection(k);
      setText(face,partFace(k,direction));
      const remaining=bench.custom?'∞':String(bench.left(k));
      setText(total,remaining);
      n.setAttribute('aria-label',PARTS[k]+(bench.custom?'':', '+remaining+' left'));
    }
    let headline=selected!=null?tag(selected)+' · '+description(obj):PARTS[kind];
    let tip=lastText;
    if(trial){
      headline=won?'Bell rung!':failed?'Adjust the build':paused?'Paused':'Marble in motion';
      tip=m.reason||(paused?'Step through each contact or resume the run.':'Light the blue rings in order, then strike the bell.');
    }else if(!tip){
      if(bench.id===0&&bench.parts.length===1&&obj?.rot===2){
        headline='Ready to roll';tip='Launch the marble to light both rings and strike the bell.';
      }else if(obj)tip=TOOLTIP[obj.kind];
      else if(bench.custom)tip='Build a route through the blue rings to the bell.';
      else {tip=bench.plan.tip;headline=bench.id===0?'First move':'Workshop tip'}
    }
    setText(what,headline);setText(detail,tip);
    setText(diagnosis,bench.custom?`${units(bench.rings,'ring')}  ·  ${units(bench.parts.length,'part')}`:`${bench.parts.length} / ${units(bench.plan.par,'part')} for par`);
    setText(meter,m?.collected?'★ Rosette collected':bench.tiles.some(t=>t.kind==='star')?'☆ Collect the rosette':'');
    const history=bench.history.slice(-5).reverse();
    ledger.replaceChildren(...(history.length?history:[{label:'No parts changed yet'}]).map(t=>el('li','',t.label)));
  }
  function refresh(structural=false){
    if(!bench||!onBoard)return;
    board.repaint(bench,machine,{still:audio.options.reduced,contrast:audio.options.contrast,selected,clue,trail,showTrace,finish,refresh:structural});
    paintHud();
  }
  shell.addEventListener('keydown',e=>{
    if(e.defaultPrevented||dialog.visible||e.target.matches('input,textarea,select')||e.altKey)return;
    const k=e.key.toLowerCase(),modifier=e.ctrlKey||e.metaKey;
    if(modifier&&!['z','y'].includes(k))return;
    if(!modifier&&k==='m')audio.toggle();
    else if(!active())return;
    else if(board.cursorKey(k)){}
    else if(e.repeat&&k!=='.')return;
    else if(k==='escape'||k==='p')pauseMenu();
    else if(k===' ')toggleRun();
    else if(k==='enter'&&e.target===mounting)tap(board.cursor);
    else if(k==='r'&&e.target.classList.contains('kr-cell')&&bench.at(board.cursor)&&bench.canMove(board.cursor))editAction(()=>bench.rotate(board.cursor),board.cursor);
    else if(k==='r'&&!rotate.disabled)rotatePart();
    else if(k==='e'&&machine)backToBench();
    else if(k==='.'&&!step.disabled)single();
    else if(k==='delete'||k==='backspace')erase(e.target.classList.contains('kr-cell')?board.cursor:selected??board.cursor);
    else if(modifier&&(k==='z'||k==='y'))retrace(k==='y'||e.shiftKey);
    else if(k==='h'&&!bench.custom)giveHint();
    else if(k==='+'||k==='='){board.magnify(1.62);paintHud()}
    else if(k==='-'||k==='0'){board.magnify(1);paintHud()}
    else if(/^[1-3]$/.test(k)&&bench.stock[Number(k)-1]&&paused)pick(bench.stock[Number(k)-1]);
    else return;
    e.preventDefault();e.stopPropagation();
  },{signal});
  const size=new ResizeObserver(()=>{if(onBoard)paintHud()});size.observe(mounting);
  function dispose(){
    if(disposed)return;
    stop();write(true);disposed=true;sequence++;
    clearTimeout(saveTimer);clearTimeout(noticeTimer);clearTimeout(winTimer);
    size.disconnect();saves.dispose();machine?.dispose();board.dispose();
    fx.dispose();unbind();ctrl.abort();root.replaceChildren();
  }
  host.signal?.addEventListener('abort',dispose,{once:true,signal});
  sync();main();
  const ready=saves.launch?saves.load():Promise.resolve();
  return {element:root,ready,dispose};
}
