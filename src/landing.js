const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
const header = $('#header');
const menu = $('.menu');

// Older mobile browsers can still configure a rug without native modal dialogs.
if (typeof document.querySelector('dialog').showModal !== 'function') {
  const stack = [];
  for (const modal of all('dialog')) {
    let trigger;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.classList.add('fallback-dialog');
    if (!('open' in modal)) Object.defineProperty(modal, 'open', {get: () => modal.hasAttribute('open')});
    modal.showModal = () => {
      if (modal.open) return;
      trigger = document.activeElement;
      stack.push(modal);
      document.body.classList.add('modal-open');
      modal.setAttribute('open', '');
      modal.querySelector('[autofocus],button').focus({preventScroll:true});
    };
    modal.close = () => {
      if (stack[stack.length - 1] !== modal) return;
      stack.pop();
      modal.removeAttribute('open');
      document.body.classList.toggle('modal-open', !!stack.length);
      trigger?.focus({preventScroll:true});
      modal.dispatchEvent(new Event('close'));
    };
  }
  document.addEventListener('submit', event => {
    if (!event.defaultPrevented && event.target.getAttribute('method') === 'dialog') {
      event.preventDefault();
      event.target.closest('dialog').close();
    }
  });
  document.addEventListener('keydown', event => {
    const top = stack[stack.length - 1];
    if (event.key === 'Escape' && top && top.dispatchEvent(new Event('cancel', {cancelable:true}))) top.close();
  });
}

// WebKit can mark a dialog's autofocus target as keyboard-focused after a tap.
document.addEventListener('pointerdown', () => document.documentElement.classList.add('pointing'), true);
document.addEventListener('keydown', event => {
  if (event.key === 'Tab' || event.key.startsWith('Arrow')) document.documentElement.classList.remove('pointing');
}, true);

function setMenu(open) {
  header.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', event => {
  const open = !header.classList.contains('open');
  setMenu(open);
  if (open && event.detail === 0) header.querySelector('nav a').focus();
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
  // Keep the browser's hash, history and focus handling. Ease only short hops:
  // scrolling through several pinned films would start downloads en route.
  const link = event.target.closest('a[href^="#"]');
  if (!link || reduced.matches || link.hash === '#shades') return;
  const destination = document.getElementById(link.hash.slice(1));
  if (destination && Math.abs(destination.getBoundingClientRect().top) <= innerHeight * 1.25) {
    const root = document.documentElement;
    root.style.scrollBehavior = 'smooth';
    requestAnimationFrame(() => root.style.removeProperty('scroll-behavior'));
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
header.addEventListener('focusout', event => {
  if (!header.contains(event.relatedTarget)) setMenu(false);
});
// Older WebKit exposes only addListener on MediaQueryList.
function watchMedia(query, onChange) {
  if (query.addEventListener) query.addEventListener('change', onChange);
  else query.addListener(onChange);
}
watchMedia(matchMedia('(max-width: 1120px)'), () => setMenu(false));

const home = $('#home');
const fan = $('#rug');
const mobileMedia = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
const shades = $('#shades');
const kitAction = fan.querySelector('.rug-fan__action');
const accessoriesAction = $('#modules [data-open-kit]');
const rugDetail = $('#rug-detail');
const chapters = all('#navigation a').map(link => ({ link, section: $(link.hash) }));
let limits;
let currentChapter;

// Measure after layout changes, including the fan collapsing into the colour row.
// During scroll the header only needs the scroll offset, even over a sticky film.
function measureHeader() {
  const y = scrollY;
  const edge = header.getBoundingClientRect().bottom + 1;
  const detail = rugDetail.getBoundingClientRect();
  const kit = accessoriesAction.getBoundingClientRect();
  const picker = fan.classList.contains('has-picker');
  limits = {
    home: y + home.getBoundingClientRect().bottom - edge,
    row: picker ? y + shades.getBoundingClientRect().top - edge : Infinity,
    action: picker ? y + kitAction.getBoundingClientRect().bottom - edge : 0,
    kitStart: y + kit.top - innerHeight,
    kitEnd: y + kit.bottom - edge,
    detail: y + detail.top - 1,
    end: y + detail.bottom - innerHeight + 50,
  };
  for (const chapter of chapters) {
    const rect = chapter.section.getBoundingClientRect();
    chapter.start = y + rect.top - edge;
    chapter.end = y + rect.bottom - edge;
  }
  updateHeader();
}
function updateHeader() {
  const y = scrollY;
  const overRow = y >= limits.row && y < limits.action;
  const overDetail = y >= limits.detail && y <= limits.end;
  header.classList.toggle('solid', y > 50 && !overDetail);
  const overKit = y > limits.kitStart && y < limits.kitEnd;
  header.classList.toggle('choose-filled', y >= limits.home && !overRow && !overKit);
  const chapter = chapters.find(item => y >= item.start && y < item.end);
  if (chapter !== currentChapter) {
    currentChapter?.link.removeAttribute('aria-current');
    chapter?.link.setAttribute('aria-current', 'location');
    currentChapter = chapter;
  }
}
addEventListener('scroll', updateHeader, { passive: true });
addEventListener('resize', measureHeader);
const headerLayout = new ResizeObserver(measureHeader);
for (const element of [header, kitAction, accessoriesAction, ...all('main > section')]) headerLayout.observe(element);
measureHeader();

function showImage(root, index) {
  all(root + ' .frames img').forEach((image, i) => {
    image.classList.toggle('current', i === index);
    image.setAttribute('aria-hidden', String(i !== index));
  });
}

// The selected tab can stay visible behind another app or an open dialog.
const autoplayUpdates = [];
function syncAutoplay() {
  for (const update of autoplayUpdates) update();
}
document.addEventListener('visibilitychange', syncAutoplay);
window.addEventListener('blur', syncAutoplay);
window.addEventListener('focus', syncAutoplay);
window.addEventListener('pageshow', event => { if (event.persisted) syncAutoplay(); });
const dialogObserver = new MutationObserver(syncAutoplay);
for (const dialog of all('dialog')) dialogObserver.observe(dialog, {attributeFilter: ['open']});

function watchAutoplay(target, update, { requireFocus = true } = {}) {
  const threshold = .5;
  let visible = false;
  let inPlaybackRange = false;

  function sync() {
    const allowed = visible && inPlaybackRange && !document.hidden &&
      (!requireFocus || document.hasFocus()) && !$('dialog[open]');
    update(visible, allowed);
  }
  autoplayUpdates.push(sync);
  const observer = new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    visible = entry.isIntersecting;
    inPlaybackRange = entry.intersectionRatio >= threshold;
    sync();
  }, {threshold: [0, threshold]});
  // Slow loads can briefly expose the cover before the browser restores a fragment.
  if (target === home && location.hash && location.hash !== '#home' && document.readyState !== 'complete') {
    addEventListener('load', () => requestAnimationFrame(() => observer.observe(target)), { once: true });
  } else observer.observe(target);

  // The play button can still be reached at the edge of the screen.
  // Honour that click until the next visibility threshold crossing.
  return function playHere() {
    inPlaybackRange = true;
    sync();
  };
}

