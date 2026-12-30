export function sounds(mix){
  const v=mix.voice.bind(mix);
  let rolling=null;
  function roll(position,factor){
    const c=mix.ctx;
    if(!c||mix.paused||!factor){if(rolling)rolling.gain.gain.setTargetAtTime(0,c?.currentTime||0,.035);return}
    if(!rolling){
      const n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),p=c.createStereoPanner?.();
      n.buffer=mix.noise;n.loop=true;f.type='bandpass';f.Q.value=3.1;
      g.gain.value=0;n.connect(f).connect(g);
      if(p)g.connect(p).connect(mix.fx);else g.connect(mix.fx);
      n.start();rolling={source:n,gain:g,filter:f,pan:p};
    }
    const t=c.currentTime,{x,y,z}=position;
    rolling.gain.gain.setTargetAtTime(y>.26||y<0?0:.081+Math.cos((x+z)*7)*.016,t,.024);
    rolling.filter.frequency.setTargetAtTime((310+Math.cos((x-z)*13)*45)*Math.sqrt(factor),t,.025);
    rolling.pan?.pan.setTargetAtTime((x-2.5)*.175,t,.02);
  }
  function clink(value=1,pan=0,delay=0){
    v(374*value,140*value,.099,.157,'triangle',delay,pan);
    v(2610,1190,.068,.14,'noise',delay,pan);
    v(1190*value,1187*value,.123,.028,'sine',.01+delay,pan);
  }
  function bell(freq,level,duration,pan){
    for(const [ratio,vol,life] of [[1,1,1],[2.01,.32,.79],[3.77,.19,.54],[5.38,.105,.35]]){
      const f=freq*ratio;v(f,f*.998,duration*life,level*vol,'sine',0,pan);
    }
  }
  function play(e){
    const pan=(e.at%6-2.5)*.21;
    switch(e.kind){
      case 'launch':
        clink(.73,pan);
        v(120,450,.27,.11,'triangle',.033,pan);v(480,3000,.2,.115,'noise',.049,pan);break;
      case 'bank':clink(1.17,pan);break;
      case 'flip':clink(1.6,pan);clink(.64,pan,.073);break;
      case 'ring':bell(660+e.value*85,.067,.73,pan);break;
      case 'spring':v(155,918,.35,.14,'triangle',0,pan);v(670,2020,.28,.1,'noise',0,pan);break;
      case 'key':for(let i=0;i<4;i++)clink(.63+.13*i,pan,.062*i);break;
      case 'unlock':v(123,54,.33,.21,'sine',0,pan);v(2100,190,.37,.24,'noise',0,pan);break;
      case 'star':bell(1480,.067,1.05,pan);break;
      case 'bell':clink(.82,pan);bell(839,.164,2.67,pan);break;
      case 'miss':v(238,42,.42,.172,'triangle',0,pan);v(970,129,.39,.17,'noise',.14,pan);break;
    }
  }
  return {clink,play,roll,stop:()=>roll(null,0),dispose(){rolling?.source.stop();rolling=null}};
}
