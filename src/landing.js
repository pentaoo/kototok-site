const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const header = $('#header');
const menu = $('.menu');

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
matchMedia('(max-width: 1120px)').addEventListener('change', () => setMenu(false));
function updateHeader() {
  header.classList.toggle('solid', scrollY > 50);
}
addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

function showImage(root, index) {
  all(root + ' .frames img').forEach((image, i) => {
    image.classList.toggle('current', i === index);
    image.setAttribute('aria-hidden', String(i !== index));
  });
}

function setupHeroFilm() {
  const film = $('#closer');
  const controls = $('.film-controls');
  const toggle = $('#story');
  const elapsed = $('.elapsed circle');
  const portrait = matchMedia('(max-aspect-ratio: 3/5)');
  const preview = new URLSearchParams(location.search).get('hero');
  const picker = $('.film-picker');
  const buttons = all('.film-picker button');
  const poster = $('#home picture img');
  const mobilePoster = $('#home picture source');
  const original = {
    wide: film.dataset.wide, tall: film.dataset.tall,
    image: poster.getAttribute('src'), mobile: mobilePoster.getAttribute('srcset'),
    alt: poster.alt, description: film.getAttribute('aria-label'),
  };
  const play = {
    wide: './assets/kototok/play/hunt.mp4', tall: './assets/kototok/play/hunt-m.mp4',
    image: './assets/kototok/play/hunt.webp', mobile: './assets/kototok/play/hunt-m.webp',
    alt: 'Подвесная игрушка с рыжим мячиком на ковре',
    description: $('#hunt').getAttribute('aria-label'),
  };
  let visible = false;
  let wanted = !reduced.matches && !navigator.connection?.saveData;

  // The second cut is for layout review only. The main URL keeps its single film.
  function choose(index) {
    const next = index ? play : original;
    if (film.dataset.wide === next.wide) return;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    $('#hero-title').textContent = buttons[index].getAttribute('aria-label');
    mobilePoster.srcset = next.mobile;
    poster.src = next.image;
    poster.alt = next.alt;
    film.classList.remove('ready');
    film.pause();
    film.removeAttribute('src');
    film.load();
    film.dataset.wide = next.wide;
    film.dataset.tall = next.tall;
    film.setAttribute('aria-label', next.description);
    elapsed.setAttribute('stroke-dashoffset', 1);
    controls.hidden = false;
    sync();
  }
  if (preview === 'play' || preview === 'closer') {
    picker.hidden = false;
    buttons.forEach((button, i) => button.addEventListener('click', () => choose(i)));
    choose(preview === 'play' ? 1 : 0);
  }

  function sync() {
    if (!wanted || !visible || document.hidden) {
      film.pause();
      return;
    }
    const source = portrait.matches ? film.dataset.tall : film.dataset.wide;
    if (film.getAttribute('src') !== source) {
      const time = film.currentTime;
      film.classList.remove('ready');
      film.src = source;
      if (time) film.currentTime = time;
    }
    film.play().catch(error => {
      if (error.name !== 'AbortError') wanted = false;
    });
  }

  function updateControl() {
    toggle.classList.toggle('playing', !film.paused);
    toggle.setAttribute('aria-label', film.paused ? 'Воспроизвести видео' : 'Пауза');
  }
  film.addEventListener('playing', () => film.classList.add('ready'));
  film.addEventListener('play', updateControl);
  film.addEventListener('pause', updateControl);
  film.addEventListener('timeupdate', () => {
    if (film.duration) elapsed.setAttribute('stroke-dashoffset', 1 - film.currentTime / film.duration);
  });
  film.addEventListener('error', () => {
    film.classList.remove('ready');
    controls.hidden = true;
    wanted = false;
  });
  toggle.addEventListener('click', () => {
    wanted = film.paused;
    sync();
  });
  $('#restart').addEventListener('click', () => {
    film.currentTime = 0;
    wanted = true;
    sync();
  });
  portrait.addEventListener('change', sync);
  reduced.addEventListener('change', () => {
    if (reduced.matches) wanted = false;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe($('#home'));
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
  off: 'Свет погашен. Ковёр в состоянии покоя.',
  active: $('#indicator [role="status"]').textContent,
  ready: 'Ровный зелёный свет. Кота можно погладить.',
};
bindSwitch('#indicator', (_, button) => {
  const state = button.dataset.light;
  $('#indicator').dataset.state = state;
  $('#indicator [role="status"]').textContent = signals[state];
});

// Load both poses when the interactive photo approaches the viewport.
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  entry.target.classList.add('nearby');
  for (const image of entry.target.querySelectorAll('img')) image.loading = 'eager';
}, {rootMargin:'32px 0px'}).observe($('#about figure'));

