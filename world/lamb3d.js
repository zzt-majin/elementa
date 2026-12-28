// world/lamb3d.js
// 羊年小天使的 3D 模型（2026-12-27 家長看過示意圖選甲：奶油白、紅色蝴蝶結）。原創設計，全部自己拼的，沒有用外面的素材，也不是卡通角色。
// 面向 +z，坐在雲上。會動的零件有名字（'wave' 揮手的手、'nod' 頭、'wing' 翅膀），不會被 world/merge.js 合併；怎麼動在 world/santa.js。
import * as THREE from 'three';
import { sealMat } from '../avatar/seal.js';
import { mergeStatic } from './merge.js';
const PI=Math.PI, mats=new Map();
const M=(c,o={})=>{const k=c+JSON.stringify(o);if(!mats.has(k))mats.set(k,new THREE.MeshStandardMaterial({color:c,roughness:.85,...o}));return mats.get(k);};
const mesh=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,sealMat(g,typeof m==='string'?M(m):m));o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o;};
let rough=1; // 圓球切多粗：遊樂園散步用的切粗一點
const S=(r,m,x,y,z,s,seg0=20)=>{const seg=Math.max(6,Math.round(seg0*rough));const o=mesh(new THREE.SphereGeometry(r,seg,Math.round(seg*.7)),m,x,y,z);if(s)o.scale.set(...s);return o;};
const cap=(r,l,m,x,y,z)=>mesh(new THREE.CapsuleGeometry(r,l,6,14),m,x,y,z);
const tube=(pts,r,m,seg=40)=>mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),seg,r,seg>30?8:5),m);
const HORN=M('#ffd966',{roughness:.35,metalness:.1});const GOLD=M('#f7cb4d',{roughness:.28,metalness:.2});
/** 橢圓球上長滿捲捲毛：ok(方向) 決定那裡要不要長 */
function wool(c,[cx,cy,cz],[rx,ry,rz],n,r,ok=()=>true,curlEvery=2){const g=new THREE.Group();let k=0;
  for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,q=Math.sqrt(1-y*y),a=i*2.39996,d=new THREE.Vector3(Math.cos(a)*q,y,Math.sin(a)*q);if(!ok(d))continue;
    const p=new THREE.Vector3(cx+d.x*rx,cy+d.y*ry,cz+d.z*rz),rr=r*(.9+.2*((i*7)%5)/4);g.add(S(rr,c.wool,p.x,p.y,p.z,null,10));
    if(k++%curlEvery===0){const pts=[];for(let t=0;t<=16;t++){const u=t/16,w=u*PI*3.1+i;pts.push([Math.cos(w)*rr*.62*u,Math.sin(w)*rr*.62*u,rr*1.0-rr*.3*u*u]);}
      const sp=tube(pts,rr*.085,c.curl,16);const h=new THREE.Group();h.add(sp);h.position.copy(p);h.lookAt(p.clone().add(d));g.add(h);}}
  return g;}
function wing(s,c='#ffffff'){const g=new THREE.Group();
  for(const[n,len,y,k]of[[5,.62,0,.0],[4,.42,.07,.05],[3,.26,.12,.09]])for(let i=0;i<n;i++){const a=.75-i*.36;const f=S(.1,k?(k>.06?'#ffe9b0':'#fff7e6'):c,Math.cos(a)*len*.55,y+Math.sin(a)*len*.55,k,[len*4.4,.85,.42]);f.rotation.z=a;g.add(f);}
  g.scale.x=s;return g;}
