(() => {
  const section = document.querySelector('#about');
  const scene = section.querySelector('.touch-scene');
  const button = section.querySelector('#touch-toggle');
  const lamp = document.querySelector('#lamp');
  let stroke;
  let handledStroke = false;

  function toggleTouch() {
    const ready = section.dataset.state !== 'ready';
    section.dataset.state = ready ? 'ready' : 'active';
    section.querySelectorAll('.touch-copy [aria-live] span').forEach(span => {
      span.setAttribute('aria-hidden', String(span.matches(':first-child') === ready));
    });
    section.querySelector('.paw').setAttribute('aria-hidden', String(ready));
    section.querySelector('.pet').setAttribute('aria-hidden', String(!ready));
    section.querySelector('#charge-state').textContent = ready ? 'Заряд снят' : 'Идёт разрядка';
    section.querySelector('#gesture').textContent = ready ? 'Без искры' : 'Проведите по ворсу';
    button.querySelector('b').textContent = ready ? 'Сначала' : 'Снять заряд';
  }

  // A swipe, a tap on the photo and a native button are equivalent. Vertical scroll stays native.
  button.addEventListener('click', toggleTouch);
  scene.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    handledStroke = false;
    stroke = { x: event.clientX, y: event.clientY, id: event.pointerId };
    scene.setPointerCapture(event.pointerId);
  });
  scene.addEventListener('pointerup', event => {
    if (stroke?.id !== event.pointerId) return;
    const dx = Math.abs(event.clientX - stroke.x);
    const dy = Math.abs(event.clientY - stroke.y);
    handledStroke = Math.max(dx, dy) >= 14;
    if (dx >= 32 && dx > 1.4 * dy) toggleTouch();
    stroke = null;
  });
  scene.addEventListener('pointercancel', () => { stroke = null; });
  scene.addEventListener('click', () => { if (!handledStroke) toggleTouch(); });

  function toggleLamp() {
    const on = lamp.classList.toggle('on');
    lamp.querySelector('#lamp-toggle b').textContent = on ? 'Выключить лампу' : 'Включить лампу';
    lamp.querySelector('.lamp-scene picture:first-child img').setAttribute('aria-hidden', String(on));
    lamp.querySelector('.lamp-scene picture:last-child img').setAttribute('aria-hidden', String(!on));
  }
  lamp.querySelector('#lamp-toggle').addEventListener('click', toggleLamp);
  lamp.querySelector('.lamp-scene').addEventListener('click', toggleLamp);
})();
