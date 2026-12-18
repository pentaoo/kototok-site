// Honour the OS preference until the visitor opts into motion on this page.
(() => {
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const choice = document.querySelector('#motion-choice');
  const preference = new EventTarget();
  window.kototokMotion = preference;

  function apply(override) {
    preference.matches = system.matches && !override;
    document.documentElement.classList.toggle('motion-enabled', override);
    choice.hidden = !system.matches;
    choice.textContent = override ? 'Уменьшить движение' : 'Включить анимацию';
    preference.dispatchEvent(new Event('change'));
  }
  choice.addEventListener('click', () => apply(preference.matches));
  const reset = () => apply(false);
  if (system.addEventListener) system.addEventListener('change', reset);
  else system.addListener(reset);
  apply(false);
})();
