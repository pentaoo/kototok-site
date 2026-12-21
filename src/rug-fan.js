(() => {
  const section = document.querySelector('.rug-fan');
  const selection = section.querySelector('.rug-fan__selection');
  const still = section.querySelector('.rug-fan__still');
  const controls = section.querySelector('.rug-fan__controls');
  const skip = section.querySelector('.rug-fan__skip');
  const reducedMotion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const centerStart = (31 - 1) / 24;
  const rowFrame = 142 - 1;
  const rowTime = rowFrame / 24;
  const rowProgress = rowFrame / 166;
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
    if (!('inert' in HTMLElement.prototype)) {
      selection.querySelectorAll('button').forEach(button => { button.disabled = !visible; });
    }
    selection.setAttribute('aria-hidden', String(!visible));
    if (visible && (focusOnArrival || document.activeElement === skip)) {
      focusOnArrival = false;
      const choice = selection.querySelector('input:checked') ||
        selection.querySelector('[data-rug], input');
      choice.focus({ preventScroll: true });
    }
    controls.hidden = visible;
  }

  function ease(t) {
    const value = Math.max(0, Math.min(1, t));
    return value * value * (3 - 2 * value);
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
    scrollTo({ top: position, behavior: 'instant' });
  }

  function syncFrame(video) {
    if (finished || !video?.matches('video') || section.classList.contains('sv-static')) return;
    // The landing's final row is made of independent renders. Direct links and
    // the skip button can show it even while the MP4 is still downloading.
    const atRow = !still && section.scrollVideo?.sp >= rowProgress;
    const time = atRow ? rowTime : video.currentTime;
    // Keep the entering edge flush with the viewport until the rug is fully visible.
    const center = ease((time - centerStart) / 1.04);
    section.style.setProperty('--fan-media-y', `${100 - 50 * center}%`);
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
      syncFrame(section.scrollVideo.video);
    } else {
      // The landing replaces the final part of the movie with real buttons.
      // A direct jump to that row needs neither the video nor a WebGL context.
      if (!still) section.dataset.streamUntil = String(rowProgress);
      section.scrollVideo = new window.ScrollVideo(section);
    }
  }

  section.addEventListener('sv:error', () => {
    if (finished) return;
    videoFailed = true;
    showStill();
  }, { once: true });
  section.addEventListener('loadeddata', event => syncFrame(event.target), true);
  section.addEventListener('seeked', event => syncFrame(event.target), true);
  if (!still) {
    section.addEventListener('sv:progress', event => {
      const needsPicker = event.detail.smooth >= rowProgress;
      if (needsPicker !== !selection.inert) syncFrame(section.scrollVideo?.video);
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