// Clip the light surface and its dark lettering together, even across skipped chapters.
function chapterHighlight(choices) {
  const rail = choices[0].parentElement;
  const pill = document.createElement('span');
  pill.className = 'chapter-highlight';
  pill.setAttribute('aria-hidden', 'true');
  for (const button of choices) {
    const label = document.createElement('span');
    label.textContent = button.textContent;
    pill.append(label);
  }
  rail.append(pill);
  function move(index) {
    const label = pill.children[index];
    if (!label.style.width) return;
    pill.style.setProperty('--start', label.style.left);
    pill.style.setProperty('--width', label.style.width);
  }
  const geometry = new ResizeObserver(() => {
    const x = rail.getBoundingClientRect().left;
    choices.forEach((button, index) => {
      const box = button.getBoundingClientRect();
      const label = pill.children[index];
      label.style.left = box.left - x + 'px';
      label.style.width = box.width + 'px';
    });
    move(choices.findIndex(button => button.getAttribute('aria-pressed') === 'true'));
  });
  geometry.observe(rail);
  choices.forEach(button => geometry.observe(button));
  return move;
}

function setupRoom() {
  const room = $('#day');
  const stage = $('.room-stage');
  const scenes = all('.room-scene');
  const videos = all('.room-scene video');
  const choices = all('.room-tools .switch button');
  const highlight = chapterHighlight(choices);
  const play = $('.room-play');
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  const last = scenes.length - 1;
  const hold = .2; // The middle 60% of each scroll step moves the wipe.
  let active = 0;
  let paused = reduced.matches;
  let nearby = false;
  let visible = false;
  let scheduled = false;
  let progress = 0;
  let pinned = false;
  let viewportWidth = innerWidth;
  let singleTouch = false;
  let swipeBounds = null;
  let snapTimer = 0;
  let snapFrame = 0;
  const resumeAt = new Map();
  const finished = new Set();
  const clamp = n => Math.min(1, Math.max(0, n));

  // Fill the battery once, as the first chase actually starts, even on a direct link.
  videos[0].addEventListener('playing', () => scenes[0].classList.add('storing'), { once: true });

  function updatePlayback() {
    videos.forEach((video, i) => {
      const distance = Math.abs(progress - i);
      const needed = reduced.matches ? i === active : distance <= 1.05;
      if (needed && (nearby || visible) && !document.hidden) {
        const group = video.dataset.film === 'care' ? 'films/' : 'studio/';
        const file = './assets/kototok/day/room/' + group + video.dataset.film + (portrait.matches ? '-m' : '');
        // Keep each poster and its film on the same revision.
        const revision = video.dataset.film === 'glow' || video.dataset.film === 'care'
          ? '?v=wine-18' : portrait.matches ? '?v=portrait-2' : '';
        const poster = file + '.webp' + revision;
        if (video.getAttribute('poster') !== poster) {
          video.poster = poster;
          if (video.hasAttribute('src')) {
            resumeAt.set(video, video.currentTime);
            video.removeAttribute('src');
            video.load();
          }
        }
        // Warm up the next film just before the wipe reaches it.
        if (!paused && !video.hasAttribute('src') && distance < .9) {
          video.src = file + '.mp4' + revision;
          video.preload = 'auto';
          const time = resumeAt.get(video);
          if (time) video.currentTime = time;
          resumeAt.delete(video);
        }
      }
      if (!visible || paused || document.hidden || i !== active || finished.has(video)) {
        if (!video.paused) video.pause();
      } else if (video.paused) {
        video.play().catch(error => {
          if (error.name !== 'AbortError' && i === active) {
            paused = true;
            updatePlayback();
          }
        });
      }
    });
    const ended = finished.has(videos[active]);
    play.classList.toggle('playing', !paused && !ended);
    const label = ended ? 'Смотреть ещё раз' : paused ? 'Воспроизвести видео' : 'Приостановить видео';
    if (play.getAttribute('aria-label') !== label) play.setAttribute('aria-label', label);
  }

  function paint(target) {
    scheduled = false;
    const rect = room.getBoundingClientRect();
    const height = stage.offsetHeight;
    const distance = rect.height - height;
    if (viewportWidth === innerWidth) {
      pinned = rect.top <= header.offsetHeight + 2 && rect.bottom >= header.offsetHeight + height - 2;
    }
    const previous = progress;
    progress = reduced.matches || !distance ? (target ?? active) : last * clamp((header.offsetHeight - rect.top) / distance);
    // Keep playback stable around the midpoint, independently of the moving edge.
    if (Math.abs(progress - active) >= .55) active = Math.round(progress);
    scenes.forEach((scene, i) => {
      const edge = clamp((i - hold - progress) / (1 - 2 * hold));
      const leaving = clamp((progress - i - hold) / (1 - 2 * hold));
      scene.style.setProperty('--edge', edge * 100 + '%');
      // The caption travels with its own side of the wipe in both directions.
      scene.style.setProperty('--slide', edge - leaving);
      // Rewind the close-up while fully covered, never halfway through a wipe.
      const video = videos[i];
      if ((!video.loop || i === last) && Math.abs(previous - i) < 1 - hold && Math.abs(progress - i) >= 1 - hold) {
        finished.delete(video);
        resumeAt.delete(video);
        if (video.hasAttribute('src')) video.currentTime = 0;
      }
      if (choices[i].getAttribute('aria-pressed') !== String(i === active)) {
        scene.setAttribute('aria-hidden', String(i !== active));
        choices[i].setAttribute('aria-pressed', String(i === active));
        if (i === active) highlight(i);
      }
    });
    updatePlayback();
  }

  function schedule() {
    if (!scheduled) requestAnimationFrame(() => paint());
    scheduled = true;
  }
  function jumpTo(i) {
    cancelSnap();
    const rect = room.getBoundingClientRect();
    const start = scrollY + rect.top - header.offsetHeight;
    if (reduced.matches) paint(i);
    const offset = reduced.matches ? 0 : (rect.height - stage.offsetHeight) * i / last;
    scrollTo({top: start + offset, behavior: 'instant'});
  }

  function cancelSnap() {
    if (swipeBounds) {
      document.documentElement.classList.remove('room-swipe');
      room.style.removeProperty('--prev-stop');
      room.style.removeProperty('--next-stop');
      swipeBounds = null;
    }
    clearTimeout(snapTimer);
    snapTimer = 0;
    cancelAnimationFrame(snapFrame);
    snapFrame = 0;
  }
  // Freeze the two neighbouring stops for the whole gesture, including
  // momentum. At either end a swipe away from the films can leave freely.
  function getSwipeBounds() {
    if (!nearby || reduced.matches || window.visualViewport?.scale > 1.01) return null;
    const rect = room.getBoundingClientRect();
    const start = scrollY + rect.top - header.offsetHeight;
    const step = (rect.height - stage.offsetHeight) / last;
    const position = (scrollY - start) / step;
    // When entering from another section, stop at the first film encountered.
    // Allow for fractional offsets at the ends of the sticky range.
    let origin = active;
    if (position < -hold) origin = -1;
    if (position > last + hold) origin = last + 1;
    const prev = origin > 0 ? (origin - 1) * step : -Infinity;
    const next = origin < last ? (origin + 1) * step : Infinity;
    return {start, min: Math.round(start + prev), max: Math.round(start + next)};
  }
  function enableStops() {
    if (!swipeBounds || swipeBounds.enabled) return;
    const {start, min, max} = swipeBounds;
    if (Number.isFinite(min)) room.style.setProperty('--prev-stop', min - start + 'px');
    if (Number.isFinite(max)) room.style.setProperty('--next-stop', max - start + 'px');
    document.documentElement.classList.add('room-swipe');
    swipeBounds.enabled = true;
  }
  function limitSwipe() {
    if (!swipeBounds) return;
    const top = Math.max(swipeBounds.min, Math.min(swipeBounds.max, scrollY));
    if (Math.abs(top - scrollY) > .5) {
      swipeBounds.limited = true;
      scrollTo({top, behavior: 'instant'});
    }
  }
  // Start at the actual offset after the fling. WebKit can otherwise
  // animate from a stale position after a native snap stop is removed.
  function finishSwipe(delta) {
    const from = scrollY;
    const start = performance.now();
    const duration = Math.min(300, 160 + Math.abs(delta) * .35);
    function frame(now) {
      const t = clamp((now - start) / duration);
      scrollTo({top: from + delta * (1 - (1 - t) ** 3), behavior: 'instant'});
      snapFrame = t < 1 ? requestAnimationFrame(frame) : 0;
    }
    snapFrame = requestAnimationFrame(frame);
  }
  function settle() {
    if (!snapTimer || singleTouch) return;
    limitSwipe();
    // A large wheel delta may already be easing to the adjacent stop.
    // Release the gesture without restarting that animation.
    if (swipeBounds?.wheel && snapFrame) {
      swipeBounds = null;
      snapTimer = 0;
      return;
    }
    cancelSnap();
    if (reduced.matches || document.hidden || window.visualViewport?.scale > 1.01) return;
    const rect = room.getBoundingClientRect();
    const distance = rect.height - stage.offsetHeight;
    const offset = header.offsetHeight - rect.top;
    // Both ends stay open so a swipe can leave the sticky section.
    if (offset <= 0 || offset >= distance) return;
    const step = distance / last;
    const delta = Math.round(offset / step) * step - offset;
    if (Math.abs(delta) > 1) finishSwipe(delta);
  }
  function waitForRest() {
    clearTimeout(snapTimer);
    // Also covers older WebKit and a finger held still before release.
    snapTimer = setTimeout(settle, swipeBounds?.wheel ? 160 : 120);
  }
  // A trackpad delivers a burst of pixel deltas, including momentum. Keep
  // the original two stops until the entire burst has gone quiet.
  function onWheel(event) {
    if (event.defaultPrevented || singleTouch || event.ctrlKey || event.metaKey ||
        event.shiftKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        event.target.closest?.('dialog')) return;
    if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) {
      cancelSnap();
      return;
    }
    if (!swipeBounds?.wheel) {
      cancelSnap();
      swipeBounds = getSwipeBounds();
      if (!swipeBounds) return;
      swipeBounds.wheel = true;
    }
    waitForRest();
    const direction = Math.sign(event.deltaY);
    if (snapFrame) {
      if (swipeBounds.direction === direction && event.cancelable) {
        event.preventDefault();
        return;
      }
      cancelAnimationFrame(snapFrame);
      snapFrame = 0;
    }
    const stop = event.deltaY > 0 ? swipeBounds.max : swipeBounds.min;
    const remaining = stop - scrollY;
    // Let the browser scroll normally until a packet would cross the stop.
    if (event.cancelable && Math.abs(event.deltaY) >= direction * remaining) {
      event.preventDefault();
      swipeBounds.direction = direction;
      if (Math.abs(remaining) > .5) finishSwipe(remaining);
    }
  }
  addEventListener('touchstart', event => {
    cancelSnap();
    singleTouch = event.touches.length === 1 && !event.target.closest?.('dialog');
    if (singleTouch) swipeBounds = getSwipeBounds();
  }, {passive:true});
  addEventListener('touchmove', enableStops, {passive:true});
  addEventListener('keydown', cancelSnap);
  addEventListener('touchend', event => {
    if (swipeBounds && !swipeBounds.enabled && event.target.closest?.('a,button')) cancelSnap();
    if (singleTouch && !event.touches.length && !reduced.matches) waitForRest();
    singleTouch = false;
  }, {passive:true});
  addEventListener('touchcancel', () => {
    singleTouch = false;
    cancelSnap();
  }, {passive:true});
  document.addEventListener('scrollend', () => {
    // Programmatic corrections can fire scrollend before a fling is over.
    if (!swipeBounds?.limited && !swipeBounds?.wheel) settle();
  });
  choices.forEach((choice, i) => choice.addEventListener('click', () => {
    if (reduced.matches) paint(i);
    else jumpTo(i);
  }));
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
  play.addEventListener('click', () => {
    if (finished.delete(videos[active])) {
      videos[active].currentTime = 0;
      paused = false;
    } else paused = !paused;
    updatePlayback();
  });
  // Restoring scroll can queue the initial and restored positions together.
  new IntersectionObserver(entries => {
    nearby = entries.at(-1).isIntersecting;
    if (nearby) {
      addEventListener('wheel', onWheel, {passive:false});
      room.classList.add('nearby');
      paint();
    } else removeEventListener('wheel', onWheel);
  }, {rootMargin:'320px 0px'}).observe(stage);
  new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting;
    if (visible) paint();
    else updatePlayback();
  }).observe(stage);
  addEventListener('scroll', () => {
    limitSwipe();
    if (snapTimer && !swipeBounds?.wheel) waitForRest();
    if (visible && !reduced.matches) schedule();
  }, {passive:true});
  addEventListener('resize', () => {
    // The sections above us resize too. Anchor to the same chapter on rotation.
    const retain = viewportWidth !== innerWidth && visible && pinned;
    viewportWidth = innerWidth;
    if (retain) jumpTo(active);
    schedule();
  });
  document.addEventListener('visibilitychange', updatePlayback);
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    if (visible) jumpTo(active);
    paint();
  });
  paint();
}
setupRoom();