// Pausing alone leaves the download and decoded frames alive behind the next scene.
function unloadFilm(video) {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

for (const cue of all('#power, .charge .target, [data-charge=detail] #stroke')) {
  // After leaving the lab iframe, WebKit may keep focus outside the visible page.
  watchAutoplay(cue, (_, allowed) => cue.classList.toggle('in-view', allowed), { requireFocus: cue.id !== 'stroke' });
}

function setupHeroFilm() {
  const film = $('#closer');
  const controls = $('.film-controls');
  const toggle = $('#story');
  const start = $('#start-film');
  const portrait = matchMedia('(max-aspect-ratio: 3/5)');
  const preview = new URLSearchParams(location.search).get('hero');
  const [previous, next] = controls.querySelectorAll('button');
  const paragraphs = all('#home .intro p');
  const poster = $('#home picture img');
  const mobilePoster = $('#home picture source:not([type])');
  const avif = all('#home picture source[type]').map(source => ({ source, srcset: source.srcset }));
  const original = {
    name: 'closer', title: $('#hero-title').textContent,
    wide: film.dataset.wide, tall: film.dataset.tall,
    image: poster.getAttribute('src'), mobile: mobilePoster.getAttribute('srcset'),
    alt: poster.alt, description: film.getAttribute('aria-label'),
  };
  const palette = {
    name: 'palette', title: 'Цвет и тепло',
    wide: './assets/kototok/closer/palette.mp4', tall: './assets/kototok/closer/palette-m.mp4',
    image: './assets/kototok/closer/palette.webp', mobile: './assets/kototok/closer/palette-m.webp',
    alt: 'Уголки четырёх ковров разного цвета',
    description: 'Камера огибает четыре ковра. Светится кант, приподнимаются ворс и слой подогрева. Ковры раскрываются веером.',
  };
  const play = {
    name: 'play', title: 'Пора играть',
    wide: './assets/kototok/play/hunt.mp4', tall: './assets/kototok/play/hunt-m.mp4',
    image: './assets/kototok/play/hunt.webp', mobile: './assets/kototok/play/hunt-m.webp',
    alt: 'Подвесная игрушка с рыжим мячиком на ковре',
    description: $('#hunt').getAttribute('aria-label'),
  };
  // Keep the toy-film layout preview available on its original URL.
  const films = [original, preview === 'play' ? play : palette];
  let active = 0;
  home.dataset.film = original.name;
  let canPlay = false;
  let wanted = !reduced.matches;
  let attempt = 0;
  // Lead with the cat on the rug. The next loop includes the full prologue.
  let resumeAt = wanted && !(location.hash && location.hash !== '#home') ? 7.45 : 0;
  film.muted = true;
  film.defaultMuted = true;
  start.hidden = true;

  function choose(index) {
    if (index === active) return;
    const next = films[index];
    active = index;
    home.dataset.film = next.name;
    $('#hero-title').textContent = next.title;
    paragraphs[0].hidden = next === palette;
    paragraphs[1].hidden = next !== palette;
    // Only the original film has AVIF covers.
    for (const { source, srcset } of avif) source.srcset = index ? '' : srcset;
    mobilePoster.srcset = next.mobile;
    poster.src = next.image;
    poster.alt = next.alt;
    film.classList.remove('ready');
    resumeAt = 0;
    unloadFilm(film);
    film.dataset.wide = next.wide;
    film.dataset.tall = next.tall;
    film.setAttribute('aria-label', next.description);
    // Playing a single film is not consent to autoplay the next one.
    if (reduced.matches) wanted = false;
    else if (!start.hidden) wanted = true;
    start.hidden = true;
    updateControl();
    sync();
  }
  function step(direction) {
    choose((active + direction + films.length) % films.length);
  }
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  controls.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });

  // Keep vertical scrolling, pinching and other controls independent of swipes.
  let touch;
  home.addEventListener('touchstart', event => {
    touch = null;
    if (event.touches.length !== 1 || event.target.closest('a,button:not(#story)')) return;
    // WebKit may reuse a Touch object while the finger moves. Keep coordinates.
    const { identifier, clientX, clientY } = event.touches[0];
    touch = { identifier, clientX, clientY, time: event.timeStamp };
  }, { passive: true });
  home.addEventListener('touchcancel', () => { touch = null; });
  home.addEventListener('touchend', event => {
    if (!touch) return;
    const start = touch;
    touch = null;
    const end = event.changedTouches[0];
    if (event.touches.length || end.identifier !== start.identifier) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    const flick = Math.abs(dx) > .11 * (event.timeStamp - start.time);
    if (Math.abs(dx) > Math.max(flick ? 24 : 44, Math.abs(dy) * 1.5)) {
      if (event.cancelable) event.preventDefault();
      step(dx < 0 ? 1 : -1);
    }
  });
  film.addEventListener('ended', () => {
    if (!film.ended) return;
    if (wanted && !reduced.matches) step(1);
    else {
      wanted = false;
      updateControl();
    }
  });

  function sync() {
    const request = ++attempt;
    const source = portrait.matches ? film.dataset.tall : film.dataset.wide;
    if (!wanted || !canPlay) {
      film.pause();
      // A paused portrait frame is cropped beyond recognition in landscape.
      // Reveal the matching cover and keep the playhead until the next tap.
      if (film.hasAttribute('src') && film.getAttribute('src') !== source) release();
      return;
    }
    if (film.error || film.getAttribute('src') !== source) {
      const time = resumeAt || film.currentTime;
      resumeAt = 0;
      film.classList.remove('ready');
      film.src = source;
      if (time) film.currentTime = time;
    }
    film.play().catch(() => {
      if (request !== attempt || !film.paused) return;
      wanted = false;
      start.hidden = false;
      updateControl();
    });
  }

  function release() {
    resumeAt = film.currentTime;
    film.classList.remove('ready');
    unloadFilm(film);
  }

  function updateControl() {
    const playing = !film.paused && !film.ended && !film.error;
    toggle.hidden = !start.hidden;
    toggle.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести видео');
  }
  film.addEventListener('playing', () => {
    if (film.paused || !wanted || !canPlay) return;
    start.hidden = true;
    updateControl();
    film.classList.add('ready');
  });
  film.addEventListener('play', updateControl);
  film.addEventListener('pause', updateControl);
  film.addEventListener('error', () => {
    if (!film.error) return;
    film.classList.remove('ready');
    start.hidden = false;
    wanted = false;
    updateControl();
  });
  updateControl();
  if (preview === films[1].name) choose(1);
  const playHere = watchAutoplay(home, (visible, allowed) => {
    canPlay = allowed;
    sync();
    if (mobileMedia && !visible && film.hasAttribute('src')) release();
  });
  start.addEventListener('click', () => {
    wanted = true;
    playHere();
  });
  toggle.addEventListener('click', () => {
    wanted = film.paused || film.ended || !!film.error;
    if (wanted) playHere();
    else sync();
  });
  watchMedia(portrait, sync);
  reduced.addEventListener('change', () => {
    wanted = !reduced.matches;
    start.hidden = true;
    updateControl();
    sync();
  });
  controls.hidden = false;
}
setupHeroFilm();

function bindSwitch(root, update) {
  const buttons = all(root + ' .switch button');
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    update(i, button);
  }));
}
const signals = {
      off: 'Кант не светится. Ковёр в покое.',
      active: 'Янтарный свет. Заряд уходит.',
      ready: $('#indicator [role="status"]').textContent,
    };
    bindSwitch('#indicator', (_, button) => {
  const state = button.dataset.light;
  $('#indicator').dataset.state = state;
  $('#indicator [role="status"]').textContent = signals[state];
});

