// Demo catalogue in whole roubles. Only the kit specification is persisted.
const kitPrices = (() => {
  const base = 7900;
  const perSquareMetre = { 3: 5000, 8: 6250, 16: 8750 };
  const toys = { chase: 1490, scratch: 2490, tease: 990 };
  // Prices for accessories stay at face value. Only the final quote applies the gift.
  const capacity = 10;
  const energyKey = 'kototok-energy-v1';
  let giftAvailable = false;
  try { giftAvailable = localStorage.getItem(energyKey) === String(capacity); }
  catch { /* Private browsing still allows an in-memory reward. */ }
  const toyPrice = key => giftAvailable && key === 'tease' ? 'В подарок' : format(toys[key]);
  const motion = window.kototokMotion || matchMedia('(prefers-reduced-motion: reduce)');
  const roubles = new Intl.NumberFormat('ru-RU', { useGrouping: true });
  const format = amount => roubles.format(amount) + '\u00a0₽';

  function quote({ shape, widthCm, lengthCm, pile, modules }) {
    // Keep rectangular cuts exact at the half-way point (e.g. 57 × 400 cm).
    const widthMm = Math.round(widthCm * 10);
    const areaMm2 = shape === 'round' ? Math.PI * (widthMm / 2) ** 2 : widthMm * Math.round(lengthCm * 10);
    const rate = perSquareMetre[pile];
    // Round the cut to 100 ₽ once, before adding individually priced accessories.
    const fabric = Math.round(areaMm2 * rate / 1_000_000 / 100) * 100;
    const total = modules.reduce((sum, key) => sum + toys[key], base + fabric);
    const gift = giftAvailable && modules.includes('tease') ? toys.tease : 0;
    return { base, rate, fabric, gift, total: total - gift };
  }

  // The real text is always the final amount. A temporary, aria-hidden layer
  // rolls only changed places, aligned from the rouble sign towards the left.
  function display(node, amount, animate = false, scrubbing = false) {
    const previous = Number(node.dataset.amount);
    if (amount === previous) return;
    const text = format(amount);
    node.dataset.amount = amount;
    if (!animate || !Number.isFinite(previous) || !node.animate || motion.matches) {
      node.textContent = text;
      return;
    }
    // A drag can change the quote on every pointer event. Keep the accessible
    // value exact and let the current turn finish before rolling to the latest.
    if (scrubbing && node.firstElementChild?.classList.contains('scrub-roll')) {
      node.lastElementChild.textContent = text;
      return;
    }
    rollPrice(node, previous, amount, scrubbing);
  }

  function rollPrice(node, previous, amount, scrubbing) {
    const old = format(previous);
    const text = format(amount);
    const roll = document.createElement('span');
    roll.className = scrubbing ? 'price-roll scrub-roll' : 'price-roll';
    roll.setAttribute('aria-hidden', 'true');
    const up = amount > previous ? 1 : -1;
    const places = Math.max(old.length, text.length);
    const before = old.padStart(places, '\u2007');
    const after = text.padStart(places, '\u2007');
    let last;
    for (let i = places - 1; i >= 0; i--) {
      const slot = document.createElement('span');
      roll.prepend(slot);
      function glyph(char) {
        const figure = document.createElement('i');
        figure.dataset.glyph = char;
        slot.append(figure);
        return figure;
      }
      const incoming = glyph(after[i]);
      if (before[i] === after[i]) continue;
      // Both faces share a timeline so their edges never cross.
      const timing = {
        duration: scrubbing ? 112 : 230,
        delay: scrubbing ? 0 : Math.max(0, places - 3 - i) * 11,
        fill: 'both',
      };
      const rollIn = 'cubic-bezier(.28,.06,.18,1)';
      const outgoing = glyph(before[i]);
      outgoing.animate([
        { transform: 'none', opacity: 1, easing: rollIn },
        { transform: 'translateY(' + -up * 103 + '%) rotateX(' + up * 50 + 'deg)', opacity: 0, offset: .8 },
        { opacity: 0 },
      ], timing);
      last = incoming.animate([
        { transform: 'translateY(' + up * 100 + '%) rotateX(' + -up * 50 + 'deg)', opacity: 0, easing: rollIn },
        { transform: 'translateY(' + -up * 3 + '%)', opacity: 1, offset: .8, easing: 'ease-out' },
        { transform: 'none', opacity: 1 },
      ], timing);
    }
    const label = document.createElement('span');
    label.textContent = text;
    node.replaceChildren(roll, label);
    last.onfinish = () => {
      if (roll.parentNode !== node) return;
      const latest = Number(node.dataset.amount);
      if (latest !== amount && !motion.matches) rollPrice(node, amount, latest, true);
      else roll.remove();
    };
  }

  return {
    quote, toys, format, display, motion, capacity, energyKey, toyPrice,
    get hasGift() { return giftAvailable; },
    unlockGift() { giftAvailable = true; },
  };
})();

