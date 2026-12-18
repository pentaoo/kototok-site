// Millimetres, origin on the pile, XY is the front face of the rug.
import * as T from '../../../vendor/three.module.min.js';

function texture(size, paint, tiles=1) {
  const c=document.createElement('canvas');
  c.width=c.height=size;
  paint(c.getContext('2d'),size);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(tiles,tiles);
  return map;
}

// The weave and wood grain are deterministic. Share the source canvas,
// leaving each material free to dispose its own texture.
const grains=new Map();
export function grain(kind) {
  if(!grains.has(kind))grains.set(kind,paintGrain(kind));
  return grains.get(kind).clone();
}

function paintGrain(kind) {
  let seed=873;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  return texture(256,(ctx,w)=>{
    ctx.fillStyle='#efe4d4';ctx.fillRect(0,0,w,w);
    if(kind==='wood'){
      for(let j=0;j<320;j++){
        ctx.strokeStyle=rand()<.52?'rgba(130,56,8,.12)':'rgba(255,255,255,.48)';
        ctx.lineWidth=.2+rand()*1.7;
        const y=rand()*w;
        ctx.beginPath();ctx.moveTo(0,y);
        for(let x=0;x<=w;x+=4)ctx.lineTo(x,y+Math.sin(x*.02454+y*.04)*2+Math.cos(x*.049+y*.12)*.6);
        ctx.stroke();
      }
    } else {
      for(let j=0;j<w;j+=4){
        ctx.fillStyle='#7057383e';ctx.fillRect(0,j,w,1.8);
        for(let i=0;i<w;i+=6){
          ctx.fillStyle='#fff9';ctx.fillRect(i+(j%8?3:0),j+1,3,2);
        }
      }
    }
    for(let i=0;i<19000;i++){
      ctx.fillStyle=rand()<.5?'#5129001f':'#ffffff41';
      ctx.fillRect(rand()*w,rand()*w,.5+rand()*1.7,1);
    }
  },kind==='wood'?1:2);
}
const mat = (color,map=null,roughness=.7)=>new T.MeshStandardMaterial({color,map,roughness});
function mesh(group,geometry,material,x=0,y=0,z=0){
  const item=new T.Mesh(geometry,material);
  item.position.set(x,y,z);
  group.add(item);return item;
}
function lathe(group,points,material,x=0,y=0,z=0){
  const geo=new T.LatheGeometry(points.map(([r,h])=>new T.Vector2(r,h)),72);
  const m=mesh(group,geo,material,x,y,z);m.rotation.x=Math.PI/2;return m;
}
function torus(group,r,t,material,x,y,z){
  return mesh(group,new T.TorusGeometry(r,t,12,72),material,x,y,z);
}
function tube(group,pts,radius,material){
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  return mesh(group,new T.TubeGeometry(path,34,radius,12),material);
}
function ball(group,radius,material,x,y,z){
  return mesh(group,new T.SphereGeometry(radius,32,24),material,x,y,z);
}
function disk(group,radius,h,material,x,y,z,bevel=2){
  return lathe(group,[[0,0],[radius-bevel,0],[radius,.8*bevel],[radius,h-bevel],[radius-bevel*.26,h-.25*bevel],[radius-bevel,h],[0,h]],material,x,y,z);
}
function uvPlanar(g,w,h,axis='xy'){
  const pos=g.attributes.position, uv=g.attributes.uv;
  for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/w+.5,(axis==='xz'?pos.getZ(i):pos.getY(i))/h+.5);
  return g;
}

