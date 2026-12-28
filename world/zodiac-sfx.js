// world/zodiac-sfx.js
// 十二生肖守護神的叫聲（2026-12-28 家長聽過樣品）：Web Audio 即時合成，自己做的，沒有音檔。小羊用 world/sfx.js 的 baa。
// 每一個 (c, out, t, noise) → 幾秒。world/sfx.js 會叫 zodiacCall，音量照 LEVEL 調成差不多大（用電腦量過）。
const env=(g,t,pts)=>{g.gain.setValueAtTime(.0001,t);for(const[u,v]of pts)g.gain.linearRampToValueAtTime(Math.max(.0001,v),t+u);};
/** 一聲：f [[秒,Hz]…]、a [[秒,大小]…]、form 嘴形 [[Hz→Hz2, 增益, Q]…]、vib [Hz,深度]、trem [Hz,深度] */
function voice(c,out,t,{f,a,type='sawtooth',form=[],lp=5000,hp=0,vib,trem,level=.3,det=[-5,6]}){const end=f[f.length-1][0];
  const g=c.createGain();env(g,t,a);let n=g;const L=c.createGain();L.gain.value=level;
  for(const[a0,a1,gain,q]of form){const b=c.createBiquadFilter();b.type='peaking';b.Q.value=q;b.gain.value=gain;b.frequency.setValueAtTime(a0,t);b.frequency.exponentialRampToValueAtTime(a1,t+end);n=n.connect(b);}
  const l=c.createBiquadFilter();l.type='lowpass';l.frequency.value=lp;n=n.connect(l);if(hp){const h=c.createBiquadFilter();h.type='highpass';h.frequency.value=hp;n=n.connect(h);}
  if(trem){const T=c.createGain();T.gain.value=1-trem[1]/2;const o=c.createOscillator(),d=c.createGain();o.frequency.value=trem[0];d.gain.value=trem[1]/2;o.connect(d).connect(T.gain);o.start(t);o.stop(t+end);n=n.connect(T);}
  n.connect(L).connect(out);let V=null;if(vib){const o=c.createOscillator();V=c.createGain();o.frequency.value=vib[0];V.gain.value=vib[1];o.connect(V);o.start(t);o.stop(t+end);}
  for(const d of det){const o=c.createOscillator();o.type=type;o.detune.value=d;f.forEach(([u,v],i)=>i?o.frequency.exponentialRampToValueAtTime(v,t+u):o.frequency.setValueAtTime(v,t));if(V)V.connect(o.frequency);o.connect(g);o.start(t);o.stop(t+end+.02);}
  return end;}
function hiss(c,out,t,nb,{dur,a,from,to=from,q=1,type='bandpass',level=.4,trem}){const s=c.createBufferSource();s.buffer=nb;s.loop=true;const b=c.createBiquadFilter();b.type=type;b.Q.value=q;b.frequency.setValueAtTime(from,t);b.frequency.exponentialRampToValueAtTime(to,t+dur);const g=c.createGain();env(g,t,a);const L=c.createGain();L.gain.value=level;let n=s.connect(b).connect(g);
  if(trem){const T=c.createGain();T.gain.value=1-trem[1]/2;const o=c.createOscillator(),d=c.createGain();o.type='triangle';o.frequency.value=trem[0];d.gain.value=trem[1]/2;o.connect(d).connect(T.gain);o.start(t);o.stop(t+dur);n=n.connect(T);}n.connect(L).connect(out);s.start(t);s.stop(t+dur+.02);}