// Native lazy loading reaches several sections above a deep link. Keep the
// previous section's photos out of the way of the film the visitor came for.
const photosNearby = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    photosNearby.unobserve(entry.target);
    entry.target.classList.add('nearby');
  }
}, { rootMargin: '-4px 0px 32px' });
photosNearby.observe($('#about figure'));
if (mobileMedia) {
  // Fetch the four small portraits during the last room shot. Keep them out of
  // the first screen and of links starting below the fan.
  new IntersectionObserver((entries, observer) => {
    if (!entries[entries.length - 1].isIntersecting) return;
    observer.disconnect();
    fan.classList.add('nearby');
    for (const image of fan.querySelectorAll('.rug-photo')) {
      const loaded = () => image.closest('[data-rug]').classList.add('loaded');
      if (image.complete && image.naturalWidth) loaded();
      else image.addEventListener('load', loaded, { once: true });
      image.fetchPriority = 'high';
      image.loading = 'eager';
    }
  }, { rootMargin: '-4px 0px 1100px' }).observe(fan);
} else photosNearby.observe(fan);

// Only ease in blocks that actually enter from below. A deep link and the
// initial viewport render immediately, without a persistent scroll timeline.
const arrivals = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    arrivals.unobserve(entry.target);
    if (!reduced.matches && entry.boundingClientRect.top > innerHeight * .75) {
      entry.target.classList.add('settle-in');
    }
  }
});
for (const block of all('.charge-text, .charge-figure, .play-copy, .accessories > h2, .accessory-list, .faq > h2, .faq > div')) {
  arrivals.observe(block);
}

// Clip the light surface and its dark lettering together, even across skipped chapters.
function chapterHighlight(choices) {
  const rail = choices[0].parentElement;
  const pill = document.createElement('span');
  pill.className = 'chapter-highlight';
  pill.setAttribute('aria-hidden', 'true');
  const labels = document.createElement('span');
  labels.className = 'chapter-labels';
  for (const button of choices) {
    const label = document.createElement('span');
    label.textContent = button.textContent;
    labels.append(label);
  }
  pill.append(labels);
  rail.append(pill);
  pill.style.setProperty('--count', choices.length);
  rail.classList.add('has-highlight');
  return index => pill.style.setProperty('--chapter', index);
}

