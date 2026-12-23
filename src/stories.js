(() => {
  const block = document.querySelector('.charge');
  const photo = block.querySelector('#cat');
  const scene = photo.querySelector('.scene');
  const photos = scene.querySelectorAll('picture');
  const button = block.querySelector('#stroke');
  const label = button.querySelector('span');
  const icon = button.querySelector('.icon');
  const motion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const gesture = block.querySelector('#gesture');
  const signal = block.querySelector('#signal-text');
  const spark = scene.querySelector('.spark');
  const light = scene.querySelector('.paw-light');
  const pounce = photo.querySelector('.pounce');
  const isDetail = () => document.documentElement.dataset.charge === 'detail';
  const states = {
    start: ['Погладить кота', 'Коснитесь кота', 'Заряд на шерсти'],
    spark: ['Проскочила искра', 'Заряд на шерсти', 'Искра!'],
    play: ['Кот играет', 'Кот цепляется когтями за ворс', 'Когти в деле'],
    flow: ['Идёт разрядка', 'Смотрите на кромку', 'Заряд уходит'],
    ready: ['Погладить ещё раз', 'Коснитесь кота', 'Заряд снят'],
    pet: ['Повторить', 'Без искр', 'Заряд снят'],
  };

  function show(phase) {
    // Keep the waving hand continuous as the centred label changes width.
    const animate = isDetail() && !motion.matches;
    const left = animate && label.offsetLeft;
    const pose = animate && getComputedStyle(icon).transform;
    block.dataset.phase = phase;
    const busy = phase === 'spark' || phase === 'play' || phase === 'flow';
    button.setAttribute('aria-disabled', String(busy));
    const [action, hint, status] = states[phase];
    label.textContent = isDetail() && phase === 'flow' ? 'Снимаем заряд' : action;
    gesture.textContent = hint;
    signal.textContent = status;
    if (animate) {
      const shift = `translateX(${left - label.offsetLeft}px)`;
      const timing = { duration: 180, easing: 'cubic-bezier(.2, 0, 0, 1)' };
      icon.animate([{ transform: pose === 'none' ? shift : shift + ' ' + pose }, { transform: 'none' }], timing);
      label.animate([{ opacity: .2, transform: shift }, { opacity: 1, transform: 'none' }], timing);
    }
    photos[0].setAttribute('aria-hidden', String(phase === 'pet'));
    photos[1].setAttribute('aria-hidden', String(phase !== 'pet'));
    const copy = phase === 'spark' ? 'start' : phase === 'play' ? 'flow' : phase;
    block.querySelectorAll('[data-copy]').forEach(item => {
      const hidden = String(item.dataset.copy !== copy);
      if (item.getAttribute('aria-hidden') !== hidden) item.setAttribute('aria-hidden', hidden);
    });
  }

  function playGame() {
    // The paws land 1.1 s into the shot. With stills or a slow connection
    // the same close-up tells the story without waiting for the movie.
    const useMovie = isDetail() && !motion.matches && pounce.readyState >= 2;
    block.style.setProperty('--landing-time', useMovie ? '1050ms' : '200ms');
    show('play');
    if (!useMovie) return;
    pounce.play().then(() => {
      if (block.dataset.phase === 'play' && !motion.matches) pounce.classList.add('playing');
    }).catch(() => block.style.setProperty('--landing-time', '200ms'));
  }

  motion.addEventListener('change', () => {
    if (motion.matches) {
      pounce.pause();
      pounce.classList.remove('playing');
    }
  });

  function stroke(event) {
    const phase = block.dataset.phase;
    if (phase === 'pet') return show('start');
    if (phase === 'ready') return show('pet');
    if (phase !== 'start') return;
    // Keep the arc on the fur when triggered from the button or the rug.
    const box = scene.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    const onCat = event.currentTarget === photo && x > .54 && y > .08 && x < .96 && y < .67;
    const sx = onCat ? 1536 * x : 1321;
    const sy = onCat ? 1024 * y : 358;
    spark.setAttribute('transform', `translate(${sx} ${sy})`);
    // In «Детали» the glint starts at the spark and follows the foreleg.
    // Use the same photo coordinates even when the lab switches mid-stroke.
    if (light) {
      const elbow = Math.min(1280, 930 + (755 - sy) * .9);
      light.style.offsetPath = `path("M${sx} ${sy} Q${elbow} ${sy + (755 - sy) * .4} 935 755")`;
    }
    const [sparkTime, gameTime, flowTime] = isDetail()
      ? [1900, motion.matches ? 1400 : 2100, 2000]
      : [600, 0, 2400];
    const totalTime = sparkTime + gameTime + flowTime;
    if (gameTime && !motion.matches) {
      pounce.classList.remove('playing');
      pounce.muted = true;
      pounce.preload = 'auto';
      pounce.currentTime = 0;
    }
    block.style.setProperty('--spark-time', sparkTime + 'ms');
    block.style.setProperty('--discharge-time', totalTime + 'ms');
    photo.classList.add('touched');
    show('spark');
    if (gameTime) setTimeout(playGame, sparkTime);
    setTimeout(() => {
      if (gameTime) pounce.pause();
      show('flow');
    }, sparkTime + gameTime);
    setTimeout(() => show('ready'), totalTime);
  }

  button.addEventListener('click', stroke);
  // Browsers can suppress click after a finger moves. Handle the photo on
  // release instead, leaving the keyboard and click to the native button.
  let start;
  photo.addEventListener('pointerdown', event => {
    start = null;
    if (!event.isPrimary || event.button !== 0) return;
    start = event;
    photo.setPointerCapture(event.pointerId);
  });
  photo.addEventListener('pointercancel', () => { start = null; });
  photo.addEventListener('pointerup', event => {
    if (start?.pointerId !== event.pointerId) return;
    const dx = Math.abs(event.clientX - start.clientX);
    const dy = Math.abs(event.clientY - start.clientY);
    start = null;
    if (dy < 10 || dx > dy * 1.2) stroke(event);
  });
})();

