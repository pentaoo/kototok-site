import * as T from '../../../vendor/three.module.min.js';
import {grain} from './parts.js';

// The preview and room use the same local frame: XY in mm, pile tips at Z = 0.
export const cornerRadius=46;
const tileMM=256,stitchTileMM=32;
const backing={milk:'#c3ae99',clover:'#82916e',lavender:'#9886a8',black:'#37333c'};

function canvas(w,h=w){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}

// A periodic height field of short tufts brushed along the length of the rug.
// Bilinear splats wrap across the four edges. Nothing here runs on a frame or resize.
function nap(pile){
  const size=256,mask=size-1;
  const height=new Float32Array(size*size);
  let seed=873;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const index=(x,y)=>(y&mask)*size+(x&mask);
  const count=pile===3?18500:pile===8?9400:5300;
  // Neighbouring fibres lean together in small irregular patches.
  const lean=Float32Array.from({length:16*16},()=>rand()-.5);
  const sample=(x,y)=>lean[(y&15)*16+(x&15)];
  function flow(x,y){
    const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
    return (1-b)*((1-a)*sample(u,v)+a*sample(u+1,v))+
      b*((1-a)*sample(u,v+1)+a*sample(u+1,v+1));
  }
  for(let i=0;i<count;i++){
    let x=rand()*size,y=rand()*size;
    const angle=flow(x/16,y/16)*1.6+flow(x/8,y/8)*.65+(rand()-.5)*1.25;
    const dx=Math.sin(angle),dy=Math.cos(angle),bend=(rand()-.5)*.045;
    const length=2+pile*(.4+rand()*.85),weight=.34+rand();
    for(let n=0;n<length;n++){
      const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
      const w=weight*(1-.65*n/length);
      height[index(u,v)]+=w*(1-a)*(1-b);
      height[index(u+1,v)]+=w*a*(1-b);
      height[index(u,v+1)]+=w*(1-a)*b;
      height[index(u+1,v+1)]+=w*a*b;
      x+=dx+bend*n;y+=dy;
    }
  }
  const ctx=canvas(size),pixels=ctx.createImageData(size,size);
  const strength=pile===3?.24:pile===8?.4:.52;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=index(x,y)*4;
    const nx=(height[index(x-1,y)]-height[index(x+1,y)])*strength;
    // The texture's V axis points up, canvas Y points down.
    const ny=(height[index(x,y+1)]-height[index(x,y-1)])*strength;
    const k=127.5/Math.sqrt(1+nx*nx+ny*ny);
    pixels.data[i]=127.5+k*nx;
    pixels.data[i+1]=127.5+k*ny;
    pixels.data[i+2]=127.5+k;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  // Carry a little root-to-tip contrast into the colour mipmaps at floor distance.
  const fibres=canvas(size),tones=fibres.createImageData(size,size);
  const mean=height.reduce((sum,h)=>sum+h,0)/height.length;
  for(let i=0;i<height.length;i++){
    const v=128+(height[i]-mean)*28;
    tones.data[4*i]=tones.data[4*i+1]=tones.data[4*i+2]=v;
    tones.data[4*i+3]=255;
  }
  fibres.putImageData(tones,0,0);
  return {normal:ctx.canvas,fibres:fibres.canvas};
}

