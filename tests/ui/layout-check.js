// Layout checks for small screens (A14). Runs inside the page that renders the app.
// Returns a list of human-readable problems; empty means pass.
export function checkLayout(doc = document, {minTouch = 44} = {}) {
  const problems = [];
  const win = doc.defaultView;
  const vw = doc.documentElement.clientWidth;
  if (doc.documentElement.scrollWidth > vw + 1) problems.push(`horizontal scroll: ${doc.documentElement.scrollWidth}px > ${vw}px`);
  const app = doc.querySelector('.pulse');
  if (!app) return ['app not mounted'];
  for (const el of app.querySelectorAll('button, input, select, textarea, a[href], [role=button]')) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue; // hidden
    if (el.type === 'checkbox' || el.type === 'radio') {
      const lab = el.closest('label');
      const lr = lab?.getBoundingClientRect();
      if (!lr || lr.height < minTouch) problems.push(`checkbox target too small: ${label(el)}`);
      continue;
    }
    if (r.width < minTouch - 0.5 || r.height < minTouch - 0.5) problems.push(`touch target ${Math.round(r.width)}×${Math.round(r.height)}: ${label(el)}`);
    if (r.right > vw + 1 || r.left < -1) problems.push(`outside viewport (${Math.round(r.left)}–${Math.round(r.right)}): ${label(el)}`);
  }
  for (const el of app.querySelectorAll('h1, h2, h3, p, span, strong, div, label, li, td, th')) {
    if (el.children.length) continue;
    if (el.scrollWidth > el.clientWidth + 1 && win.getComputedStyle(el).overflow !== 'visible') problems.push(`clipped text: ${el.textContent.slice(0, 40)}`);
    const r = el.getBoundingClientRect();
    if (r.width && r.right > vw + 1) problems.push(`text beyond viewport: ${el.textContent.slice(0, 40)}`);
  }
  return [...new Set(problems)];
}
function label(el) {
  return (el.getAttribute('aria-label') || el.textContent || el.getAttribute('data-key') || el.tagName).trim().slice(0, 40);
}