function setupRoom() {
  const room = $('#day');
  const stage = $('.room-stage');
  const scenes = all('.room-scene');
  const slides = [];
  const videos = all('.room-scene video');
  const choices = all('.room-tools .switch button');
  const highlight = chapterHighlight(choices);
  const play = $('.room-play');
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  const revisions = { chase: '?v=chase-original', glow: '?v=wine-18', care: '?v=wine-18' };
  const last = scenes.length - 1;
  const hold = .2; // The middle 60% of each scroll step moves the wipe.
  let active = 0;
  let paused = reduced.matches;
  let nearby = false;
  let visible = false;
  let canPlay = false;
  let scheduled = false;
  let progress = 0;
  let pinned = false;
  let viewportWidth = innerWidth;
  const resumeAt = new Map();
  const finished = new Set();
  let departing = -1;
  const clamp = n => Math.min(1, Math.max(0, n));
  videos.forEach(video => { video.muted = true; });

  // Fill the battery once, as the first chase actually starts, even on a direct link.
  videos[0].addEventListener('playing', () => scenes[0].classList.add('storing'), { once: true });

  // Only change media when crossing a poster or film boundary, not on every pixel.
  function mediaRange(position, i) {
    if (reduced.matches) return i === active ? 2 : 0;
    const distance = Math.abs(position - i);
    return distance < .8 ? 2 : distance < 1 ? 1 : 0;
  }
  function rewindCloseUp(i) {
    const video = videos[i];
    if (video.loop && i !== last) return;
    finished.delete(video);
    resumeAt.delete(video);
    if (video.hasAttribute('src')) video.currentTime = 0;
  }
  function updatePlayback() {
    const ended = finished.has(videos[active]);
    const failed = !!videos[active].error;
    const playing = canPlay && !paused && !ended && !failed;
    videos.forEach((video, i) => {
      const range = mediaRange(progress, i);
      if (mobileMedia && (!visible || (!range && i !== departing)) && video.hasAttribute('src')) {
        resumeAt.set(video, video.currentTime);
        unloadFilm(video);
      }
      if (range && (nearby || visible) && !document.hidden) {
        const group = video.dataset.film === 'care' ? 'films/' : 'studio/';
        const file = './assets/kototok/day/room/' + group + video.dataset.film + (portrait.matches ? '-m' : '');
        // Keep each poster and its film on the same revision.
        const revision = revisions[video.dataset.film] ?? (portrait.matches ? '?v=portrait-2' : '');
        const poster = file + '.webp' + revision;
        if (video.getAttribute('poster') !== poster) {
          video.poster = poster;
          if (video.hasAttribute('src')) {
            resumeAt.set(video, video.currentTime);
            unloadFilm(video);
          }
        }
        // Warm up the next film just before the wipe reaches it.
        if (playing && !video.hasAttribute('src') && range === 2) {
          video.src = file + '.mp4' + revision;
          video.preload = 'auto';
          const time = resumeAt.get(video);
          if (time) video.currentTime = time;
          resumeAt.delete(video);
        }
      }
      if (!playing || i !== active) {
        if (!video.paused) video.pause();
      } else if (video.paused) {
        video.play().catch(error => {
          if (error.name !== 'AbortError' && i === active && video.paused && canPlay) {
            // A broken file should not disable playback for the other scenes.
            if (!video.error) paused = true;
            updatePlayback();
          }
        });
      }
    });
    play.classList.toggle('playing', playing);
    const label = failed ? 'Повторить загрузку' : ended ? 'Смотреть ещё раз'
      : playing ? 'Приостановить видео' : 'Воспроизвести видео';
    if (play.getAttribute('aria-label') !== label) play.setAttribute('aria-label', label);
  }

  function paint(target, scrolling = false) {
    scheduled = false;
    // On rotation an observer may see the new layout before resize restores
    // the pinned chapter. Don't select a different film at this interim offset.
    if (viewportWidth !== innerWidth) return;
    const rect = room.getBoundingClientRect();
    const height = stage.offsetHeight;
    const distance = rect.height - height;
    pinned = rect.top <= header.offsetHeight + 2 && rect.bottom >= header.offsetHeight + height - 2;
    const previous = progress;
    progress = reduced.matches || !distance ? (target ?? active) : last * clamp((header.offsetHeight - rect.top) / distance);
    if (scrolling && progress === previous) return;
    const interrupted = wipe.length && Math.abs(progress - active) > .015;
    if (interrupted) stopWipe();
    // Keep playback stable around the midpoint, independently of the moving edge.
    const previousActive = active;
    if (Math.abs(progress - active) >= .55) active = Math.round(progress);
    let syncMedia = !scrolling || interrupted || active !== previousActive;
    scenes.forEach((scene, i) => {
      const edge = clamp((i - hold - progress) / (1 - 2 * hold));
      const leaving = clamp((progress - i - hold) / (1 - 2 * hold));
      const slide = edge - leaving;
      if (slide !== slides[i]) {
        // Only the two sides of a wipe move. Completely covered shots need no paint.
        if (edge || slides[i] === undefined || slides[i] > 0) scene.style.setProperty('--edge', edge * 100 + '%');
        scene.style.setProperty('--slide', slide);
        scene.classList.toggle('covered', Math.abs(slide) === 1);
        scene.classList.toggle('entering', edge > 0 && edge < 1);
        slides[i] = slide;
      }
      if (mediaRange(progress, i) !== mediaRange(previous, i)) syncMedia = true;
      // Rewind the close-up while fully covered, never halfway through a wipe.
      if (i !== departing && Math.abs(previous - i) < 1 - hold && Math.abs(progress - i) >= 1 - hold) {
        rewindCloseUp(i);
      }
      if (previousActive !== active && (i === previousActive || i === active)) {
        scene.setAttribute('aria-hidden', String(i !== active));
        choices[i].setAttribute('aria-pressed', String(i === active));
        if (i === previousActive && videos[i].error) unloadFilm(videos[i]);
        if (i === active) highlight(i);
      }
    });
    if (syncMedia) updatePlayback();
  }

  function schedule() {
    if (!scheduled) requestAnimationFrame(() => paint(undefined, true));
    scheduled = true;
  }
  function jumpTo(i) {
    const rect = room.getBoundingClientRect();
    const start = scrollY + rect.top - header.offsetHeight;
    if (reduced.matches) paint(i);
    const offset = reduced.matches ? 0 : (rect.height - stage.offsetHeight) * i / last;
    scrollTo({top: start + offset, behavior: 'instant'});
  }
  // Taps reveal one film directly. The wheel and touch scroll stay native.
  let wipe = [];
  function stopWipe() {
    wipe.forEach(animation => animation.cancel());
    wipe = [];
    if (departing !== -1 && Math.abs(progress - departing) >= 1 - hold) rewindCloseUp(departing);
    departing = -1;
    scenes.forEach(scene => scene.classList.remove('departing', 'arriving'));
  }
  function select(i, animate) {
    if (reduced.matches) {
      if (i !== active) paused = true;
      return paint(i);
    }
    const previous = active;
    stopWipe();
    // Preserve the actual outgoing frame until it is covered, including on
    // phones where inactive films are usually unloaded immediately.
    if (animate && previous !== i && stage.animate) departing = previous;
    jumpTo(i);
    paint();
    if (departing === -1) return;
    const old = scenes[previous], next = scenes[i];
    old.classList.add('departing');
    next.classList.add('arriving');
    const timing = {duration: 280, easing: 'cubic-bezier(.23,1,.32,1)'};
    const direction = i > previous ? 1 : -1;
    const from = direction > 0 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)';
    wipe = [
      next.querySelector('.room-shot').animate({clipPath: [from, 'inset(0 0 0 0)']}, timing),
      old.querySelector('.room-copy').animate({transform: ['none', 'translateY(' + -direction * 100 + '%)']}, timing),
      next.querySelector('.room-copy').animate({transform: ['translateY(' + direction * 100 + '%)', 'none']}, timing),
    ];
    const current = wipe;
    wipe[0].onfinish = () => {
      if (wipe !== current) return;
      stopWipe();
      updatePlayback();
    };
  }
  choices.forEach((choice, i) => {
    choice.addEventListener('click', event => select(i, event.detail > 0));
    choice.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const next = (i + (event.key === 'ArrowRight' ? 1 : -1) + choices.length) % choices.length;
      choices[next].focus({preventScroll: true});
      select(next, false);
    });
  });
  const variant = new URLSearchParams(location.search).get('day');
  const links = new Map([['morning',0],['steps',1],['feet',1],['day',1],['evening',2],['care',3]]);
  if (links.has(variant)) {
    const linked = () => {
      if (!location.hash || location.hash === '#day') requestAnimationFrame(() => jumpTo(links.get(variant)));
    };
    addEventListener('load', () => requestAnimationFrame(linked), {once:true});
    addEventListener('hashchange', linked);
  }
  videos.forEach(video => video.addEventListener('ended', () => {
    if (video === videos[active]) {
      finished.add(video);
      updatePlayback();
    }
  }));
  videos.forEach(video => video.addEventListener('error', () => {
    if (video.error && video === videos[active]) updatePlayback();
  }));
  play.addEventListener('click', () => {
    if (videos[active].error) {
      unloadFilm(videos[active]);
      paused = true;
    }
    if (finished.delete(videos[active])) {
      videos[active].currentTime = 0;
      paused = false;
    } else paused = canPlay && !paused;
    if (paused) updatePlayback();
    else playHere();
  });
  // Restoring scroll can queue the initial and restored positions together.
  new IntersectionObserver(entries => {
    nearby = entries[entries.length - 1].isIntersecting;
    if (nearby) {
      room.classList.add('nearby');
      paint();
    }
  }, {rootMargin:'320px 0px'}).observe(stage);
  const playHere = watchAutoplay(stage, (inView, allowed) => {
    visible = inView;
    canPlay = allowed;
    if (visible) paint();
    else updatePlayback();
  });
  addEventListener('scroll', () => {
    if (visible && !reduced.matches) schedule();
  }, {passive:true});
  addEventListener('resize', () => {
    // The sections above us resize too. Anchor to the same chapter on rotation.
    const retain = viewportWidth !== innerWidth && visible && pinned;
    viewportWidth = innerWidth;
    if (retain) jumpTo(active);
    paint();
  });
  reduced.addEventListener('change', () => {
    stopWipe();
    paused = reduced.matches;
    if (visible) jumpTo(active);
    paint();
  });
  paint();
}
setupRoom();

bindSwitch('#care', index => showImage('#care', index));

function showToyPrices(additions) {
  for (const button of additions) {
    const price = document.createElement('b');
    price.className = 'price';
    price.textContent = kitPrices.toyPrice(button.dataset.module);
    button.querySelector('span').append(price);
    button.insertAdjacentHTML('beforeend', `
      <svg class="toy-toggle" viewBox="0 0 24 24" aria-hidden="true">
        <path class="plus" d="M3 12h18M12 3v18"/>
        <path class="check" d="m3.5 12 5.8 5.8L20.5 6.6"/>
      </svg>`);
  }
}

let toastTimer;
function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2400);
}

const dialog = $('#kit-dialog');
const form = $('#kit-form');
const preview = $('#kit-preview');
const rugs = all('[data-rug]');
const additions = all('[data-module]');
const accessories = all('#kit-form input[name="module"]');
const colors = all('#kit-form input[name="color"]');
const colorName = value => colors.find(item => item.value === value).parentElement.textContent.trim();
const currentRug = () => rugs.find(rug => rug.dataset.rug === form.elements.color.value);
const storageKey = 'kototok-kit';

