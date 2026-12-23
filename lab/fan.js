const buttons = [...document.querySelectorAll('[data-take]')];
const phone = document.querySelector('.phone');
const link = document.querySelector('.views a');
const url = new URL(location.href);

// Give the first frame a head start, but let the site's photo fallback
// take over if the connection stalls before the decoder is ready.
function replay() {
  const frame = document.createElement('iframe');
  frame.title = 'Цвет на ощупь';
  frame.src = link.href;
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
  const take = button.dataset.take;
  buttons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
  url.searchParams.set('fan', take);
  history.replaceState(null, '', url);
  link.href = '../?fan=' + take + '#rug';
  replay();
}

for (const button of buttons) button.addEventListener('click', () => choose(button));
phone.addEventListener('click', () => {
  phone.setAttribute('aria-pressed', String(document.body.classList.toggle('narrow')));
  replay();
});
document.querySelector('.replay').addEventListener('click', replay);
choose(buttons.find(item => item.dataset.take === url.searchParams.get('fan')) || buttons[0]);
