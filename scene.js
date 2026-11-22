/**
 * Three.js perspective farm. 100% procedural toy bricks; no externally downloaded 3D assets.
 * Animation is a visual explanation of backend states, not epidemiological calculations.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const wrap = document.getElementById('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb3deeb);
scene.fog = new THREE.Fog(0xb3deeb, 115, 195);
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.36;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.domElement.classList.add('scene-canvas');
wrap.appendChild(renderer.domElement);
const camera=new THREE.PerspectiveCamera(39,1,.2,260);
const cameraHome=new THREE.Vector3(73,74,98);
camera.position.copy(cameraHome);
const controls=new OrbitControls(camera,renderer.domElement);
controls.target.set(-1,0,3);
controls.enableDamping=true;controls.dampingFactor=.065;
controls.minDistance=23;controls.maxDistance=159;
controls.maxPolarAngle=Math.PI*.478;
controls.minPolarAngle=.20;
controls.update();
scene.add(new THREE.HemisphereLight(0xf0ffff,0x779656,2.3));
const sun=new THREE.DirectionalLight(0xfff1c9,3.2);
sun.position.set(-36,72,27);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-72;sun.shadow.camera.right=72;sun.shadow.camera.top=72;sun.shadow.camera.bottom=-72;
sun.shadow.normalBias=.027;scene.add(sun);
const fill=new THREE.DirectionalLight(0xb5e8ff,.7);fill.position.set(31,32,-42);scene.add(fill);

const MAT={
 grass:new THREE.MeshStandardMaterial({color:0x79c554,roughness:1}),
 lawn:new THREE.MeshStandardMaterial({color:0x8fd562,roughness:1}),
 grassStud:new THREE.MeshStandardMaterial({color:0x93d76b,roughness:.95}),
 soil:new THREE.MeshStandardMaterial({color:0xd58a56,roughness:.98}),
 soilAlt:new THREE.MeshStandardMaterial({color:0xdf9a61,roughness:1}),
 soilStud:new THREE.MeshStandardMaterial({color:0xeab07c,roughness:.95}),
 fence:new THREE.MeshStandardMaterial({color:0xf1f6ee,metalness:.06,roughness:.53}),
 fenceShade:new THREE.MeshStandardMaterial({color:0xa8bfc5,roughness:.68}),
 road:new THREE.MeshStandardMaterial({color:0x405a69,roughness:.91}),
 paving:new THREE.MeshStandardMaterial({color:0xcbd2c7,roughness:.95}),
 roadMark:new THREE.MeshStandardMaterial({color:0xf4e9b1,roughness:.7}),
 redRoof:new THREE.MeshStandardMaterial({color:0xd95760,roughness:.78}),
 barnWall:new THREE.MeshStandardMaterial({color:0xf3cb99,roughness:.86}),
 wood:new THREE.MeshStandardMaterial({color:0x8f5840,roughness:.95}),
 window:new THREE.MeshStandardMaterial({color:0x7dc9d7,roughness:.34,metalness:.1}),
 blue:new THREE.MeshStandardMaterial({color:0x34b1e0,roughness:.46}),
 water:new THREE.MeshStandardMaterial({color:0x50e0f7,roughness:.23,metalness:.16,transparent:true,opacity:.86}),
 feed:new THREE.MeshStandardMaterial({color:0xffcf5b,roughness:.96}),
 leaf:new THREE.MeshStandardMaterial({color:0x38a659,roughness:.97}),
 leaf2:new THREE.MeshStandardMaterial({color:0x64b94e,roughness:.94}),
 trunk:new THREE.MeshStandardMaterial({color:0x8e613f,roughness:1}),
 bodyBlue:new THREE.MeshStandardMaterial({color:0x388eda,roughness:.73}),
 yellow:new THREE.MeshStandardMaterial({color:0xffd15d,roughness:.8}),
 dark:new THREE.MeshStandardMaterial({color:0x213544,roughness:.83}),
 white:new THREE.MeshStandardMaterial({color:0xf4faf5,roughness:.72}),
 pink:new THREE.MeshStandardMaterial({color:0xf69caa,roughness:.84}),
 shadow:new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.12,depthWrite:false}),
};
const HEALTH={
 S:new THREE.MeshStandardMaterial({color:0xf2a8ba,roughness:.82}),
 E:new THREE.MeshStandardMaterial({color:0xffcf57,roughness:.86}),
 I:new THREE.MeshStandardMaterial({color:0xff1828,roughness:.8,emissive:0x8f0610,emissiveIntensity:.2}),
 D:new THREE.MeshStandardMaterial({color:0x8b929f,roughness:.94}),
 R:new THREE.MeshStandardMaterial({color:0xb688e3,roughness:.9}),
 V:new THREE.MeshStandardMaterial({color:0x6bc0ee,roughness:.77})
};
function box(parent,w,h,d,mat,x=0,y=0,z=0,shadow=true){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function cyl(parent,rt,rb,h,mat,x=0,y=0,z=0,seg=12){const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function sphere(parent,r,mat,x=0,y=0,z=0){const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,10,7),mat);mesh.position.set(x,y,z);mesh.castShadow=true;parent.add(mesh);return mesh;}
function group(parent,x=0,y=0,z=0){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;}
function textSprite(text,scale=1,fg='#f4fff7',bg='#092431'){const canvas=document.createElement('canvas');canvas.width=384;canvas.height=100;const c=canvas.getContext('2d');c.clearRect(0,0,384,100);c.fillStyle=bg;c.beginPath();c.roundRect(12,12,360,77,16);c.fill();c.strokeStyle='#c5eee3';c.lineWidth=3;c.stroke();c.fillStyle=fg;c.font='bold 36px Arial';c.textAlign='center';c.fillText(text,192,64);const tx=new THREE.CanvasTexture(canvas);tx.colorSpace=THREE.SRGBColorSpace;const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));sprite.scale.set(5.2*scale,1.35*scale,1);return sprite;}
const groundGroup=group(scene);
box(groundGroup,128,1.6,99,MAT.grass,0,-.88,4,false);
box(groundGroup,99,.17,68,MAT.lawn,0,-.008,0,false);
// Studded grass plate. The instanced meshes keep draw calls low.
const studGeo=new THREE.CylinderGeometry(.23,.23,.095,10);
const studs=[];for(let x=-62;x<64;x+=3.5)for(let z=-45;z<53;z+=3.5)studs.push([x,z]);
const grassStuds=new THREE.InstancedMesh(studGeo,MAT.grassStud,studs.length);
const obj=new THREE.Object3D();studs.forEach(([x,z],i)=>{obj.position.set(x,.05,z);obj.updateMatrix();grassStuds.setMatrixAt(i,obj.matrix);});grassStuds.instanceMatrix.needsUpdate=true;grassStuds.receiveShadow=true;groundGroup.add(grassStuds);
// Brick road, dashed centerline, and service path.
box(scene,116,.23,10,MAT.road,0,.08,39,false);
for(let x=-54;x<60;x+=9)box(scene,4,.04,.25,MAT.roadMark,x,.22,39,false);
box(scene,85,.18,7.0,MAT.paving,0,.16,0,false);
for(let x=-38;x<41;x+=6)box(scene,.12,.06,7,MAT.fenceShade,x,.25,0,false);

function makeTree(x,z,scale=1){const g=group(scene,x,0,z);cyl(g,.41,.53,3.5*scale,MAT.trunk,0,1.75*scale,0,8);
 box(g,3.7*scale,2.3*scale,3.7*scale,MAT.leaf,0,4.05*scale,0);
 box(g,2.9*scale,1.8*scale,2.9*scale,MAT.leaf2,-.2*scale,5.55*scale,.1*scale);
 for(const [sx,sz] of [[-.7,-.7],[.7,-.7],[-.7,.7],[.7,.7]])cyl(g,.22*scale,.22*scale,.21*scale,MAT.leaf2,sx*scale,6.57*scale,sz*scale);
 return g;}
for(const [x,z,s] of [[-57,-31,1.3],[-48,-37,1],[-32,-37,.8],[-17,-38,1.2],[2,-38,.85],[16,-37,1.2],[34,-36,.9],[48,-31,1.3],[-57,25,.93],[-52,32,1.1],[50,27,1],[55,10,1.2],[53,-12,1],[-60,-14,.75],[-54,48,1],[47,49,.9]])makeTree(x,z,s);
// Mini flower beds and shrubs.
for(let i=0;i<23;i++){const x=-38+i*3.1,z=31+(i%2)*.9;
 sphere(scene,.38,MAT.leaf2,x,.32,z);if(i%4===0)sphere(scene,.2,MAT.feed,x,.67,z);}

function barn(){const b=group(scene,-48,0,-19);
 box(b,14,8,14,MAT.barnWall,0,4,0);
 const shape=new THREE.Shape();shape.moveTo(-7.8,0);shape.lineTo(0,4.3);shape.lineTo(7.8,0);shape.closePath();
 const roofGeo=new THREE.ExtrudeGeometry(shape,{depth:15,bevelEnabled:false});const roof=new THREE.Mesh(roofGeo,MAT.redRoof);roof.position.set(0,8.1,-7.5);roof.castShadow=true;roof.receiveShadow=true;b.add(roof);
 for(let dx of [-5.2,5.2]){box(b,2.6,2.1,.18,MAT.window,dx,5,7.09);box(b,.22,2.3,.22,MAT.white,dx,5,7.2);}
 box(b,4,5,.25,MAT.wood,0,2.5,7.1);box(b,.2,5,.27,MAT.fenceShade,0,2.5,7.3);
 const label=textSprite('ASF FARM',1.15);label.position.set(0,11,7.8);b.add(label);
 for(let i=0;i<6;i++)cyl(b,.24,.24,.2,MAT.redRoof,-5.5+i*2.1,12,-3.8);
 // Grain silos behind barn.
 for(let i=0;i<2;i++){cyl(scene,2.0,2.0,9,MAT.fenceShade,-37+i*4.5,4.5,-26,14);
 const cap=new THREE.Mesh(new THREE.ConeGeometry(2.3,2.5,14),MAT.white);cap.position.set(-37+i*4.5,10.1,-26);cap.castShadow=true;scene.add(cap);}
}
barn();
function storage(){const s=group(scene,-49,0,13);box(s,12,5,10,MAT.white,0,2.5,0);box(s,13,.7,11,MAT.blue,0,5.2,0);
 box(s,3.9,3.8,.18,MAT.wood,0,1.9,5.13);box(s,2,2,.16,MAT.window,4.1,2.65,5.12);
 const label=textSprite('FEED + TOOLS',.93);label.position.set(0,7,5.4);s.add(label);
 for(let i=0;i<5;i++){box(s,1.55,1.3,1.35,MAT.feed,-4+i*2.0,.7,8.2);cyl(s,.22,.22,.19,MAT.feed,-4+i*2,1.45,8.2);}
}
storage();
// Disinfection station at the delivery gate.
box(scene,6,.24,4,MAT.blue,-45,.35,32,false);box(scene,5.3,.04,3.4,MAT.water,-45,.51,32,false);
for(let x of [-49,-41]){box(scene,.4,5,.4,MAT.yellow,x,2.5,35);box(scene,1.1,.3,1.1,MAT.dark,x,4.85,35);}
const stationLabel=textSprite('FOOTBATH',.9);stationLabel.position.set(-45,7.2,35);scene.add(stationLabel);

const farmGroup=group(scene),penGroups=[],pigNodes=new Map(),bugs=[],workers=[];
let currentCfg=null,currentSnapshot=null,selectedPen=0,lastEventStep=-1;
const boxStudGeo=new THREE.CylinderGeometry(.18,.18,.13,10);
function newPen(x,z,num){const g=group(farmGroup,x,0,z);g.userData.pen=num;
 const soil=box(g,12.4,.35,14.3,num%2===0?MAT.soilAlt:MAT.soil,0,.17,0);
 soil.userData.pen=num;
 // Warm brick studs embedded in the pen floor.
 const mesh=new THREE.InstancedMesh(boxStudGeo,MAT.soilStud,6*7);
 const d=new THREE.Object3D();let n=0;for(let k=-3;k<=3;k++)for(let j=-2.5;j<=2.5;j++){d.position.set(j*1.9,.40,k*1.72);d.updateMatrix();mesh.setMatrixAt(n++,d.matrix);}
 mesh.instanceMatrix.needsUpdate=true;g.add(mesh);
 // Fence rails and end posts.
 for(const y of [1.12,1.90]){
  for(const zLine of [-7.18,7.18])box(g,12.7,.16,.17,y===1.90?MAT.fence:MAT.fenceShade,0,y,zLine);
  for(const xLine of [-6.27,6.27])box(g,.17,.16,14.5,y===1.90?MAT.fence:MAT.fenceShade,xLine,y,0);
 }
 for(let j=-3;j<=3;j++)for(const zLine of [-7.18,7.18]){
  box(g,.32,2.15,.32,MAT.white,j*2.1,1.11,zLine);
  cyl(g,.22,.22,.14,MAT.fence,j*2.1,2.25,zLine);
 }
 for(let j=-3;j<=3;j++)for(const xLine of [-6.27,6.27])box(g,.32,2.15,.32,MAT.white,xLine,1.11,j*2.15);
 // Feed trough / water station.
 box(g,3.4,.55,1.35,MAT.blue,-2.35,.65,-5.3);box(g,2.85,.11,.85,MAT.dark,-2.35,.96,-5.3);
 for(let j=0;j<5;j++)box(g,.34,.27,.34,MAT.feed,-3.55+j*.6,1.08,-5.3);
 cyl(g,1.0,1.0,.53,MAT.blue,3.5,.62,-5.1,16);cyl(g,.82,.82,.04,MAT.water,3.5,.91,-5.1,16);
 const label=textSprite('PEN '+String(num).padStart(2,'0'),.78);label.position.set(0,4,-7.4);g.add(label);
 // No pen has free-ranging pigs; every pig stays within this fenced area.
 penGroups.push({group:g,center:{x,z},num,soil});
 return g;}

// Pig pieces share geometries and materials for efficiency.
const pigGeo={body:new THREE.BoxGeometry(.95,.69,1.21),head:new THREE.BoxGeometry(.82,.76,.65),leg:new THREE.BoxGeometry(.22,.39,.24),snout:new THREE.BoxGeometry(.47,.34,.25),ear:new THREE.ConeGeometry(.21,.34,4),eyes:new THREE.SphereGeometry(.075,7,5),stud:new THREE.CylinderGeometry(.19,.19,.16,10),tail:new THREE.TorusGeometry(.15,.055,5,8,Math.PI*1.5)};
function makePig(id,pen,origin){const pig=group(farmGroup);const size=.9+(id%5)*.03;pig.scale.setScalar(size);
 const m=HEALTH.S;
 const body=new THREE.Mesh(pigGeo.body,m);body.position.set(0,.87,0);body.castShadow=true;pig.add(body);
 const head=new THREE.Mesh(pigGeo.head,m);head.position.set(0,.98,-.68);head.castShadow=true;pig.add(head);
 const snout=new THREE.Mesh(pigGeo.snout,MAT.pink);snout.position.set(0,.92,-1.13);pig.add(snout);
 for(const x of [-.26,.26]){
  const ear=new THREE.Mesh(pigGeo.ear,m);ear.position.set(x,1.53,-.78);ear.rotation.y=Math.PI/4;pig.add(ear);
  const eye=new THREE.Mesh(pigGeo.eyes,MAT.dark);eye.position.set(x*.95,1.10,-1.02);pig.add(eye);
 }
 const legs=[];for(const x of [-.31,.31])for(const z of [-.38,.36]){const leg=new THREE.Mesh(pigGeo.leg,m);leg.position.set(x,.33,z);leg.castShadow=true;pig.add(leg);legs.push({mesh:leg,phase:(x<0?0:Math.PI)+(z<0?0:Math.PI)});}
 const stud=new THREE.Mesh(pigGeo.stud,m);stud.position.set(0,1.28,.14);pig.add(stud);
 const tail=new THREE.Mesh(pigGeo.tail,MAT.pink);tail.position.set(0,1.0,.70);tail.rotation.y=Math.PI/2;pig.add(tail);
 const status=sphere(pig,.16,MAT.redRoof,0,2.10,0);status.visible=false;
 pig.traverse(obj=>{if(obj.isMesh)obj.userData={pig:id,pen};});
 pig.userData={pig:id,pen,body,head,stud,status,legs,tail,homeX:origin.x,homeZ:origin.z,walkPhase:id*1.73,wanderPhase:id*2.41};
 pigNodes.set(id,pig);pig.position.copy(origin);return pig;}
function makeWorker(x,z,j=0){const worker=group(scene,x,0,z);
 for(const dx of [-.38,.38])box(worker,.35,1.1,.45,MAT.dark,dx,.55,.03);
 box(worker,1.3,1.6,.86,MAT.bodyBlue,0,1.95,0);
 for(const dx of [-.85,.85])box(worker,.35,1.5,.45,MAT.yellow,dx,1.98,0);
 cyl(worker,.52,.52,1.0,MAT.yellow,0,3.30,0,12);
 cyl(worker,.8,.8,.25,MAT.feed,0,3.86,0,12);
 box(worker,1.1,.28,.9,MAT.feed,0,4.12,0);
 if(j===0){box(worker,.42,.65,.45,MAT.dark,1.07,1.4,0);}
 worker.userData.baseX=x;workers.push(worker);return worker;}
makeWorker(-18,0,0);makeWorker(22,.5,1);
function makeTruck(){const t=group(scene,-35,0,39);
 box(t,9.0,4.3,4.25,MAT.white,-1.8,3,0);
 box(t,3.8,3.2,4.15,MAT.blue,4.3,2.4,0);
 box(t,.17,1.5,3.35,MAT.window,6.28,2.82,0);
 box(t,9.1,.25,4.25,MAT.fenceShade,-1.8,5.35,0);
 for(const dx of [-4.4,-.6,4.3])for(const dz of [-2.12,2.12]){
  const wheel=cyl(t,1.0,1.0,.65,MAT.dark,dx,.95,dz,12);wheel.rotation.x=Math.PI/2;
  const hub=cyl(t,.46,.46,.66,MAT.fenceShade,dx,.95,dz,12);hub.rotation.x=Math.PI/2;
 }
 const label=textSprite('FARM DELIVERY',.62,'#1a3c4b','#d8fbfd');label.position.set(-1.5,3.1,2.27);t.add(label);
 return t;}
const truck=makeTruck();
// Vector icons are only visible in the vector and mixed visualization modes.
for(let i=0;i<25;i++){const v=group(scene,0,.5,0);const color=new THREE.MeshStandardMaterial({color:0xa77ff9,emissive:0x773ecf,emissiveIntensity:.38});
 sphere(v,.17,color);for(const dx of [-.16,.16])for(const dz of [-.12,.12]){
  const leg=box(v,.15,.035,.04,MAT.dark,dx,.0,dz,false);leg.rotation.y=(dx>0?1:-1)*.5;
 }v.userData.index=i;bugs.push(v);}
function rebuild(cfg,snap){while(penGroups.length){const p=penGroups.pop();farmGroup.remove(p.group);}
 for(const pig of pigNodes.values())farmGroup.remove(pig);pigNodes.clear();
 const cols=Math.min(5,Math.ceil(cfg.pens/2)),rows=Math.ceil(cfg.pens/cols);
 for(let p=0;p<cfg.pens;p++){const row=Math.floor(p/cols),col=p%cols;newPen((col-(cols-1)/2)*14.7,(row-(rows-1)/2)*17.6,p+1);}
 const members={};for(const item of snap.pigs){(members[item.pen]||=[]).push(item);}
 for(const item of snap.pigs){const arr=members[item.pen],j=arr.indexOf(item),colsPig=Math.ceil(Math.sqrt(arr.length*1.1));
  const rowsPig=Math.ceil(arr.length/colsPig),cx=j%colsPig,rz=Math.floor(j/colsPig);
  const lx=(cx-(colsPig-1)/2)*1.57,lz=(rz-(rowsPig-1)/2)*1.73;
  const c=penGroups[item.pen-1].center;
  const pig=makePig(item.id,item.pen,new THREE.Vector3(c.x+lx,0,c.z+lz));
  pig.userData.localX=lx;pig.userData.localZ=lz;
 }
 currentCfg={pens:cfg.pens,population:cfg.population};
}
function update(snap,cfg){if(!currentCfg||currentCfg.pens!==cfg.pens||currentCfg.population!==cfg.population)rebuild(cfg,snap);
 const prev=currentSnapshot;currentSnapshot=snap;
 for(const item of snap.pigs){const pig=pigNodes.get(item.id);if(!pig)continue;const data=pig.userData;const material=HEALTH[item.state]||HEALTH.S;
  pig.visible=item.state!=='D'&&item.state!=='R';
  pig.children.forEach(mesh=>{if(mesh.material===HEALTH.S||Object.values(HEALTH).includes(mesh.material))mesh.material=material;});
  data.status.visible=item.state==='I'||item.state==='E';
  data.status.material=item.state==='I'?MAT.redRoof:MAT.feed;
 }
 for(const pen of penGroups){const info=snap.pen_info?.[pen.num-1];pen.soil.material=(selectedPen===pen.num)?MAT.feed:(info?.infectious?MAT.soilAlt:MAT.soil);}
 const vectorMode=cfg.pathway==='vector'||cfg.pathway==='all';
 for(let i=0;i<bugs.length;i++){const bug=bugs[i];bug.visible=vectorMode;if(!vectorMode)continue;
  const pen=penGroups[i%penGroups.length];if(!pen)continue;
  bug.userData.baseX=pen.center.x;bug.userData.baseZ=pen.center.z;}
 if(prev&&snap.step>lastEventStep&&snap.events?.length){
  const newEvents=snap.events.filter(e=>e.day*6+e.hour/4 > (prev.day||0)*6+(prev.hour||0)/4);
  for(const e of newEvents.slice(0,4))emitArc(e);
 }
 lastEventStep=snap.step;
}
const arcs=[];
function emitArc(event){const target=pigNodes.get(event.pig);if(!target)return;const pt=target.position;
 const from=event.route==='direct'?new THREE.Vector3(pt.x+4.5,1,pt.z+1):event.route==='indirect'?new THREE.Vector3(pt.x-2.7,2,pt.z-4):new THREE.Vector3(pt.x+3,2,pt.z+3);
 const to=new THREE.Vector3(pt.x,1.5,pt.z);
 const curve=new THREE.QuadraticBezierCurve3(from,new THREE.Vector3((from.x+to.x)/2,5.5,(from.z+to.z)/2),to);
 const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,18,.075,6,false),new THREE.MeshBasicMaterial({color:event.route==='direct'?0xff4d66:event.route==='indirect'?0x49c9ff:0xc899ff,transparent:true,opacity:.92}));
 scene.add(mesh);arcs.push({mesh,life:2.0});}
const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();
renderer.domElement.addEventListener('pointerup',ev=>{if(Math.abs(ev.movementX)>4||Math.abs(ev.movementY)>4)return;
 const r=renderer.domElement.getBoundingClientRect();mouse.x=((ev.clientX-r.left)/r.width)*2-1;mouse.y=-((ev.clientY-r.top)/r.height)*2+1;
 raycaster.setFromCamera(mouse,camera);const list=[];for(const pen of penGroups){list.push(pen.soil);pen.group.traverse(o=>{if(o.isMesh&&o!==pen.soil)list.push(o);});}for(const p of pigNodes.values())p.traverse(o=>{if(o.isMesh)list.push(o);});
 const hits=raycaster.intersectObjects(list,false);
 let pen=hits.find(hit=>hit.object.userData?.pen)?.object?.userData?.pen;
 if(!pen){const first=hits.find(hit=>hit.object.parent?.userData?.pen);pen=first?.object.parent.userData.pen;}
 if(pen){selectedPen=pen;window.ASFSelectPen?.(pen);if(currentSnapshot&&currentCfg)for(const p of penGroups){const info=currentSnapshot.pen_info?.[p.num-1];p.soil.material=p.num===selectedPen?MAT.feed:(info?.infectious?MAT.soilAlt:MAT.soil);}}
});
let previousFrame=performance.now();
function animate(){requestAnimationFrame(animate);const now=performance.now(),dt=Math.min(.05,(now-previousFrame)/1000),time=now*.001;previousFrame=now;
 if(currentSnapshot){for(const pig of pigNodes.values()){
  const p=penGroups[pig.userData.pen-1];if(!p)continue;
  const data=pig.userData,activity=currentSnapshot.situation,phase=time*.42+data.wanderPhase;
  // Gentle, differently paced wandering keeps each pig moving through its pen without sliding in formation.
  let x=data.localX+Math.sin(phase)*.72+Math.sin(phase*.53+data.pig)*.31;
  let z=data.localZ+Math.cos(phase*.79+data.pig*.37)*.66+Math.sin(phase*.39)*.28;
  if(activity==='Feeding time'){x=data.localX*.48-1.15+Math.sin(phase*.65)*.27;z=data.localZ*.42-2.3+Math.cos(phase*.58)*.22;}
  else if(activity==='Drinking'){x=data.localX*.42+2.0+Math.sin(phase*.55)*.22;z=data.localZ*.4-2.1+Math.cos(phase*.6)*.2;}
  else if(activity==='Evening rest'){x=data.localX*.88+Math.sin(phase*.25)*.12;z=data.localZ*.88+Math.cos(phase*.22)*.12;}
  const targetX=p.center.x+THREE.MathUtils.clamp(x,-5.15,5.15),targetZ=p.center.z+THREE.MathUtils.clamp(z,-5.75,5.75);
  const dx=targetX-pig.position.x,dz=targetZ-pig.position.z,travel=Math.hypot(dx,dz);
  pig.position.x=THREE.MathUtils.damp(pig.position.x,targetX,1.05,dt);
  pig.position.z=THREE.MathUtils.damp(pig.position.z,targetZ,1.05,dt);
  const resting=activity==='Evening rest',strideSpeed=resting?.8:2.3;
  if(travel>.025)data.walkPhase+=dt*strideSpeed;
  const gait=travel>.025?Math.sin(data.walkPhase):0;
  pig.position.y=.012+Math.abs(gait)*.035+(resting?Math.sin(time*1.15+data.pig)*.012:0);
  if(travel>.02){const heading=Math.atan2(-dx,-dz);pig.rotation.y+=Math.atan2(Math.sin(heading-pig.rotation.y),Math.cos(heading-pig.rotation.y))*Math.min(1,dt*2.4);}
  data.legs.forEach(({mesh,phase:legPhase})=>{mesh.rotation.x=gait*Math.sin(legPhase)*.34;});
  data.head.rotation.x=(activity==='Feeding time'?-.13:0)+Math.sin(time*1.7+data.pig*1.2)*.025;
  data.tail.rotation.x=Math.sin(time*4.2+data.pig)*.24;
  pig.userData.status.position.y=2.1+Math.sin(time*3+pig.userData.pig)*.13;
 }
 for(let j=0;j<workers.length;j++){const w=workers[j];w.position.x=w.userData.baseX+Math.sin(time*.25+j*3)*16;w.position.z=Math.cos(time*.22+j*3)*1.2;
  w.rotation.y=Math.sin(time*.25+j*3)>0?Math.PI/2:-Math.PI/2;}
 truck.position.x=currentSnapshot.situation==='Cleaning & delivery'? -30+Math.sin(time*.3)*12:-37;
 for(const bug of bugs)if(bug.visible){const i=bug.userData.index;bug.position.set(bug.userData.baseX+Math.sin(time*.8+i*2)*4, .67+Math.sin(time*3+i)*.35,bug.userData.baseZ+Math.cos(time*.7+i*.5)*4);}
 }
 for(let i=arcs.length-1;i>=0;i--){arcs[i].life-=.016;arcs[i].mesh.material.opacity=Math.max(0,arcs[i].life/2);if(arcs[i].life<=0){scene.remove(arcs[i].mesh);arcs[i].mesh.geometry.dispose();arcs[i].mesh.material.dispose();arcs.splice(i,1);}}
 controls.update();renderer.render(scene,camera);
}
function resize(){const r=wrap.getBoundingClientRect();if(!r.width||!r.height)return;camera.aspect=r.width/r.height;camera.updateProjectionMatrix();renderer.setSize(r.width,r.height,false);}
new ResizeObserver(resize).observe(wrap);resize();animate();
window.ASFThree={update,resetCamera(){camera.position.copy(cameraHome);controls.target.set(-1,0,3);controls.update();}};
window.dispatchEvent(new Event('asf-three-ready'));
