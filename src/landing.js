const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const header = $('#header');
const menu = $('.menu');

function setMenu(open) {
  header.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => setMenu(!header.classList.contains('open')));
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
matchMedia('(max-width: 1000px)').addEventListener('change', () => setMenu(false));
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

const hero = $('#home');
const story = $('#story');
const storyText = [
  [$('#hero-title').textContent, $('#hero-copy').textContent],
  ['В движении', 'Кот тянется, цепляет ворс когтями, и ковёр снимает заряд с шерсти.'],
  ['Без искры', 'Теперь можно гладить. Кот сам подставляет лоб под ладонь.'],
];
let frame = 0;
let storyTimer;
let storyRequest = 0;

function prepareStory() {
  const template = $('#story-frames');
  if (template) template.replaceWith(template.content);
}
for (const control of [story, $('.arrows')]) {
  control.addEventListener('pointerenter', prepareStory, { once: true });
  control.addEventListener('focusin', prepareStory, { once: true });
}

async function showStory(index, play = false) {
  clearTimeout(storyTimer);
  const request = ++storyRequest;
  frame = (index + storyText.length) % storyText.length;
  prepareStory();
  // Keep the previous photo visible on a slow connection or a rapid double tap.
  const image = all('#home .frames img')[frame];
  if (!image.complete) {
    try { await image.decode(); } catch { /* The caption still describes the frame. */ }
    if (request !== storyRequest) return;
  }
  const last = frame === storyText.length - 1;
  const playing = play && !last && !reduced.matches;
  showImage('#home', frame);
  $('#hero-title').textContent = storyText[frame][0];
  $('#hero-copy').textContent = storyText[frame][1];
  $('#current-frame').textContent = String(frame + 1).padStart(2, '0');
  $('.track i').style.transform = 'translateX(' + frame * 100 + '%)';
  story.classList.toggle('playing', playing);
  story.lastElementChild.textContent = playing ? 'Пауза' : last ? 'Сначала' :
    frame === 0 ? 'Смотреть историю' : reduced.matches ? 'Следующий кадр' : 'Продолжить';
  if (playing) storyTimer = setTimeout(() => showStory(frame + 1, true), 4200);
}
story.addEventListener('click', () => {
  if (story.classList.contains('playing')) showStory(frame);
  else if (frame === storyText.length - 1) showStory(0);
  else showStory(frame + 1, true);
});
all('.arrows button').forEach((button, i) => {
  button.addEventListener('click', () => showStory(frame + (i ? 1 : -1)));
});

// Swipe between frames when the arrow controls are hidden.
const heroControls = $('.hero-bottom');
let swipeStart;
hero.addEventListener('pointerdown', event => {
  swipeStart = null;
  if (event.pointerType !== 'touch' || !event.isPrimary || story.contains(event.target)) return;
  if (!heroControls.offsetHeight) {
    prepareStory();
    swipeStart = event;
  }
});
hero.addEventListener('pointercancel', () => { swipeStart = null; });
hero.addEventListener('pointerup', event => {
  if (swipeStart?.pointerId !== event.pointerId) return;
  const dx = event.clientX - swipeStart.clientX;
  const dy = event.clientY - swipeStart.clientY;
  swipeStart = null;
  if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.5) showStory(frame - Math.sign(dx));
});

function pauseStory() {
  ++storyRequest;
  frame = all('#home .frames img').findIndex(image => image.classList.contains('current'));
  if (story.classList.contains('playing')) showStory(frame);
}
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) pauseStory();
}).observe(hero);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseStory(); });
reduced.addEventListener('change', pauseStory);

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

// Fetch both poses before the visitor can swipe or switch the indicator.
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  entry.target.classList.add('nearby');
  for (const image of entry.target.querySelectorAll('img')) image.loading = 'eager';
}, {rootMargin:'32px 0px'}).observe($('#about figure'));

