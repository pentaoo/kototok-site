import * as T from '../vendor/three.module.min.js';

// Coordinates are in the 512 × 768 portrait. Map each anatomical surface to its
// own patch of the coat, so rotating the cat never shows the face on its back.
const mm = 500 / 768;
const { sin, cos, PI, exp } = Math;
const point = (x, y, z) => new T.Vector3((x - 256) * mm, (384 - y) * mm, z * mm);

// One tile of random fibre densities. Use mipmaps so short hair resolves
// to the underlying coat instead of sparkling on small or distant cats.
function fibres() {
  const pixels = new Uint8Array(256 * 256);
  let seed = 407;
  for (let i = 0; i < pixels.length; i++) {
    seed = Math.imul(1664525, seed) + 1013904223;
    pixels[i] = seed >>> 24;
  }
  const texture = new T.DataTexture(pixels, 256, 256, T.RedFormat);
  texture.generateMipmaps = true;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Shadow and highlight colours in sRGB, with the portrait luminance at
// which they contribute equally. The black coat uses the original photo.
const palettes = {
  ginger: { shadow: 0x39170c, highlight: 0xff984d, midpoint: .038 },
  smoke: { shadow: 0x121929, highlight: 0xa0b3c8, midpoint: .055 },
  white: { shadow: 0x858a91, highlight: 0xfffcf3, midpoint: .012 },
};

function coat({ data, width, height }) {
  const map = new T.DataTexture(new Uint8Array(data.buffer), width, height);
  map.flipY = true;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  return new T.ShaderMaterial({
    uniforms: {
      portrait: { value: map }, fibres: { value: fibres() },
      shadow: { value: new T.Color() }, highlight: { value: new T.Color() },
      midpoint: { value: 0 },
    },
    vertexShader: `
      attribute vec2 grooming;
      varying vec2 st;
      varying vec3 n, p, axis;
      varying float face, layer;
      void main() {
        st = uv;
        p = position;
        n = normalMatrix * normal;
        axis = normal;
        face = grooming.x;
        layer = float(gl_InstanceID) * .25;
        vec3 comb = vec3(sin(p.y * .04) * .28, -.7, -.22);
        vec3 dir = normal + comb - normal * dot(normal, comb);
        vec3 shell = position + dir * layer * grooming.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(shell, 1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      varying vec3 n, p, axis;
      varying float face, layer;
      uniform sampler2D portrait;
      uniform sampler2D fibres;
      uniform vec3 shadow, highlight;
      uniform float midpoint;

      vec3 tintCoat(vec3 fur, vec2 px) {
        float luma = dot(fur, vec3(.3,.6,.1));
        vec3 tinted = mix(shadow, highlight, luma / (luma + midpoint));
        tinted = mix(tinted, vec3(1.), .32 * smoothstep(.035, .21, luma));
        if (face > .01) {
          // Align the mask with the tilted face in the source portrait.
          vec2 f = mat2(.882,-.471,.471,.882) * (px - vec2(222.,151.));
          float eye = length((vec2(abs(f.x + 2.5), f.y) - vec2(33.,-5.)) / vec2(16.,13.));
          float nose = length((f - vec2(-4.,39.)) / vec2(13.,10.));
          float ear = smoothstep(56.,90.,-f.y) * smoothstep(.006,.044,fur.r-fur.g);
          tinted = mix(tinted, tinted * vec3(1.,.53,.48), ear * face);
          vec3 pink = vec3(.9,.37,.33) * smoothstep(.002,.056,luma);
          tinted = mix(tinted, mix(fur, pink, highlight.r), (1. - smoothstep(.5,1.25,nose)) * face);
          tinted = mix(tinted, fur, (1. - smoothstep(.72,1.26,eye)) * face);
        }
        return tinted;
      }

      void main() {
        // Comb in local space, including the parts of the coat the camera
        // couldn't see in the portrait. All shells use the same root position.
        vec3 q = p + sin(p.yzx*.037 + sin(p.zxy*.023))*4. + sin(p*.125)*.38;
        vec3 w = axis * axis;
        w /= max(dot(w, vec3(1.)), .001);
        vec3 hairUV = q * vec3(.014, .0013, .014);
        float strand = dot(w, vec3(texture2D(fibres, hairUV.zy).r,
                                  texture2D(fibres, hairUV.xz).r,
                                  texture2D(fibres, hairUV.xy).r));
        vec4 texel = texture2D(portrait, st);
        vec3 fur = mix(vec3(.017, .012, .011), texel.rgb, texel.a);
        // Blend the shoulder, tail and neck into a continuous dark undercoat.
        vec2 patchUV = vec2(.68,.49) + .154 * sin(vec2(q.x+q.z*.7, q.y+q.z*.48)*.006);
        vec3 undercoat = texture2D(portrait, patchUV).rgb;
        fur = mix(mix(undercoat, fur * (.1 / (.1 + fur.r)), .48), fur, face);
        vec2 px = vec2(st.x*512., (1.-st.y)*768.);
        if (midpoint > 0.) fur = tintCoat(fur, px);
        float grain = (strand-.5) * .92 + (texture2D(fibres, hairUV.xy*.43).r-.5)*.31;
        vec3 N = normalize(n);
        float key = max(dot(N, vec3(-.58, .65, .49)), 0.);
        float rim = pow(1. - clamp(N.z, 0., 1.), 3.);
        float occlusion = mix(.46, 1., smoothstep(0., 52., p.z));
        // Finer guard hairs catch the light over the dense, matte undercoat.
        float tips = smoothstep(.58, .91, strand);
        fur *= 1. + (grain + layer*.08) * (1. - face*.96);
        fur += vec3(.009,.007,.005) * tips * (.18 + key*.65 + rim) * (1. - face);
        // Keep the catchlights tied to the eyes in the portrait as the head turns.
        vec2 eye = px - (px.x < 221. ? vec2(193.,129.) : vec2(249.,162.));
        float glint = length(eye + vec2(2.6,3.6));
        float aa = max(.5, fwidth(glint));
        if (layer > 0. && strand < .40 + .4 * layer) discard;
        vec3 lit = fur * (.75 + key * .7) + vec3(.056,.042,.037) * rim * (.19 + key);
        if (midpoint > 0.) lit /= 1. + .21 * lit;
        lit += vec3(.75,.8,.85) * face * (1. - smoothstep(1.15-aa, 1.15+aa, glint)) / max(1.,aa);
        gl_FragColor = vec4(lit * occlusion, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

// Sweep smoothly varying cross sections through the shoulders, paws and tail.
function spline(stations, t) {
  const d = t * (stations.length - 1), i = Math.min(stations.length - 2, Math.floor(d));
  const u = d - i;
  const a = stations[Math.max(0, i - 1)], b = stations[i], c = stations[i + 1];
  const e = stations[Math.min(stations.length - 1, i + 2)];
  return b.map((x, j) => x + .5 * u * ((c[j] - a[j]) + u * ((2*a[j] - 5*x + 4*c[j] - e[j])
    + u * (3*(x - c[j]) + e[j] - a[j]))));
}

function catGeometry() {
  const positions = [], uv = [], indices = [], grooming = [];
  function finish() {
    const geometry = new T.InstancedBufferGeometry();
    geometry.instanceCount = 1;
    geometry.setAttribute('grooming', new T.Float32BufferAttribute(grooming, 2));
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    grooming.length = positions.length = uv.length = indices.length = 0;
    return geometry;
  }
  function surface(rows, cols, sample, closed = true) {
    const start = positions.length / 3;
    const stride = closed ? cols : cols + 1;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < stride; j++) {
        const [p, x, y, face = 0, nap = 3.8] = sample(i / rows, j / cols);
        grooming.push(face, nap);
        positions.push(p.x, p.y, p.z);
        uv.push(x / 512, 1 - y / 768);
        if (i === rows || j === cols) continue;
        const a = start + i * stride + j, b = start + i * stride + (j + 1) % stride;
        indices.push(a, b, a + stride, b, b + stride, a + stride);
      }
    }
  }

  // Each row specifies centre x, y, height, and the two radii of the section.
  function sweep(stations, segments, sides, skin, straight = false) {
    let x, y, z, r, h, dx, dy;
    surface(segments, sides, (t, f) => {
      if (f === 0) {
        [x, y, z, r, h] = spline(stations, t);
        const [x0, y0] = spline(stations, Math.max(0, t - .001));
        const [x1, y1] = spline(stations, Math.min(1, t + .001));
        const a = straight ? 0 : Math.atan2(x1 - x0, y1 - y0);
        dx = cos(a); dy = -sin(a);
      }
      const angle = 2 * PI * f;
      const offset = r * cos(angle);
      const vertex = point(x + dx * offset, y + dy * offset, Math.max(1, z + h * sin(angle)));
      return [vertex, ...skin(t, cos(angle), x, y, offset * dx, offset * dy)];
    });
  }
  // Chest, waist and pelvis. The underside flattens where it rests on the pile.
  sweep([[262,99,115,0,0],[272,132,113,91,74],[292,201,109,130,109],
    [330,290,111,143,113],[357,377,107,142,107],[353,454,113,147,117],
    [335,547,105,136,110],[315,612,83,106,81],[303,649,63,64,52],
    [299,666,61,0,0]], 40, 48, (t, q, x, y, dx) =>
      [x + dx * .91 + Math.max(0, (300 - y) * .36), Math.max(176, .74*y+96)], true);
  const limb = (t, q, x, y, dx, dy) => [x + dx * .74, y + dy * .74];
  // Front legs and rounded paws.
  sweep([[271,173,89,0,0],[227,196,77,68,66],[166,244,53,47,49],
    [95,276,32,33,34],[41,289,29,30,30],[17,297,28,23,24],[6,299,26,0,0]],
    18, 16, (t,q,x,y,dx,dy) => [x + dx * .7, Math.max(y + dy * .7, 232)]);
  sweep([[345,220,113,0,0],[303,230,124,72,73],[240,257,86,54,55],
    [190,293,49,37,39],[162,329,32,31,33],[149,349,29,23,25],[141,357,26,0,0]],
    20, 18, limb);
  // Far foot, folded thigh and near foot.
  sweep([[388,493,62,0,0],[338,532,62,65,58],[258,567,40,41,39],
    [177,570,30,30,31],[134,578,29,25,25],[113,582,28,0,0]], 14, 16, limb);
  sweep([[344,394,106,0,0],[315,431,123,90,86],[299,492,113,107,108],
    [303,554,99,99,95],[307,604,81,66,57],[310,626,63,0,0]], 20, 24, limb, true);
  sweep([[355,564,84,0,0],[314,595,89,64,63],[246,613,70,40,40],
    [179,609,63,30,30],[137,615,55,26,28],[118,624,52,0,0]], 16, 16, limb);
  sweep([[408,482,71,0,0],[429,528,72,53,52],[406,594,61,62,63],
    [368,649,56,56,57],[298,691,56,61,59],[217,708,51,53,54],
    [148,692,48,49,51],[114,657,44,39,40],[108,622,33,25,28],[118,603,31,0,0]],
    52, 28, limb);

  // The head has a separate local frame. Its brow and muzzle face the camera
  // in the opening view, but the entire frame turns with the rug.
  const body = finish();
  const a = .60, b = .91;
  const U = new T.Vector3(cos(a), -sin(a), 0);
  const V = new T.Vector3(sin(a)*cos(b), cos(a)*cos(b), sin(b));
  const N = new T.Vector3().crossVectors(U, V);
  const face = (x, y, z) => point(206, 194, 211)
    .addScaledVector(U, x*mm*1.11).addScaledVector(V, y*mm*1.11).addScaledVector(N, z*mm*1.11);
  const portrait = (x,y) => [222 + x*cos(.49) - y*sin(.49), 151 + x*sin(.49) + y*cos(.49)];
  const bump = (x,y,w,h) => exp(-((x/w)**2 + (y/h)**2));
  for (const side of [1, -1]) {
    surface(40, 44, (v, u) => {
      const lat = (v - .5) * PI, lon = PI * (u - .5);
      const x = side * 91 * sin(lon) * cos(lat), y = 91 * sin(lat);
      let z = side * 86 * cos(lon) * cos(lat);
      if (side > 0) {
        const muzzle = 30*bump(x+5,y+45,38,26) + 9*bump(x+5,y+39,14,20) + 10*bump(Math.abs(x+5)-14,y+50,17,17);
        const eyes = 6*bump(Math.abs(x)-32,y-4,18,14);
        z += (muzzle - eyes) * cos(lon) * cos(lat);
      }
      const tex = side > 0 ? portrait(x, -y) : [352 + x, 328 - y];
      const mask = side < 0 ? 0 : T.MathUtils.smoothstep(z, 16, 61);
      return [face(x,y,z), ...tex, mask, (1 - mask) * 3];
    }, false);
  }
  for (const side of [-1, 1]) {
    // Concave ear cups with a rolled outer edge and darker reverse.
    surface(11, 20, (v, u) => {
      const angle = u * 2 * PI;
      const r = (1-v) ** .63;
      const x = side * (44 + 40*v) + 41*r*sin(angle);
      const y = 19 + 102*v;
      const z = 22 - 26*v + r * (27*cos(angle) - 18*Math.max(0,cos(angle))**4);
      return [face(x,y,z), ...portrait(x*.95,-y*.95), Math.max(0,cos(angle)) * .8, 2.3];
    });
  }
  const head = finish();
  // Fade the tips and vary each arc so the whiskers stay fine at close range.
  const strands = [], colors = [];
  function whisker(root, bend, tip, opacity) {
    const points = new T.QuadraticBezierCurve3(root, bend, tip).getPoints(12);
    for (let j = 0; j < 12; j++) {
      for (const k of [j, j + 1]) {
        strands.push(points[k]);
        colors.push(1, .84, .68, opacity * (1 - (k / 12) ** 2));
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const fan = sin(i*7.5 + side);
      whisker(face(18*side-5,-38-i*2,100),
        face((70+2*i)*side,-21-i*6,119-i),
        face((132+16*fan)*side,-28-i*12+fan*5,87+fan*9), .23+.09*fan);
    }
    for (let i = 0; i < 3; i++) {
      whisker(face(33*side,24,75), face((46+8*i)*side,63,109),
        face((55+21*i)*side,94-15*i,102), .14);
    }
  }
  const whiskers = new T.BufferGeometry().setFromPoints(strands);
  whiskers.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  return { body, head, whiskers };
}

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.scale(.25,.25);
  ctx.translate(130,134);
  // Radial falloff also works on WebKit without canvas filter support.
  const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  soft.addColorStop(0, '#21150eec');
  soft.addColorStop(.54, '#25170fc4');
  soft.addColorStop(.78, '#34211855');
  soft.addColorStop(1, '#34211800');
  ctx.fillStyle = soft;
  for (const [x,y,rx,ry,a] of [[346,394,209,341,-.16],[256,220,197,165,.2],
    [123,272,165,68,-.31],[46,294,63,43,-.26],[193,292,139,61,-.85],[164,329,55,47,-.8],
    [262,592,196,79,.05],[249,694,195,90,-.06],[389,599,96,169,.49],[130,671,81,73,0]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(rx, ry);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const shadow = new T.Mesh(new T.PlaneGeometry(768*mm,1024*mm),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: .65 }));
  shadow.position.z = .4;
  return shadow;
}

export function makeCat(portrait) {
  const { body, head, whiskers } = catGeometry();
  const cat = new T.Group();
  // Detailed silhouette only in close-up. No new meshes or shader switches
  // when crossing a level of detail, and no extra draw calls for the shells.
  function setDetail(pixels) {
    body.instanceCount = head.instanceCount = pixels > 850 ? 5 : pixels > 480 ? 3 : 1;
  }
  const fur = coat(portrait);
  function setCoat(name) {
    const palette = palettes[name];
    fur.uniforms.midpoint.value = palette?.midpoint ?? 0;
    if (!palette) return;
    fur.uniforms.shadow.value.setHex(palette.shadow);
    fur.uniforms.highlight.value.setHex(palette.highlight);
  }
  // Tilt around the base of the skull. Whiskers, ears and muzzle share a
  // pivot while the paws and the contact shadow stay planted on the rug.
  const neck = new T.Group();
  const pivot = point(219, 204, 194);
  const axis = new T.Vector3(-.82, -.37, .57).normalize();
  neck.position.copy(pivot);
  neck.add(new T.Mesh(head, fur), new T.LineSegments(whiskers,
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })));
  for (const part of neck.children) part.position.copy(pivot).negate();
  function setPet(amount) {
    neck.quaternion.setFromAxisAngle(axis, .29 * amount);
    neck.position.z = pivot.z + 7 * amount;
  }
  cat.add(contactShadow(), new T.Mesh(body, fur), neck);
  return { cat, setDetail, setCoat, setPet };
}
