import * as T from '../vendor/three.module.min.js';
import { cornerRadius, fabricSurface, makeFabric } from '../output/mobile-rugs/models/fabric.js';
import { buildParts, lightScene, tonePart } from '../output/mobile-rugs/models/parts.js';

// Use the same millimetre geometry, materials and toy colours as the room preview.
function placeToy(key, part, width, length, round) {
  if (round) {
    const angle = { tease: Math.PI / 2, scratch: 7 * Math.PI / 6, chase: -Math.PI / 6 }[key];
    const radius = Math.min(width * .31, width / 2 - 122);
    part.position.set(radius * Math.cos(angle), radius * Math.sin(angle), 0);
  } else {
    const x = key === 'chase' ? 1 : -1;
    const y = key === 'tease' ? 1 : -1;
    part.position.set(x * width * .245, y * length * .265, 0);
  }
}

export function createRugModel(view, onLoss, onRestore) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  canvas.setAttribute('aria-hidden', 'true');
  canvas.addEventListener('webglcontextlost', onLoss);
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
  const parts = {};
  let surface, fit, round;
  let lastWidth, lastLength, lastRadius;

  function configure(kit, image) {
    round = kit.shape === 'round';
    if (surface?.color !== kit.color || surface.pile !== kit.pile) {
      // Only a material change needs new textures. Size drags reuse the existing mesh.
      surface = fabricSurface(image, kit.color, kit.pile, surface);
      for (const mesh of fabric.children) {
        mesh.geometry.dispose();
        mesh.material.map?.dispose();
        mesh.material.normalMap?.dispose();
        mesh.material.dispose();
      }
      fabric.clear();
      fit = makeFabric(fabric, surface);
      // Reserve highlight detail on ivory silk under the studio key light.
      if (kit.color === 'milk') {
        const pile = fabric.getObjectByName('Pile').material;
        pile.color.multiplyScalar(.81);
        pile.normalScale.setScalar(1.3);
      }
      lastWidth = null;
    }
    const missing = kit.modules.filter(key => !parts[key]);
    if (missing.length) {
      Object.assign(parts, buildParts(missing));
      for (const key of missing) rug.add(parts[key]);
    }
    for (const [key, part] of Object.entries(parts)) {
      part.visible = kit.modules.includes(key);
      if (part.visible) tonePart(part, key, kit.tones[key]);
    }
  }

  function draw({ width, length, pitch, yaw, scale, centerX, w, h }) {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1, 1800 / Math.max(w, h));
    const pixelsX = Math.round(w * dpr);
    const pixelsY = Math.round(h * dpr);
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) renderer.setSize(pixelsX, pixelsY, false);
    const radius = round ? Math.min(width, length) / 2 : cornerRadius;
    if (lastWidth !== width || lastLength !== length || lastRadius !== radius) {
      fit(width, length, radius, round);
      lastWidth = width;
      lastLength = length;
      lastRadius = radius;
    }
    for (const [key, part] of Object.entries(parts)) {
      if (part.visible) placeToy(key, part, width, length, round);
    }
    camera.left = -centerX / scale;
    camera.right = (w - centerX) / scale;
    camera.top = h / (2 * scale);
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    rug.rotation.set(-pitch, yaw, 0, 'XYZ');
    renderer.render(scene, camera);
  }

  return { configure, draw };
}
