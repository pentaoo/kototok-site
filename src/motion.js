// Both preferences start with stills. A visitor can opt into the films for this page.
(() => {
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const choice = document.querySelector('#motion-choice');
  const preference = new EventTarget();
  window.kototokMotion = preference;

  function apply(override) {
    const preferStills = system.matches || navigator.connection?.saveData === true;
    const matches = preferStills && !override;
    // The pinned room and films change the document height by several screens.
    // Preserve the reader's section when the system preference changes mid-page.
    const changed = preference.matches !== undefined && preference.matches !== matches;
    const anchor = changed && [...document.querySelectorAll('#rug, #rug ~ section, footer')].find(section => {
      const rect = section.getBoundingClientRect();
      return rect.top <= innerHeight / 2 && rect.bottom > innerHeight / 2;
    });
    const top = anchor && anchor.getBoundingClientRect().top;
    preference.matches = matches;
    document.documentElement.classList.toggle('motion-reduced', preference.matches);
    document.documentElement.classList.toggle('motion-enabled', override);
    choice.hidden = !preferStills;
    choice.textContent = override ? 'Уменьшить движение' : 'Включить анимацию';
    preference.dispatchEvent(new Event('change'));
    if (anchor) {
      const offset = anchor.classList.contains('sv') ? Math.max(0, top) : top;
      scrollBy({ top: anchor.getBoundingClientRect().top - offset, behavior: 'instant' });
    }
  }
  choice.addEventListener('click', () => apply(preference.matches));
  const reset = () => apply(false);
  if (system.addEventListener) system.addEventListener('change', reset);
  else system.addListener(reset);
  apply(false);
})();
