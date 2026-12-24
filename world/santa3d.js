// world/santa3d.js
// 會發禮物的聖誕老人的 3D 模型（2026-12-24，全部自己拼的，沒有用外面的素材）：聖誕老人（圓框眼鏡、大鬍子）、雪橇、兩隻麋鹿、禮物盒、降落傘。
// 都面向 +z。會動的零件有名字（'leg' 麋鹿的腳、'wave' 揮手的手、'nod' 頭），不會被 world/merge.js 合併；怎麼動在 world/santa.js。
import * as THREE from 'three';
import { sealMat } from '../avatar/seal.js';
import { mergeStatic, sharedModel } from './merge.js';
const PI=Math.PI, mats=new Map();
const M=(c,o={})=>{const k=c+JSON.stringify(o);if(!mats.has(k))mats.set(k,new THREE.MeshStandardMaterial({color:c,roughness:.7,...o}));return mats.get(k);};
const mesh=(g,m,x=0,y=0,z=0)=>{const mt=typeof m==='string'?M(m):m;const o=new THREE.Mesh(g,sealMat(g,mt));o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o;};
const S=(r,m,x,y,z,s)=>{const o=mesh(new THREE.SphereGeometry(r,24,18),m,x,y,z);if(s)o.scale.set(...s);return o;};
const B=(w,h,d,m,x,y,z)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z);
const C=(a,b,h,m,x,y,z)=>mesh(new THREE.CylinderGeometry(a,b,h,24),m,x,y,z);
const V=(p)=>new THREE.Vector3(...p);
const tube=(pts,r,m,seg=48)=>mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)),seg,r,10),m);
const cap=(r,l,m,x,y,z)=>mesh(new THREE.CapsuleGeometry(r,l,8,16),m,x,y,z);
const GOLD={roughness:.28,metalness:.45};
const RED='#d8343f',DRED='#a81f2e',FUR='#fffaf2',GREEN='#2f8a5b';
function makeSanta(){
  const g=new THREE.Group(); const gold=M('#f6c94c',GOLD);
  g.add(S(.46,RED,0,.42,0,[1,1.02,.92]));                       // 圓肚子
  g.add(S(.36,RED,0,.82,-.02,[1.06,.72,.86]));                  // 肩膀
  const belt=mesh(new THREE.TorusGeometry(.445,.055,10,36),M('#33291f',{roughness:.45}),0,.38,0);belt.rotation.x=PI/2;belt.scale.set(1.02,.95,1);g.add(belt);
  g.add(B(.2,.17,.05,gold,0,.38,.44),B(.11,.085,.06,'#33291f',0,.38,.447));
  const col=mesh(new THREE.TorusGeometry(.25,.075,10,28),FUR,0,1.0,0);col.rotation.x=PI/2;g.add(col);
  // 頭
  const h=new THREE.Group();h.name='nod';h.position.set(0,1.3,.02);g.add(h);const skin='#ffd9bf';
  h.add(S(.31,skin,0,0,0,[1.04,1,.98]));
  h.add(S(.062,'#f7a48e',0,-.02,.315,[1.15,.95,.9]));            // 鼻子
  for(const s of[-1,1]){h.add(S(.055,'#ffab9c',s*.2,-.055,.225,[1.1,.8,.5]),S(.055,skin,s*.315,-.01,0));
    h.add(S(.034,M('#3a2c28',{roughness:.25}),s*.112,.055,.279,[1,1.25,.6]),S(.011,'#fff',s*.112+.012,.074,.302));
    const r=mesh(new THREE.TorusGeometry(.088,.0125,10,32),gold,s*.115,.05,.325);r.rotation.y=s*.12;h.add(r);                 // 圓框眼鏡
    const lens=mesh(new THREE.CircleGeometry(.086,28),new THREE.MeshStandardMaterial({color:'#e9f7ff',transparent:true,opacity:.2,roughness:.1}),s*.115,.05,.324);lens.castShadow=false;lens.rotation.y=s*.12;h.add(lens);
    h.add(tube([[s*.202,.055,.315],[s*.29,.05,.18],[s*.325,.03,.02]],.01,gold));
    const br=cap(.024,.07,FUR,s*.12,.172,.275);br.rotation.set(-.25,0,PI/2+s*.2);h.add(br);
    const mu=S(.092,FUR,s*.088,-.105,.292,[1.35,.62,.62]);mu.rotation.z=-s*.3;h.add(mu);}                                  // 翹鬍子
  h.add(mesh(new THREE.TorusGeometry(.024,.004,8,16,PI),gold,0,.056,.338));
  h.add(S(.052,'#c94f55',0,-.165,.268,[1.1,.6,.5]));             // 笑嘴
  // 大鬍子：一團一團
  const bd=[[0,-.33,.2,.17],[-.13,-.27,.2,.13],[.13,-.27,.2,.13],[-.225,-.16,.13,.11],[.225,-.16,.13,.11],[-.08,-.42,.19,.11],[.08,-.42,.19,.11],[0,-.5,.17,.085],[-.275,-.05,.05,.075],[.275,-.05,.05,.075]];
  for(const[x,y,z,r]of bd)h.add(S(r,FUR,x,y,z,[1,1,.8]));
  // 帽子
  const band=mesh(new THREE.TorusGeometry(.275,.07,12,36),FUR,0,.185,-.01);band.rotation.x=PI/2-.1;h.add(band);
  const pts=[[0,.2,-.01,.27],[.0,.33,-.03,.225],[.03,.45,-.06,.165],[.1,.54,-.09,.12],[.2,.57,-.11,.085],[.29,.52,-.12,.06]];
  for(let i=0;i<pts.length-1;i++)for(let k=0;k<8;k++){const t=k/8,a=pts[i],b=pts[i+1];h.add(S(a[3]+(b[3]-a[3])*t,RED,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t));}
  h.add(S(.085,FUR,.33,.46,-.12));
  // 手
  const arm=(s)=>{const a=new THREE.Group();a.position.set(s*.35,.88,0);const up=cap(.115,.2,RED,0,-.13,0);a.add(up);const el=new THREE.Group();el.position.y=-.3;a.add(el);el.add(cap(.1,.16,RED,0,-.1,0));const cu=mesh(new THREE.TorusGeometry(.095,.045,10,24),FUR,0,-.23,0);cu.rotation.x=PI/2;el.add(cu,S(.1,GREEN,0,-.33,0,[.95,1.15,.8]),S(.042,GREEN,-s*.095,-.3,.02));g.add(a);return{a,el};};
  const L=arm(1),R=arm(-1);R.a.name='wave'; L.a.rotation.set(-.95,0,.12);L.el.rotation.x=-.5; R.a.rotation.set(-.2,0,-2.35);R.el.rotation.z=-.35;
  g.userData={head:h,L,R};return g;}