export function buildParts(keys=['chase','scratch','tease']){
  const maple=grain('wood'), jute=keys.some(k=>k!=='chase')?grain('linen'):null;
  const oat=mat('#e2b984',maple), birch=mat('#ffe3b9',maple), cork=mat('#ad683e',maple);
  const ivory=mat('#fff6de',null,.37), clay=mat('#ea602d',null,.35), cocoa=mat('#50382b');
  const dark=mat('#462914',maple), flax=mat('#e1b987',jute), rope=mat('#cc9766',jute);
  const brass=mat('#cb8447',null,.34);brass.metalness=.26;
  const occlusion = texture(128,(ctx,s)=>{
    const g=ctx.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    g.addColorStop(0,'#2d160cb5');g.addColorStop(.58,'#40211183');
    g.addColorStop(.81,'#41231138');g.addColorStop(1,'#2a170800');
    ctx.fillStyle=g;ctx.fillRect(0,0,s,s);
  });
  const soft = new T.MeshBasicMaterial({map:occlusion,transparent:true,opacity:.7,depthWrite:false});
  function shadow(group,x,y,w,h,opacity=1){
    const material=soft.clone();material.opacity*=opacity;
    const o=mesh(group,new T.PlaneGeometry(w,h),material,x,y,.35);o.userData.shadow=true;
  }
  function chasePart(){
    const chase=new T.Group();
    shadow(chase,4,-7,268,268);shadow(chase,0,-1,240,240,.85);
    // A routed groove with a ball sitting between the two bevelled rails.
    disk(chase,100,14,cork,0,0,.7,4);
    disk(chase,99,5,dark,0,0,13,2);
    lathe(chase,[[88,11],[98,10],[101,14],[101,23],[99,27],[95,29],[90,29],[87,27],[86,23],[86,16],[88,11]],birch);
    lathe(chase,[[0,13],[48,13],[53,15],[54,25],[51,30],[48,31],[0,31]],oat);
    const center=mesh(chase,uvPlanar(new T.CircleGeometry(45,64),90,90),birch,0,0,31.2);
    center.rotation.z=.2;
    torus(chase,49.5,1.3,ivory,0,0,30.7);
    torus(chase,94.5,1.8,oat,0,0,29);
    torus(chase,70,10,mat('#be814c',maple),0,0,12);
    for(const [a,material] of [[.45,clay],[3.58,ivory]]) {
      const b=ball(chase,15.3,material.clone(),70*Math.cos(a),70*Math.sin(a),35);
      if(material===clay)b.name='trackBall';
    }
    return chase;
  }
  function scratchPart(){
    const scratch=new T.Group();
    shadow(scratch,5,-8,277,204,.68);
    for(const x of [-80,80])shadow(scratch,x,-5,98,195);
    // Bent plywood shoulders with a ribbed sisal surface.
    const contour=new T.Shape();
    contour.moveTo(-106,0);contour.lineTo(-106,8);
    contour.bezierCurveTo(-74,12,-72,98,0,98);
    contour.bezierCurveTo(72,98,74,12,106,8);
    contour.lineTo(106,0);contour.lineTo(91,0);
    contour.bezierCurveTo(62,5,55,80,0,80);
    contour.bezierCurveTo(-55,80,-62,5,-91,0);contour.closePath();
    const shoulder=uvPlanar(new T.ExtrudeGeometry(contour,{depth:122,curveSegments:26,bevelSize:1.6,bevelThickness:1.4,bevelSegments:3}),202,100);
    const bridge=mesh(scratch,shoulder,oat,0,61,2);bridge.rotation.x=Math.PI/2;
    const ribs = new T.InstancedMesh(new T.CylinderGeometry(3.35,3.35,108,10),flax,45);
    const curve=new T.CubicBezierCurve(new T.Vector2(0,98),new T.Vector2(72,98),new T.Vector2(74,12),new T.Vector2(106,8));
    for(let i=-22;i<=22;i++){
      const p=curve.getPointAt(Math.abs(i)/23);
      ribs.setMatrixAt(i+22,new T.Matrix4().makeTranslation(p.x*Math.sign(i),0,p.y+4));
      ribs.setColorAt(i+22,new T.Color().setScalar(.85+.12*Math.cos(i*13.9)));
    }
    ribs.name='sisal';
    scratch.add(ribs);
    for(const y of [-57,57]){
      const edge=[];
      for(let i=-14;i<=14;i++){
        const p=curve.getPointAt(Math.abs(i)/14);
        edge.push([p.x*Math.sign(i),y,p.y+3]);
      }
      tube(scratch,edge,4.2,birch);
    }
    scratch.rotation.z=.24;
    return scratch;
  }
  function teasePart(){
    const tease=new T.Group();
    shadow(tease,-54,28,150,150);
    shadow(tease,60,-52,101,108,.45);
    disk(tease,53,15,cork,-55,31,.6,5);
    disk(tease,54,10,birch,-55,31,9,4);
    torus(tease,44,1.3,oat,-55,31,18.9);
    disk(tease,19,12,brass,-55,31,18,3);
    tube(tease,[[-55,31,19],[-55,31,102],[-45,25,157],[-14,6,181],[29,-24,176],[56,-43,139]],5.8,oat);
    tube(tease,[[56,-43,141],[60,-46,124],[61,-47,104],[61,-47,82]],2.6,cocoa);
    ball(tease,7,brass,56,-43,140);
    const pom=ball(tease,32,mat('#f6843b',jute),61,-47,57);
    pom.name='pom';
    pom.scale.set(1,1,1.03);
    for(let i=0;i<3;i++){
      const feather=ball(tease,8,[ivory,rope,clay][i],44+i*12,-80+i*2,43);
      feather.scale.set(.85,2.95,.55);feather.rotation.z=-.66+i*.36;
    }
    torus(tease,15,2.6,ivory,61,-47,85);
    return tease;
  }
  const builders={chase:chasePart,scratch:scratchPart,tease:teasePart};
  return Object.fromEntries(keys.map(key=>[key,builders[key]()]));
}

export function tonePart(group,key,index) {
  const palettes={
    chase:['trackBall',0xea602d,0x557992,0x758650],
    scratch:['sisal',0xe1b987,0x9c613e,0x70716e],
    tease:['pom',0xf6843b,0xbe85cc,0x79a3a2]
  };
  const [name,...colors]=palettes[key];
  group.getObjectByName(name).material.color.set(colors[index]??colors[0]);
}

export function lightScene(scene) {
  scene.add(new T.HemisphereLight(0xfffaf4,0xe5e3ed,1.72));
  const sun=new T.DirectionalLight(0xfff4e3,2.24);
  sun.position.set(-4,6,9);scene.add(sun);
  const fill=new T.DirectionalLight(0xfff8ea,1.16);
  fill.position.set(1,-2,-4);scene.add(fill);
  const edge=new T.DirectionalLight(0xfffaff,.68);
  edge.position.set(6,1,2);scene.add(edge);
}
