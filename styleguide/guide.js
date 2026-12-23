const rugPresets = { cat: [57, 86], medium: [120, 160], large: [160, 230] };
const formatCm = value => String(value).replace('.', ',');
const validCm = value => Number.isFinite(value) && value >= 50 && value <= 400 && Number.isInteger(value * 10);

// These controls update the same specification in the configurator and the guide.
function bindRugSize(form, spec, onEdit = () => {}, onSizeDrag = onEdit) {
  const fields = form.elements;
  const { widthCm: width, lengthCm: length } = fields;
  const warning = form.querySelector('#size-warning');
  let sizeValid = true;
  const previous = {};
  fields.rugShape.value = spec.shape;

  function presetFor(key) {
    const [w, l] = rugPresets[key];
    return { widthCm: spec.shape === 'round' ? l : w, lengthCm: l };
  }
  function markPreset() {
    fields.rugSize.value = Object.keys(rugPresets).find(key => {
      const size = presetFor(key);
      return spec.widthCm === size.widthCm && spec.lengthCm === size.lengthCm;
    }) || 'custom';
  }
  function setSize(size) {
    sizeValid = true;
    spec.widthCm = size.widthCm;
    spec.lengthCm = size.lengthCm;
    width.value = formatCm(spec.widthCm);
    length.value = formatCm(spec.lengthCm);
    warning.hidden = true;
    width.removeAttribute('aria-invalid');
    length.removeAttribute('aria-invalid');
    markPreset();
  }
  function configureShape(size) {
    const round = spec.shape === 'round';
    const name = round ? 'Диаметр' : 'Ширина';
    form.querySelector('#measure-name').textContent = name;
    for (const field of [width, length]) {
      field.parentElement.title = 'Тяните влево или вправо' + (round ? '' : '. С Shift — обе стороны пропорционально');
    }
    width.setAttribute('aria-label', name + ' в сантиметрах');
    length.disabled = round;
    length.parentElement.hidden = round;
    setSize(size);
  }
  configureShape(spec);

  function validate(report = false) {
    let bad;
    const values = [];
    for (const field of length.disabled ? [width] : [width, length]) {
      const raw = field.value.trim().replace(',', '.');
      const value = Number(raw);
      const valid = /^\d{1,3}(\.\d)?$/.test(raw) && validCm(value);
      if (!valid && !bad) bad = field;
      field.setAttribute('aria-invalid', String(!valid && report));
      values.push(value);
    }
    sizeValid = !bad;
    warning.hidden = !bad || !report;
    if (bad) {
      fields.rugSize.value = 'custom';
      if (report) {
        bad.focus({ preventScroll: true });
        bad.scrollIntoView({ block: 'center' });
      }
      return false;
    }
    spec.widthCm = values[0];
    spec.lengthCm = values[1] ?? values[0];
    if (length.disabled) length.value = width.value;
    markPreset();
    return true;
  }
  form.addEventListener('change', event => {
    const { name, value } = event.target;
    if (name === 'rugShape') {
      previous[spec.shape] = { widthCm: spec.widthCm, lengthCm: spec.lengthCm };
      spec.shape = value;
      const preset = fields.rugSize.value;
      const fallback = preset === 'custom' && value === 'round'
        ? { widthCm: spec.lengthCm, lengthCm: spec.lengthCm }
        : presetFor(preset === 'custom' ? 'medium' : preset);
      configureShape(previous[value] || fallback);
    }
    if (name === 'rugSize' && value !== 'custom') setSize(presetFor(value));
  });
  form.querySelector('[value=custom]').addEventListener('click', event => {
    if (event.detail) width.focus();
  });
  // Measure from the start of each drag, so proportional edits never accumulate rounding error.
  const roundCm = value => Math.round(value * 10) / 10;
  function resizeSide(input, start, delta, linked, update = onEdit) {
    const side = input.name;
    const other = input === width ? 'lengthCm' : 'widthCm';
    const ratio = start[other] / start[side];
    const both = linked && !length.disabled;
    const min = both ? Math.max(50, 50 / ratio) : 50;
    const max = both ? Math.min(400, 400 / ratio) : 400;
    const value = Math.max(min, Math.min(max, start[side] + delta));
    const next = {
      [side]: roundCm(value),
      [other]: length.disabled ? roundCm(value) : both ? roundCm(value * ratio) : start[other],
    };
    if (spec.widthCm === next.widthCm && spec.lengthCm === next.lengthCm) return;
    setSize(next);
    update();
  }
  function bindMeasure(input) {
    const label = input.parentElement;
    const snapshot = () => ({ widthCm: spec.widthCm, lengthCm: spec.lengthCm });
    let drag;
    let moved = false;
    label.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      moved = false;
      drag = { id: event.pointerId, x: event.clientX, start: snapshot(), linked: event.shiftKey };
      label.setPointerCapture(event.pointerId);
    });
    label.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (drag.linked !== event.shiftKey) {
        if (moved) {
          drag.start = snapshot();
          drag.x = event.clientX;
        }
        drag.linked = event.shiftKey;
      }
      const dx = event.clientX - drag.x;
      if (!moved && Math.abs(dx) < 4) return;
      if (!moved) {
        input.blur();
        label.classList.add('scrubbing');
        moved = true;
      }
      resizeSide(input, drag.start, Math.round(dx / 2), drag.linked, onSizeDrag);
    });
    label.addEventListener('lostpointercapture', event => {
      if (drag?.id !== event.pointerId) return;
      label.classList.remove('scrubbing');
      drag = null;
      if (moved) onEdit();
    });
    label.addEventListener('click', event => {
      if (moved && event.detail) event.preventDefault();
    });
    input.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      resizeSide(input, snapshot(), event.key === 'ArrowUp' ? 1 : -1, event.shiftKey);
    });
  }
  for (const input of [width, length]) {
    bindMeasure(input);
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => {
      const wasValid = sizeValid;
      if (validate() || wasValid) onEdit();
    });
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (validate(true)) input.blur();
    });
  }

  return { validate, sizeValid: () => sizeValid, restoreSize: () => setSize(spec) };
}

