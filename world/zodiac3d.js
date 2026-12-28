// world/zodiac3d.js
// 十二生肖守護神的 3D 模型（2026-12-28 家長看過示意圖）。原創設計，全部自己拼的，不是卡通角色；雲、翅膀、光圈、緞帶、鈴鐺和羊年小天使（world/lamb3d.js）同一套。
// 面向 +z，腳底在 y=0，頭頂光圈大約 2.3 公尺（world/guardians.js 再縮小）。一隻同時有「站著」和「坐在雲上」兩種腳，用 setPose 換。
// 會動的零件有名字，不會被 world/merge.js 合併：stand（裡面 legL、legR）、sit、cloud、wave 揮手的手、armR、nod 頭、wing 翅膀。小羊在 world/lamb3d.js。
// 圓球切得比較粗（seg）：遊樂園一次有 12 隻，平板才跑得動。
import * as THREE from 'three';
import { makeLamb } from './lamb3d.js';
import { mergeStatic } from './merge.js';
const PI=Math.PI, mats=new Map();
const M=(c,o={})=>{const k=c+JSON.stringify(o);if(!mats.has(k))mats.set(k,new THREE.MeshStandardMaterial({color:c,roughness:.85,...o}));return mats.get(k);};
const mesh=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,typeof m==='string'?M(m):m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o;};
const S=(r,m,x=0,y=0,z=0,s,seg=r<.06?8:r<.16?11:r<.34?15:24)=>{const o=mesh(new THREE.SphereGeometry(r,seg,Math.round(seg*.7)),m,x,y,z);if(s)o.scale.set(...s);return o;};
const cap=(r,l,m,x,y,z)=>mesh(new THREE.CapsuleGeometry(r,l,4,10),m,x,y,z);
const cyl=(a,b,h,m,x=0,y=0,z=0)=>mesh(new THREE.CylinderGeometry(a,b,h,14),m,x,y,z);
const cone=(r,h,m,x,y,z)=>mesh(new THREE.ConeGeometry(r,h,12),m,x,y,z);
const tube=(pts,r,m,n=40)=>{const seg=Math.max(2,Math.round(n*.45));return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),seg,r,r<.02?4:7),m);};
// 越來越細的管子（尾巴、角）
function taper(pts,r0,r1,m,n=36){const seg=Math.max(4,Math.round(n*.5)),K=8;const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));const g=new THREE.TubeGeometry(c,seg,1,K),P=g.attributes.position,v=new THREE.Vector3();
  for(let i=0;i<=seg;i++){const q=c.getPointAt(i/seg),r=r0+(r1-r0)*(i/seg);for(let j=0;j<=K;j++){const k=i*(K+1)+j;v.fromBufferAttribute(P,k).sub(q).multiplyScalar(r).add(q);P.setXYZ(k,v.x,v.y,v.z);}}
  g.computeVertexNormals();const o=new THREE.Group();o.add(mesh(g,m),S(r1,m,...pts[pts.length-1],null,8));return o;}