function readSaved(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

const saved = readSaved(storageKey);
const shapeName = shape => shape === 'round' ? 'Круглый' : 'Прямоугольный';
if (colors.some(color => color.value === saved?.color)) form.elements.color.value = saved.color;
if (Array.isArray(saved?.modules)) {
  accessories.forEach(item => { item.checked = saved.modules.includes(item.value); });
}

// Share the portraits between the final frame, the preview and cart thumbnails.
function portrait(color) {
  const button = rugs.find(rug => rug.dataset.rug === color) || rugs[0];
  // Cloning just the img loses the mobile source selected by picture.
  const photo = button.querySelector('img');
  const image = new Image(800, 1200);
  image.alt = '';
  image.src = photo.currentSrc || (mobileMedia ? button.querySelector('source').srcset : photo.src);
  image.className = color === 'sunset' ? 'sunset' : '';
  return image;
}

// Keep portraits out of the closed dialog until the first opening.
const portraits = [];
function preparePortraits() {
  if (portraits.length) return;
  for (const item of colors) {
    const image = portrait(item.value);
    // The first WebGL frame samples these pixels immediately in a canvas.
    image.decoding = 'sync';
    image.loading = 'eager';
    image.classList.toggle('current', item.checked);
    portraits.push(image);
    preview.append(image);
    if (item.value !== 'sunset') item.nextElementSibling.style.backgroundImage = 'url("' + image.src + '")';
  }
}

// During a drag only the live quote and the rug change. Reconcile the catalogue,
// accessories and browser storage once when pointer capture ends.
function previewSize() {
  const kit = kitControls.current();
  updatePrice(kit, kitPrices.quote(kit).total);
  kitView.resize(kit);
}
const kitControls = createKitControls(form, saved, syncKit, previewSize);
const kitView = createKitView(dialog, preview, kitControls.toyPreview);
const updatePrice = createPricePanel(form, kitControls);
const shadeCarousel = setupShadeCarousel();
const orderPrice = $('#order-price');
const fanPrice = kitAction.querySelector('.price');
showToyPrices(additions);
function syncKit(persist = true) {
  const kit = kitControls.current();
  const { total } = kitPrices.quote(kit);
  updatePrice(kit, total);
  kitPrices.display(fanPrice, total);
  kitPrices.display(orderPrice, total);
  orderPrice.hidden = false;
  orderPrice.title = kitControls.describe(kit);
  orderPrice.setAttribute('aria-label', kitControls.describe(kit) + ', ' + kitPrices.format(total));
  const color = kit.color;
  shadeCarousel.sync();
  const legacy = color === 'sunset';
  $('#legacy-fan-color').hidden = !legacy;
  $('#legacy-rug-color').hidden = !legacy;
  portraits.forEach((image, index) => image.classList.toggle('current', colors[index].checked));
  preview.dataset.color = color;
  if (portraits.length) {
    kitControls.decorate(preview, kit);
    if (dialog.open) kitView.update(kit);
  }
  kitControls.refresh();
  const description = shapeName(kit.shape) + ' ковёр «' + colorName(color) + '»';
  preview.setAttribute('aria-label', [description, kitControls.describe(kit), kitControls.accessoryNames(kit)].filter(Boolean).join(', '));
  additions.forEach(button => button.setAttribute('aria-pressed', String(kit.modules.includes(button.dataset.module))));
  document.dispatchEvent(new Event('kototok:kit'));
  if (persist) {
    try { localStorage.setItem(storageKey, JSON.stringify(kit)); }
    catch { /* The controls still work in memory. */ }
  }
}
syncKit(false);
form.addEventListener('change', () => syncKit());
additions.forEach(button => button.addEventListener('click', () => {
  const item = accessories.find(input => input.value === button.dataset.module);
  item.checked = !item.checked;
  syncKit();
  if (item.value === 'tease' && kitPrices.hasGift) {
    notify(item.checked ? 'Игрушка добавлена в подарок' : 'Игрушка убрана из комплекта');
    return;
  }
  notify((item.checked ? 'Добавлено · +' : 'Убрано · −') + kitPrices.format(kitPrices.toys[item.value]));
}));

function stepColor(step, index = rugs.indexOf(currentRug())) {
  const start = index < 0 && step < 0 ? 0 : index;
  const next = (start + step + rugs.length) % rugs.length;
  form.elements.color.value = rugs[next].dataset.rug;
  syncKit();
}

function setupShadeCarousel() {
  const mobile = matchMedia('(max-width: 900px) and (max-aspect-ratio: 9/10)');
  const track = fan.querySelector('.rug-fan__options');
  const count = rugs.length;
  let selected, position, frame, drag, dragged;

  // Wrap the furthest rug offscreen so the other three follow the finger
  // continuously, including the step between black and milk.
  function distance(delta) {
    return delta - count * Math.round(delta / count);
  }
  function paint(value) {
    position = value;
    rugs.forEach((rug, index) => {
      const offset = distance(index - value);
      rug.style.setProperty('--offset', offset);
      rug.style.setProperty('--depth', Math.min(1, Math.abs(offset)));
    });
  }
  function settle() {
    cancelAnimationFrame(frame);
    const start = position;
    const delta = distance(selected - start);
    if (reduced.matches || dialog.open || !delta) return paint(selected);
    const time = performance.now();
    function tick(now) {
      const t = Math.min(1, Math.max(0, (now - time) / 280));
      paint(start + delta * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    if (!mobile.matches) return;
    const next = Math.max(0, rugs.indexOf(currentRug()));
    if (selected === next) return;
    selected = next;
    rugs.forEach((rug, index) => {
      // Match the four starting positions to the fan before it expands.
      rug.style.setProperty('--slot', distance(index - selected) + count / 2);
      const active = index === selected;
      rug.tabIndex = active ? 0 : -1;
      if (active) {
        rug.setAttribute('aria-current', 'true');
        rug.setAttribute('aria-haspopup', 'dialog');
      } else {
        rug.removeAttribute('aria-current');
        rug.removeAttribute('aria-haspopup');
      }
    });
    if (position == null) paint(selected);
    else settle();
    if (track.contains(document.activeElement)) rugs[selected].focus({preventScroll: true});
  }
  function layout() {
    cancelAnimationFrame(frame);
    drag = position = selected = null;
    dragged = false;
    fan.classList.toggle('mobile', mobile.matches);
    if (mobile.matches) return sync();
    for (const rug of rugs) {
      rug.removeAttribute('tabindex');
      rug.removeAttribute('aria-current');
      rug.setAttribute('aria-haspopup', 'dialog');
      for (const name of ['--slot', '--offset', '--depth']) rug.style.removeProperty(name);
    }
  }
  watchMedia(mobile, layout);
  layout();

  track.addEventListener('pointerdown', event => {
    if (!mobile.matches || !event.isPrimary || event.button) return;
    dragged = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
  });
  track.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = drag.x - event.clientX;
    if (!dragged) {
      if (Math.abs(dx) < Math.max(6, Math.abs(drag.y - event.clientY))) return;
      dragged = true;
      track.setPointerCapture(event.pointerId);
      cancelAnimationFrame(frame);
      drag.start = position;
      // Measure once, including the gaps, even when catching a moving rug.
      const centers = rugs.map(rug => {
        const rect = rug.getBoundingClientRect();
        return rect.left + rect.width / 2;
      });
      drag.step = (Math.max(...centers) - Math.min(...centers)) / (count - 1);
    }
    paint(drag.start + Math.max(-1, Math.min(1, dx / drag.step)));
  });
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    const { x, time, step } = drag;
    drag = null;
    if (!dragged) return;
    const dx = x - event.clientX;
    const flick = Math.abs(dx) > 24 && Math.abs(dx) > .42 * (event.timeStamp - time);
    if (event.type === 'pointerup' && (flick || Math.abs(dx) > step * .22)) stepColor(Math.sign(dx), selected);
    else settle();
  }
  track.addEventListener('pointerup', release);
  track.addEventListener('pointercancel', release);
  track.addEventListener('lostpointercapture', event => {
    if (event.target === track) release(event);
  });
  track.addEventListener('keydown', event => {
    if (!mobile.matches || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    stepColor(event.key === 'ArrowRight' ? 1 : -1, selected);
  });
  function activate(rug, event) {
    if (!mobile.matches) return;
    if (dragged && event.detail) return true;
    if (rug === rugs[selected]) return;
    form.elements.color.value = rug.dataset.rug;
    syncKit();
    return true;
  }
  return { sync, activate };
}

// Keep vertical scrolling and pinch zoom native in the product sheet.
const kitStage = $('.kit-stage');
// Keep the bag outside the scrolling glass panel on phones.
const kitBag = dialog.querySelector('.cart-button');
const sideBySidePhone = matchMedia('(min-width: 540px) and (max-width: 760px) and (max-height: 480px)');
const stackedKit = matchMedia('(max-width: 760px), (max-aspect-ratio: 9/10)');
function positionKitBag() {
  if (stackedKit.matches) kitStage.append(kitBag);
  else form.prepend(kitBag);
}
watchMedia(stackedKit, positionKitBag);
positionKitBag();
// Frost the pinned footer only while there are options underneath it.
const buyArea = form.querySelector('.buy-area');
function updateBuyArea() {
  const scroll = stackedKit.matches && !sideBySidePhone.matches ? dialog : form;
  form.classList.toggle('scrolling', scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop > 1);
}
const panelResize = new ResizeObserver(updateBuyArea);
panelResize.observe(form);
panelResize.observe(buyArea);
panelResize.observe(form.querySelector('.size-field'));
form.addEventListener('scroll', updateBuyArea, { passive: true });
dialog.addEventListener('scroll', updateBuyArea, { passive: true });
const hint = $('.turn-hint');
function dismissHint() {
  hint.hidden = true;
  preview.removeEventListener('pointerdown', dismissHint);
  preview.removeEventListener('keydown', dismissHint);
}
preview.addEventListener('pointerdown', dismissHint);
preview.addEventListener('keydown', dismissHint);
let swipe;
kitStage.addEventListener('pointerdown', event => {
  swipe = null;
  if (!event.isPrimary || event.button || event.target.closest('button, #kit-preview, [data-piece]')) return;
  swipe = event;
  kitStage.setPointerCapture(event.pointerId);
});
kitStage.addEventListener('pointercancel', () => { swipe = null; });
kitStage.addEventListener('pointerup', event => {
  if (swipe?.pointerId !== event.pointerId) return;
  const dx = event.clientX - swipe.clientX;
  const dy = event.clientY - swipe.clientY;
  swipe = null;
  if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) stepColor(dx < 0 ? 1 : -1);
});

