const reset = document.querySelector('button');
const examples = [...document.querySelectorAll('.example')].map(element => {
  const label = element.previousElementSibling;
  const measure = label.appendChild(document.createElement('output'));
  element.contentEditable = 'plaintext-only';
  element.setAttribute('role', 'textbox');
  element.setAttribute('aria-label', label.querySelector('h2').textContent);
  element.addEventListener('input', () => { reset.disabled = false });
  return {element, measure, text: element.textContent};
});
reset.addEventListener('click', () => {
  for (const item of examples) item.element.textContent = item.text;
  reset.disabled = true;
});
function update() {
  for (const {element, measure} of examples) {
    const style = getComputedStyle(element);
    const size = key => Number(parseFloat(style[key]).toFixed(1));
    measure.textContent = size('fontSize') + ' / ' + size('lineHeight') + ' px';
  }
}
window.addEventListener('resize', update);
update();
