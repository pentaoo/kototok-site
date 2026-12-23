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

// The form, the top view and cart thumbnails share one centimetre-based specification.
function createKitControls(form, saved, onEdit, onSizeDrag) {
  const toys = {
    chase: {
      option: 'Цвет мяча',
      description: 'Кот подталкивает мяч лапой и ловит с другой стороны кольца.',
      tones: [['Терракота', 'var(--terracotta)'], ['Синий', 'var(--steel)'], ['Зелёный', 'var(--olive)']],
    },
    scratch: {
      option: 'Оплётка',
      description: 'На изогнутой опоре кот может вытянуться во весь рост и поточить когти.',
      tones: [['Песочная', 'var(--sand)'], ['Корица', 'var(--cinnamon)'], ['Графит', 'var(--slate)']],
    },
    tease: {
      option: 'Цвет шарика',
      description: 'Кот задевает шарик лапой, и гибкая дуга раскачивает его над ковром.',
      tones: [['Мандарин', 'var(--tangerine)'], ['Сирень', 'var(--lilac)'], ['Мята', 'var(--mint)']],
    },
  };
  const keys = Object.keys(toys);
  const fields = form.elements;
  const part = (key, tone, top = false) => './assets/kototok/play/' + key +
    (tone ? '-' + tone : '') + (top ? '-top' : '') + '.webp';

  // Older baskets have only a shape, a colour and the names of the selected toys.
  function normalize(item) {
    const shape = item?.shape === 'round' ? 'round' : 'rect';
    const widthCm = validCm(item?.widthCm) ? item.widthCm : shape === 'round' ? rugPresets.medium[1] : rugPresets.medium[0];
    const lengthCm = shape === 'round' ? widthCm : validCm(item?.lengthCm) ? item.lengthCm : rugPresets.medium[1];
    const pile = [3, 8, 16].includes(item?.pile) ? item.pile : 8;
    const tones = Object.fromEntries(keys.map(key => [key, [1, 2].includes(item?.tones?.[key]) ? item.tones[key] : 0]));
    return { shape, widthCm, lengthCm, pile, tones };
  }
  function dimensions(kit) {
    return (kit.shape === 'round' ? 'Ø ' : formatCm(kit.widthCm) + ' × ') + formatCm(kit.lengthCm) + ' см';
  }
  function describe(kit) {
    return dimensions(kit) + ' · Ворс ' + kit.pile + ' мм';
  }
  function accessoryNames(kit) {
    return kit.modules.map(key => toys[key].name + ' («' + toys[key].tones[kit.tones[key]][0] + '»)').join(', ');
  }
  function toyPreview(key, tone) {
    return { name: toys[key].name, src: part(key, tone, true) };
  }
  function same(a, b) {
    return ['color', 'shape', 'widthCm', 'lengthCm', 'pile'].every(key => a[key] === b[key]) &&
      a.modules.length === b.modules.length && a.modules.every(key =>
        b.modules.includes(key) && a.tones[key] === b.tones[key]);
  }

  const spec = normalize(saved);
  const sizing = bindRugSize(form, spec, onEdit, onSizeDrag);
  form.addEventListener('change', event => {
    if (event.target.name === 'pile') spec.pile = Number(event.target.value);
  });
  fields.pile.value = String(spec.pile);
  function current() {
    return { ...spec, tones: { ...spec.tones }, color: fields.color.value,
      modules: Array.from(fields.module).filter(input => input.checked).map(input => input.value) };
  }

  const toyDialog = document.querySelector('#toy-dialog');
  const palette = toyDialog.querySelector('.toy-tones div');
  const cards = {};
  let active;
  let choice;
  function showTone() {
    toyDialog.querySelector('.toy-object').src = part(active, choice);
    toyDialog.querySelector('#tone-name').textContent = toys[active].tones[choice][0];
    Array.from(palette.children).forEach((button, i) => button.setAttribute('aria-pressed', String(i === choice)));
  }
  function edit(key) {
    active = key;
    choice = spec.tones[key];
    const { name, description, option, tones } = toys[key];
    toyDialog.querySelector('#toy-title').textContent = name;
    toyDialog.querySelector('#toy-price').textContent = kitPrices.format(kitPrices.toys[key]);
    toyDialog.querySelector('#toy-description').textContent = description;
    toyDialog.querySelector('#tone-title').textContent = option;
    palette.replaceChildren();
    tones.forEach(([label, color], index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.style.setProperty('--tone', color);
      button.addEventListener('click', () => { choice = index; showTone(); });
      palette.append(button);
    });
    toyDialog.querySelector('#save-toy').textContent = cards[key].input.checked ? 'Готово' : 'Добавить';
    toyDialog.querySelector('#drop-toy').hidden = !cards[key].input.checked;
    showTone();
    toyDialog.showModal();
    toyDialog.scrollTop = 0;
  }
  toyDialog.querySelector('.cart-close').addEventListener('click', () => toyDialog.close());
  toyDialog.querySelector('#save-toy').addEventListener('click', () => {
    spec.tones[active] = choice;
    cards[active].input.checked = true;
    onEdit();
    toyDialog.close();
  });
  function removeToy(key) {
    cards[key].input.checked = false;
    onEdit();
  }
  toyDialog.querySelector('#drop-toy').addEventListener('click', () => {
    removeToy(active);
    toyDialog.close();
  });

  for (const input of fields.module) {
    const key = input.value;
    const card = document.querySelector('#toy-card').content.firstElementChild.cloneNode(true);
    const detail = card.querySelector('.kit-card');
    const toggle = card.querySelector('.add-one');
    detail.dataset.item = key;
    const label = document.querySelector('[data-module=' + key + '] .toy-name');
    toys[key].name = label.textContent;
    detail.querySelector('span').replaceWith(label.cloneNode(true));
    detail.querySelector('.price').textContent = kitPrices.format(kitPrices.toys[key]);
    detail.addEventListener('click', () => edit(key));
    toggle.addEventListener('click', () => { input.checked = !input.checked; onEdit(); });
    cards[key] = { input, toggle, image: detail.querySelector('img') };
    form.querySelector('.kit-cards').append(card);
  }
  function refresh() {
    for (const key of keys) {
      const { input, toggle, image } = cards[key];
      const url = part(key, spec.tones[key]);
      if (image.getAttribute('src') !== url) image.src = url;
      toggle.setAttribute('aria-pressed', String(input.checked));
      toggle.setAttribute('aria-label', (input.checked ? 'Убрать' : 'Добавить') + ' «' + toys[key].name + '»');
    }
  }

  function decorate(surface, kit) {
    surface.dataset.shape = kit.shape;
    surface.dataset.pile = kit.pile;
    // The interactive view positions its own toys, including outside the rug.
    if (surface.id === 'kit-preview') return;
    surface.style.setProperty('--ratio', kit.widthCm / kit.lengthCm);
    // Keep accessories at physical scale as the rug grows, including on custom runners.
    const size = Math.min(kit.shape === 'round' ? 36 : 42, 2500 / kit.widthCm, 42 * kit.lengthCm / kit.widthCm);
    surface.style.setProperty('--toy-size', size + '%');
    for (const key of keys) {
      let image = surface.querySelector('[data-toy=' + key + ']');
      if (!kit.modules.includes(key)) {
        image?.remove();
        continue;
      }
      if (!image) {
        image = new Image();
        image.alt = '';
        image.dataset.toy = key;
        surface.append(image);
      }
      const url = part(key, kit.tones[key], true);
      if (image.getAttribute('src') !== url) image.src = url;
    }
  }

  return {
    ...sizing, current, refresh, normalize, same, describe, dimensions, accessoryNames, toyPreview, decorate,
    removeToy, toyName: key => toys[key].name,
  };
}
