(() => {
  const section = document.querySelector('.rug-fan');
  const selection = section.querySelector('.rug-fan__selection');
  const still = section.querySelector('.rug-fan__still');
  const controls = section.querySelector('.rug-fan__controls');
  const skip = section.querySelector('.rug-fan__skip');
  const reducedMotion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const mobileSource = selection.querySelector('picture source');
  const photoFan = !!mobileSource && matchMedia(mobileSource.media).matches;
  const choices = selection.querySelectorAll('[data-rug]');
  section.classList.toggle('photo-fan', photoFan);
  const duration = 166 / 24;
  const centerStart = (31 - 1) / 24;
  const rowFrame = 142 - 1;
  const rowTime = rowFrame / 24;
  const rowProgress = rowTime / duration;
  let focusOnArrival = false;
  let videoFailed = false;
  let finished = false;

  function showPicker(visible) {
    if (selection.inert === !visible && controls.hidden === visible && section.classList.contains('has-picker') === visible) return;
    if (!visible) {
      controls.hidden = false;
      if (selection.contains(document.activeElement)) skip.focus({ preventScroll: true });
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
    if (visible && (focusOnArrival || document.activeElement === skip)) {
      focusOnArrival = false;
      const choice = selection.querySelector('input:checked, [data-rug][aria-current]') ||
        selection.querySelector('[data-rug], input');
      choice.focus({ preventScroll: true });
    }
    controls.hidden = visible;
  }

  function ease(t) {
    const value = Math.max(0, Math.min(1, t));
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

  function showStill() {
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
    const { top, bottom } = section.getBoundingClientRect();
    const distance = bottom <= innerHeight + 1
      ? section.scrollVideo.span
      : Math.min(-top, rowProgress * section.scrollVideo.span);
    const position = scrollY - distance;
    settleRow();
    section.scrollVideo.finish();
    section.scrollVideo = null;
    scrollTo({ top: position, behavior: 'instant' });
  }

  function syncFrame(time) {
    if (finished || time == null || section.classList.contains('sv-static')) return;
    // The landing's final row is made of independent renders. Direct links and
    // the skip button can show it even while the MP4 is still downloading.
    const atRow = !still && section.scrollVideo?.sp >= rowProgress;
    if (atRow) time = rowTime;
    const center = ease((time - centerStart) / 1.04);
    if (photoFan) spreadPhotos(time * 24 + 1, center);
    else section.style.setProperty('--fan-media-y', `${100 - 50 * center}%`);
    section.style.setProperty('--fan-intro-opacity', String(1 - ease((time - 0.43) / 0.8)));
    // Let the film and the clickable row make room for the same title together.
    if (!still) section.style.setProperty('--fan-settle', String(ease((time - rowTime + 1.15) / 1.15)));
    showPicker(time >= rowTime);
    if (atRow && section.scrollVideo.once) finishFan();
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
      syncFrame(section.scrollVideo.video?.currentTime);
    } else {
      // The landing replaces the final part of the movie with real buttons.
      // A direct jump to that row needs neither the video nor a WebGL context.
      if (!still) section.dataset.streamUntil = String(rowProgress);
      section.scrollVideo = new window.ScrollVideo(section, { progressOnly: photoFan });
    }
  }

  section.addEventListener('sv:error', () => {
    if (finished) return;
    videoFailed = true;
    showStill();
  }, { once: true });
  section.addEventListener('loadeddata', event => syncFrame(event.target.currentTime), true);
  section.addEventListener('seeked', event => syncFrame(event.target.currentTime), true);
  if (!still) {
    section.addEventListener('sv:progress', event => {
      if (photoFan) return syncFrame(event.detail.time * duration);
      const needsPicker = event.detail.smooth >= rowProgress;
      if (needsPicker !== !selection.inert) syncFrame(section.scrollVideo?.video?.currentTime);
    });
  }
  skip.addEventListener('click', () => {
    focusOnArrival = true;
    const rect = section.getBoundingClientRect();
    scrollTo({ top: scrollY + rect.bottom - innerHeight, behavior: 'instant' });
  });
  reducedMotion.addEventListener('change', updateMotion);
  updateMotion();
})();