// Twelve overlock stitches per 32 mm, following the perimeter around the corners.
function selvedge(){
  const ctx=canvas(96,64),pixels=ctx.createImageData(96,64);
  for(let y=0;y<64;y++)for(let x=0;x<96;x++){
    const i=4*(96*y+x);
    const cord=Math.cos((x+1.3*Math.sin(y*.11))*Math.PI/4);
    const yarn=Math.sin((x*.52+y)*Math.PI*.73);
    const shade=y<7?.67+y*.045:y>49?.54:y>45?.38:.98-(y-7)*.006;
    const v=y>60?125:(232+24*cord+12*yarn)*shade;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  return ctx.canvas;
}

// One pair of 256² canvases per supported pile length, shared across colours.
const naps=new Map();
export function fabricSurface(image,color,pile,previous){
  // Sample only the unbound centre of the selected portrait. No border or baked
  // shadow is repeated. The normal tile spans half this distance in each axis.
  const ctx=canvas(384);
  const scale=(image.naturalWidth||image.width)/800;
  ctx.drawImage(image,230*scale,430*scale,340*scale,340*scale,0,0,384,384);
  if(!naps.has(pile))naps.set(pile,nap(pile));
  const {normal,fibres}=naps.get(pile);
  ctx.globalCompositeOperation='soft-light';
  const half=ctx.canvas.width/2;
  for(const x of [0,half])for(const y of [0,half])ctx.drawImage(fibres,x,y,half,half);
  return {color,pile,face:ctx.canvas,normal,fibres,
    edge:previous?.edge??selvedge(),linen:previous?.linen??grain('linen').image};
}

function texture(image,wrap=T.RepeatWrapping,linear=false){
  const map=new T.CanvasTexture(image);
  map.wrapS=map.wrapT=wrap;
  map.anisotropy=2;
  if(!linear)map.colorSpace=T.SRGBColorSpace;
  return map;
}

// A full circle has no straight sections, only four equal arcs.
export const arcSteps=32;
const contour=[];
for(let q=0;q<4;q++){
  const sx=q===0||q===3?1:-1,sy=q<2?1:-1;
  for(let j=0;j<=arcSteps;j++){
    const a=(q+j/arcSteps)*Math.PI/2;
    contour.push({sx,sy,dx:Math.cos(a),dy:Math.sin(a),q,arc:a});
  }
}
// Duplicate just the seam vertex so the longitudinal UV never interpolates backwards.
contour.push({...contour[0],q:4,arc:2*Math.PI});

// Sweep a fixed cross section around a rounded rectangle. A row is
// [inset, depth below tips, outward normal angle in degrees, texture row or alpha].
function shell(parent,name,profile,material,cap=0){
  const side=name==='Binding',shadow=name==='Contact';
  const columns=contour.length,count=columns*profile.length+(cap?1:0);
  const geo=new T.BufferGeometry(),indices=[];
  const pos=new T.BufferAttribute(new Float32Array(count*3),3);
  const normal=new T.BufferAttribute(new Float32Array(count*3),3);
  const uv=new T.BufferAttribute(new Float32Array(count*2),2);
  const rgba=shadow?new T.BufferAttribute(new Float32Array(count*4),4):null;
  for(let r=0;r<profile.length;r++){
    const angle=profile[r][2]*Math.PI/180;
    for(let c=0;c<columns;c++){
      const i=r*columns+c,{dx,dy}=contour[c];
      normal.setXYZ(i,dx*Math.sin(angle),dy*Math.sin(angle),Math.cos(angle));
      if(shadow)rgba.setXYZW(i,1,1,1,profile[r][3]);
      if(r&&c){
        const prev=i-columns;
        indices.push(prev-1,i-1,i,prev-1,i,prev);
      }
    }
  }
  if(cap){
    const centre=count-1,start=cap===1?0:centre-columns;
    pos.setXYZ(centre,0,0,-profile[cap===1?0:profile.length-1][1]);
    normal.setXYZ(centre,0,0,cap);
    uv.setXY(centre,.5,side?.01:.5);
    for(let i=start;i<start+columns-1;i++){
      if(cap===1)indices.push(centre,i,i+1);
      else indices.push(centre,i+1,i);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position',pos);
  geo.setAttribute('normal',normal);
  if(shadow)geo.setAttribute('color',rgba);
  else geo.setAttribute('uv',uv);
  const mesh=new T.Mesh(geo,material);
  mesh.name=name;
  if(shadow)mesh.userData.shadow=true;
  parent.add(mesh);

  return (width,length,radiusMM=cornerRadius,frontScale=1)=>{
    const w=width-2*radiusMM,h=length-2*radiusMM;
    const runs=[0,w,w+h,2*w+h,2*(w+h)];
    for(let r=0;r<profile.length;r++){
      const [inset,z,angle,row]=profile[r];
      // Widen the top roll and its adjoining pile together, keeping the side and back fixed.
      const radius=radiusMM-inset*(angle<90?frontScale:1);
      for(let c=0;c<columns;c++){
        const i=r*columns+c,{sx,sy,dx,dy,q,arc}=contour[c];
        const x=sx*w/2+dx*radius,y=sy*h/2+dy*radius;
        pos.setXYZ(i,x,y,-z);
        if(side)uv.setXY(i,(runs[q]+arc*radiusMM)/stitchTileMM,1-row/64);
        else if(!shadow)uv.setXY(i,x/tileMM+.5,y/tileMM+.5);
      }
    }
    pos.needsUpdate=true;
    if(!shadow)uv.needsUpdate=true;
    geo.computeBoundingBox();geo.computeBoundingSphere();
  };
}

// Retain the stitched, woven underside for the freely rotating preview only.
function makeReverse(parent,surface,depth){
  const map=texture(surface.linen);
  map.repeat.set(2,2);
  const material=new T.MeshStandardMaterial({map,color:backing[surface.color],roughness:1});
  material.color.multiplyScalar(.52);
  const back=shell(parent,'Reverse',[[4,depth,180]],material,-1);
  const geo=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(contour.length*3),3);
  const distances=new T.BufferAttribute(new Float32Array(contour.length),1);
  geo.setAttribute('position',positions);
  geo.setAttribute('lineDistance',distances);
  const seam=new T.Line(geo,new T.LineDashedMaterial({color:0xc2b7ae,dashSize:4,gapSize:3}));
  parent.add(seam);
  return (width,length,radiusMM=cornerRadius)=>{
    back(width,length,radiusMM);
    const w=width-2*radiusMM,h=length-2*radiusMM;
    const runs=[0,w,w+h,2*w+h,2*(w+h)];
    for(let i=0;i<contour.length;i++){
      const {sx,sy,dx,dy,q,arc}=contour[i];
      positions.setXYZ(i,sx*w/2+dx*(radiusMM-9),
        sy*h/2+dy*(radiusMM-9),-depth-.1);
      distances.setX(i,runs[q]+arc*(radiusMM-9));
    }
    positions.needsUpdate=distances.needsUpdate=true;
    geo.computeBoundingSphere();
  };
}

export function makeFabric(parent,surface,mode='preview'){
  const {color,pile}=surface,depth=9+pile;
  const map=texture(surface.face,T.MirroredRepeatWrapping);
  const normalMap=texture(surface.normal,T.RepeatWrapping,true);
  normalMap.repeat.set(2,2);
  const pileMaterial=new T.MeshStandardMaterial({map,normalMap,roughness:pile===3?.88:pile===8?.94:.99});
  // Compensate for the warm studio lights only. Quick Look lights its own scene.
  if(mode!=='apple')pileMaterial.color.setRGB(1,1.05,1.16);
  const edgeMap=texture(surface.edge);
  edgeMap.wrapT=T.ClampToEdgeWrapping;
  const binding=new T.MeshStandardMaterial({map:edgeMap,color:backing[color],roughness:.91});
  const groove=1.6+pile*.55;
  const face=shell(parent,'Pile',[
    [11,0,0],[8,.12,7],[6,groove*.23,26],[5,groove*.65,57],[4.8,groove,77]
  ],pileMaterial,1);
  const edge=shell(parent,'Binding',[
    [4.8,groove,-58,0],[4,groove-1.1,-40,4],[2.8,groove-1.5,0,9],
    [1.2,groove-1,39,14],[.25,groove+.3,66,21],[0,groove+1.6,90,25],
    [0,depth-4,90,43],[.55,depth-3.1,125,46],[1.6,depth-2.7,90,49],
    [1.6,depth-1.2,90,57],[2.7,depth-.2,143,61],[4,depth,180,63]
  ],binding,mode==='preview'?0:-1);
  const reverse=mode==='preview'&&makeReverse(parent,surface,depth);
  // A translucent strip only around the foot, avoiding a full extra floor quad.
  const shadow=mode==='xr'&&shell(parent,'Contact',[
    [5,depth-.1,0,.57],[0,depth-.1,0,.42],[-3,depth-.1,0,.25],
    [-8,depth-.1,0,.12],[-16,depth-.1,0,.045],[-20-pile,depth-.1,0,0]
  ],new T.MeshBasicMaterial({color:0x241811,vertexColors:true,transparent:true,depthWrite:false}));
  return (width,length,radiusMM=cornerRadius,roundBinding=false)=>{
    // Match the portrait's 1.6% of radius, within the limits of the 4.8 mm profile.
    const frontScale=roundBinding?T.MathUtils.clamp(radiusMM*.016/4.8,1,3.5):1;
    binding.color.set(roundBinding&&color==='black'?'#777680':backing[color]);
    // Close the stitch pattern even while the straight runs shrink into a circle.
    const tiles=(2*(width+length-4*radiusMM)+2*Math.PI*radiusMM)/stitchTileMM;
    edgeMap.repeat.x=roundBinding?Math.round(tiles/frontScale)/tiles:1;
    face(width,length,radiusMM,frontScale);edge(width,length,radiusMM,frontScale);
    if(reverse)reverse(width,length,radiusMM);
    if(shadow)shadow(width,length,radiusMM);
  };
}