function showToyPrices(additions) {
  for (const button of additions) {
    const price = document.createElement('b');
    price.className = 'price';
    price.textContent = kitPrices.format(kitPrices.toys[button.dataset.module]);
    button.querySelector('span').append(price);
    button.insertAdjacentHTML('beforeend', `
      <svg class="toy-toggle" viewBox="0 0 24 24" aria-hidden="true">
        <path class="plus" d="M3 12h18M12 3v18"/>
        <path class="check" d="m3.5 12 5.8 5.8L20.5 6.6"/>
      </svg>`);
  }
}

// WebKit can run deferred scripts before nested @imports have finished.
window.addEventListener('load', () => {
  const [widthCm, lengthCm] = rugPresets.medium;
  bindRugSize(document.querySelector('#kit-form'), { shape: 'rect', widthCm, lengthCm });

  // Read computed roles, including aliases. Let the browser resolve CSS colour syntax.
  const tokens = getComputedStyle(document.documentElement);
  const canvas = document.createElement('canvas').getContext('2d');
  function color(role) {
    const value = tokens.getPropertyValue('--' + role).trim();
    if (!CSS.supports('color', value)) throw Error('Missing colour: ' + role);
    canvas.fillStyle = value;
    return canvas.fillStyle;
  }
  function luminance(role) {
    canvas.fillStyle = color(role);
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = Array.from(canvas.getImageData(0, 0, 1, 1).data, byte => {
      const n = byte / 255;
      return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  }

  const roles = {
    paper: 'Фон', ink: 'Текст', muted: 'Подписи', line: 'Разделители',
    'on-film': 'Текст на видео', 'control-bg': 'Элементы управления',
    'marker-charging': 'Разрядка', 'marker-ready': 'Готово', 'modules-bg': 'Фон каталога',
  };
  for (const [role, title] of Object.entries(roles)) {
    const sample = document.createElement('li');
    sample.dataset.role = role;
    sample.style.setProperty('--sample', 'var(--' + role + ')');
    sample.textContent = title;
    const value = document.createElement('code');
    value.textContent = '--' + role + ' · ' + color(role);
    sample.append(value);
    document.querySelector('.palette').append(sample);
  }

  for (const [foreground, background] of [['ink','paper'], ['muted','modules-bg'], ['button-text','button-bg']]) {
    const [dark, light] = [foreground, background].map(luminance).sort((a, b) => a - b);
    const example = document.createElement('p');
    example.style.color = color(foreground);
    example.style.background = color(background);
    example.textContent = foreground + ' / ' + background + ' · ' + ((light + .05) / (dark + .05)).toFixed(2) + '∶1';
    document.querySelector('.contrast').append(example);
  }

  const cards = document.querySelectorAll('[data-module]');
  showToyPrices(cards);
  for (const card of cards) card.addEventListener('click', () => {
    card.setAttribute('aria-pressed', String(card.getAttribute('aria-pressed') !== 'true'));
  });
});