function makeCloud(w=1){const g=new THREE.Group();for(const[x,y,z,r]of[[0,.0,0,.62],[-.62,-.03,.05,.46],[.62,-.03,.05,.46],[-.32,.02,.38,.42],[.34,.0,.4,.42],[-1.02,-.1,0,.3],[1.02,-.1,0,.3],[0,-.02,-.42,.45],[-.45,.0,-.35,.4],[.48,-.02,-.33,.4],[0,-.05,.62,.34]])g.add(S(r,M('#ffffff',{roughness:1,emissive:'#dfeaff',emissiveIntensity:.18}),x*w,y,z,[1,.62,1]));return g;}
/** walker：遊樂園散步用（world/zodiac3d.js）——多一組站著的腳，毛少一點、切粗一點 */
export function makeLamb({wool:w='#fffaf0',curl='#e9d9bf',skin='#ffe3cf',hoof='#d99a86',ribbon='#e8515f',walker=false}={}){rough=walker?.62:1;
  const c={wool:M(w,{roughness:1}),curl:M(curl,{roughness:1})},g=new THREE.Group(),sky=makeCloud();sky.name=walker?'cloud':'';g.add(sky);const sit=new THREE.Group();sit.name=walker?'sit':'';g.add(sit);
  // 身體：坐著，圓滾滾
  g.add(S(.5,c.wool,0,.72,-.05,[1,1,.92]),wool(c,[0,.72,-.05],[.5,.5,.46],walker?52:64,walker?.15:.135,undefined,walker?4:2));
  g.add(S(.15,c.wool,0,.55,-.6)); // 尾巴
  for(const s of[-1,1]){const l=new THREE.Group();l.position.set(s*.27,.42,.38);l.rotation.set(1.25,0,-s*.22);l.add(cap(.105,.2,skin,0,0,0),mesh(new THREE.CylinderGeometry(.112,.12,.12,20),hoof,0,.19,0));l.children[1].rotation.x=PI;sit.add(l);}
  if(walker){const up=new THREE.Group();up.name='stand';g.add(up);for(const s of[-1,1]){const l=new THREE.Group();l.name=s<0?'legL':'legR';l.position.set(s*.2,.36,0);l.add(cap(.105,.16,skin,0,-.1,0),mesh(new THREE.CylinderGeometry(.112,.12,.12,14),hoof,0,-.3,0));up.add(l);}}
  const arm=(s,rx,rz)=>{const a=new THREE.Group();a.position.set(s*.43,.93,.18);a.rotation.set(rx,0,rz);a.add(S(.135,c.wool,0,-.03,0),cap(.085,.22,skin,0,-.2,0),mesh(new THREE.CylinderGeometry(.088,.098,.1,20),hoof,0,-.38,0));g.add(a);return a;};
  const R=arm(-1,-.25,-2.35);R.name='wave';const L=arm(1,-1.0,-.1);
  if(walker){L.name='armR';R.userData={stand:[-.6,-.35],sit:[-.25,-2.35]};L.userData={stand:[.45,.35],sit:[-1.0,-.1]};}
  // 頭
  const h=new THREE.Group();h.name='nod';h.position.set(0,1.52,.12);g.add(h);
  h.add(S(.42,skin,0,0,0,[1.06,.95,.95],32));
  h.add(wool(c,[0,.07,-.04],[.43,.42,.4],walker?60:78,walker?.14:.125,d=>d.y>.52||(d.z<.12&&d.y>-.55),walker?4:2));
  h.add(S(.15,c.wool,0,.34,.27),S(.12,c.wool,-.15,.32,.26),S(.12,c.wool,.15,.32,.26)); // 瀏海
  for(const s of[-1,1]){
    const e=new THREE.Group();e.position.set(s*.44,.06,.05);e.rotation.z=-s*.42;e.add(S(.13,skin,s*.13,0,0,[1.55,.72,.42]),S(.09,'#ffb3ac',s*.14,-.005,.04,[1.5,.62,.3]));h.add(e);
    // 小小的金色捲角
    const pts=[];for(let i=0;i<=22;i++){const u=i/22,a=u*PI*2.1;pts.push([s*(.39+.09*u),.335+Math.cos(a)*.13*(1-.5*u),.17+Math.sin(a)*.13*(1-.5*u)]);}h.add(tube(pts,.045,HORN,44),S(.045,HORN,...pts[22]),S(.045,HORN,...pts[0]));
    h.add(S(.068,M('#3a2a35',{roughness:.2}),s*.165,.02,.375,[.95,1.22,.5]),S(.023,'#ffffff',s*.165+.02,.055,.408),S(.012,'#ffffff',s*.165-.018,-.01,.411));
    for(const k of[0,1]){const la=tube([[s*(.222+k*.004),.07-k*.03,.385],[s*(.265+k*.004),.1-k*.035,.365]],.0075,'#3a2a35',6);h.add(la);}
    h.add(S(.062,'#ff9fa0',s*.275,-.105,.315,[1.1,.72,.45]));}
  h.add(S(.036,'#ee7f86',-.017,-.082,.405,[1,.85,.6]),S(.036,'#ee7f86',.017,-.082,.405,[1,.85,.6]),S(.026,'#ee7f86',0,-.104,.405,[1,.9,.6]));
  for(const s of[-1,1]){const m=mesh(new THREE.TorusGeometry(.036,.0085,8,18,PI),'#8a4b4f',s*.036,-.142,.392);m.rotation.z=PI;h.add(m);}
  const halo=mesh(new THREE.TorusGeometry(.25,.028,12,44),M('#ffe07a',{emissive:'#ffc93c',emissiveIntensity:.55,roughness:.3}),0,.72,-.02);halo.rotation.x=PI/2-.22;h.add(halo);
  // 緞帶、鈴鐺
  const rb=mesh(new THREE.TorusGeometry(.33,.05,10,36),ribbon,0,1.16,.07);rb.rotation.x=PI/2+.12;g.add(rb);
  for(const s of[-1,1]){const b=S(.1,ribbon,s*.11,1.1,.46,[1.25,.8,.5]);b.rotation.z=s*.35;g.add(b);}
  const bell=new THREE.Group();bell.position.set(0,.98,.52);bell.add(S(.095,GOLD,0,.02,0),mesh(new THREE.CylinderGeometry(.09,.125,.09,24),GOLD,0,-.03,0),mesh(new THREE.TorusGeometry(.122,.016,8,28),GOLD,0,-.075,0),S(.036,'#8a5a22',0,-.095,0));bell.children[2].rotation.x=PI/2;g.add(bell);
  for(const s of[-1,1]){const q=wing(s);q.name='wing';q.position.set(s*.3,1.02,-.42);q.rotation.y=s*.35;q.userData={base:s*.35,s};q.scale.multiplyScalar(1.25);g.add(q);}
  return g;}
/** 小羊＋雲。和 world/santa3d.js 的 makeTeam 一樣的格式：{ group, legs, wave, nod, wings, turn（看牠的時候轉過來面對小孩）, setPose } */
export function makeLambTeam(){
  const group=new THREE.Group();group.name='lamb';const g=makeLamb();g.position.y=.35;group.add(g);
  g.traverse((o)=>{o.castShadow=false;o.receiveShadow=false;});
  const wings=[];let wave=null;let nod=null;g.traverse((o)=>{if(o.name==='wing')wings.push(o);if(o.name==='wave')wave=o;if(o.name==='nod')nod=o;});
  mergeStatic(g);
  return{group,legs:[],wave,nod,wings,turn:g,setPose(){}};}
