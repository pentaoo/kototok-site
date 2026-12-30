import * as T from '../vendor/three.module.min.js';
import { makeCat } from './kit-cat.js?v=cat-pet';
import { cornerRadius, fabricSurface, makeFabric } from '../output/mobile-rugs/models/fabric.js?v=mobile-fan';
import { buildParts, lightScene, tonePart } from '../output/mobile-rugs/models/parts.js';

// Keep the yarn at a constant physical scale in close-up. The broad nap
// and the individual tufts run in different directions to hide tile seams.
function finishPile(material, surface, bounds) {
  const relief = new T.CanvasTexture(surface.fibres);
  relief.wrapS = relief.wrapT = T.RepeatWrapping;
  relief.anisotropy = 4;
  material.addEventListener('dispose', () => relief.dispose());
  material.normalScale.setScalar(.85);
  if (surface.color === 'milk') material.color.multiplyScalar(.76);
  material.onBeforeCompile = shader => {
    shader.uniforms.tufts = { value: relief };
    shader.uniforms.rugBounds = { value: bounds };
    shader.uniforms.pileMM = { value: surface.pile };
    shader.fragmentShader = `
      uniform sampler2D tufts;
      uniform vec3 rugBounds;
      uniform float pileMM;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 uv = vMapUv - 0.5;
      vec2 brushed = mat2(.8, .6, -.6, .8) * uv;
      vec2 warp = sin(brushed.yx * 4.5 + sin(uv * 8.0)) * .046;
      vec2 yarn = uv + warp;
      vec3 dye = mix(texture2D(map, yarn + .5).rgb,
                     texture2D(map, brushed * .73 + .3).rgb, .46);
      float tuft = texture2D(tufts, yarn * 1.34).r - .5;
      float fluff = texture2D(tufts, brushed * 3.8).r - .5;
      float nap = texture2D(tufts, brushed * .21).r - .5;
      vec2 q = abs(uv * 256.) - rugBounds.xy + rugBounds.z;
      float edge = rugBounds.z - length(max(q, vec2(0.))) - min(max(q.x, q.y), 0.);
      float roll = smoothstep(4., 15. + pileMM, edge + tuft * pileMM);
      float sheen = .97 + .05 * sin(brushed.y * 2.2 + .4 * sin(uv.x * 4.));
      diffuseColor.rgb *= dye * sheen * mix(.75, 1., roll) *
        clamp(1. + tuft * .72 + fluff * .44 + nap * .42, .49, 1.36);
    `);
  };
}

export function createRugModel(view, portrait, catYaw, onLoss, onRestore) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  canvas.setAttribute('aria-hidden', 'true');
  canvas.addEventListener('webglcontextlost', () => {
    // A later colour switch must not dispose buffers from the lost context.
    clearFabric();
    surface = null;
    fit = null;
    onLoss();
  });
  canvas.addEventListener('webglcontextrestored', onRestore);
  view.append(canvas);

  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 12000);
  camera.position.z = 6000;
  lightScene(scene);
  const rug = new T.Group();
  const fabric = new T.Group();
  rug.add(fabric);
  scene.add(rug);
  const { cat, setDetail, setCoat, setPet } = makeCat(portrait);
  cat.rotation.z = catYaw;
  const parts = { cat: new T.Group() };
  parts.cat.add(cat);
  scene.add(parts.cat);
  const boundsMM = new T.Vector3();
  let surface, fit, round;
  let lastWidth, lastLength, lastRadius;

  function clearFabric() {
    for (const mesh of fabric.children) {
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.normalMap?.dispose();
      mesh.material.dispose();
    }
    fabric.clear();
  }

  function configure(kit, image, coat) {
    round = kit.shape === 'round';
    if (surface?.color !== kit.color || surface.pile !== kit.pile) {
      // Only a material change needs new textures. Size drags reuse the existing mesh.
      setCoat(coat);
      surface = fabricSurface(image, kit.color, kit.pile, surface);
      clearFabric();
      fit = makeFabric(fabric, surface);
      finishPile(fabric.getObjectByName('Pile').material, surface, boundsMM);
      lastWidth = null;
    }
    const missing = kit.modules.filter(key => !parts[key]);
    if (missing.length) {
      const toys = buildParts(missing);
      for (const key of missing) {
        // Keep the toy's own orientation inside a movable frame.
        const frame = new T.Group();
        frame.add(toys[key]);
        scene.add(frame);
        parts[key] = frame;
      }
    }
    for (const [key, part] of Object.entries(parts)) {
      if (key === 'cat') continue;
      part.visible = kit.modules.includes(key);
      if (part.visible) tonePart(part, key, kit.tones[key]);
    }
  }

  function draw({ width, length, pitch, yaw, scale, centerX, centerY, canvas: bounds, toys, zoom, active, pet }) {
    const { h } = bounds;
    const w = zoom > 1.03 ? bounds.full : bounds.w;
    const dpr = Math.min(active ? 1.25 : 2.5, window.devicePixelRatio || 1, 2400 / Math.max(w, h));
    const pixelsX = Math.round(w * dpr);
    const pixelsY = Math.round(h * dpr);
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) renderer.setSize(pixelsX, pixelsY, false);
    const radius = round ? Math.min(width, length) / 2 : cornerRadius;
    if (lastWidth !== width || lastLength !== length || lastRadius !== radius) {
      boundsMM.set(width / 2, length / 2, radius);
      fit(width, length, radius, round);
      lastWidth = width;
      lastLength = length;
      lastRadius = radius;
    }
    rug.rotation.set(-pitch, 0, yaw, 'XYZ');
    for (const [key, place] of Object.entries(toys)) {
      const part = parts[key];
      part.visible = !!place;
      if (!place) continue;
      if (place.u == null) {
        // A piece leaving the far edge falls behind the rug, without changing size.
        const depth = place.behind ? -3400 : place.held ? 4000 : 3400;
        part.position.set((place.x - centerX) / scale, (centerY - place.y) / scale, depth);
        part.rotation.set(-place.pitch, 0, place.yaw, 'XYZ');
      } else {
        part.position.set(place.u * width, place.v * length, 0).applyQuaternion(rug.quaternion);
        part.rotation.copy(rug.rotation);
      }
      part.scale.setScalar((place.factor ?? 1) * (place.lift ? 1.04 : 1));
    }
    setPet(pet);
    setDetail(active ? 0 : scale * parts.cat.scale.x * dpr * 500);
    camera.left = -(centerX + bounds.x) / scale;
    camera.right = camera.left + w / scale;
    camera.top = (centerY + bounds.y) / scale;
    camera.bottom = camera.top - h / scale;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  return { configure, draw };
}
