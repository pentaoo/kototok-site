// Lay out the first paint, the WebGL scene and the scale reference in the same units.
function createKitView(dialog, preview) {
  const view = dialog.querySelector('#kit-view');
  const cat = view.querySelector('.scale-cat');
  const turn = dialog.querySelector('#rotate-kit');
  const motion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const catLength = 500; // Approximate nose-to-rump length in millimetres.
  const catWidth = catLength * 2 / 3;
  const home = { pitch: .24, yaw: .09 };
  const pose = { ...home };
  const target = { ...home };
  let kit, model, loading, dragging;
  let ready = false;
  let lost = false;
  let frame = 0;
  let lastTime = 0;
  let w, h;

  function draw() {
    if (!w || !h || !dialog.open) return;
    const { width, length, pitch, yaw } = pose;
    // At an oblique angle the long diagonal and the arc of the hanging toy
    // can project outside the overhead footprint. Keep both in the viewport.
    const sy = Math.abs(Math.sin(yaw));
    const sp = Math.abs(Math.sin(pitch));
    const cy = Math.abs(Math.cos(yaw));
    const cp = Math.abs(Math.cos(pitch));
    const height = kit.modules.includes('tease') ? 188 : kit.modules.includes('scratch') ? 108 : 52;
    const depth = Math.max(width * .5 * sy + 25 * cy, (width * .245 + 111) * sy + height * cy);
    const across = Math.max(width, width * cy + 50 * sy, (width * .49 + 222) * cy + height * 2 * sy);
    const along = Math.max(length, length * cp + 2 * depth * sp);
    const gap = Math.min(34, w * .045);
    const scale = Math.min((w - gap) / (across + catWidth), h / along);
    const centerX = (w - gap - catWidth * scale) / 2;
    view.style.setProperty('--center', centerX + 'px');
    preview.style.width = width * scale + 'px';
    preview.style.height = length * scale + 'px';
    cat.style.height = catLength * scale + 'px';
    cat.style.left = centerX + across * scale / 2 + gap + 'px';
    cat.style.top = (h + (length - catLength) * scale * .56) / 2 + 'px';
    if (ready) model.draw({ ...pose, w, h, scale, centerX });
  }

  function measure() {
    w = view.clientWidth;
    h = view.clientHeight;
    if (kit) draw();
  }
  new ResizeObserver(measure).observe(view);

  function tick(time) {
    frame = 0;
    if (!dialog.open) return;
    const elapsed = Math.min(60, Math.max(1, time - lastTime));
    lastTime = time;
    let moving = false;
    for (const key of Object.keys(target)) {
      const resize = key === 'width' || key === 'length';
      const difference = target[key] - pose[key];
      if (motion.matches || Math.abs(difference) < (resize ? .5 : .001)) {
        pose[key] = target[key];
      } else {
        const duration = resize ? 92 : dragging ? 32 : 85;
        pose[key] += difference * (1 - Math.exp(-elapsed / duration));
        moving = true;
      }
    }
    draw();
    if (moving) frame = requestAnimationFrame(tick);
  }
  function schedule() {
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function setReady(value) {
    ready = value;
    view.classList.toggle('has-model', ready);
    turn.hidden = !ready;
    if (ready) {
      preview.tabIndex = 0;
      preview.title = 'Вращайте мышью или стрелками. Двойной щелчок вернёт исходный вид';
    } else {
      preview.removeAttribute('tabindex');
      preview.removeAttribute('title');
    }
  }

  // Keep the portrait available during loading, on older devices and on context loss.
  async function load() {
    const { createRugModel } = await import('./rug-model.js');
    model = createRugModel(view, () => {
      lost = true;
      setReady(false);
    }, () => {
      lost = false;
      if (dialog.open) update(kit);
    });
  }
  function update(next, opening = false) {
    kit = next;
    target.width = next.widthCm * 10;
    target.length = next.lengthCm * 10;
    if (opening) {
      Object.assign(target, home);
      Object.assign(pose, target);
      setReady(false);
      measure();
    }
    if (!model) {
      if (!loading) loading = load().then(() => {
        if (model && dialog.open) update(kit);
      }).catch(() => setReady(false));
    } else if (!lost && kit.color !== 'sunset') {
      const image = preview.querySelector('img.current');
      if (image.naturalWidth) {
        model.configure(kit, image);
        setReady(true);
      } else {
        setReady(false);
        image.decode().then(() => {
          if (kit === next && dialog.open) update(kit);
        }).catch(() => { /* Keep the fallback if the texture failed. */ });
      }
    } else setReady(false);
    schedule();
  }

  function rotate(yaw, pitch) {
    target.yaw = yaw;
    target.pitch = Math.min(1.2, Math.max(-1.2, pitch));
    schedule();
  }
  function reset() {
    // Retrace the shortest arc even after several full turns.
    pose.yaw -= Math.round((pose.yaw - home.yaw) / (2 * Math.PI)) * 2 * Math.PI;
    rotate(home.yaw, home.pitch);
  }
  turn.addEventListener('click', () => {
    if (Math.abs(target.yaw - home.yaw) + Math.abs(target.pitch - home.pitch) < .01) rotate(-.72, .68);
    else reset();
  });
  preview.addEventListener('dblclick', reset);
  preview.addEventListener('keydown', event => {
    const step = event.shiftKey ? Math.PI / 4 : Math.PI / 12;
    switch (event.key) {
      case 'ArrowLeft': rotate(target.yaw - step, target.pitch); break;
      case 'ArrowRight': rotate(target.yaw + step, target.pitch); break;
      case 'ArrowDown': rotate(target.yaw, target.pitch - step); break;
      case 'ArrowUp': rotate(target.yaw, target.pitch + step); break;
      case 'Home': reset(); break;
      default: return;
    }
    event.preventDefault();
  });
  preview.addEventListener('pointerdown', event => {
    if (!ready || !event.isPrimary || event.button) return;
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, ...pose };
    preview.setPointerCapture(event.pointerId);
  });
  preview.addEventListener('pointermove', event => {
    if (event.pointerId !== dragging?.id) return;
    const sensitivity = Math.PI / Math.min(440, w);
    rotate(dragging.yaw + (event.clientX - dragging.x) * sensitivity,
      dragging.pitch - (event.clientY - dragging.y) * sensitivity);
  });
  function release(event) {
    if (dragging?.id === event.pointerId) dragging = null;
  }
  preview.addEventListener('lostpointercapture', release);
  preview.addEventListener('pointercancel', release);
  preview.addEventListener('pointerup', release);
  dialog.addEventListener('close', () => {
    dragging = null;
    cancelAnimationFrame(frame);
    frame = 0;
  });
  return { update };
}