function makeReindeer(i=0){const g=new THREE.Group(),br=['#b07a4c','#9a673e'][i%2],cr='#f3dfc4',dk='#5a3b28';
  g.add(S(.36,br,0,1.02,0,[.86,.88,1.55]),S(.3,cr,0,.9,.06,[.8,.75,1.4]));
  const n=cap(.17,.36,br,0,1.4,.52);n.rotation.x=.5;g.add(n);g.add(S(.2,cr,0,1.2,.6,[.8,1.1,.7]));
  const h=new THREE.Group();h.position.set(0,1.78,.72);g.add(h);h.add(S(.23,br,0,0,0,[.95,.95,1.05]),S(.155,cr,0,-.07,.2,[1,.8,1.1]),S(.055,M('#4b3029',{roughness:.3}),0,-.02,.36,[1.2,.85,.8]));
  const smile=mesh(new THREE.TorusGeometry(.055,.009,6,16,PI),dk,0,-.1,.345);smile.rotation.z=PI;h.add(smile);
  for(const s of[-1,1]){h.add(S(.042,M('#2e211d',{roughness:.2}),s*.135,.055,.165,[.8,1.25,.7]),S(.014,'#fff',s*.143,.08,.195),S(.04,'#f2a18e',s*.165,-.04,.155,[.6,.6,.6]));
    const e=S(.085,br,s*.27,.09,-.04,[1.5,.6,.45]);e.rotation.z=s*.35;h.add(e);const e2=S(.05,'#f0bfa8',s*.28,.09,-.01,[1.5,.55,.35]);e2.rotation.z=s*.35;h.add(e2);
    const an='#e0bf90';h.add(tube([[s*.09,.18,-.04],[s*.2,.38,-.08],[s*.36,.52,-.08],[s*.38,.74,-.04]],.032,an),tube([[s*.2,.38,-.08],[s*.17,.52,-.0],[s*.2,.63,.03]],.026,an),tube([[s*.34,.5,-.08],[s*.47,.56,-.06],[s*.53,.67,-.03]],.024,an));
    for(const p of[[.38,.74,-.04,.032],[.2,.63,.03,.026],[.53,.67,-.03,.024]])h.add(S(p[3],an,s*p[0],p[1],p[2]));
    // 跑步的腳
    for(const[z,a,k]of[[.36,-.95-.25*s,1.0],[-.38,.75+.2*s,.55]]){const l=new THREE.Group();l.name='leg';l.position.set(s*.17,.9,z);l.rotation.x=a;l.userData={base:a,phase:(z>0?0:1.9)+(s>0?.5:0)};l.add(cap(.085,.26,br,0,-.17,0));const f=new THREE.Group();f.position.y=-.36;f.rotation.x=k*(z>0?1:.9);f.add(cap(.058,.24,cr,0,-.15,0),C(.066,.08,.1,dk,0,-.34,0));l.add(f);g.add(l);}}
  g.add(S(.11,cr,0,1.18,-.56,[.8,1.1,.8]));
  // 紅色胸帶、金鈴鐺、鞍墊
  const c=mesh(new THREE.TorusGeometry(.225,.04,10,28),RED,0,1.32,.46);c.rotation.x=PI/2+.55;g.add(c);
  for(let k=-2;k<=2;k++)g.add(S(.048,M('#f6c94c',GOLD),Math.sin(k*.42)*.235,1.24-.03*(2-Math.abs(k)),.46+Math.cos(k*.42)*.225));
  const b=mesh(new THREE.TorusGeometry(.325,.035,10,32),RED,0,1.02,.0);b.scale.set(.98,1,1);g.add(b);
  const sd=mesh(new THREE.SphereGeometry(.375,24,12,0,PI*2,0,PI*.36),GREEN,0,1.02,0);sd.scale.set(.88,.9,1);g.add(sd);
  return g;}