bindSwitch('#care', index => showImage('#care', index));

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

// Share the portraits between the final frame, the gallery and cart thumbnails.
function portrait(color) {
  const button = rugs.find(rug => rug.dataset.rug === color) || rugs[0];
  const image = button.querySelector('img').cloneNode();
  image.className = color === 'sunset' ? 'sunset' : '';
  return image;
}

// Cloning even a lazy image can start a request in a closed dialog.
const portraits = [];
function preparePortraits() {
  if (portraits.length) return;
  for (const item of colors) {
    const image = portrait(item.value);
    image.loading = 'eager';
    image.classList.toggle('current', item.checked);
    portraits.push(image);
    preview.append(image);
    if (item.value !== 'sunset') item.nextElementSibling.style.backgroundImage = 'url("' + image.src + '")';
  }
}

const kitControls = createKitControls(form, saved, syncKit);
const kitView = createKitView(dialog, preview);
function syncKit(persist = true) {
  const kit = kitControls.current();
  const color = kit.color;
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
  $('#kit-color').textContent = colorName(color);
  additions.forEach(button => button.setAttribute('aria-pressed', String(kit.modules.includes(button.dataset.module))));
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
  notify(item.checked ? 'Добавлено в комплект' : 'Убрано из комплекта');
}));
function stepColor(step) {
  const index = rugs.indexOf(currentRug());
  const start = index < 0 && step < 0 ? 0 : index;
  const next = (start + step + rugs.length) % rugs.length;
  form.elements.color.value = rugs[next].dataset.rug;
  syncKit();
}
all('.kit-gallery button').forEach(button => button.addEventListener('click', () => stepColor(Number(button.dataset.step))));

