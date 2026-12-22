// Both preferences start with stills. A visitor can opt into the films for this page.
(() => {
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const choice = document.querySelector('#motion-choice');
  const preference = new EventTarget();
  window.kototokMotion = preference;

  function apply(override) {
    const preferStills = system.matches || navigator.connection?.saveData === true;
    preference.matches = preferStills && !override;
    document.documentElement.classList.toggle('motion-reduced', preference.matches);
    document.documentElement.classList.toggle('motion-enabled', override);
    choice.hidden = !preferStills;
    choice.textContent = override ? 'Уменьшить движение' : 'Включить анимацию';
    preference.dispatchEvent(new Event('change'));
  }
  choice.addEventListener('click', () => apply(preference.matches));
  const reset = () => apply(false);
  if (system.addEventListener) system.addEventListener('change', reset);
  else system.addListener(reset);
  apply(false);
})();