const GOLD=M('#f7cb4d',{roughness:.28,metalness:.2}),HORN=M('#ffd966',{roughness:.35,metalness:.1}),INK=M('#3a2a35',{roughness:.2});
const grp=(x,y,z,...c)=>{const g=new THREE.Group();g.position.set(x,y,z);if(c.length)g.add(...c);return g;};
function wing(s){const g=new THREE.Group();for(const[n,len,y,k]of[[5,.62,0,.0],[4,.42,.07,.05],[3,.26,.12,.09]])for(let i=0;i<n;i++){const a=.75-i*.36;const f=S(.1,k?(k>.06?'#ffe9b0':'#fff7e6'):'#ffffff',Math.cos(a)*len*.55,y+Math.sin(a)*len*.55,k,[len*4.4,.85,.42]);f.rotation.z=a;g.add(f);}g.scale.x=s;return g;}
function cloud(){const g=new THREE.Group();g.name='cloud';for(const[x,y,z,r]of[[0,.0,0,.62],[-.62,-.03,.05,.46],[.62,-.03,.05,.46],[-.32,.02,.38,.42],[.34,.0,.4,.42],[-1.02,-.1,0,.3],[1.02,-.1,0,.3],[0,-.02,-.42,.45],[-.45,.0,-.35,.4],[.48,-.02,-.33,.4],[0,-.05,.62,.34]])g.add(S(r,M('#ffffff',{roughness:1,emissive:'#dfeaff',emissiveIntensity:.18}),x,y,z,[1,.62,1]));return g;}
function angel(g,h,ribbon,{hy=.72,wy=1.02,wz=-.42,ry=1.16,rr=.33}={}){
  const halo=mesh(new THREE.TorusGeometry(.25,.028,6,26),M('#ffe07a',{emissive:'#ffc93c',emissiveIntensity:.55,roughness:.3}),0,hy,-.04);halo.rotation.x=PI/2-.22;h.add(halo);
  const rb=mesh(new THREE.TorusGeometry(rr,.05,6,22),ribbon,0,ry,.05);rb.rotation.x=PI/2+.12;g.add(rb);
  const fz=.05+rr+.07;for(const s of[-1,1]){const b=S(.1,ribbon,s*.11,ry-.06,fz,[1.25,.8,.5]);b.rotation.z=s*.35;g.add(b);}
  const bell=grp(0,ry-.18,fz+.05,S(.095,GOLD,0,.02,0),cyl(.09,.125,.09,GOLD,0,-.03,0),mesh(new THREE.TorusGeometry(.122,.016,5,16),GOLD,0,-.075,0),S(.036,'#8a5a22',0,-.095,0));bell.children[2].rotation.x=PI/2;g.add(bell);
  for(const s of[-1,1]){const q=wing(s);q.name='wing';q.position.set(s*.3,wy,wz);q.rotation.y=s*.35;q.scale.multiplyScalar(1.25);g.add(q);}}
// 坐著的身體、四肢
function sit(g,{fur,belly,paw,foot=paw,arm=fur}){
  g.add(S(.5,fur,0,.72,-.05,[1,1.02,.92]),S(.4,belly,0,.7,.13,[.88,1,.78]));
  legs(g,s=>[cap(.125,.2,fur,0,-.1,0),S(.14,foot,0,-.27,.04,[1,.72,1.25])],[.22,.36,0],
    s=>{const l=grp(s*.27,.42,.38,cap(.12,.2,fur,0,0,0),S(.135,foot,0,.2,0,[1,.75,1]));l.rotation.set(1.25,0,-s*.22);return l;});
  const mk=(s,...pose)=>{const a=grp(s*.42,.95,.16,S(.12,fur,0,-.02,0),cap(.092,.24,arm,0,-.2,0),S(.108,paw,0,-.38,0));return armOf(g,a,s,...pose);};
  mk(-1,[-.6,-.35],[-.25,-2.35]);return mk(1,[.45,.35],[-1.0,-.1]);}
/** 站著的腳（legL、legR 會前後擺）和坐著的腳各一組 */
function legs(g,stand,[x,y,z],sit){const A=grp(0,0,0),B=grp(0,0,0);A.name='stand';B.name='sit';for(const s of[-1,1]){const l=grp(s*x,y,z,...stand(s));l.name=s<0?'legL':'legR';A.add(l);B.add(sit(s));}g.add(A,B);}
/** 手：站著、坐著各轉多少 [前後, 左右] */
function armOf(g,a,s,stand,sit){a.name=s<0?'wave':'armR';a.userData={stand,sit};g.add(a);return a;}
function eyes(h,{x=.165,y=.02,z=.375,s=1,lash=true}={}){for(const k of[-1,1]){h.add(S(.068*s,INK,k*x,y,z,[.95,1.22,.5]),S(.023*s,'#ffffff',k*x+.02,y+.035,z+.033),S(.012*s,'#ffffff',k*x-.018,y-.03,z+.036));
  if(lash)for(const q of[0,1])h.add(tube([[k*(x+.057+q*.004),y+.05-q*.03,z+.01],[k*(x+.1+q*.004),y+.08-q*.035,z-.01]],.0075,INK,6));}}