// Switching motion settings also changes the height of the four room scenes above.
(() => {
  const detail = document.querySelector('#rug-detail');
  if (!detail || !window.ScrollVideo) return;
  const motion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const stage = detail.querySelector('.sv-sticky');
  let inView = false;
  const labels = [...detail.querySelectorAll('.detail-layers span')];
  const guides = detail.querySelector('.diagram-guides');
  // Vertical positions in the uncropped final frame, from the pile to the base.
  const anchors = [.261, .559, .686];
  function alignLayers() {
    const box = guides.getBoundingClientRect();
    if (!box.width) return;
    const video = detail.querySelector('video');
    const ratio = video?.videoWidth ? video.videoWidth / video.videoHeight : 1.6;
    const frame = Math.max(box.height, box.width / ratio);
    const crop = (frame - box.height) * (box.width / box.height >= 2.3 ? .45 : .5);
    const pin = box.width * (box.width <= box.height ? .82 : box.height <= 540 ? .7 : .55);
    const rects = labels.map(label => label.getBoundingClientRect());
    const elbow = detail.querySelector('.detail-layers').getBoundingClientRect().right - box.left + 12;
    rects.forEach((rect, i) => {
      const x = rect.right - box.left + 14;
      const y = rect.top - box.top + rect.height / 2;
      const target = anchors[i] * frame - crop;
      const line = guides.children[i * 2];
      const dot = line.nextElementSibling;
      line.setAttribute('d', `M${x} ${y} H${elbow} L${pin} ${target}`);
      dot.setAttribute('cx', pin);
      dot.setAttribute('cy', target);
    });
  }
  const layerLayout = new ResizeObserver(alignLayers);
  layerLayout.observe(guides);
  layerLayout.observe(detail.querySelector('.detail-layers'));
  detail.addEventListener('loadedmetadata', alignLayers, true);
  // A seek can wait on a byte range. Keep the caption on the displayed frame.
  function syncCaption({ target: film }) {
    if (!film.duration || film.seeking) return;
    const p = film.currentTime / film.duration;
    const beat = p < .255 ? 'pile' : p < .505 ? 'edge' : p < .86 ? 'heat' : 'layers';
    if (detail.dataset.beat !== beat) detail.dataset.beat = beat;
  }
  detail.addEventListener('loadeddata', syncCaption, true);
  detail.addEventListener('seeked', syncCaption, true);
  new IntersectionObserver(entries => {
    inView = entries[entries.length - 1].intersectionRatio >= .98;
  }, {threshold: .98}).observe(stage);

  function update() {
    detail.classList.toggle('sv-static', motion.matches);
    if (!motion.matches) {
      if (!detail.scrollVideo) detail.scrollVideo = new window.ScrollVideo(detail);
      else {
        detail.scrollVideo.measure();
        detail.scrollVideo.start();
      }
    }
    // Let the neighbouring stages finish their own layout changes first.
    if (inView) requestAnimationFrame(() => detail.scrollIntoView({behavior: 'instant'}));
  }
  motion.addEventListener('change', update);
  update();
})();