function setupRoom() {
  const room = $('#day');
  const stage = $('.room-stage');
  const scenes = all('.room-scene');
  const videos = all('.room-scene video');
  const copy = $('.room-copy');
  const choices = all('.room-tools .switch button');
  const play = $('.room-play');
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  const last = scenes.length - 1;
  let active = 0;
  let paused = reduced.matches;
  let nearby = false;
  let visible = false;
  let scheduled = false;
  let progress = 0;
  let pinned = false;
  let viewportWidth = innerWidth;
  const resumeAt = new Map();
  const completed = new Set();
  const clamp = n => Math.min(1, Math.max(0, n));

  function controls() {
    const replay = completed.has(videos[active]);
    play.classList.toggle('playing', !paused && !replay);
    play.classList.toggle('replay', replay);
    const label = replay ? 'Повторить видео' : paused ? 'Воспроизвести видео' : 'Приостановить видео';
    if (play.getAttribute('aria-label') !== label) play.setAttribute('aria-label', label);
  }

  function updatePlayback() {
    videos.forEach((video, i) => {
      const distance = Math.abs(progress - i);
      const needed = reduced.matches ? i === active : distance <= 1.05;
      if (needed && (nearby || visible) && !document.hidden) {
        const group = video.dataset.film === 'care' ? 'films/' : 'studio/';
        const file = './assets/kototok/day/room/' + group + video.dataset.film + (portrait.matches ? '-m' : '');
        if (video.getAttribute('poster') !== file + '.webp') {
          video.poster = file + '.webp';
          if (video.hasAttribute('src')) {
            resumeAt.set(video, video.currentTime);
            video.removeAttribute('src');
            video.load();
          }
        }
        // The next film warms up just before the wipe. A paused visit only needs posters.
        if (!paused && !video.hasAttribute('src') && distance < .9) {
          video.src = file + '.mp4';
          video.preload = 'auto';
          const time = resumeAt.get(video);
          if (time) video.currentTime = time;
          resumeAt.delete(video);
        }
      }
      // Keep the drop visible for its whole duration. Never restart it on scroll.
      // Only the foreground film plays. Its neighbour holds its last frame during the wipe.
      const ready = i === active && (video.loop || progress >= i - .2);
      if (!visible || paused || document.hidden || !ready || completed.has(video)) {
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
    controls();
  }

  function paint() {
    scheduled = false;
    const rect = room.getBoundingClientRect();
    const height = stage.offsetHeight;
    const distance = rect.height - height;
    if (viewportWidth === innerWidth) {
      pinned = rect.top <= header.offsetHeight + 2 && rect.bottom >= header.offsetHeight + height - 2;
    }
    progress = reduced.matches || !distance ? active : last * clamp((header.offsetHeight - rect.top) / distance);
    active = Math.round(progress);
    const top = copy.offsetTop;
    const size = copy.offsetHeight;
    const copyEdge = y => clamp((y * height - top) / size) * size;
    // One moving boundary for the film and its caption, including on the way back.
    const edge = i => clamp((i - .2 - progress) / .6);
    scenes.forEach((scene, i) => {
      const travel = copyEdge(edge(i)) + copyEdge(edge(i + 1)) - size;
      scene.style.setProperty('--edge', edge(i) * 100 + '%');
      scene.style.setProperty('--shift', travel * (portrait.matches ? 1 : .53) + 'px');
      if (choices[i].getAttribute('aria-pressed') !== String(i === active)) {
        scene.setAttribute('aria-hidden', String(i !== active));
        choices[i].setAttribute('aria-pressed', String(i === active));
      }
    });
    updatePlayback();
  }

  function schedule() {
    if (!scheduled) requestAnimationFrame(paint);
    scheduled = true;
  }
  function jumpTo(i, behavior) {
    const rect = room.getBoundingClientRect();
    const start = scrollY + rect.top - header.offsetHeight;
    if (reduced.matches) {
      active = i;
      paint();
      if (behavior === 'instant') scrollTo({top: start, behavior});
    } else {
      scrollTo({top: start + (rect.height - stage.offsetHeight) * i / last, behavior});
    }
  }
  choices.forEach((choice, i) => choice.addEventListener('click', () => jumpTo(i, 'smooth')));
  const variant = new URLSearchParams(location.search).get('day');
  const links = new Map([['morning',0],['steps',1],['feet',1],['day',1],['evening',2],['care',3]]);
  if (links.has(variant)) {
    const linked = () => {
      if (!location.hash || location.hash === '#day') requestAnimationFrame(() => jumpTo(links.get(variant), 'instant'));
    };
    addEventListener('load', () => requestAnimationFrame(linked), {once:true});
    addEventListener('hashchange', linked);
  }
  videos.forEach(video => video.addEventListener('ended', () => {
    completed.add(video);
    controls();
  }));
  play.addEventListener('click', () => {
    const video = videos[active];
    if (!video.loop && progress < active - .2) jumpTo(active, 'smooth');
    if (completed.has(video)) {
      completed.delete(video);
      resumeAt.delete(video);
      video.currentTime = 0;
      paused = false;
    } else {
      paused = !paused;
    }
    updatePlayback();
  });
  new IntersectionObserver(([entry]) => {
    nearby = entry.isIntersecting;
    if (nearby) {
      room.classList.add('nearby');
      paint();
    }
  }, {rootMargin:'320px 0px'}).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) paint();
    else updatePlayback();
  }).observe(stage);
  addEventListener('scroll', () => { if (visible && !reduced.matches) schedule(); }, {passive:true});
  addEventListener('resize', () => {
    // The sections above us resize too. Anchor to the same chapter on rotation.
    const retain = viewportWidth !== innerWidth && visible && pinned;
    viewportWidth = innerWidth;
    if (retain) jumpTo(active, 'instant');
    schedule();
  });
  document.addEventListener('visibilitychange', updatePlayback);
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    if (visible) jumpTo(active, 'instant');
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
  }
}