let fromRow = false;
let closing = false;
let flight = [];
const canMove = () => !reduced.matches && typeof preview.animate === 'function';

function rowPosition() {
  if (!fromRow || !currentRug() || $('.rug-fan__selection').inert) return null;
  const rect = currentRug().querySelector('img').getBoundingClientRect();
  return rect.bottom > 0 && rect.top < innerHeight ? rect : null;
}

// Map the enlarged render to the clicked rug's actual position, including hover.
// Only the preview moves. The scroll-video stays on its final frame underneath.
function fly(rect, reverse) {
  const target = preview.getBoundingClientRect();
  const x = rect && rect.left + rect.width / 2 - target.left - target.width / 2;
  const y = rect && rect.top + rect.height / 2 - target.top - target.height / 2;
  const offset = rect ? 'translate(' + x + 'px,' + y + 'px) scale(' + rect.width / target.width + ',' + rect.height / target.height + ')' : 'scale(.96)';
  const duration = reverse ? 250 : 400;
  const animate = (element, frames, fraction = 1, delay = 0) => {
    const animation = element.animate(frames, {
      duration: duration * fraction, delay: duration * delay, fill: 'both',
      easing: 'cubic-bezier(.22,.74,.18,1)', direction: reverse ? 'reverse' : 'normal',
    });
    flight.push(animation);
  };
  if (rect) currentRug().classList.add('in-flight');
  animate($('#kit-view'), [{ transform: offset, opacity: rect ? 1 : 0 }, { transform: 'none', opacity: 1 }]);
  animate(dialog, { backgroundColor: ['transparent', getComputedStyle(dialog).backgroundColor] }, .46, reverse ? .54 : 0);
  animate($('.kit-surface'), { opacity: [0, 1] }, .67, reverse ? .33 : 0);
  animate(form, [
    { opacity: 0, transform: 'scale(.92)' },
    { opacity: 1, transform: 'scale(1.008)', offset: .72 },
    { opacity: 1, transform: 'none' },
  ], .76, reverse ? 0 : .24);
  for (const control of all('#close-kit, #kit-energy, .kit-zoom, .turn-hint, .kit-footer, .kit-stage .cart-button')) {
    animate(control, { opacity: [0, 1] }, .55, reverse ? 0 : .32);
  }
  return flight[0].finished;
}

function endFlight() {
  flight.forEach(animation => animation.cancel());
  flight = [];
  rugs.forEach(rug => rug.classList.remove('in-flight'));
}

function openKit(trigger) {
  if (dialog.open || closing) return;
  fromRow = !!trigger.closest('.rug-fan__selection');
  if (trigger.dataset.rug) form.elements.color.value = trigger.dataset.rug;
  preparePortraits();
  syncKit();
  const rect = rowPosition();
  trigger.focus({ preventScroll: true });
  dialog.showModal();
  dialog.scrollTop = 0;
  form.scrollTop = 0;
  kitView.update(kitControls.current(), true);
  if (canMove()) fly(rect, false).then(endFlight);
}

async function closeKit() {
  if (closing) return;
  closing = true;
  if (flight.length) {
    // Esc during the entrance retraces the current movement without snapping.
    flight.forEach(animation => animation.reverse());
    await flight[0].finished;
  } else if (canMove() && !dialog.scrollTop) {
    await fly(rowPosition(), true);
    endFlight();
  }
  dialog.close();
  if (!kitControls.sizeValid()) {
    kitControls.restoreSize();
    syncKit(false);
  }
  if (fromRow && document.activeElement.matches('[data-rug]')) currentRug()?.focus({ preventScroll: true });
  closing = false;
}

all('[data-rug], [data-open-kit]').forEach(button => {
  // Start the shared 3D import on intent, off the landing page's critical path.
  if (!mobileMedia && !navigator.connection?.saveData) {
    button.addEventListener('pointerenter', kitView.prepare, { once: true });
    button.addEventListener('focus', kitView.prepare, { once: true });
  }
  button.addEventListener('click', event => {
    if (button.dataset.rug && shadeCarousel.activate(button, event)) return;
    openKit(button);
  });
});
$('#close-kit').addEventListener('click', closeKit);
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeKit();
});

const cart = $('#cart-dialog');
const cartContinue = $('#cart-continue');
cartContinue.addEventListener('click', event => {
  if (dialog.open) event.preventDefault();
  cart.close();
});
const cartKey = 'kototok-cart';
const savedCart = readSaved(cartKey);
const items = Array.isArray(savedCart) ? savedCart.filter(item =>
  colors.some(color => color.value === item?.color) && Array.isArray(item.modules) &&
  Number.isSafeInteger(item.quantity) && item.quantity > 0
).map(item => ({
  ...item, ...kitControls.normalize(item),
  modules: accessories.map(input => input.value).filter(key => item.modules.includes(key)),
})) : [];

