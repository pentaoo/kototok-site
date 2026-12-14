(() => {
  const section = document.querySelector('#rug');
  const stage = section.querySelector('.rug-fan__options');
  const pin = section.querySelector('.rug-fan__sticky');
  const mobile = matchMedia('(max-aspect-ratio: 9/10) and (max-width: 900px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const status = section.querySelector('#shade-name');
  const dotGroup = section.querySelector('.shade-dots');
  const dots = rugs.map((rug, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('role', 'radio');
    dot.setAttribute('aria-label', colorName(rug.dataset.rug));
    dot.addEventListener('click', () => choose(index));
    dotGroup.append(dot);
    return dot;
  });
  const length = rugs.length;
  const wrap = value => (value % length + length) % length;
  const distance = value => wrap(value + length / 2) - length / 2;
  const clamp = value => Math.max(0, Math.min(1, value));
  let selected, position, step, card, travel, spread;
  let frame, pointer, skipClick, holdOpen = false;
  let progress = 0, previewAnchor;

  // Position is continuous, even when crossing from the last shade to the first.
  function paint() {
    const t = progress * progress * (3 - 2 * progress);
    rugs.forEach((button, index) => {
      const d = distance(index - position);
      const depth = clamp(Math.abs(d));
      const slot = distance(index - selected) + .5;
      const x = slot * spread * (1 - t) + d * step * t;
      const lift = (.115 * depth - .062) * t;
      const y = card * (lift + (.048 * slot * slot) * (1 - t));
      const angle = slot * 17 * (1 - t);
      const scale = .68 * (1 - t) + (1 - .095 * depth) * t;
      button.style.transform = 'translate(-50%, -50%) translate3d(' + x + 'px,' + y + 'px,0) rotate(' + angle + 'deg) scale(' + scale + ')';
      button.style.zIndex = String(Math.round(100 - 30 * Math.abs(d)));
      button.style.opacity = String(1 - t * clamp((Math.abs(d) - 1.4) / .6));
    });
  }

  function describe() {
    status.textContent = colorName(rugs[selected].dataset.rug);
    rugs.forEach((button, index) => {
      const centered = index === selected;
      const name = colorName(button.dataset.rug);
      dots[index].tabIndex = centered ? 0 : -1;
      dots[index].setAttribute('aria-checked', String(centered));
      button.tabIndex = centered ? 0 : -1;
      button.setAttribute('aria-label', (centered ? 'Собрать комплект' : 'Выбрать цвет') + ' «' + name + '»');
      if (centered) {
        button.setAttribute('aria-current', 'true');
        button.setAttribute('aria-haspopup', 'dialog');
      } else {
        button.removeAttribute('aria-current');
        button.removeAttribute('aria-haspopup');
      }
    });
  }

  function scrollFrame(force = false) {
    if (!mobile.matches) return;
    const top = section.getBoundingClientRect().top;
    if (window.self !== window.top) {
      previewAnchor = Math.abs(top + travel) < 2 ? 'shades' : Math.abs(top) < 2 ? 'rug' : null;
    }
    if (top > pin.offsetHeight || top <= -travel + 1) holdOpen = false;
    const t = reduced.matches || !travel || holdOpen || pointer?.dragging || frame ? 1 : clamp(-top / travel);
    if (force || t !== progress) {
      progress = t;
      paint();
    }
  }

  function measure() {
    if (!mobile.matches) return;
    card = rugs[0].offsetWidth;
    const width = stage.clientWidth;
    step = width / 2 + card * .905 / 2 - Math.max(44, width * .13);
    spread = width * .133;
    travel = section.offsetHeight - pin.offsetHeight;
    scrollFrame(true);
  }

  function settle() {
    cancelAnimationFrame(frame);
    frame = null;
    const start = position;
    const delta = distance(selected - start);
    const time = performance.now();
    function tick(now) {
      const t = clamp((now - time) / 340);
      position = start + delta * (1 - (1 - t) ** 3);
      if (t === 1) {
        position = selected;
        frame = null;
        scrollFrame();
      } else frame = requestAnimationFrame(tick);
      paint();
    }
    if (reduced.matches || Math.abs(delta) < .001 || dialog.open) {
      position = selected;
      paint();
    } else frame = requestAnimationFrame(tick);
  }

  function choose(index) {
    holdOpen ||= progress < .99;
    progress = 1;
    selected = wrap(index);
    form.elements.color.value = rugs[selected].dataset.rug;
    syncKit();
    describe();
    settle();
  }

  form.addEventListener('kit-color', () => {
    const next = rugs.indexOf(currentRug());
    if (!mobile.matches || next < 0 || selected === next) return;
    selected = next;
    describe();
    settle();
  });

  section.querySelectorAll('[data-change]').forEach(button => {
    button.addEventListener('click', () => choose(selected + Number(button.dataset.change)));
  });
  section.addEventListener('keydown', event => {
    if (!mobile.matches || event.altKey || event.ctrlKey || event.metaKey) return;
    const keys = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: length - 1 };
    const onDot = dotGroup.contains(event.target);
    if (onDot) {
      keys.ArrowUp = selected - 1;
      keys.ArrowDown = selected + 1;
    }
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    choose(keys[event.key]);
    if (onDot) dots[selected].focus({preventScroll:true});
    if (stage.contains(event.target)) rugs[selected].focus({preventScroll:true});
  });

  // Let the browser own vertical panning and pinch zoom. Claim only a clear horizontal drag.
  stage.addEventListener('pointerdown', event => {
    if (!mobile.matches || !event.isPrimary || event.button !== 0) return;
    skipClick = false;
    pointer = { id:event.pointerId, x:event.clientX, y:event.clientY, time:event.timeStamp };
  });
  stage.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.dragging) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      skipClick = true;
      if (Math.abs(dx) <= Math.abs(dy) * 1.18) {
        pointer = null;
        return;
      }
      pointer.dragging = true;
      holdOpen ||= progress < .99;
      progress = 1;
      cancelAnimationFrame(frame);
      frame = null;
      stage.setPointerCapture(event.pointerId);
    }
    position = selected - Math.min(1, Math.max(-1, dx / step));
    paint();
  });
  function release(event) {
    if (pointer?.id !== event.pointerId) return;
    const { dragging, x, time } = pointer;
    pointer = null;
    if (!dragging) return;
    const dx = x - event.clientX;
    const quick = Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, event.timeStamp - time) > .42;
    const next = event.type === 'pointerup' && (quick || Math.abs(dx) > .22 * step);
    choose(selected + (next ? Math.sign(dx) : 0));
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  stage.addEventListener('lostpointercapture', event => { if (event.target === stage) release(event); });
  stage.addEventListener('click', event => {
    if (!mobile.matches) return;
    const index = rugs.indexOf(event.target.closest('[data-rug]'));
    const blocked = skipClick && event.detail > 0;
    if (!blocked && index === selected && progress >= .99) return;
    event.preventDefault();
    event.stopPropagation();
    if (!blocked && index >= 0) choose(index);
  }, true);

  function switchLayout() {
    cancelAnimationFrame(frame);
    frame = pointer = null;
    holdOpen = skipClick = false;
    section.classList.toggle('mobile', mobile.matches);
    if (mobile.matches) {
      selected = position = Math.max(0, rugs.indexOf(currentRug()));
      describe();
      measure();
    } else {
      rugs.forEach(button => {
        button.removeAttribute('style');
        button.removeAttribute('tabindex');
        button.removeAttribute('aria-current');
        button.setAttribute('aria-label',colorName(button.dataset.rug));
        button.setAttribute('aria-haspopup','dialog');
      });
    }
    section.dispatchEvent(new Event('modechange'));
  }
  mobile.addEventListener('change', switchLayout);
  reduced.addEventListener('change', measure);
  window.addEventListener('scroll', () => scrollFrame(), {passive:true});
  window.addEventListener('resize', () => {
    // When the presentation window is resized, keep the same panel in the phone preview.
    if (mobile.matches && previewAnchor) document.getElementById(previewAnchor).scrollIntoView();
    measure();
  });
  window.addEventListener('pageshow', measure);
  new ResizeObserver(measure).observe(section);
  switchLayout();
})();