const bellTone=(c,out,t,f,l=.12,d=.7)=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(l,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(out);o.start(t);o.stop(t+d+.02);};
const CALLS={
  rat(c,o,t){[[0,.13],[.2,.13],[.4,.13],[.66,.2]].forEach(([d,u],i)=>voice(c,o,t+d,{f:[[0,1700],[u*.35,2500+i*90],[u,1900]],a:[[.015,.8],[u*.6,.6],[u,0]],type:'triangle',det:[0],lp:7000,vib:[38,60],level:.34}));return .9;},
  ox(c,o,t){voice(c,o,t,{f:[[0,128],[.3,165],[1.1,158],[1.75,112]],a:[[.12,.35],[.4,1],[1.2,.9],[1.75,0]],form:[[260,520,13,2.5],[650,1000,9,4]],lp:1500,vib:[5,2.5],level:.5});return 1.8;},
  tiger(c,o,t,n){voice(c,o,t,{f:[[0,120],[.25,205],[.6,180],[1.25,85]],a:[[.1,.6],[.3,1],[.7,.8],[1.25,0]],form:[[420,850,13,2],[1300,1500,9,3]],lp:3200,trem:[31,.75],level:.42,det:[-14,0,13]});hiss(c,o,t,n,{dur:1.2,a:[[.15,.5],[.4,.9],[1.2,0]],from:700,to:420,q:.8,level:.3,trem:[31,.7]});return 1.3;},
  rabbit(c,o,t){[[0,900,1500],[.24,1000,1650],[.56,950,1900]].forEach(([d,a,b],i)=>{const u=i===2?.24:.14;voice(c,o,t+d,{f:[[0,a],[u*.6,b],[u,b*.86]],a:[[.02,.8],[u*.55,.7],[u,0]],type:'sine',det:[0,5],vib:[9,20],level:.26});});[0,.24,.56].forEach(d=>voice(c,o,t+d,{f:[[0,170],[.1,75]],a:[[.008,.9],[.1,0]],type:'sine',det:[0],level:.35}));return .85;},
  dragon(c,o,t,n){voice(c,o,t,{f:[[0,95],[.35,175],[.9,150],[1.7,70]],a:[[.15,.5],[.4,1],[1,.85],[1.7,0]],form:[[330,680,13,2],[900,1250,10,3]],lp:2600,trem:[22,.5],vib:[4.5,6],level:.45,det:[-12,0,11]});hiss(c,o,t+.1,n,{dur:1.5,a:[[.3,.6],[.8,.7],[1.5,0]],from:500,to:260,q:.7,level:.28});[1047,1319,1568,2093].forEach((f,i)=>bellTone(c,o,t+1.0+i*.1,f,.11));return 2.0;},
  snake(c,o,t,n){[[0,.32],[.42,.32],[.86,.75]].forEach(([d,u])=>hiss(c,o,t+d,n,{dur:u,a:[[.05,.8],[u*.6,.7],[u,0]],from:5200,to:6800,q:1.3,level:.75}));[0,.42,.86].forEach((d,i)=>bellTone(c,o,t+d,[880,988,1175][i],.05,.25));return 1.65;},
  horse(c,o,t,n){voice(c,o,t,{f:[[0,620],[.18,1050],[.5,900],[1.0,620],[1.45,360]],a:[[.05,.7],[.2,1],[.9,.75],[1.45,0]],form:[[900,1400,11,2.5],[2300,2100,9,4]],lp:5200,vib:[13,75],trem:[13,.6],level:.3});hiss(c,o,t+1.5,n,{dur:.4,a:[[.04,.8],[.4,0]],from:420,to:260,q:.8,level:.55,trem:[24,.9]});return 1.95;},
  monkey(c,o,t){[[0,480,620,.16],[.24,500,680,.16],[.48,520,760,.16],[.76,760,1350,.2],[1.02,780,1450,.2],[1.28,800,1300,.3]].forEach(([d,a,b,u],i)=>voice(c,o,t+d,{f:[[0,a],[u*.5,b],[u,a*1.05]],a:[[.025,.9],[u*.6,.8],[u,0]],form:i<3?[[420,480,13,3]]:[[950,1300,12,2.5],[2400,2600,8,4]],lp:i<3?1300:4500,level:i<3?.4:.27}));return 1.65;},
  rooster(c,o,t){[[0,.16,520,640],[.22,.14,600,700],[.42,.26,720,980],[.74,.95,900,560]].forEach(([d,u,a,b],i)=>voice(c,o,t+d,{f:i<3?[[0,a],[u*.5,b],[u,b*.9]]:[[0,820],[.14,1080],[.55,1000],[.95,520]],a:[[.03,.9],[u*.7,.85],[u,0]],form:[[1000,1500,13,2.5],[2600,2900,10,4]],lp:5500,vib:i===3?[7,18]:null,level:.27}));return 1.75;},
  dog(c,o,t,n){[[0,1],[.3,.95],[.78,1]].forEach(([d,k])=>{voice(c,o,t+d,{f:[[0,330*k],[.05,560*k],[.19,270*k]],a:[[.012,1],[.09,.85],[.19,0]],form:[[700,1100,13,2],[1700,1500,8,3]],lp:3600,level:.42});hiss(c,o,t+d,n,{dur:.09,a:[[.006,.8],[.09,0]],from:1300,to:700,level:.3});});return 1.0;},
  pig(c,o,t,n){[[0,.26],[.36,.26],[.74,.4]].forEach(([d,u],i)=>{voice(c,o,t+d,{f:[[0,150],[u*.4,215+i*15],[u,140]],a:[[.03,1],[u*.6,.9],[u,0]],form:[[500,750,12,2.5],[1500,1250,9,3]],lp:2600,trem:[36,.85],level:.45});hiss(c,o,t+d,n,{dur:u,a:[[.03,.8],[u,0]],from:900,to:600,level:.4,trem:[36,.85]});});voice(c,o,t+1.24,{f:[[0,560],[.12,980],[.3,640]],a:[[.03,.6],[.2,.5],[.3,0]],form:[[1300,1700,10,3]],lp:4500,level:.2});return 1.6;},
};
const LEVEL = { rat: 1.3, ox: 0.42, tiger: 0.5, rabbit: 0.85, dragon: 0.4, snake: 1.2, horse: 0.5, monkey: 0.45, rooster: 0.38, dog: 0.42, pig: 0.6 };
export const ZODIAC_CALLS = Object.keys(CALLS);
/** 叫一聲：接到 out，從 t 開始；回傳幾秒 */
export function zodiacCall(id, c, out, t, noise) {
  const g = c.createGain();
  g.gain.value = LEVEL[id] ?? 1;
  g.connect(out);
  return CALLS[id](c, g, t, noise);
}
