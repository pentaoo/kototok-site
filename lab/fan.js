// Both labs persist the selected variant without adding a history entry.
function labTools(parameter, key, onResize) {
  const url = new URL(location.href);
  const buttons = [...document.querySelectorAll('.styles button')];
  const phone = document.querySelector('.phone');
  const site = document.querySelector('.views a');
  const section = site.hash;

  phone.addEventListener('click', () => {
    phone.setAttribute('aria-pressed', String(document.body.classList.toggle('narrow')));
    onResize();
  });

  function selectVariant(value, original = false) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset[key] === value));
    url.searchParams.set(parameter, value);
    history.replaceState(null, '', url);
    site.href = '../' + (original ? '' : '?' + parameter + '=' + value) + section;
  }
  return { buttons, initial: url.searchParams.get(parameter), site, selectVariant };
}

const {buttons, initial, site, selectVariant} = labTools('fan', 'take', replay);

// Give the first frame a head start, but let the site's photo fallback
// take over if the connection stalls before the decoder is ready.
function replay() {
  const frame = document.createElement('iframe');
  frame.title = 'Цвет на ощупь';
  frame.src = site.href;
  frame.onload = async () => {
    const win = frame.contentWindow;
    const fan = frame.contentDocument.getElementById('rug');
    const player = fan?.scrollVideo;
    if (!player?.autoFinish) return;
    const wait = ms => new Promise(resolve => win.setTimeout(resolve, ms));
    const video = player.video;
    let ready;
    if (!video) {
      ready = Promise.allSettled(Array.from(fan.querySelectorAll('.rug-photo'), image => image.decode()));
    } else if (video.readyState < 2) {
      ready = new Promise(resolve => video.addEventListener('loadeddata', resolve, { once: true }));
    }
    if (ready) await Promise.race([ready, wait(1500)]);
    if (!frame.isConnected) return;
    await wait(230);
    if (frame.isConnected && fan.scrollVideo === player && !fan.classList.contains('sv-static') &&
        player.progress < player.autoFinish.from) {
      win.scrollBy(0, fan.getBoundingClientRect().top + win.innerHeight * .16);
    }
  };
  document.querySelector('main').replaceChildren(frame);
}

function choose(button) {
  selectVariant(button.dataset.take);
  replay();
}

for (const button of buttons) button.addEventListener('click', () => choose(button));
document.querySelector('.replay').addEventListener('click', replay);
choose(buttons.find(item => item.dataset.take === initial) || buttons[0]);