// Keep vertical scrolling and pinch zoom native in the product sheet.
const kitStage = $('.kit-stage');
let swipe;
kitStage.addEventListener('pointerdown', event => {
  swipe = null;
  if (!event.isPrimary || event.button || event.target.closest('button, #kit-preview')) return;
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
  const duration = reverse ? 360 : 560;
  const animate = (element, frames, fraction = 1, delay = 0) => {
    const animation = element.animate(frames, {
      duration: duration * fraction, delay: duration * delay, fill: 'both',
      easing: 'cubic-bezier(.22,.74,.18,1)', direction: reverse ? 'reverse' : 'normal',
    });
    flight.push(animation);
  };
  if (rect) currentRug().classList.add('in-flight');
  animate($('#kit-view'), [{ transform: offset, opacity: rect ? 1 : 0 }, { transform: 'none', opacity: 1 }]);
  animate(dialog, { backgroundColor: ['transparent', '#fff'] }, .46, reverse ? .54 : 0);
  animate($('.kit-surface'), { opacity: [0, 1] }, .67, reverse ? .33 : 0);
  animate(form, { opacity: [0, 1], transform: ['translateX(48px)', 'none'] }, .68, reverse ? 0 : .32);
  for (const control of all('#close-kit, #rotate-kit, .scale-cat, .kit-gallery, #kit-dialog .cart-button')) {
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
  fromRow = !!trigger.closest('.rug-fan__selection');
  if (trigger.dataset.rug) form.elements.color.value = trigger.dataset.rug;
  preparePortraits();
  syncKit();
  const rect = rowPosition();
  trigger.focus({ preventScroll: true });
  dialog.showModal();
  dialog.scrollTop = 0;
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
  if (fromRow && document.activeElement.matches('[data-rug]')) currentRug()?.focus({ preventScroll: true });
  closing = false;
}

all('[data-rug], [data-open-kit]').forEach(button => button.addEventListener('click', () => openKit(button)));
$('#close-kit').addEventListener('click', closeKit);
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeKit();
});

