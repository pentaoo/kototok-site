// The flat fallback, WebGL objects and pointer targets share one projection.
function createKitView(dialog, preview, toyPreview) {
  const view = dialog.querySelector('#kit-view');
  const CAT_YAW = 1.03;
  const TURN = 2 * Math.PI;
  // The opening view is already foreshortened. Towards the viewer, release
  // just before the rug looks face-on (95% of its full projected depth).
  const NEAR_SLIDE_PITCH = Math.acos(.95);
  const FAR_SLIDE_PITCH = KIT_HOME.pitch + 75 * Math.PI / 180;
  const cat = view.querySelector('.scale-cat');
  // The flat portrait and the 3D model always use the same coat for a rug.
  const coats = {
    milk: { id: 'black', name: 'Чёрный' },
    clover: { id: 'ginger', name: 'Рыжий' },
    lavender: { id: 'smoke', name: 'Дымчато-серый' },
    black: { id: 'white', name: 'Белый' },
    sunset: { id: 'chocolate', name: 'Шоколадный' },
  };
  const motion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const zoomButtons = dialog.querySelectorAll('[data-zoom]');
  const resetButton = dialog.querySelector('#reset-kit');
  const footer = dialog.querySelector('.kit-footer');
  const home = { ...KIT_HOME };
  const pose = { ...home };
  const target = { ...home };
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  let kit, model, loading, dragging, pinch, layout;
  let ready = false;
  let lost = false;
  let frame = 0;
  let lastTime = 0;
  let w, h, canvas;
  const pointers = new Map();
  // Keep fallen accessories off screen even if toggled off and on again.
  const fallen = new Set();
  const spawnDuration = 260;
  let recallMs = 0;
  let pawTimer;
  const hint = 'Перетаскивайте или двигайте стрелками. Двойной щелчок или Home вернёт на место';
  cat.title = hint;
  const pieces = { cat: { element: cat } };

  function syncPieces() {
    for (const key of Object.keys(pieces)) {
      if (key === 'cat' || kit.modules.includes(key)) continue;
      pieces[key].element.remove();
      delete pieces[key];
      if (dragging?.key === key) cancelDrag();
    }
    for (const key of kit.modules) {
      const { name, src } = toyPreview(key, kit.tones[key]);
      if (!pieces[key]) {
        // The same handle works above the canvas and with the flat image fallback.
        const element = document.createElement('div');
        element.dataset.piece = key;
        element.tabIndex = 0;
        element.title = hint;
        element.setAttribute('role', 'img');
        element.setAttribute('aria-label', name);
        const image = new Image();
        image.alt = '';
        image.draggable = false;
        element.append(image);
        view.append(element);
        pieces[key] = { element, image };
        if (fallen.size) fallen.add(key);
      }
      const { image } = pieces[key];
      if (image.getAttribute('src') !== src) image.src = src;
    }
  }

  function constrain(piece, point) {
    return {
      x: clamp(point.x, piece.width / 2, w - piece.width / 2),
      y: clamp(point.y, piece.height / 2, h - piece.height / 2),
    };
  }

  function startSlide(direction) {
    recallMs = 0;
    footer.classList.remove('recalling');
    for (const [key, piece] of Object.entries(pieces)) {
      if (key === dragging?.key || fallen.has(key)) continue;
      fallen.add(key);
      piece.position = { ...(piece.anchor || layout.initial(key)) };
      piece.fall = { direction, speed: 0, pitch: home.pitch, yaw: home.yaw };
    }
  }

  function placePiece(key, dt) {
    const piece = pieces[key];
    const { element } = piece;
    const { scale, initial, project, toScreen } = layout;
    const held = dragging?.key === key && dragging.moved;
    const size = key === 'cat' ? 500 : key === 'chase' ? 214 : 250;
    if (piece.fall) {
      if (motion.matches) piece.fall = null;
      else stepKitFall(piece, layout, pose, dt, canvas.h - canvas.y, size);
    }
    const dropped = fallen.has(key);
    element.hidden = (dropped && !piece.fall) || recallMs >= spawnDuration;
    if (element.hidden) return null;
    const anchor = piece.position || initial(key);
    piece.anchor = anchor;
    const free = held || anchor.u == null;
    const airborne = dropped && free;
    const angle = held ? dragging.orientation : piece.fall || home;
    const pitch = free ? angle.pitch : pose.pitch;
    const yaw = free ? angle.yaw : pose.yaw;
    const zoom = airborne ? 1 : pose.zoom;
    const unit = airborne ? piece.fall.scale * piece.fall.factor : scale * layout.pieceFactor;
    const factor = airborne ? unit / (scale * pose.zoom) : layout.pieceFactor;
    piece.height = size * unit;
    piece.width = key === 'cat' ? piece.height * 2 / 3 : piece.height;
    if (key === 'cat' && ready) {
      const a = yaw + CAT_YAW;
      piece.width = Math.hypot(300 * Math.cos(a), 490 * Math.sin(a)) * unit;
      piece.height = Math.hypot(300 * Math.sin(a) * Math.cos(pitch),
        490 * Math.cos(a) * Math.cos(pitch), 205 * Math.sin(pitch)) * unit;
    }
    const point = held ? layout.fromScreen(dragging.x, dragging.y) : project(anchor);
    const base = free && !airborne ? constrain(piece, point) : point;
    piece.x = base.x;
    piece.y = base.y;
    const screen = airborne ? base : toScreen(base.x, base.y);
    // Put the handle over the raised arc as well as its base at low angles.
    const rise = key === 'cat' ? 185 : key === 'tease' ? 156 : key === 'scratch' ? 88 : 38;
    const lift = ready ? Math.sin(pitch) * rise * unit / 2 : 0;
    element.style.width = piece.width * zoom + 'px';
    element.style.height = piece.height * zoom + 'px';
    element.style.left = screen.x + 'px';
    element.style.top = screen.y - lift * zoom + 'px';
    // Objects behind the rug or options panel must not intercept a new drag.
    const outside = screen.x < -canvas.x || screen.x > w + canvas.x ||
      screen.y < -canvas.y || screen.y > canvas.h - canvas.y;
    const behind = !free && layout.tilt < 0;
    element.toggleAttribute('inert', dropped || recallMs > 0 || behind || outside && !held);
    if (recallMs > 0) {
      // A small overshoot as each 3D object settles on its own anchor.
      const t = recallMs / spawnDuration;
      return { ...anchor, factor: factor * (1 - t * t * (2.2 * t - 1.2)) };
    }
    if (!free) return { ...anchor, factor };
    return { ...screen, pitch, yaw, held, behind: airborne && piece.fall.behind,
      factor, lift: held && !motion.matches };
  }

  function draw(dt = 0, active = false) {
    if (!w || !h || !dialog.open) return;
    const wasCompact = layout?.pieceFactor < 1;
    layout = kitLayout(pose, w, h, kit.shape === 'round', ready, canvas);
    const coat = coats[kit.color];
    const compact = layout.pieceFactor < 1;
    if (cat.dataset.coat !== coat.id || wasCompact !== compact) {
      cat.dataset.coat = coat.id;
      cat.setAttribute('aria-label', coat.name + (compact
        ? ' кот, показан уменьшенным' : ' кот длиной около 50 см для сравнения с ковром'));
    }
    const { centerX, centerY, scale, across, along } = layout;
    const magnified = scale * pose.zoom;
    view.classList.toggle('zoomed', pose.zoom > 1.03);
    view.style.setProperty('--center', centerX + 'px');
    view.style.setProperty('--mid', centerY + 'px');
    preview.style.width = across * magnified + 'px';
    preview.style.height = (ready ? Math.max(44, along * magnified) : along * magnified) + 'px';
    const toys = { cat: placePiece('cat', dt) };
    const showCall = fallen.has('cat') && toys.cat?.u == null;
    if (showCall) resetButton.classList.add('has-fallen');
    for (const key of kit.modules) toys[key] = placePiece(key, dt);
    if (ready) model.draw({ ...pose, canvas, scale: magnified, centerX, centerY, toys, active });
  }

  function measure() {
    w = view.clientWidth;
    h = view.clientHeight;
    const stage = view.parentElement;
    canvas = { w: stage.clientWidth, full: dialog.clientWidth, h: stage.clientHeight, x: view.offsetLeft, y: view.offsetTop };
    view.style.setProperty('--canvas-left', -canvas.x + 'px');
    view.style.setProperty('--canvas-top', -canvas.y + 'px');
    if (kit) draw();
  }
  new ResizeObserver(measure).observe(view);

  // Count outward crossings, including turns skipped between frames. Round
  // off floating point error at the boundary reached by 15° keyboard steps.
  function slideTurn(pitch, direction) {
    const edge = direction < 0 ? NEAR_SLIDE_PITCH : FAR_SLIDE_PITCH;
    return Math.floor(((pitch - edge) * direction + 1e-10) / TURN);
  }

  function tick(time) {
    frame = 0;
    if (!dialog.open) return;
    const elapsed = clamp(time - lastTime, 1, 50);
    lastTime = time;
    let moving = false;
    const previousPitch = pose.pitch;
    for (const key of Object.keys(target)) {
      const resize = key === 'width' || key === 'length';
      const difference = target[key] - pose[key];
      if (motion.matches || pinch || Math.abs(difference) < (resize ? .5 : .0005)) {
        pose[key] = target[key];
      } else {
        const duration = resize ? 92 : dragging ? 32 : 85;
        pose[key] += difference * (1 - Math.exp(-elapsed / duration));
        moving = true;
      }
    }
    if (ready && !fallen.size && pose.pitch !== previousPitch) {
      const direction = Math.sign(pose.pitch - previousPitch);
      if (slideTurn(pose.pitch, direction) > slideTurn(previousPitch, direction)) startSlide(direction);
    }
    recallMs = motion.matches ? 0 : Math.max(0, recallMs - elapsed);
    const animating = moving || recallMs > 0 || pose.zoom !== target.zoom ||
      Object.values(pieces).some(piece => piece.fall);
    draw(elapsed / 1000, !!(animating || dragging || pinch));
    if (animating) frame = requestAnimationFrame(tick);
  }
  function schedule() {
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function setReady(value) {
    ready = value;
    view.classList.toggle('has-model', ready);
    preview.tabIndex = 0;
    preview.title = ready
      ? 'Тяните в любую сторону или нажимайте стрелки, чтобы вращать ковёр. При сильном наклоне к себе или от себя кот и игрушки соскользнут. Масштаб меняется колёсиком или двумя пальцами'
      : 'Приближайте колёсиком или двумя пальцами';
  }

  // A decoded, hidden image can still give WebGL an empty texture. Keep a
  // checked copy of the pixels for the first draw and for context restoration.
  async function readPortrait(photo) {
    photo.loading = 'eager';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function read(source) {
      canvas.width = source.naturalWidth || source.width;
      canvas.height = source.naturalHeight || source.height;
      ctx.drawImage(source, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // The eyes in the upper third have bright, opaque highlights.
      const { data } = pixels;
      for (let i = 0; i < data.length / 3; i += 4) {
        if (data[i] > 120 && data[i + 3] > 200) return pixels;
      }
    }
    const portrait = await photo.decode().then(() => read(photo), () => null);
    if (portrait) return portrait;

    // Retry independently if the browser failed to decode or returned a blank frame.
    const response = await fetch(photo.currentSrc || photo.src, { cache: 'force-cache' });
    const bitmap = await createImageBitmap(await response.blob());
    try {
      const retry = read(bitmap);
      if (!retry) throw new Error('Empty cat portrait');
      return retry;
    } finally {
      bitmap.close();
    }
  }

  // Keep the portrait available during loading, on older devices and on context loss.
  async function load() {
    const photo = cat.querySelector('img');
    const [{ createRugModel }, portrait] = await Promise.all([
      import('./rug-model.js?v=piece-scale'), readPortrait(photo),
    ]);
    model = createRugModel(view, portrait, CAT_YAW, () => {
      lost = true;
      setReady(false);
      schedule();
    }, () => {
      lost = false;
      if (dialog.open) update(kit);
    });
  }
  function prepare() {
    if (!loading) loading = load().then(() => {
      if (model && dialog.open) update(kit);
    }).catch(() => {
      loading = null;
      setReady(false);
    });
  }
  function resize(next) {
    // Interpolate a single diameter when switching to a round rug.
    if (next.shape === 'round' && kit?.shape === 'rect') pose.width = pose.length;
    kit = next;
    target.width = next.widthCm * 10;
    target.length = next.lengthCm * 10;
    schedule();
  }
  function update(next, opening = false) {
    const coat = coats[next.color];
    resize(next);
    syncPieces();
    if (opening) {
      restorePieces();
      home.yaw = kit.shape === 'round' ? 0 : KIT_HOME.yaw;
      Object.assign(target, home);
      Object.assign(pose, target);
      updateZoomButtons();
      setReady(false);
      measure();
    }
    if (!model) prepare();
    else if (!lost && kit.color !== 'sunset') {
      const image = preview.querySelector('img.current');
      if (image.complete && image.naturalWidth) {
        model.configure(kit, image, coat.id);
        setReady(true);
      } else {
        setReady(false);
        image.decode().then(() => {
          if (kit === next && dialog.open) update(kit);
        }).catch(() => { /* Keep the fallback if the texture failed. */ });
      }
    } else setReady(false);
  }

  function rotate(yaw, pitch) {
    if (!ready) return;
    target.yaw = yaw;
    target.pitch = pitch;
    schedule();
  }

  function restorePieces() {
    recallMs = 0;
    clearTimeout(pawTimer);
    footer.classList.remove('recalling');
    fallen.clear();
    resetButton.classList.remove('has-fallen');
    for (const piece of Object.values(pieces)) piece.position = piece.fall = null;
  }
  function reset() {
    const recall = fallen.size > 0;
    cancelDrag();
    if (document.activeElement === resetButton) preview.focus({ preventScroll: true });
    restorePieces();
    Object.assign(target, home);
    if (recall) {
      target.yaw = 0;
      // Let the rug turn level before the pieces appear, using the same render loop.
      if (!motion.matches) recallMs = 180 + spawnDuration;
      // With reduced motion show only a brief change of colour.
      footer.classList.add('recalling');
      pawTimer = setTimeout(() => footer.classList.remove('recalling'), recallMs || 220);
    }
    // Return by the shortest arc, even after several full turns.
    for (const axis of ['yaw', 'pitch']) {
      pose[axis] -= Math.round((pose[axis] - target[axis]) / TURN) * TURN;
    }
    updateZoomButtons();
    schedule();
  }
  function updateZoomButtons() {
    for (const button of zoomButtons) button.disabled = button.dataset.zoom === '1' ? target.zoom >= 6 : target.zoom <= 1;
  }
  function zoomTo(next, x = layout.cx, y = layout.cy) {
    next = clamp(next, 1, 6);
    const ratio = next / target.zoom;
    const limit = (next - 1) / 2;
    target.panX = clamp(target.panX * ratio + (1 - ratio) * (x - layout.cx) / w, -limit, limit);
    target.panY = clamp(target.panY * ratio + (1 - ratio) * (y - layout.cy) / h, -limit, limit);
    target.zoom = next;
    updateZoomButtons();
    schedule();
  }
  resetButton.addEventListener('click', reset);
  for (const button of zoomButtons) {
    button.addEventListener('click', () => zoomTo(target.zoom * 1.55 ** Number(button.dataset.zoom)));
  }
  view.addEventListener('wheel', event => {
    if (dragging || !event.deltaY) return;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    if (delta > 0 && target.zoom === 1 && !event.ctrlKey) return;
    event.preventDefault();
    const rect = view.getBoundingClientRect();
    zoomTo(target.zoom * Math.exp(-delta * (event.ctrlKey ? .01 : .0025)),
      event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });
  preview.addEventListener('dblclick', () => { if (!fallen.size) reset(); });
  preview.addEventListener('keydown', event => {
    const step = event.shiftKey ? Math.PI / 4 : Math.PI / 12;
    switch (event.key) {
      case 'ArrowLeft': rotate(target.yaw - step, target.pitch); break;
      case 'ArrowRight': rotate(target.yaw + step, target.pitch); break;
      case 'ArrowDown': rotate(target.yaw, target.pitch - step); break;
      case 'ArrowUp': rotate(target.yaw, target.pitch + step); break;
      case '+': case '=': zoomTo(target.zoom * 1.55); break;
      case '-': zoomTo(target.zoom / 1.55); break;
      case 'Home': if (!fallen.size) reset(); break;
      default: return;
    }
    event.preventDefault();
  });

  function drop(piece, point) {
    piece.position = layout.locate(constrain(piece, point));
    schedule();
  }
  view.addEventListener('keydown', event => {
    const piece = pieces[event.target.dataset.piece];
    if (!piece || dragging || fallen.has(event.target.dataset.piece)) return;
    const step = (event.shiftKey ? 30 : 8) / pose.zoom;
    const { x, y } = piece;
    switch (event.key) {
      case 'ArrowLeft': drop(piece, { x: x - step, y }); break;
      case 'ArrowRight': drop(piece, { x: x + step, y }); break;
      case 'ArrowDown': drop(piece, { x, y: y + step }); break;
      case 'ArrowUp': drop(piece, { x, y: y - step }); break;
      case 'Home': piece.position = null; schedule(); break;
      default: return;
    }
    event.preventDefault();
  });
  view.addEventListener('dblclick', event => {
    const piece = pieces[event.target.dataset.piece];
    if (piece && !fallen.has(event.target.dataset.piece)) {
      piece.position = null;
      schedule();
    }
  });

  function cancelDrag() {
    pieces[dragging?.key]?.element.classList.remove('held');
    dragging = pinch = null;
    pointers.clear();
  }
  function pinchDistance() {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  }
  view.addEventListener('pointerdown', event => {
    if (event.button || pointers.size >= 2) return;
    const key = event.target.dataset.piece;
    const piece = pieces[key];
    if (fallen.has(key) || (!piece && event.target !== preview)) return;
    event.target.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    if (pointers.size === 2) {
      pieces[dragging?.key]?.element.classList.remove('held');
      dragging = null;
      const [a, b] = pointers.values();
      const rect = view.getBoundingClientRect();
      pinch = { distance: pinchDistance(), zoom: pose.zoom,
        x: (a.clientX + b.clientX) / 2 - rect.left, y: (a.clientY + b.clientY) / 2 - rect.top };
      schedule();
      return;
    }
    dragging = { id: event.pointerId, key, startX: event.clientX, startY: event.clientY, ...pose };
    if (piece) {
      dragging.origin = layout.toScreen(piece.x, piece.y);
      dragging.orientation = piece.anchor.u == null ? home : { pitch: pose.pitch, yaw: pose.yaw };
    }
  });
  view.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, event);
    if (pinch) return zoomTo(pinch.zoom * pinchDistance() / pinch.distance, pinch.x, pinch.y);
    if (event.pointerId !== dragging?.id) return;
    const dx = event.clientX - dragging.startX;
    const dy = event.clientY - dragging.startY;
    if (dragging.key) {
      if (!dragging.moved && Math.hypot(dx, dy) < 3) return;
      dragging.moved = true;
      dragging.x = dragging.origin.x + dx;
      dragging.y = dragging.origin.y + dy;
      event.target.classList.add('held');
      schedule();
      return;
    }
    // The near edge of the rug follows the horizontal drag.
    rotate(dragging.yaw + dx * Math.PI / Math.min(440, w),
      dragging.pitch - dy * Math.PI / Math.min(600, h * 1.5));
  });
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (dragging?.moved && event.type === 'pointerup') {
      drop(pieces[dragging.key], layout.fromScreen(dragging.x, dragging.y));
    }
    cancelDrag();
    schedule();
  }
  view.addEventListener('lostpointercapture', release);
  view.addEventListener('pointercancel', release);
  view.addEventListener('pointerup', release);
  dialog.addEventListener('close', () => {
    cancelDrag();
    cancelAnimationFrame(frame);
    frame = 0;
  });
  return { update, resize, prepare };
}