function makeGift(c1='#e8515f',c2='#fff3c4',s=1){const g=new THREE.Group();g.add(B(.8,.62,.8,c1,0,.31,0),B(.88,.18,.88,c1,0,.66,0),B(.17,.78,.895,c2,0,.375,0),B(.895,.78,.17,c2,0,.375,0));
  for(const q of[-1,1]){const t=mesh(new THREE.TorusGeometry(.15,.05,10,24),c2,q*.16,.88,0);t.rotation.z=q*.5;t.scale.set(1.25,.8,1.2);g.add(t);}g.add(S(.085,c2,0,.8,0));g.scale.setScalar(s);return g;}
function makeChute(a){const g=new THREE.Group();const n=8;for(let i=0;i<n;i++){const m=mesh(new THREE.SphereGeometry(1.05,8,12,i/n*PI*2,PI*2/n,0,PI*.46),M(i%2?'#ffffff':a,{side:2}),0,1.55,0);m.scale.y=.72;g.add(m);}
  for(let i=0;i<4;i++){const t=i/4*PI*2+PI/4;g.add(tube([[Math.cos(t)*1.0,1.65,Math.sin(t)*1.0],[Math.cos(t)*.3,.75,Math.sin(t)*.3]],.014,'#fff',2));}return g;}
/** 一個禮物：{ group, chute（落地就收起來） }；同一種顏色共用形狀 */
export function giftModel(c1,c2){const group=new THREE.Group();const box=sharedModel('santa-gift|'+c1+c2,()=>makeGift(c1,c2));const chute=sharedModel('santa-chute|'+c1,()=>makeChute(c1));group.add(box,chute);return{group,box,chute};}
function makeSleigh(){const g=new THREE.Group(),gold=M('#f6c94c',GOLD),red=M(RED,{roughness:.38}),W=.74;
  const sh=new THREE.Shape();sh.moveTo(-1.15,.42);sh.lineTo(.95,.42);sh.bezierCurveTo(1.4,.45,1.5,.85,1.32,1.12);sh.bezierCurveTo(1.15,1.25,1.0,1.1,.85,.98);sh.bezierCurveTo(.4,.75,-.2,.82,-.6,1.12);sh.bezierCurveTo(-.95,1.42,-1.3,1.62,-1.48,1.52);sh.bezierCurveTo(-1.55,1.1,-1.4,.6,-1.15,.42);
  const pts=sh.getPoints(24);const geo=new THREE.ExtrudeGeometry(sh,{depth:.07,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:3,curveSegments:20});
  for(const s of[-1,1]){const p=mesh(geo,red);p.rotation.y=-PI/2;p.position.x=s*W+.035;g.add(p);
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.filter((_,i)=>i%2===0).map(q=>new THREE.Vector3(s*(W+.05),q.y,q.x)),true),140,.032,8),gold));
    const st=mesh(new THREE.OctahedronGeometry(.13),gold,s*(W+.07),.78,-.72);st.scale.x=.3;g.add(st);for(const z of[-.2,.3]){const d=S(.05,gold,s*(W+.07),.66,z);g.add(d);}
    // 滑軌
    g.add(tube([[s*W,.1,-1.5],[s*W,.08,-.6],[s*W,.08,.8],[s*W,.14,1.45],[s*W,.42,1.85],[s*W,.72,1.78],[s*W,.74,1.55]],.045,gold,80));
    for(const z of[-.85,.0,.8])g.add(tube([[s*W,.1,z],[s*W*.95,.26,z],[s*W*.85,.44,z]],.03,gold,8));
    // 燈籠
    const l=new THREE.Group();l.position.set(s*(W+.0),1.42,1.22);l.add(C(.085,.085,.19,M('#ffe99d',{emissive:'#ffb838',emissiveIntensity:1.1,roughness:.2}),0,0,0),C(.11,.11,.03,gold,0,-.11,0),mesh(new THREE.ConeGeometry(.125,.1,16),gold,0,.145,0),tube([[0,-.3,-.03],[0,-.11,0]],.025,gold,4));g.add(l);}
  g.add(B(W*2,.08,2.2,DRED,0,.45,-.1));
  const fr=[];for(let i=0;i<=16;i++){const t=i/16;fr.push(new THREE.CubicBezierCurve(new THREE.Vector2(.95,.42),new THREE.Vector2(1.4,.45),new THREE.Vector2(1.5,.85),new THREE.Vector2(1.32,1.12)).getPoint(t));}
  for(let i=0;i<16;i++){const a=fr[i],b=fr[i+1],p=B(W*2,.07,a.distanceTo(b)+.03,red,0,(a.y+b.y)/2,(a.x+b.x)/2);p.rotation.x=-Math.atan2(b.y-a.y,b.x-a.x);g.add(p);}
  const fs=mesh(new THREE.OctahedronGeometry(.2),gold,0,.8,1.5);fs.scale.z=.35;g.add(fs);g.add(tube([[-W,1.12,1.32],[0,1.14,1.33],[W,1.12,1.32]],.04,gold));
  const back=B(W*2,1.15,.08,red,0,1.0,-1.34);back.rotation.x=-.2;g.add(back);g.add(tube([[-W,1.55,-1.47],[0,1.62,-1.49],[W,1.55,-1.47]],.05,gold));
  g.add(B(W*2-.06,.34,.62,DRED,0,.62,-.25));g.add(B(W*2-.08,.13,.6,'#f5d7b0',0,.83,-.25));
  // 禮物袋
  const sk='#c99a63';g.add(S(.55,sk,0,1.25,-.92,[1.12,1,.72]),C(.2,.36,.3,sk,.05,1.78,-.92));const rp=mesh(new THREE.TorusGeometry(.22,.035,8,24),gold,.05,1.82,-.92);rp.rotation.x=PI/2;g.add(rp);
  const place=(a,b,s,x,y,z,r)=>{const q=makeGift(a,b,s);q.position.set(x,y,z);q.rotation.set(.1,r,.12);g.add(q);};place('#4aa3df','#fff',.42,-.42,1.62,-.88,.4);place('#8e66cc','#ffe268',.4,.47,1.6,-.9,-.3);place('#3fae74','#ffd9e2',.36,.02,1.92,-.92,.2);
  return g;}