const cheeks=(h,x=.275,y=-.105,z=.315,c='#ff9fa0')=>{for(const s of[-1,1])h.add(S(.062,c,s*x,y,z,[1.1,.72,.45]));};
const smile=(h,y,z,w=.036,c='#8a4b4f')=>{for(const s of[-1,1]){const m=mesh(new THREE.TorusGeometry(w,.0085,4,10,PI),c,s*w,y,z);m.rotation.z=PI;h.add(m);}};
const head=(g,skin,s=[1.06,.95,.95],y=1.52)=>{const h=grp(0,y,.12,S(.42,skin,0,0,0,s,24));h.name='nod';g.add(h);return h;};

const ZOO={
  rat() { const g=new THREE.Group(),F='#aab4cf',P='#ffb9c2';g.add(cloud());sit(g,{fur:F,belly:'#fff6ee',paw:P});
  g.add(taper([[0,.45,-.5],[.35,.3,-.75],[.8,.42,-.6],[.95,.75,-.42],[.8,.95,-.4]],.05,.018,P));
  const h=head(g,F);for(const s of[-1,1]){const e=grp(s*.36,.33,-.03,S(.2,F,0,0,0,[1,1.12,.3]),S(.145,P,0,-.01,.045,[1,1.12,.25]));e.rotation.z=-s*.35;e.rotation.y=s*.15;h.add(e);}
  h.add(S(.23,'#fff6ee',0,-.13,.29,[1.05,.72,.9]),S(.05,'#f27f93',0,-.07,.5,[1.1,.85,.8]));eyes(h,{y:.05,z:.37});cheeks(h,.3,-.09,.3);smile(h,-.16,.488);
  for(const s of[-1,1])h.add(mesh(new THREE.BoxGeometry(.036,.05,.02),'#ffffff',s*.019,-.205,.475));
  for(const s of[-1,1])for(const q of[0,1,2])h.add(tube([[s*.16,-.09-q*.035,.44],[s*.36,-.06-q*.06,.42],[s*.5,-.03-q*.085,.36]],.006,'#6d7288',8));
  for(const q of[-.06,0,.06]){const t=taper([[q,.38,.12],[q*1.6,.5,.16],[q*2.6,.55,.24]],.035,.01,F,10);h.add(t);}
  angel(g,h,'#f2b632',{hy:.78});return g;},
  ox() { const g=new THREE.Group(),F='#c98d57',C='#fff0dc',D='#7a4a2c';g.add(cloud());sit(g,{fur:F,belly:C,paw:D});
  g.add(taper([[0,.5,-.48],[.3,.42,-.72],[.62,.62,-.72],[.75,.85,-.62]],.04,.03,F),S(.1,D,.78,.95,-.6,[.85,1.35,.85]));
  const h=head(g,F);for(const s of[-1,1]){h.add(taper([[s*.27,.3,0],[s*.46,.4,.02],[s*.56,.58,.04],[s*.47,.74,.05]],.085,.02,HORN));
   const e=grp(s*.42,.14,-.02,S(.13,F,s*.13,0,0,[1.5,.75,.42]),S(.09,'#ffb3ac',s*.14,-.005,.04,[1.45,.62,.3]));e.rotation.z=-s*.12;h.add(e);}
  h.add(S(.27,C,0,-.17,.25,[1.18,.74,.86]));for(const s of[-1,1])h.add(S(.036,'#c77f72',s*.11,-.12,.475,[.8,1.15,.5]));smile(h,-.235,.46,.05);
  eyes(h,{y:.07,z:.37});cheeks(h,.34,-.06,.26);h.add(S(.13,C,0,.2,.33,[.8,1.15,.42]));for(const[x,y]of[[-.1,.4],[.1,.4],[0,.45],[-.03,.35]])h.add(S(.105,D,x,y,.14));
  angel(g,h,'#3f9f6b',{hy:.84});return g;},
  tiger() { const g=new THREE.Group(),F='#ffad4d',W='#fff8ec',K='#4a3430';g.add(cloud());sit(g,{fur:F,belly:W,paw:W});
  const T=[[0,.42,-.48],[.4,.35,-.72],[.78,.6,-.62],[.82,.98,-.5],[.66,1.12,-.46]];g.add(taper(T,.075,.06,F),S(.085,K,.65,1.13,-.46));{const c=new THREE.CatmullRomCurve3(T.map(p=>new THREE.Vector3(...p)));for(const u of[.35,.52,.69,.84]){const r=mesh(new THREE.TorusGeometry(.066,.016,5,14),K);r.position.copy(c.getPointAt(u));r.lookAt(r.position.clone().add(c.getTangentAt(u)));g.add(r);}}
  for(const s of[-1,1])for(const[y,w]of[[.95,.3],[.76,.36],[.57,.33]])g.add(taper([0,1,2,3].map(i=>{const a=1.0+i*.3;return[s*Math.sin(a)*.515*(y===.76?1:.955),y,-.05+Math.cos(a)*.475*(y===.76?1:.955)];}),.012,.03,K,14));
  const h=head(g,F);for(const s of[-1,1]){h.add(S(.14,F,s*.31,.33,0,[1,1,.5]),S(.09,'#ffc9b8',s*.31,.325,.05,[1,1,.35]),S(.115,W,s*.24,-.1,.27,[1.25,.95,.75]));}
  h.add(S(.12,W,-.075,-.13,.35,[1,.8,.8]),S(.12,W,.075,-.13,.35,[1,.8,.8]),S(.048,'#ef7d80',0,-.05,.445,[1.2,.8,.7]));eyes(h);cheeks(h,.31,-.1,.32);smile(h,-.14,.45);
  // 額頭的條紋、臉旁邊的條紋
  const on=(x,y)=>{const q=1-(x/.445)**2-(y/.4)**2;return Math.sqrt(Math.max(0,q))*.4+.006;};const bar=(pts,r=.015)=>h.add(tube(pts.map(([x,y])=>[x,y,on(x,y)]),r,K,14));
  bar([[-.085,.315],[0,.32],[.085,.315]]);bar([[-.065,.25],[0,.255],[.065,.25]]);bar([[-.085,.185],[0,.19],[.085,.185]]);bar([[0,.32],[0,.25],[0,.185]]);
  for(const s of[-1,1])for(const y of[.1,0,-.1])h.add(taper([0,1,2].map(i=>{const x=s*(.425-i*.035);const yy=y*.95;return[x*Math.sqrt(1-(yy/.42)**2)*1.03,yy,on(x*.98,yy)*.9+.01];}),.022,.008,K,10));
  angel(g,h,'#3f86c9');return g;},
  rabbit() { const g=new THREE.Group(),F='#fff6f3',P='#ffb8c6';g.add(cloud());sit(g,{fur:F,belly:'#ffffff',paw:F});g.add(S(.17,'#ffffff',0,.52,-.56));
  const h=head(g,F);const e1=grp(-.17,.36,-.03,S(.13,F,0,.3,0,[.82,2.5,.5]),S(.085,P,0,.3,.05,[.75,2.7,.3]));e1.rotation.z=.12;
  const e2=grp(.17,.36,-.03,S(.13,F,0,.17,0,[.85,1.45,.5]),S(.085,P,0,.17,.05,[.75,1.5,.3]),grp(.05,.33,.05,S(.125,F,.1,-.05,.05,[1.55,.85,.5]),S(.08,P,.11,-.055,.105,[1.55,.72,.25])));e2.children[2].rotation.z=-.75;e2.rotation.z=-.16;h.add(e1,e2);
  h.add(S(.1,'#ffffff',-.06,-.12,.36,[1,.8,.7]),S(.1,'#ffffff',.06,-.12,.36,[1,.8,.7]),S(.034,'#f2809a',0,-.075,.43,[1.25,.85,.6]));eyes(h);cheeks(h);smile(h,-.125,.427);for(const s of[-1,1])h.add(mesh(new THREE.BoxGeometry(.032,.045,.016),'#ffffff',s*.017,-.175,.418));
  h.add(S(.09,'#ffffff',-.06,.36,.2),S(.09,'#ffffff',.06,.36,.2),S(.09,'#ffffff',0,.33,.26));
  angel(g,h,'#f48fb1',{hy:1.12});return g;},
  dragon() { const g=new THREE.Group(),F='#63c39c',B='#fff0c2',O='#ff9f5a';g.add(cloud());const L=sit(g,{fur:F,belly:B,paw:F,foot:F});
  for(const y of[.52,.66,.8])g.add(tube([-1,-.5,0,.5,1].map(u=>[u*.23,y-.02*(1-u*u),.13+Math.sqrt(Math.max(0,1-(u*.23/.352)**2-((y-.7)/.4)**2))*.312+.004]),.009,'#e5c777',16));
  const T=[[0,.55,-.25],[-.12,.45,-.55],[-.45,.33,-.78],[-.85,.5,-.62],[-.95,.9,-.48],[-.78,1.12,-.42]];g.add(taper(T,.14,.05,F));for(const[a,r]of[[-.5,.1],[.1,.13],[.7,.1]]){const f=S(r,O,-.74+Math.sin(a)*-.12,1.22+Math.cos(a)*.05,-.42,[.6,1.5,.5]);f.rotation.z=a;g.add(f);}
  for(const[y,z]of[[1.02,-.42],[.82,-.52],[.62,-.55]])g.add(S(.075,O,0,y,z,[.5,1.2,1]));
  const h=head(g,F);h.add(S(.25,F,0,-.13,.27,[1.15,.72,.9]),S(.2,B,0,-.21,.29,[1.1,.55,.88]));for(const s of[-1,1]){h.add(S(.055,F,s*.09,-.02,.45),S(.018,'#2f7f61',s*.09,-.02,.5));
   h.add(taper([[s*.17,.34,0],[s*.24,.55,-.02],[s*.33,.74,-.05]],.05,.022,HORN,16),taper([[s*.23,.53,-.02],[s*.36,.58,.03],[s*.43,.66,.05]],.034,.016,HORN,12));
   const e=grp(s*.42,.1,-.05,S(.11,F,s*.1,.02,0,[1.6,.7,.4]),S(.075,'#ffcf9c',s*.11,.02,.035,[1.5,.55,.3]));e.rotation.z=s*.3;h.add(e);
   h.add(taper([[s*.19,-.08,.42],[s*.4,-.02,.5],[s*.58,-.16,.42],[s*.72,-.05,.34]],.02,.007,'#ffd98a',24));for(const[y,x,z,r]of[[.0,.43,-.17,.12],[-.18,.4,-.17,.13],[-.33,.28,-.14,.12],[.2,.36,-.2,.12]])h.add(S(r,O,s*x,y,z));}
  for(const[x,y,z,r]of[[0,.4,.02,.11],[-.09,.37,.12,.09],[.09,.37,.12,.09],[0,.36,.2,.08],[0,.3,-.3,.15],[0,.1,-.38,.15],[0,-.1,-.38,.14]])h.add(S(r,O,x,y,z));eyes(h,{y:.1,z:.365});cheeks(h,.33,-.05,.3);smile(h,-.17,.485,.05,'#2f7f61');
  L.add(S(.13,M('#fff2fb',{roughness:.08,emissive:'#ffd3ee',emissiveIntensity:.35}),0,-.52,.05));
  angel(g,h,'#e8515f',{hy:.9});return g;},
  snake() { const g=new THREE.Group(),F='#b79be8',B='#fff1cf',D='#8f70cb';g.add(cloud());
  const ring=(R,y,r)=>{const o=mesh(new THREE.TorusGeometry(R,r,10,28),F,0,y,-.02);o.rotation.x=PI/2;g.add(o);for(let i=0;i<12;i++){const a=i/12*PI*2+y*3;g.add(S(.05,i%2?'#ffd98a':D,Math.cos(a)*(R+r*.72),y+r*.62,-.02+Math.sin(a)*(R+r*.72),[1,.5,1],8));}};
  ring(.5,.36,.2);ring(.36,.63,.18);g.add(S(.36,F,0,.62,-.02,[1,.6,1]));
  g.add(taper([[0,.66,-.12],[0,.9,-.06],[0,1.12,.03],[0,1.36,.08]],.24,.2,F),S(.17,B,0,1.0,.14,[.95,1.9,.62]));
  const t=new THREE.Group();t.name='wave';t.position.set(-.58,.42,.2);t.add(taper([[0,0,0],[-.26,.08,.12],[-.4,.34,.14],[-.34,.62,.12]],.13,.035,F),S(.06,'#ffd98a',-.34,.67,.12));g.add(t);
  const h=head(g,F,[1.12,.86,.98],1.58);h.add(S(.3,B,0,-.17,.12,[1.15,.62,1]));for(const s of[-1,1])h.add(S(.014,D,s*.05,-.03,.415));eyes(h,{x:.19,y:.06,z:.355});cheeks(h,.31,-.07,.29);smile(h,-.1,.402,.05,'#6b4c9c');
  h.add(tube([[0,-.15,.4],[0,-.19,.5],[0,-.18,.56]],.014,'#f0647c',10),tube([[0,-.18,.56],[-.035,-.2,.62]],.011,'#f0647c',6),tube([[0,-.18,.56],[.035,-.2,.62]],.011,'#f0647c',6));
  for(const[x,y,z]of[[0,.33,.16],[-.13,.31,.02],[.13,.31,.02],[0,.35,-.08]])h.add(S(.055,D,x,y,z,[1,.45,1]));
  angel(g,h,'#46b3a5',{hy:.64,ry:1.24,rr:.235,wy:1.08,wz:-.22});return g;},
  horse() { const g=new THREE.Group(),F='#b9744a',C='#fff1e0',D='#5b3526',Hm='#fff0c9';g.add(cloud());sit(g,{fur:F,belly:'#d79a6e',paw:D});
  for(const[x,k]of[[-.08,0],[0,.06],[.09,.02]])g.add(taper([[x*.5,.62,-.48],[x+.12,.6,-.78],[x+.3,.36+k,-.92],[x+.42,.16+k,-.86]],.085,.02,Hm));
  const h=head(g,F,[.95,1,.95]);h.add(S(.25,F,0,-.16,.25,[1.02,.9,1]),S(.22,C,0,-.21,.33,[1.08,.78,.86]),S(.09,C,0,.12,.36,[.62,2.1,.4]));for(const s of[-1,1]){h.add(S(.026,'#b98370',s*.085,-.15,.515,[.8,1.2,.5]));
   const e=grp(s*.23,.37,-.02,cone(.1,.3,F,0,.1,0),cone(.062,.2,'#ffc2ae',0,.075,.045));e.rotation.z=-s*.2;h.add(e);}
  eyes(h,{x:.2,y:.06,z:.345});cheeks(h,.31,-.06,.27);smile(h,-.245,.51,.04);
  for(const[x,y,z,r]of[[0,.44,.05,.12],[.04,.38,.2,.1],[-.06,.36,.24,.09],[.1,.3,.29,.075],[0,.42,-.12,.14],[.03,.3,-.28,.15],[-.03,.12,-.38,.15],[.03,-.08,-.4,.14],[0,-.26,-.36,.13]])h.add(S(r,Hm,x,y,z,[1,1.15,1]));
  angel(g,h,'#3f86c9',{hy:.82});return g;},
  monkey() { const g=new THREE.Group(),F='#a8714a',P='#ffdcbf';g.add(cloud());const L=sit(g,{fur:F,belly:P,paw:P});
  g.add(taper([[0,.45,-.48],[-.42,.35,-.75],[-.9,.6,-.6],[-.95,1.0,-.5],[-.72,1.12,-.48],[-.62,.94,-.48],[-.76,.86,-.48]],.06,.04,F,60));
  const h=head(g,F);for(const s of[-1,1]){h.add(S(.16,F,s*.45,.02,-.02,[.9,1,.5]),S(.11,P,s*.455,.015,.035,[.85,1,.35]),S(.2,P,s*.13,.07,.225,[1,1.08,.92]));}
  h.add(S(.27,P,0,-.13,.2,[1.18,.8,.88]));eyes(h,{x:.14,y:.06,z:.4});cheeks(h,.24,-.09,.385);for(const s of[-1,1])h.add(S(.012,'#a8653f',s*.025,-.05,.43));smile(h,-.13,.432,.045);
  for(const[x,r]of[[-.07,-.5],[0,0],[.07,.5]]){const t=taper([[x,.36,.05],[x*1.5,.5,.06],[x*2.8,.58,.12]],.055,.012,F,12);h.add(t);}
  const pe=grp(0,-.5,.05,S(.14,'#ffb0a0',-.03,0,0,[1,1.05,1]),S(.14,'#ff9d96',.035,0,0,[1,1.05,1]),S(.07,'#6fbf73',.08,.14,0,[1.4,.4,.7]));pe.rotation.x=1.2;L.add(pe);
  angel(g,h,'#7a62c9');return g;},
  rooster() { const g=new THREE.Group(),F='#fffaf0',R='#e8515f',Y='#ffb52e';g.add(cloud());
  g.add(S(.5,F,0,.72,-.05,[1,1.02,.95]),S(.36,'#ffe9bd',0,.68,.18,[.9,1,.78]));
  const toes=(up)=>[-.5,0,.5].map(a=>{const t=up?cap(.04,.13,Y,Math.sin(a)*.09,-.27,.02+Math.cos(a)*.06):cap(.04,.13,Y,Math.sin(a)*.09,.09+Math.cos(a)*.03,.15);if(up){t.rotation.order='YXZ';t.rotation.set(PI/2,a,0);}else t.rotation.z=-a;return t;});
  legs(g,()=>[cyl(.05,.05,.32,Y,0,-.1,-.02),...toes(true)],[.2,.31,0],s=>{const c=cyl(.05,.05,.2,Y,0,0,.02);c.rotation.x=PI/2;return grp(s*.24,.4,.42,c,...toes(false));});
  const wingArm=(s,...pose)=>{const a=grp(s*.43,.95,.1);for(const[y,r,c]of[[-.13,.15,F],[-.27,.13,'#ffe2a8'],[-.39,.1,'#ffc46b']])a.add(S(r,c,0,y,0,[.85,1.2,.5]));return armOf(g,a,s,...pose);};wingArm(-1,[-.2,-.4],[-.25,-2.35]);wingArm(1,[-.2,.4],[-.35,.35]);
  for(const[a,c,l]of[[-.75,'#3f86c9',.62],[-.4,'#46b3a5',.76],[0,'#e8515f',.84],[.4,'#f2b632',.76],[.75,'#7a62c9',.62]]){const x=Math.sin(a);g.add(taper([[x*.1,.62,-.45],[x*.35,.62+l*.62,-.72],[x*.72,.62+l,-.82],[x*1.0,.6+l*.82,-.9]],.095,.035,c,22));}
  const h=head(g,F,[1,1,.95]);for(const[y,z,r]of[[.45,.14,.105],[.5,-.0,.13],[.44,-.15,.11]])h.add(S(r,R,0,y,z,[.5,1.2,.95]));
  const bk=cone(.1,.22,Y,0,-.06,.47);bk.rotation.x=PI/2;bk.scale.set(1.15,1,.8);h.add(bk);const b2=cone(.07,.13,'#f39a1f',0,-.13,.42);b2.rotation.x=PI/2;h.add(b2);for(const s of[-1,1])h.add(S(.07,R,s*.05,-.25,.35,[.75,1.35,.6]));
  eyes(h,{x:.18,y:.05,z:.36});cheeks(h,.28,-.08,.29);angel(g,h,'#46b3a5',{hy:.86});return g;},
  dog() { const g=new THREE.Group(),F='#e3b077',W='#fff7ea',D='#8f5b38';g.add(cloud());sit(g,{fur:F,belly:W,paw:W});
  g.add(taper([[0,.55,-.45],[.12,.62,-.72],[.3,.88,-.76],[.42,1.02,-.6],[.36,.94,-.48]],.095,.05,F));
  const h=head(g,F);const up=grp(-.28,.33,-.02,cone(.14,.3,D,0,.1,0),cone(.085,.19,'#ffc2ae',0,.075,.06));up.rotation.z=.25;const fl=grp(.3,.3,.02,S(.14,D,.1,-.1,.03,[.95,1.6,.5]));fl.rotation.z=.5;h.add(up,fl);
  h.add(S(.17,D,.165,.05,.275,[1,1.12,.72]),S(.19,W,0,-.14,.3,[1.15,.78,.9]),S(.075,W,0,.17,.36,[.7,1.7,.4]),S(.055,INK,0,-.075,.475,[1.2,.85,.7]));eyes(h,{x:.165,y:.04,z:.385});cheeks(h,.31,-.09,.3);smile(h,-.15,.468,.042);
  h.add(S(.05,'#ff8c98',0,-.21,.45,[.85,1.15,.45]));for(const s of[-1,1])h.add(S(.03,W,s*.15,.17,.36,[1.3,.7,.5]));
  angel(g,h,'#e8515f');return g;},
  pig() { const g=new THREE.Group(),F='#ffc0cb',P='#ff9db0';g.add(cloud());sit(g,{fur:F,belly:'#ffdbe1',paw:P});
  const c=[];for(let i=0;i<=30;i++){const u=i/30,a=u*PI*4;c.push([Math.cos(a)*.09,.62+Math.sin(a)*.09,-.5-u*.26]);}g.add(tube(c,.028,P,60));
  const h=head(g,F,[1.1,.97,.95]);for(const s of[-1,1]){const e=grp(s*.27,.33,.05,cone(.14,.26,F,0,.08,0),cone(.09,.17,P,0,.06,.05));e.rotation.set(.45,0,-s*.42);h.add(e);}
  const n=cyl(.135,.15,.12,P,0,-.07,.42);n.rotation.x=PI/2;n.scale.x=1.2;h.add(n);for(const s of[-1,1])h.add(S(.028,'#c9576f',s*.055,-.07,.48,[.8,1.3,.4]));eyes(h,{x:.2,y:.07,z:.355});cheeks(h,.31,-.09,.3,'#ff8fa3');smile(h,-.235,.355,.045,'#b04e63');
  for(const[x,y,z]of[[-.05,.4,.13],[.05,.4,.13],[0,.42,.05]])h.add(S(.07,'#ffa9b9',x,y,z));
  angel(g,h,'#6fb7e9');return g;},
  sheep() { return makeLamb({ walker: true }); },
};
export const ZODIAC = Object.keys(ZOO);

/**
 * 做一隻守護神：{ group, legs（[左, 右] 站著的腳；小蛇沒有）, wave, armR, nod, wings, setPose('stand' | 'sit') }
 * 站著：腳踩在 y=0；坐著：下面有一朵雲。
 */
export function makeGuardian(id) {
  const make = ZOO[id];
  if (!make) return null;
  const group = make();
  const part = {};
  const wings = [];
  group.traverse((o) => {
    o.castShadow = false; // 影子用一片圓圓的就好（world/guardians.js），比較快
    o.receiveShadow = false;
    if (o.name === 'wing') wings.push(o);
    else if (o.name) part[o.name] = o;
  });
  mergeStatic(group);
  const arms = [part.wave, part.armR].filter((a) => a?.userData.stand);
  const setPose = (pose) => {
    for (const k of ['stand', 'sit']) if (part[k]) part[k].visible = k === pose;
    if (part.cloud) part.cloud.visible = pose === 'sit';
    for (const a of arms) a.rotation.set(a.userData[pose][0], 0, a.userData[pose][1]);
  };
  setPose('stand');
  return { group, legs: [part.legL, part.legR].filter(Boolean), wave: part.wave || null, armR: part.armR || null, nod: part.nod || null, wings, setPose };
}