// The phone controls the footage beside it. Nothing plays until the visitor asks.
(() => {
  const block = document.querySelector('#play');
  if (!block) return;
  const power = block.querySelector('#power');
  const status = block.querySelector('.phone-status');
  const video = block.querySelector('#hunt');
  const states = {
    start: ['Начать игру', 'Начать игру'],
    loading: ['Загружаем…', 'Остановить загрузку'],
    running: ['Игра идёт', 'Приостановить игру'],
    paused: ['Продолжить', 'Продолжить игру'],
    done: ['Можно гладить', 'Повторить игру'],
    error: ['Попробовать снова', 'Повторить загрузку'],
  };
  function show(state) {
    block.dataset.state = state;
    status.textContent = states[state][0];
    power.setAttribute('aria-label', states[state][1]);
  }

  new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    video.poster = video.dataset.poster;
    observer.disconnect();
  }, { rootMargin: '320px 0px' }).observe(block);

  const pause = () => {
    if (!video.paused || block.dataset.state === 'loading') {
      video.pause();
      show('paused');
    }
  };
  power.addEventListener('click', () => {
    if (!video.paused || block.dataset.state === 'loading') return pause();
    playHere();
    if (!video.src || video.error) video.src = video.dataset.src;
    if (video.ended) video.currentTime = 0;
    show('loading');
    video.play().catch(error => {
      if (error.name !== 'AbortError') show('error');
    });
  });
  video.addEventListener('playing', () => show('running'));
  video.addEventListener('ended', () => show('done'));
  video.addEventListener('error', () => show('error'));
  // Pause under dialogs and in background tabs too. Resume only on a deliberate tap.
  const playHere = watchAutoplay(video, (_, allowed) => { if (!allowed) pause(); });
})();

(() => {
  const track = document.querySelector('#toys');
  if (!track) return;
  const cards = [...track.children];
  const [previous, next] = document.querySelectorAll('.accessory-controls button');
  const motion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');

  function update() {
    previous.disabled = track.scrollLeft < 1;
    next.disabled = track.scrollWidth - track.clientWidth - track.scrollLeft < 1;
  }

  function move(direction) {
    // At wide widths the last snap is closer than one card.
    const max = track.scrollWidth - track.clientWidth;
    const steps = cards.map(card => Math.min(max, card.offsetLeft - cards[0].offsetLeft));
    const left = direction > 0
      ? steps.find(x => x > track.scrollLeft + 1)
      : steps.reverse().find(x => x < track.scrollLeft - 1);
    if (left !== undefined) track.scrollTo({ left, behavior: motion.matches ? 'instant' : 'smooth' });
  }

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = cards.indexOf(event.target) + (event.key === 'ArrowLeft' ? -1 : 1);
    cards[index]?.focus();
  });
  track.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(track);
  update();
})();