function syncKit() {
  const color = form.elements.color.value;
  const legacy = color === 'sunset';
  $('#legacy-fan-color').hidden = !legacy;
  $('#legacy-rug-color').hidden = !legacy;
  portraits.forEach((image, index) => image.classList.toggle('current', colors[index].checked));
  preview.dataset.color = color;
  preview.setAttribute('aria-label', 'Ковёр «' + colorName(color) + '»');
  $('#kit-color').textContent = colorName(color);
  additions.forEach(button => {
    const input = accessories.find(item => item.value === button.dataset.module);
    button.setAttribute('aria-pressed', String(input.checked));
  });
}
syncKit();
form.addEventListener('change', syncKit);
additions.forEach(button => button.addEventListener('click', () => {
  const item = accessories.find(input => input.value === button.dataset.module);
  item.checked = !item.checked;
  syncKit();
  notify(item.checked ? 'Добавлено в комплект' : 'Убрано из комплекта');
}));
all('.kit-gallery button').forEach(button => button.addEventListener('click', () => {
  const step = Number(button.dataset.step);
  const index = rugs.indexOf(currentRug());
  const start = index < 0 && step < 0 ? 0 : index;
  const next = (start + step + rugs.length) % rugs.length;
  form.elements.color.value = rugs[next].dataset.rug;
  syncKit();
}));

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
  const offset = rect ? 'translate(' + x + 'px,' + y + 'px) scale(' + rect.width / target.width + ')' : 'scale(.96)';
  const duration = reverse ? 360 : 560;
  const animate = (element, frames, fraction = 1, delay = 0) => {
    const animation = element.animate(frames, {
      duration: duration * fraction, delay: duration * delay, fill: 'both',
      easing: 'cubic-bezier(.22,.74,.18,1)', direction: reverse ? 'reverse' : 'normal',
    });
    flight.push(animation);
  };
  if (rect) currentRug().classList.add('in-flight');
  animate(preview, [{ transform: offset, opacity: rect ? 1 : 0 }, { transform: 'none', opacity: 1 }]);
  animate(dialog, { backgroundColor: ['transparent', '#fff'] }, .46, reverse ? .54 : 0);
  animate($('.kit-surface'), { opacity: [0, 1] }, .67, reverse ? .33 : 0);
  animate(form, { opacity: [0, 1], transform: ['translateX(48px)', 'none'] }, .68, reverse ? 0 : .32);
  for (const control of all('#close-kit, .kit-gallery, #kit-dialog .cart-button')) {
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
const cartKey = 'kototok-cart';
const savedCart = readSaved(cartKey);
const items = Array.isArray(savedCart) ? savedCart.filter(item =>
  colors.some(color => color.value === item?.color) && Array.isArray(item.modules) &&
  Number.isSafeInteger(item.quantity) && item.quantity > 0
) : [];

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
    row.querySelector('img').replaceWith(portrait(item.color));
    row.querySelector('h3').textContent = colorName(item.color);
    const names = accessories.filter(input => item.modules.includes(input.value))
      .map((input, i) => {
        const name = input.parentElement.textContent.trim();
        return i ? name.toLowerCase() : name;
      });
    row.querySelector('p').textContent = names.join(', ') || 'Без аксессуаров';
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
  if (closing) return;
  const data = new FormData(form);
  const kit = { color: data.get('color'), modules: data.getAll('module') };
  const existing = items.find(item => item.color === kit.color && item.modules.join() === kit.modules.join());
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
