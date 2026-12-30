const KIT_HOME = { pitch: 1.04, yaw: -.15, zoom: 1, panX: 0, panY: 0 };

// The turntable rotates around the rug normal before tilting towards the viewer.
function kitProjection(width, length, round, yaw, pitch) {
  const c = Math.cos(yaw), s = Math.sin(yaw), tilt = Math.cos(pitch);
  const across = round ? width : Math.abs(width * c) + Math.abs(length * s);
  const deep = round ? length : Math.abs(length * c) + Math.abs(width * s);
  return { c, s, tilt, across, along: Math.abs(tilt) * deep };
}

// Millimetres on the rug, fractions of the view on the studio floor.
function kitLayout(pose, w, h, round, ready, stage = { w, h }) {
  const { width, length, zoom } = pose;
  // The fallback photograph starts overhead. It still turns and tips with the
  // same controls and release angles, even if WebGL never becomes available.
  const yaw = ready ? pose.yaw : pose.yaw - (round ? 0 : KIT_HOME.yaw);
  const pitch = ready ? pose.pitch : pose.pitch - KIT_HOME.pitch;
  const projection = kitProjection(width, length, round, yaw, pitch);
  const { c, s, tilt, across, along } = projection;
  // Start with a common mm/px ruler, then ease larger cuts into the frame.
  // Only the hit targets follow the current angles. Reserve a full turn at
  // the opening pitch so that rotating a rug never changes its scale.
  const homeTilt = ready ? Math.cos(KIT_HOME.pitch) : 1;
  const roomX = .94 * w, roomY = .94 * h;
  const ruler = Math.max((round ? 1650 : 1600) / roomX, 1600 * homeTilt / roomY);
  // Reserve the diagonal of an equal-area S rug for the other presets.
  // This keeps the displayed area growing as either dimension increases.
  const side = Math.sqrt(width * length);
  const ratio = 86 / 57;
  const span = round ? width : Math.max(Math.hypot(width, length), side * Math.sqrt(ratio + 1 / ratio));
  const extent = ready
    ? Math.max(span / (.98 * stage.w), (span * homeTilt + 54) / (.98 * stage.h))
    : Math.max(side / roomX, width / roomX, (length + 54) / roomY);
  const scale = 1 / Math.sqrt(Math.hypot(ruler ** 2, extent ** 2));
  const pieceFactor = Math.min(1, width / 850, length / 950);
  const compact = Math.min(1, Math.max(0, (1200 - Math.min(width, length)) / 360));
  const cx = w / 2;
  const cy = h / 2;
  const centerX = cx + pose.panX * w;
  const centerY = cy + pose.panY * h;
  const toScreen = (x, y) => ({ x: centerX + (x - cx) * zoom, y: centerY + (y - cy) * zoom });
  const fromScreen = (x, y) => ({ x: cx + (x - centerX) / zoom, y: cy + (y - centerY) / zoom });
  function initial(key) {
    if (key === 'cat') return { u: round ? -.045 * compact : 0, v: .05 * compact };
    if (!round) {
      const offset = .26 + (ready ? .055 : .015) * compact;
      return { u: key === 'scratch' ? -offset : offset, v: key === 'tease' ? .32 : -.32 };
    }
    const angle = { tease: Math.PI / 2 - compact * .8, scratch: 7 * Math.PI / 6, chase: -Math.PI / 6 }[key];
    // The flat portrait has a transparent trim around the stitched edge.
    const radius = ready ? .35 + compact * .012 : .33 - compact * .038;
    return { u: radius * Math.cos(angle), v: radius * Math.sin(angle) };
  }
  function project(place) {
    if (place.u == null) return { x: place.x * w, y: place.y * h };
    const x = width * place.u, y = length * place.v;
    return { x: cx + scale * (c * x - s * y), y: cy - scale * tilt * (s * x + c * y) };
  }
  function inside({ u, v }) {
    return (round ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v))) <= .5;
  }
  function locate({ x, y }) {
    if (tilt > .01) {
      const dx = (x - cx) / scale, dy = (cy - y) / (scale * tilt);
      const place = { u: (c * dx + s * dy) / width, v: (c * dy - s * dx) / length };
      if (inside(place)) return place;
    }
    return { x: x / w, y: y / h };
  }
  return { w, h, cx, cy, centerX, centerY, scale, pieceFactor, across, along, s, c, tilt,
    initial, project, inside, locate, toScreen, fromScreen };
}

// Slide towards the lower edge until the piece clears it or the rug tips past vertical.
// After release, freeze the projected size and trajectory in screen space.
// A later turn or zoom of the rug must not bring the object back into view.
function stepKitFall(piece, layout, pose, dt, bottom, size) {
  const { w, h, scale, s, c, tilt } = layout;
  const fall = piece.fall;
  if (piece.position.u != null) {
    const slope = pose.pitch - KIT_HOME.pitch;
    const gravity = 9810 * Math.sin(slope) * fall.direction;
    if (Math.cos(slope) > 0) {
      const acceleration = Math.max(1800, gravity - 1850);
      const travel = fall.direction * (fall.speed + .5 * acceleration * dt) * dt;
      fall.speed += acceleration * dt;
      piece.position.u += s * travel / pose.width;
      piece.position.v += c * travel / pose.length;
      if (layout.inside(piece.position)) return;
      // The slide has already advanced this frame. Do not apply another
      // frame's worth of travel when switching from the rug to free fall.
      dt = 0;
    }
    fall.speed *= Math.max(0, -fall.direction * tilt);
    fall.behind = fall.direction > 0;
    fall.pitch = pose.pitch;
    fall.yaw = pose.yaw;
  }
  if (fall.scale == null) {
    const point = layout.project(piece.position);
    const screen = layout.toScreen(point.x, point.y);
    piece.position = { x: screen.x / w, y: screen.y / h };
    fall.scale = scale * pose.zoom;
    fall.factor = layout.pieceFactor;
  }
  piece.position.y += (fall.speed + .5 * 9810 * dt) * fall.scale * dt / h;
  fall.speed += 9810 * dt;
  if (piece.position.y * h > bottom + size * fall.scale * fall.factor) piece.fall = null;
}
