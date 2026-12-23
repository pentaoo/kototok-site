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
  const projection = kitProjection(width, length, round, ready ? pose.yaw : 0, ready ? pose.pitch : 0);
  const { c, s, tilt, across, along } = projection;
  // Use the live silhouette for hit testing and a fixed orientation for framing.
  const base = ready ? kitProjection(width, length, round, KIT_HOME.yaw, KIT_HOME.pitch) : projection;
  const fit = .9 * Math.min(w * .95 / base.across, h / Math.max(500, base.along + 54));
  // Fit a full turn at the opening pitch. At steeper viewing angles the
  // projection can extend vertically without pulling the camera away.
  const span = round ? width : Math.hypot(width, length);
  const turnFit = .98 * Math.min(stage.w, stage.h / base.tilt) / span;
  const scale = ready ? Math.min(fit, turnFit) : fit;
  const cx = w / 2;
  const cy = h / 2;
  const centerX = cx + pose.panX * w;
  const centerY = cy + pose.panY * h;
  const toScreen = (x, y) => ({ x: centerX + (x - cx) * zoom, y: centerY + (y - cy) * zoom });
  const fromScreen = (x, y) => ({ x: cx + (x - centerX) / zoom, y: cy + (y - centerY) / zoom });
  function initial(key) {
    if (key === 'cat') return { u: round && width < 1000 ? -.046 : 0, v: length < 960 ? .065 : 0 };
    if (key === 'tease' && width < 1000) return round ? { u: .264, v: .254 } : { u: .30, v: .36 };
    if (!round) return { u: key === 'chase' ? .26 : -.26, v: key === 'tease' ? .32 : -.32 };
    const angle = { tease: Math.PI / 2, scratch: 7 * Math.PI / 6, chase: -Math.PI / 6 }[key];
    const radius = Math.min(.35, .5 - 106 / width);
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
  return { w, h, cx, cy, centerX, centerY, scale, across, along, s, c, tilt,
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
    fall.speed += Math.max(1800, gravity - 1850) * dt;
    const travel = fall.direction * fall.speed * dt;
    piece.position.u += s * travel / pose.width;
    piece.position.v += c * travel / pose.length;
    if (Math.cos(slope) > 0 && layout.inside(piece.position)) return;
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
  }
  fall.speed += 9810 * dt;
  piece.position.y += fall.speed * fall.scale * dt / h;
  if (piece.position.y * h > bottom + size * fall.scale) piece.fall = null;
}