function createPricePanel(form, controls) {
  const trigger = form.querySelector('#show-price');
  const price = form.querySelector('#kit-price');
  const delta = form.querySelector('#price-delta');
  const details = form.querySelector('#price-details');
  const removeButton = document.querySelector('#remove-toy').content.firstElementChild;
  const status = form.querySelector('.price-status');
  const { format, toys, quote, display, motion } = kitPrices;
  let hideDelta, announce, dragStart, collapse;
  form.addEventListener('lostpointercapture', () => { dragStart = undefined; });

  function breakdown(kit, cost) {
    const list = details.querySelector('dl');
    list.replaceChildren();
    function line(label, amount, note) {
      const term = document.createElement('dt');
      const value = document.createElement('dd');
      term.textContent = label;
      value.textContent = format(amount);
      if (note) {
        const sub = document.createElement('small');
        sub.textContent = note;
        term.append(sub);
      }
      list.append(term, value);
      return value;
    }
    line('Основа и подогрев', cost.base);
    line('Ворс ' + kit.pile + ' мм', cost.fabric, controls.dimensions(kit) + ' · ' + format(cost.rate) + '/м²');
    for (const [index, key] of kit.modules.entries()) {
      const name = controls.toyName(key);
      const gift = key === 'tease' && cost.gift;
      const value = line(name, gift ? 0 : toys[key], gift ? 'Подарок · экономия ' + format(gift) : '');
      const remove = removeButton.cloneNode(true);
      remove.setAttribute('aria-label', 'Убрать «' + name + '» из комплекта');
      remove.addEventListener('click', () => {
        const height = details.offsetHeight;
        collapse?.cancel();
        controls.removeToy(key);
        const finalHeight = details.offsetHeight;
        const buttons = list.querySelectorAll('button');
        if (height > finalHeight && details.animate && !motion.matches) {
          const timing = { duration: 240, easing: 'cubic-bezier(.22,.75,.17,1)' };
          collapse = details.animate({ height: [height + 'px', finalHeight + 'px'] }, timing);
          // The panel is anchored at the bottom. Keep toys below the removed
          // one under the pointer while the upper part slides down.
          for (const button of [...buttons].slice(index)) {
            const priceCell = button.parentElement;
            for (const cell of [priceCell.previousElementSibling, priceCell]) {
              cell.animate({ transform: ['translateY(' + (height - finalHeight) + 'px)', 'none'] }, timing);
            }
          }
        }
        const next = buttons[index] || buttons[index - 1] || trigger;
        next.focus({ preventScroll: true });
      });
      value.append(remove);
    }
  }

  function toggle(open) {
    collapse?.cancel();
    if (open) {
      const kit = controls.current();
      breakdown(kit, quote(kit));
    }
    trigger.setAttribute('aria-expanded', String(open));
    details.hidden = !open;
  }
  trigger.addEventListener('click', () => toggle(details.hidden));
  const dialog = form.closest('dialog');
  function dismiss(event) {
    if (!details.hidden && !trigger.contains(event.target) && !details.contains(event.target)) toggle(false);
  }
  dialog.addEventListener('pointerdown', dismiss);
  dialog.addEventListener('focusin', event => {
    // WebKit briefly focuses the dialog itself between a tap and its click.
    if (event.target !== dialog) dismiss(event);
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || details.hidden) return;
    event.preventDefault();
    toggle(false);
    trigger.focus({ preventScroll: true });
  });
  dialog.addEventListener('close', () => {
    toggle(false);
    clearTimeout(announce);
    clearTimeout(hideDelta);
    delta.classList.remove('visible');
  });

  function update(kit, amount) {
    const previous = Number(price.dataset.amount);
    const valid = controls.sizeValid();
    if (valid && amount === previous) {
      if (!details.hidden) breakdown(kit, quote(kit));
      return;
    }
    clearTimeout(announce);
    clearTimeout(hideDelta);
    delta.classList.remove('visible');
    trigger.disabled = !valid;
    if (!valid) {
      toggle(false);
      delete price.dataset.amount;
      price.textContent = 'Уточните размер';
      trigger.removeAttribute('aria-label');
      return;
    }
    const scrubbing = !!form.querySelector('.scrubbing');
    if (scrubbing) dragStart ??= previous;
    const change = amount - (scrubbing ? dragStart : previous);
    const showChange = dialog.open && Number.isFinite(previous);
    display(price, amount, showChange, scrubbing);
    trigger.setAttribute('aria-label', format(amount) + ', стоимость комплекта по позициям');
    if (!details.hidden) breakdown(kit, quote(kit));
    if (showChange && change) {
      delta.textContent = (change > 0 ? '+' : '−') + format(Math.abs(change));
      delta.classList.add('visible');
      hideDelta = setTimeout(() => delta.classList.remove('visible'), 1450);
    }
    if (dialog.open) {
      announce = setTimeout(() => { status.textContent = 'Стоимость комплекта ' + format(amount); }, 350);
    }
  }
  return update;
}