const cartCount = () => items.reduce((sum, item) => sum + item.quantity, 0);
const rugForms = {one: 'ковёр', few: 'ковра', many: 'ковров'};
const rugPlural = new Intl.PluralRules('ru');
function cartCountLabel(count) {
  return count + ' ' + rugForms[rugPlural.select(count)];
}
function updateCount() {
  const count = cartCount();
  all('[data-open-cart]').forEach(button => {
    button.querySelector('span').hidden = !count;
    button.querySelector('span').textContent = count;
    button.setAttribute('aria-label', count ? 'Корзина, ' + cartCountLabel(count) : 'Корзина');
  });
}
updateCount();

function renderCartExtras(row, item, gift, receipt) {
  const offer = row.querySelector('.cart-gift');
  offer.hidden = !kitPrices.hasGift || (receipt && !gift);
  if (!offer.hidden) {
    // A colour chosen in the studio survives removing and re-adding the gift.
    const current = kitControls.current();
    const toy = !gift && kitControls.same(item, current) ? current : item;
    const button = offer.querySelector('button');
    const src = kitControls.toyPreview('tease', toy.tones.tease).src;
    const image = offer.querySelector('img');
    if (image.getAttribute('src') !== src) image.src = src;
    button.textContent = gift ? 'Убрать' : 'Добавить';
    button.setAttribute('aria-label', button.textContent + ' подарок к ковру «' + colorName(item.color) + '»');
    offer.querySelector('.cart-gift-title').textContent = kitControls.accessoryNames({...toy, modules: ['tease']});
    offer.querySelector('.cart-gift-note').textContent = item.quantity > 1 ? 'В подарок к каждому ковру' : 'В подарок';
  }
  const extras = row.querySelector('.cart-extras');
  const modules = gift ? item.modules.filter(key => key !== 'tease') : item.modules;
  extras.textContent = kitControls.accessoryNames({...item, modules}) || 'Без аксессуаров';
  extras.hidden = !modules.length && !offer.hidden;
}

function renderCart(message = '', receipt = false, animate = false) {
  cart.classList.toggle('is-receipt', receipt);
  $('#cart-title').textContent = receipt ? 'Заказ собран' : 'Корзина';
  $('#cart-approval').hidden = !receipt;
  $('#cart-status').hidden = receipt;
  $('#cart-status').textContent = items.length ? message || cartCountLabel(cartCount()) : 'Кот есть. Осталось выбрать ковёр.';
  $('#cart-cat').hidden = !!items.length;
  $('#cart-checkout').hidden = !items.length || receipt;
  $('#cart-copy').hidden = !receipt;
  $('#cart-copy-status').textContent = '';
  $('#cart-summary').hidden = true;
  $('#cart-note').hidden = !items.length;
  $('#cart-note').textContent = receipt ? 'Демозаказ без оплаты и доставки' : 'Без оплаты и доставки';
  cartContinue.textContent = dialog.open ? 'Вернуться к ковру' : items.length ? 'К коврам' : 'Выбрать ковёр';
  cartContinue.classList.toggle('button', !items.length);
  const list = $('#cart-items');
  // Keep the live rows on quantity changes so focus and price transitions survive.
  if (!cart.open) list.replaceChildren();
  let total = 0;
  let saving = 0;
  items.forEach((item, index) => {
    let row = list.children[index];
    if (!row) {
      row = $('#cart-item').content.firstElementChild.cloneNode(true);
      const thumb = row.querySelector('.cart-rug');
      thumb.append(portrait(item.color));
      row.dataset.shape = item.shape;
      row.querySelector('h3').textContent = colorName(item.color);
      row.querySelector('.cart-spec').textContent = shapeName(item.shape) + '\n' + kitControls.describe(item);
      list.append(row);
    }
    kitControls.decorate(row.querySelector('.cart-rug'), item);
    const {total: unit, gift} = kitPrices.quote(item);
    renderCartExtras(row, item, gift, receipt);
    const subtotal = unit * item.quantity;
    total += subtotal;
    saving += gift * item.quantity;
    kitPrices.display(row.querySelector('.price'), subtotal, animate);
    row.querySelector('.cart-cost small').textContent = item.quantity > 1 ? 'по ' + kitPrices.format(unit) : '';
    row.querySelector('.cart-quantity span').textContent = item.quantity + (receipt ? ' шт.' : '');
    row.querySelector('[data-cart="less"]').disabled = item.quantity === 1;
  });
  $('#cart-saving').hidden = !saving;
  $('#cart-saving').textContent = 'Вы сэкономили ' + kitPrices.format(saving);
  $('#cart-total').hidden = !items.length;
  kitPrices.display($('#cart-total .price'), total, animate && !!items.length);
}

function saveCart(message = '', kit = null, animate = false) {
  try {
    localStorage.setItem(cartKey, JSON.stringify(items));
    if (kit) localStorage.setItem(storageKey, JSON.stringify(kit));
  } catch {
    message = 'Хранение отключено. Корзина доступна, пока открыта страница.';
  }
  updateCount();
  renderCart(message, false, animate);
}

function showCart(animate) {
  if (cart.open) return;
  cart.showModal();
  cart.scrollTop = 0;
  if (animate && canMove()) cart.animate({ transform: ['translateX(100%)', 'none'] },
    { duration: 280, easing: 'cubic-bezier(.32,.72,0,1)' });
}
all('[data-open-cart]').forEach(button => button.addEventListener('click', event => {
  if (closing) return;
  renderCart('');
  showCart(event.detail > 0);
}));
cart.addEventListener('click', event => {
  if (event.target === cart && event.clientX < cart.getBoundingClientRect().left) cart.close();
});

// Toggling a free toy can turn two different lines into one identical kit.
function toggleGift(item) {
  const current = kitControls.current();
  const sync = kitControls.same(item, current);
  const add = !item.modules.includes('tease');
  if (add) item.modules.push('tease');
  else item.modules = item.modules.filter(key => key !== 'tease');
  if (sync) {
    item.tones.tease = current.tones.tease;
    accessories.find(input => input.value === 'tease').checked = add;
    syncKit();
  }
  const duplicate = items.findIndex(other => other !== item && kitControls.same(other, item));
  if (duplicate >= 0) {
    item.quantity += items[duplicate].quantity;
    items.splice(duplicate, 1);
    $('#cart-items').children[duplicate].remove();
  }
  return add ? 'Подвесная игрушка добавлена в подарок' : 'Подарок убран';
}

$('#cart-items').addEventListener('click', event => {
  const button = event.target.closest('[data-cart]');
  if (!button) return;
  const index = [...$('#cart-items').children].indexOf(button.closest('li'));
  const item = items[index];
  const action = button.dataset.cart;
  let message = '';
  if (action === 'remove') {
    items.splice(index, 1);
    button.closest('li').remove();
  } else if (action === 'gift') {
    if (!kitPrices.hasGift) return;
    message = toggleGift(item);
  } else item.quantity += action === 'more' ? 1 : -1;
  saveCart(message, null, event.detail > 0);
  const row = $('#cart-items').children[action === 'remove' ? Math.min(index, items.length - 1) : items.indexOf(item)];
  const target = row?.querySelector('[data-cart="' + action + '"]:enabled') ||
    row?.querySelector('[data-cart="more"]') || cartContinue;
  target.focus({ preventScroll: event.detail > 0 && action !== 'remove' });
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!dialog.open || closing || cart.open || !kitControls.validate(true)) return;
  const kit = kitControls.current();
  const existing = items.find(item => kitControls.same(item, kit));
  if (existing) existing.quantity++;
  else items.unshift({ ...kit, quantity: 1 });
  saveCart('Комплект добавлен', kit);
  showCart(document.documentElement.classList.contains('pointing'));
});