/**
 * 雪橇＋聖誕老人＋兩隻麋鹿。setPose('fly') 麋鹿在前面一起跑；setPose('hello') 麋鹿站到兩邊，從正面看得到聖誕老人。
 * 回傳 { group, legs, wave, nod, setPose }
 */
export function makeTeam(){
  const group=new THREE.Group();group.name='santa';const still=new THREE.Group();group.add(still);const sa=makeSanta();sa.position.set(0,.84,-.18);sa.scale.setScalar(1.12);still.add(makeSleigh(),sa);
  const deer=[-1,1].map((s)=>{const d=makeReindeer(s>0?1:0);d.name='deer';still.add(d);return d;});
  const poses={fly:[.62,2.9],hello:[1.28,1.55]};const reins={};
  for(const[k,[spread,gap]]of Object.entries(poses)){const q=new THREE.Group();q.name='rein';for(const s of[-1,1])q.add(tube([[s*.28,1.55,.38],[s*.4,1.5,1.4],[s*(spread-.1),1.35,gap+.6]],.02,'#6b3a2a'),tube([[s*.55,.62,1.35],[s*(spread+.32),.85,gap+.3]],.03,M('#f6c94c',GOLD)));still.add(q);reins[k]=q;}
  still.traverse((o)=>{o.castShadow=false;o.receiveShadow=false;});
  const legs=[];let wave=null;let nod=null;still.traverse((o)=>{if(o.name==='leg')legs.push(o);if(o.name==='wave')wave=o;if(o.name==='nod')nod=o;});
  mergeStatic(still);
  const setPose=(k)=>{const[spread,gap]=poses[k];deer.forEach((d,i)=>d.position.set((i?1:-1)*spread,0,gap+.35));for(const n of Object.keys(reins))reins[n].visible=n===k;};
  setPose('fly');
  return{group,legs,wave,nod,setPose};}
