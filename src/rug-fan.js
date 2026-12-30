(() => {
  const section = document.querySelector('.rug-fan');
  const selection = section.querySelector('.rug-fan__selection');
  const still = section.querySelector('.rug-fan__still');
  const controls = section.querySelector('.rug-fan__controls');
  const skip = section.querySelector('.rug-fan__skip');
  const focusTarget = skip || section.querySelector('#rug-title');
  const reducedMotion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const mobileSource = selection.querySelector('picture source');
  const photoQuery = mobileSource && matchMedia(mobileSource.media);
  let photoFan = !!photoQuery?.matches;
  const choices = selection.querySelectorAll('[data-rug]');
  section.classList.toggle('photo-fan', photoFan);
  const frameCount = 166;
  const rowFrame = 142 - 1;
  const take = new URLSearchParams(location.search).get('fan');
  const alternate = !still && (take === 'arc' || take === 'wave');
  if (alternate) {
    section.dataset.src = `./assets/kototok/rug-fan/${take}.mp4`;
    section.dataset.poster = `./assets/kototok/rug-fan/${take}.webp`;
    section.dataset.fps = '60';
    section.dataset.timemap = '0:0,0.08:0.028,1:1';
  }
  const autoFinish = { from: .08, ms: alternate ? (take === 'arc' ? 1380 : 1540) : 1480 };
  let launched = false;
  let focusOnArrival = false;
  let videoFailed = false;
  let finished = false;

  function showPicker(visible) {
    if (selection.inert === !visible && controls.hidden === visible && section.classList.contains('has-picker') === visible) return;
    if (!visible) {
      controls.hidden = false;
      if (selection.contains(document.activeElement)) focusTarget.focus({ preventScroll: true });
    }
    selection.inert = !visible;
    selection.toggleAttribute('inert', !visible);
    section.classList.toggle('has-picker', visible);
    if (photoFan && visible) {
      for (const choice of choices) choice.style.removeProperty('transform');
    }
    if (!('inert' in HTMLElement.prototype)) {
      selection.querySelectorAll('button').forEach(button => { button.disabled = !visible; });
    }
    selection.setAttribute('aria-hidden', String(!visible));
    if (visible && (focusOnArrival || document.activeElement === focusTarget)) {
      focusOnArrival = false;
      const choice = selection.querySelector('input:checked, [data-rug][aria-current]') ||
        selection.querySelector('[data-rug], input');
      choice.focus({ preventScroll: true });
    }
    controls.hidden = visible;
  }

  const clamp = t => Math.max(0, Math.min(1, t));
  function ease(t) {
    const value = clamp(t);
    return value * value * (3 - 2 * value);
  }

  // The mobile buttons follow the orthographic camera and pivot from
  // rug-card/build-fan.py. The same four images stay in place for selection.
  const reveal = [[50, 82, 52], [46, 77, 18], [42, 74, -18], [39, 72, -52]];
  function spreadPhotos(frame, center) {
    const between = (a, b) => ease((frame - a) / (b - a));
    const carousel = section.classList.contains('mobile');
    const row = between(86, carousel ? 114 : 122);
    const field = 1.18 - .375 * between(1, 17) + 1.185 * between(17, 34) +
      .54 * between(43, 82) + .73 * row;
    const scale = 3.26 / field;
    const top = 1.025 - .945 * between(1, 34);
    const front = (.5 - top) * Math.min(field, 1.99) * 9 / 16 - .43;
    // Show the leading rug above the controls from the first frame on tall screens.
    selection.style.setProperty('--fan-drop', String((1 - center) / 4));
    choices.forEach((choice, index) => {
      // Unfold in carousel order so a restored shade never crosses another rug.
      const i = carousel ? Number(choice.style.getPropertyValue('--slot')) : index;
      const [start, end, degrees] = reveal[i];
      const angle = degrees * between(start, end);
      const radians = angle * Math.PI / 180;
      const slot = (i - 1.5) * .69;
      const x = -.395 * Math.sin(radians) * (1 - row) + slot * row;
      const y = (front - .395 * (1 - Math.cos(radians))) * (1 - row) + .19 * row;
      // The carousel buttons fit the .62 m portraits without the row's gutters.
      const dx = (x * scale - slot) / (carousel ? .62 : .69);
      const dy = (.19 - y * scale) / .93;
      choice.style.transform = `translate(${dx * 100}%, ${dy * 100}%) rotate(${-angle * (1 - row)}deg) scale(${scale})`;
    });
  }

  function dropFan(frame) {
    // The camera pulls back as the rugs turn. Lift the fan into the throw,
    // then let gravity carry the already separated colours to the surface.
    const peak = 88, impact = 124;
    const descent = clamp((frame - peak) / (impact - peak));
    // Accelerate through the arc, then ease the last few centimetres.
    const fall = descent ** 3 * (4 - 3 * descent);
    const air = ease((frame - 34) / 54) * (1 - fall);
    const rebound = clamp((frame - impact) / (rowFrame - impact));
    const bounce = 16 * rebound ** 2 * (1 - rebound) ** 2;
    const launch = ease((frame - 12) / 16) * (1 - ease((frame - 46) / 34));
    const tilt = 18 * (1 - ease((frame - 12) / 22)) + 26 * air - 1.5 * bounce;
    section.style.setProperty('--fan-air', String(air));
    section.style.setProperty('--fan-fall', String(fall));
    section.style.setProperty('--fan-tilt', `${tilt}deg`);
    section.style.setProperty('--fan-y', `${6 * launch - 10 * air - .75 * bounce}%`);
    section.style.setProperty('--fan-settle', String(ease((frame - 85) / (impact - 85))));
  }

  function flyRugs(t) {
    const carousel = section.classList.contains('mobile');
    const center = ease((t - (photoFan ? .12 : .55)) / .32);
    section.style.setProperty('--fan-intro-opacity', String(1 - ease(t / .24)));
    section.style.setProperty('--fan-fall', String(ease(t / .44)));
    if (!photoFan) {
      section.style.setProperty('--fan-media-y', `${100 - 50 * center}%`);
      return;
    }
    section.style.setProperty('--fan-settle', String(ease((t - .55) / .4)));
    selection.style.setProperty('--fan-drop', String((1 - center) * .4));
    choices.forEach((choice, index) => {
      const i = carousel ? Number(choice.style.getPropertyValue('--slot')) : index;
      const pose = rugFlight(take, i, t);
      const dx = (pose.x - (i - 1.5) * .69) / (carousel ? .62 : .69);
      const dy = (.19 - pose.y) / .93;
      choice.style.transform = `translate(${dx * 100}%, ${dy * 100}%) rotate(${-pose.yaw}deg)
        rotateX(${-pose.pitch}deg) rotateY(${-pose.roll}deg) scale(${pose.scale})`;
    });
  }

  // Switch once. Returning to a wider viewport can reuse the same portraits.
  function usePhotos() {
    const player = section.scrollVideo;
    player?.releaseVideo();
    photoFan = true;
    section.classList.add('photo-fan');
    if (player?.visible || launched) section.classList.add('nearby');
    for (const choice of choices) {
      const image = choice.querySelector('img');
      if (image.complete && image.naturalWidth) choice.classList.add('loaded');
      else image.addEventListener('load', () => choice.classList.add('loaded'), { once: true });
      if (section.classList.contains('nearby')) image.loading = 'eager';
    }
  }

  // Seeking through an incomplete MP4 would freeze the throw on a slow link.
  function launch() {
    launched = true;
    const video = section.scrollVideo.video;
    if (!video) return;
    const buffered = video.buffered;
    if (buffered.length && buffered.start(0) <= .05 && buffered.end(0) >= video.duration * .9) return;
    usePhotos();
  }

  function stopPlayer() {
    section.scrollVideo?.finish();
    section.scrollVideo = null;
  }

  function showStill() {
    if (!still) {
      stopPlayer();
      launched = false;
    }
    section.classList.add('sv-static');
    if (still) still.hidden = false;
    showPicker(true);
  }

  function settleRow() {
    finished = true;
    section.style.setProperty('--fan-settle', '1');
    // The finished row occupies exactly its own height in the page flow.
    section.style.setProperty('--sv-length', 'auto');
    showPicker(true);
  }

  function finishFan() {
    // Remove only the distance already traversed. Keep the rest of a wheel
    // gesture and preserve the destination of jumps to later sections.
    const { top } = section.getBoundingClientRect();
    const distance = Math.max(0, Math.min(-top, section.scrollVideo.span));
    const position = scrollY - distance;
    settleRow();
    stopPlayer();
    scrollTo({ top: position, behavior: 'instant' });
  }

  function syncFrame(frame) {
    const center = ease((frame - 30) / 25);
    if (photoFan) spreadPhotos(frame + 1, center);
    else section.style.setProperty('--fan-media-y', `${100 - 50 * center}%`);
    section.style.setProperty('--fan-intro-opacity', String(1 - ease((frame - 10) / 19)));
    if (still) showPicker(frame >= rowFrame);
    else dropFan(frame);
  }

  function updateMotion() {
    if (finished) return;
    if (reducedMotion.matches || videoFailed || typeof window.ScrollVideo !== 'function') {
      showStill();
      return;
    }
    if (still) still.hidden = true;
    section.classList.remove('sv-static');
    // On reload the browser restores the scroll offset of the shortened section.
    // Give direct links that same geometry before the browser positions the page.
    const destination = document.getElementById(location.hash.slice(1));
    const beyondFan = destination && (destination.id === 'shades' ||
      (!section.contains(destination) && (section.compareDocumentPosition(destination) & Node.DOCUMENT_POSITION_FOLLOWING)));
    if (!still && beyondFan && section.hasAttribute('data-sv-once')) {
      settleRow();
      return;
    }
    showPicker(false);
    if (section.scrollVideo) {
      section.scrollVideo.measure();
      section.scrollVideo.start();
    } else {
      // The landing replaces the final part of the movie with real buttons.
      // A direct jump to that row needs neither the video nor a WebGL context.
      if (!still) section.dataset.streamUntil = '1';
      section.scrollVideo = new window.ScrollVideo(section, { progressOnly: photoFan, autoFinish });
    }
  }

  section.addEventListener('sv:error', () => {
    if (finished) return;
    // A failed clip or a lost WebGL context can still use the same camera
    // track as phones. Keep the scroll span so the page doesn't jump.
    if (!still && section.scrollVideo && !reducedMotion.matches) {
      usePhotos();
      section.scrollVideo.start();
      return;
    }
    videoFailed = true;
    showStill();
  }, { once: true });
  if (still) {
    // The old 3D demo keeps its reversible movie and radio buttons.
    for (const name of ['loadeddata', 'seeked']) section.addEventListener(name, event => {
      if (!section.classList.contains('sv-static')) syncFrame(event.target.currentTime * 24);
    }, true);
  } else {
    if (photoQuery && !photoFan) {
      const onNarrow = () => {
        if (finished || photoFan || !photoQuery.matches) return;
        usePhotos();
        section.scrollVideo?.start();
      };
      if (photoQuery.addEventListener) photoQuery.addEventListener('change', onNarrow);
      else photoQuery.addListener(onNarrow);
    }
    section.addEventListener('sv:progress', ({ detail }) => {
      if (finished || section.classList.contains('sv-static')) return;
      if (detail.smooth >= 1) return finishFan();
      if (!launched && detail.smooth >= autoFinish.from) launch();
      const t = photoFan ? section.scrollVideo.timeAt(detail.smooth) : detail.time / detail.duration;
      if (alternate) flyRugs(t);
      else syncFrame(t * frameCount);
    });
  }
  skip?.addEventListener('click', () => {
    focusOnArrival = true;
    const rect = section.getBoundingClientRect();
    scrollTo({ top: scrollY + rect.bottom - innerHeight, behavior: 'instant' });
  });
  reducedMotion.addEventListener('change', updateMotion);
  updateMotion();
})();