// The receipt is a read-only view. Keep the build in the basket for later.
$('#cart-checkout').addEventListener('click', () => {
  if (!items.length) return;
  renderCart('', true);
  cart.scrollTop = 0;
  $('#cart-title').focus({preventScroll: true});
  // Freeze the total at checkout even if a film unlocks a gift later.
  const summary = ['Кототок · Демозаказ'];
  let total = 0;
  for (const item of items) {
    const { total: unit, gift } = kitPrices.quote(item);
    const subtotal = unit * item.quantity;
    total += subtotal;
    summary.push('', shapeName(item.shape) + ' ковёр «' + colorName(item.color) + '»', kitControls.describe(item));
    const extras = item.modules.map(key => kitControls.accessoryNames({...item, modules: [key]}) +
      (gift && key === 'tease' ? ' в подарок' : ''));
    if (extras.length) summary.push(extras.join(', '));
    if (gift) summary.push('Экономия ' + kitPrices.format(gift * item.quantity));
    summary.push(item.quantity + ' × ' + kitPrices.format(unit) + ' = ' + kitPrices.format(subtotal));
  }
  summary.push('', 'Итого ' + kitPrices.format(total), location.origin + location.pathname + '#shades');
  $('#cart-summary').value = summary.join('\n');
});
$('#cart-copy').addEventListener('click', async () => {
  const status = $('#cart-copy-status');
  const field = $('#cart-summary');
  try {
    await navigator.clipboard.writeText(field.value);
    field.hidden = true;
    status.textContent = 'Состав и сумма скопированы';
  } catch {
    status.textContent = 'Скопируйте выделенный текст';
    field.hidden = false;
    field.focus();
    field.select();
  }
});

$('#hear-signal').addEventListener('click', async () => {
  const button = $('#hear-signal');
  button.disabled = true;
  let audio;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
    [659.25, 880, 987.77].forEach((frequency, index) => {
      const note = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + index * .17;
      note.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.09, start + .025);
      gain.gain.exponentialRampToValueAtTime(.001, start + .32);
      note.connect(gain).connect(audio.destination);
      note.start(start);
      note.stop(start + .35);
    });
    await new Promise(resolve => setTimeout(resolve, 800));
  } catch {
    notify('Звук недоступен. У ковра также есть световой сигнал.');
  } finally {
    button.disabled = false;
    audio?.close();
  }
});

// A single fictional 10 Wh battery follows the visitor through all three scenes.
(() => {
  const { capacity, energyKey } = kitPrices;
  const saved = readSaved(energyKey);
  let energy = Number.isInteger(saved) && saved >= 0 && saved <= capacity ? saved : 0;
  const meter = $('.energy');
  const level = $('.energy-bar i');
  const output = $('.energy-result');
  const readings = all('[data-watt]');
  const activity = $('#kit-energy');
  const prompt = activity.querySelector('.kit-prompt');
  const gift = form.querySelector('[name=module][value=tease]');
  const claim = all('[data-gift]');
  const section = $('#about');
  const game = $('#hunt');
  const hint = $('.charge-detail-copy[data-copy=start] p');
  const invitation = hint.textContent;
  const readyHint = $('[data-copy=ready] p');
  let present = true;

  function refreshGift() {
    const available = kitPrices.hasGift;
    const action = !present ? 'Кот сбежал' : !available ? 'Погладить' : gift.checked ? 'Подарок в комплекте' : 'Взять подарок';
    prompt.textContent = action;
    activity.dataset.gift = String(available);
    activity.dataset.away = String(!present);
    const help = !present ? 'Кот сбежал. Позвать обратно' : !available
      ? 'Погладить кота или подвигать его по ковру. За 10 Вт·ч — игрушка в подарок'
      : gift.checked ? 'Настроить игрушку в подарок' : 'Добавить подвесную игрушку в подарок';
    activity.title = help;
    activity.setAttribute('aria-label', energy + ' из ' + capacity + ' Вт·ч. ' + help);
    readyHint.textContent = available ? 'Кант светится зелёным. Теперь можно гладить без искр.' :
      'Кант светится зелёным. Погладьте ещё раз, теперь без искр.';
    for (const button of claim) {
      button.hidden = !available || (section.contains(button) && section.dataset.phase !== 'pet');
      button.textContent = gift.checked ? 'Открыть комплект' : 'Забрать игрушку';
    }
    hint.textContent = available ? 'Шерсть наэлектризовалась. Погладьте кота, чтобы увидеть искру.' :
      energy ? 'Продолжайте гладить кота. Полный заряд — и игрушка ваша.' : invitation;
  }
  function draw() {
    for (const node of readings) node.textContent = energy + ' Вт·ч';
    activity.querySelector('svg').style.setProperty('--level', energy / capacity);
    level.style.transform = 'translateX(' + ((energy / capacity - 1) * 100) + '%)';
    output.textContent = energy
      ? (energy * 3) + ' мин тепла или ' + (energy * 5) + ' % заряда телефона'
      : 'До подарка — 10 Вт·ч';
    meter.classList.toggle('charged', energy === capacity);
    refreshGift();
  }
  function add(amount) {
    if (energy === capacity || amount <= 0) return;
    energy = Math.min(capacity, energy + amount);
    try { localStorage.setItem(energyKey, String(energy)); } catch { /* The game still works in this tab. */ }
    if (energy === capacity) {
      kitPrices.unlockGift();
      for (const price of all('[data-module=tease] .price, [data-item=tease] .price')) {
        price.textContent = kitPrices.toyPrice('tease');
      }
      syncKit(false);
      if (cart.open && !cart.classList.contains('is-receipt')) renderCart('Игрушка в подарок');
    }
    draw();
  }
  function takeGift() {
    if (!kitPrices.hasGift || gift.checked) return;
    gift.checked = true;
    syncKit();
  }
  for (const button of claim) {
    button.addEventListener('click', () => {
      takeGift();
      openKit(button);
    });
  }
  activity.addEventListener('click', event => {
    if (!present) return $('#reset-kit').click();
    if (energy < capacity) return document.dispatchEvent(new CustomEvent('kototok:pet', { detail: { keyboard: !event.detail } }));
    if (gift.checked) form.querySelector('[data-item=tease]').click();
    else takeGift();
  });
  document.addEventListener('kototok:kit', refreshGift);
  document.addEventListener('kototok:cat', event => {
    present = event.detail.present;
    refreshGift();
  });
  document.addEventListener('kototok:pet', () => {
    if (present) add(5);
  });
  document.addEventListener('kototok:play', () => {
    if (present) add(1);
  });
  section.addEventListener('kototok:phase', () => {
    if (['flow', 'pet'].includes(section.dataset.phase)) add(5);
    refreshGift();
  });

  // Only progress in the actual hunt earns energy. A paused, stalled or
  // restarted clip doesn't grant a second reward for the same frames.
  let earned = 0;
  game.addEventListener('timeupdate', () => {
    if (!game.duration || game.seeking || game.paused) return;
    const points = Math.floor(game.currentTime / game.duration * capacity);
    if (points > earned) {
      add(points - earned);
      earned = points;
    }
  });
  game.addEventListener('ended', () => add(capacity - earned));
  activity.hidden = meter.hidden = false;
  draw();
})();
