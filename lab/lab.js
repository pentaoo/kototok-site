const frame = document.querySelector('iframe');
const site = document.querySelector('.views a');
const phone = document.querySelector('.phone');
const buttons = [...document.querySelectorAll('[data-style]')];
const select = document.querySelector('select');
const [prev, next] = document.querySelectorAll('.compact button');
const url = new URL(location.href);

function choose(style) {
  select.value = style;
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.style === style));
  }
  url.searchParams.set('charge', style);
  history.replaceState(null, '', url);
  site.href = style === 'original' ? '../#about' : '../?charge=' + style + '#about';
  if (frame.contentDocument.querySelector('#about')) {
    frame.contentDocument.documentElement.dataset.charge = style;
    frame.contentWindow.scrollTo(0, 0);
  }
}

function step(delta) {
  const index = (select.selectedIndex + delta + buttons.length) % buttons.length;
  choose(buttons[index].dataset.style);
}

function arrows(event) {
  if (event.target === select || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  step(event.key === 'ArrowLeft' ? -1 : 1);
  if (buttons.includes(event.target)) buttons[select.selectedIndex].focus();
}

for (const button of buttons) {
  select.add(new Option(button.textContent, button.dataset.style));
  button.addEventListener('click', () => choose(button.dataset.style));
}
select.addEventListener('change', () => choose(select.value));
prev.addEventListener('click', () => step(-1));
next.addEventListener('click', () => step(1));
document.addEventListener('keydown', arrows);
phone.addEventListener('click', () => {
  const narrow = document.body.classList.toggle('narrow');
  phone.setAttribute('aria-pressed', String(narrow));
  frame.contentWindow.scrollTo(0, 0);
});
select.value = url.searchParams.get('charge');
choose(select.value || 'cover');

// An inert template keeps the films and other sections out of the preview.
// Use the actual section, symbols and interactions, even in the narrow viewport.
async function preview() {
  const response = await fetch('../index.html', { cache: 'no-cache' });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const template = document.createElement('template');
  template.innerHTML = await response.text();
  const section = template.content.querySelector('#about');
  const symbols = template.content.querySelector('.symbols');
  for (const media of section.querySelectorAll('img, video[src]')) {
    media.src = new URL(media.getAttribute('src'), response.url);
  }
  section.querySelector('figure').classList.add('nearby');
  for (const cue of section.querySelectorAll('.target, #stroke')) cue.classList.add('in-view');
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    doc.documentElement.dataset.charge = select.value;
    doc.addEventListener('keydown', arrows);
  }, { once: true });
  frame.srcdoc = `<!doctype html>
    <html lang="ru" data-charge="${select.value}">
    <meta charset="utf-8">
    <link rel="stylesheet" href="../landing.css?v=rug-paws">
    <link rel="stylesheet" href="../stories.css?v=rug-size">
    <link rel="stylesheet" href="../charge.css?v=pounce">
    <style>:root { --header: 0px }</style>
    <body>${symbols.outerHTML}${section.outerHTML}
    <script src="../src/stories.js?v=pounce"></script>`;
}

preview().catch(error => {
  console.error(error);
  frame.hidden = true;
  document.querySelector('main p').hidden = false;
});
