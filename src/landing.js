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
const rugDetail = $('#rug-detail');
function updateHeader() {
  const edge = header.getBoundingClientRect().bottom + 1; // Allow for fractional anchor positions.
  const overHome = home.getBoundingClientRect().bottom > edge;
  // Restore the filled button as soon as the picker action scrolls behind the header.
  const overRow = fan.classList.contains('has-picker') &&
    shades.getBoundingClientRect().top <= edge && kitAction.getBoundingClientRect().bottom > edge;
  const detail = rugDetail.getBoundingClientRect();
  // Use the same fade as the hero once the film unpins and its labels scroll up.
  const fadeDistance = 50;
  const overDetail = detail.top <= 1 && detail.bottom >= innerHeight - fadeDistance;
  header.classList.toggle('solid', scrollY > fadeDistance && !overDetail);
  header.classList.toggle('choose-filled', !overHome && !overRow);
}
addEventListener('scroll', updateHeader, { passive: true });
addEventListener('resize', updateHeader);
// The colour picker collapses its scroll distance when the film finishes.
const headerLayout = new ResizeObserver(updateHeader);
headerLayout.observe(fan);
headerLayout.observe(rugDetail);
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
  const start = $('#start-film');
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
  let attempt = 0;
  film.muted = true;
  film.defaultMuted = true;
  start.hidden = wanted || reduced.matches;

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
    const request = ++attempt;
    if (!wanted || !visible || document.hidden) {
      film.pause();
      return;
    }
    const source = portrait.matches ? film.dataset.tall : film.dataset.wide;
    if (film.error || film.getAttribute('src') !== source) {
      const time = film.currentTime;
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

  function updateControl() {
    toggle.classList.toggle('playing', !film.paused);
    toggle.setAttribute('aria-label', film.paused ? 'Воспроизвести видео' : 'Пауза');
  }
  film.addEventListener('playing', () => {
    start.hidden = true;
    film.classList.add('ready');
  });
  film.addEventListener('play', updateControl);
  film.addEventListener('pause', updateControl);
  film.addEventListener('timeupdate', () => {
    if (film.duration) elapsed.setAttribute('stroke-dashoffset', 1 - film.currentTime / film.duration);
  });
  film.addEventListener('error', () => {
    film.classList.remove('ready');
    start.hidden = false;
    wanted = false;
    updateControl();
  });
  start.addEventListener('click', () => {
    visible = true;
    wanted = true;
    sync();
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
  watchMedia(portrait, sync);
  reduced.addEventListener('change', () => {
    wanted = !reduced.matches;
    start.hidden = true;
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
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
  rail.classList.add('has-highlight');
  function move(index) {
    const label = labels.children[index];
    if (!label.style.width) return;
    pill.style.left = label.style.left;
    pill.style.width = label.style.width;
    labels.style.transform = 'translateX(-' + label.style.left + ')';
  }
  const geometry = new ResizeObserver(() => {
    const x = rail.getBoundingClientRect().left;
    choices.forEach((button, index) => {
      const box = button.getBoundingClientRect();
      const label = labels.children[index];
      label.style.left = Math.max(0, box.left - x) + 'px';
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
  const revisions = { chase: '?v=chase-original', glow: '?v=wine-18', care: '?v=wine-18' };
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
  const resumeAt = new Map();
  const finished = new Set();
  const clamp = n => Math.min(1, Math.max(0, n));
  videos.forEach(video => { video.muted = true; });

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
        const revision = revisions[video.dataset.film] ?? (portrait.matches ? '?v=portrait-2' : '');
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
          if (error.name !== 'AbortError' && i === active && video.paused && visible) {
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
    if (wipe.length && Math.abs(progress - active) > .015) stopWipe();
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
    scenes.forEach(scene => scene.classList.remove('departing', 'arriving'));
  }
  choices.forEach((choice, i) => choice.addEventListener('click', () => {
    if (reduced.matches) return paint(i);
    const previous = active;
    stopWipe();
    jumpTo(i);
    paint();
    if (previous === i || !stage.animate) return;
    const old = scenes[previous], next = scenes[i];
    old.classList.add('departing');
    next.classList.add('arriving');
    const timing = {duration: 520, easing: 'cubic-bezier(.35,0,.22,1)'};
    const direction = i > previous ? 1 : -1;
    const from = direction > 0 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)';
    wipe = [
      next.querySelector('.room-shot').animate({clipPath: [from, 'inset(0 0 0 0)']}, timing),
      old.querySelector('.room-copy').animate({transform: ['none', 'translateY(' + -direction * 100 + '%)']}, timing),
      next.querySelector('.room-copy').animate({transform: ['translateY(' + direction * 100 + '%)', 'none']}, timing),
    ];
    const current = wipe;
    wipe[0].onfinish = () => { if (wipe === current) stopWipe(); };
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
    if (videos[active].error) {
      videos[active].removeAttribute('src');
      paused = true;
    }
    if (finished.delete(videos[active])) {
      videos[active].currentTime = 0;
      paused = false;
    } else paused = !paused;
    updatePlayback();
  });
  // Restoring scroll can queue the initial and restored positions together.
  new IntersectionObserver(entries => {
    nearby = entries[entries.length - 1].isIntersecting;
    if (nearby) {
      room.classList.add('nearby');
      paint();
    }
  }, {rootMargin:'320px 0px'}).observe(stage);
  new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) paint();
    else updatePlayback();
  }).observe(stage);
  addEventListener('scroll', () => {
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
    stopWipe();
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

const kitControls = createKitControls(form, saved, syncKit);
const kitView = createKitView(dialog, preview, kitControls.toyPreview);
const updatePrice = createPricePanel(form, kitControls);
const shadeCarousel = setupShadeCarousel();
const fanPrice = kitAction.querySelector('.price');
const accessoriesPrice = $('.accessories [data-open-kit] .price');
for (const button of additions) {
  const price = document.createElement('b');
  price.className = 'price';
  price.textContent = kitPrices.format(kitPrices.toys[button.dataset.module]);
  button.querySelector('span').append(price);
}
function syncKit(persist = true) {
  const kit = kitControls.current();
  const { total } = kitPrices.quote(kit);
  updatePrice(kit, total);
  kitPrices.display(fanPrice, total);
  kitPrices.display(accessoriesPrice, total, !dialog.open);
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
  const scroll = stackedKit.matches ? dialog : form;
  form.classList.toggle('scrolling', scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop > 1);
}
const panelResize = new ResizeObserver(updateBuyArea);
panelResize.observe(form);
panelResize.observe(buyArea);
panelResize.observe(form.querySelector('.size-field'));
form.addEventListener('scroll', updateBuyArea, { passive: true });
dialog.addEventListener('scroll', updateBuyArea, { passive: true });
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
  animate(dialog, { backgroundColor: ['transparent', getComputedStyle(dialog).backgroundColor] }, .46, reverse ? .54 : 0);
  animate($('.kit-surface'), { opacity: [0, 1] }, .67, reverse ? .33 : 0);
  animate(form, [
    { opacity: 0, transform: 'scale(.92)' },
    { opacity: 1, transform: 'scale(1.008)', offset: .72 },
    { opacity: 1, transform: 'none' },
  ], .76, reverse ? 0 : .24);
  for (const control of all('#close-kit, .kit-zoom, .kit-footer, .kit-stage .cart-button')) {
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
cart.querySelector('form').addEventListener('submit', event => {
  if (event.submitter?.value !== 'continue' || !dialog.open) return;
  event.preventDefault();
  cart.close();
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
  // Keep the live rows on quantity changes so focus and price transitions survive.
  if (!cart.open) list.replaceChildren();
  let total = 0;
  items.forEach((item, index) => {
    let row = list.children[index];
    if (!row) {
      row = $('#cart-item').content.firstElementChild.cloneNode(true);
      const thumb = row.querySelector('.cart-rug');
      thumb.append(portrait(item.color));
      kitControls.decorate(thumb, item);
      row.dataset.shape = item.shape;
      row.querySelector('h3').textContent = colorName(item.color);
      row.querySelector('.cart-spec').textContent = shapeName(item.shape) + ' · ' + kitControls.describe(item);
      row.querySelector('.cart-extras').textContent = kitControls.accessoryNames(item) || 'Без аксессуаров';
      list.append(row);
    }
    const unit = kitPrices.quote(item).total;
    const subtotal = unit * item.quantity;
    total += subtotal;
    kitPrices.display(row.querySelector('.price'), subtotal, cart.open);
    row.querySelector('.cart-cost small').textContent = item.quantity > 1 ? 'по ' + kitPrices.format(unit) : '';
    row.querySelector('.cart-quantity span').textContent = item.quantity;
    row.querySelector('[data-cart="less"]').disabled = item.quantity === 1;
  });
  $('#cart-total').hidden = !items.length;
  kitPrices.display($('#cart-total .price'), total, cart.open && !!items.length);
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
  if (cart.open) return;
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
  if (action === 'remove') {
    items.splice(index, 1);
    button.closest('li').remove();
  } else items[index].quantity += action === 'more' ? 1 : -1;
  saveCart();
  const row = $('#cart-items').children[Math.min(index, items.length - 1)];
  const target = row?.querySelector('[data-cart="' + action + '"]:enabled') ||
    row?.querySelector('[data-cart="more"]') || $('#cart-dialog .cart-close');
  target.focus({ preventScroll: true });
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!dialog.open || closing || cart.open || !kitControls.validate(true)) return;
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