const cart = $('#cart-dialog');
cart.querySelector('form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'continue' || !dialog.open) return;
  event.preventDefault();
  cart.close();
  // The visitor has already interacted. Use up any remaining sticky distance
  // without moving the row, so the very next scroll reveals the app.
  const pin = $('.rug-fan__sticky');
  if (fromRow && Math.abs(pin.getBoundingClientRect().top) < 1) {
    const remaining = $('#shades').getBoundingClientRect().top;
    if (remaining > 0) scrollBy({ top: remaining, behavior: 'instant' });
  }
  closeKit();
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

function updateCount() {
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  all('[data-open-cart]').forEach(button => {
    button.querySelector('span').hidden = !count;
    button.querySelector('span').textContent = count;
    button.setAttribute('aria-label', count ? 'Корзина, товаров ' + count : 'Корзина');
  });
}
updateCount();

function renderCart(message) {
  $('#cart-status').textContent = items.length ? message : 'В корзине пока пусто.';
  const list = $('#cart-items');
  list.replaceChildren();
  items.forEach(item => {
    const row = $('#cart-item').content.firstElementChild.cloneNode(true);
    const thumb = row.querySelector('.cart-rug');
    thumb.append(portrait(item.color));
    kitControls.decorate(thumb, item);
    row.dataset.shape = item.shape;
    row.querySelector('h3').textContent = colorName(item.color);
    row.querySelector('.cart-spec').textContent = shapeName(item.shape) + ' · ' + kitControls.describe(item);
    row.querySelector('.cart-extras').textContent = kitControls.accessoryNames(item) || 'Без аксессуаров';
    row.querySelector('.cart-quantity span').textContent = item.quantity;
    row.querySelector('[data-cart="less"]').disabled = item.quantity === 1;
    list.append(row);
  });
}

function saveCart(message = '', kit = null) {
  try {
    localStorage.setItem(cartKey, JSON.stringify(items));
    if (kit) localStorage.setItem(storageKey, JSON.stringify(kit));
  } catch {
    message = 'Хранение отключено. Корзина доступна, пока открыта страница.';
  }
  updateCount();
  renderCart(message);
}

function showCart() {
  cart.showModal();
  cart.scrollTop = 0;
  if (canMove()) cart.animate({ transform: ['translateX(100%)', 'none'] },
    { duration: 320, easing: 'cubic-bezier(.2,.72,.24,1)' });
}
all('[data-open-cart]').forEach(button => button.addEventListener('click', () => {
  if (closing) return;
  renderCart('');
  showCart();
}));
cart.addEventListener('click', event => {
  if (event.target === cart && event.clientX < cart.getBoundingClientRect().left) cart.close();
});
$('#cart-items').addEventListener('click', event => {
  const button = event.target.closest('[data-cart]');
  if (!button) return;
  const index = [...$('#cart-items').children].indexOf(button.closest('li'));
  const action = button.dataset.cart;
  if (action === 'remove') items.splice(index, 1);
  else items[index].quantity += action === 'more' ? 1 : -1;
  saveCart();
  const row = $('#cart-items').children[Math.min(index, items.length - 1)];
  const target = row?.querySelector('[data-cart="' + action + '"]:enabled') ||
    row?.querySelector('[data-cart="more"]') || $('#cart-dialog .cart-close');
  target.focus({ preventScroll: true });
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (closing || !kitControls.validate(true)) return;
  const kit = kitControls.current();
  const existing = items.find(item => kitControls.same(item, kit));
  if (existing) existing.quantity++;
  else items.unshift({ ...kit, quantity: 1 });
  saveCart('Комплект добавлен', kit);
  showCart();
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
