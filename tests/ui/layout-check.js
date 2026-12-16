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
      const lab = el.closest('label') ?? el.labels?.[0];
      const lr = lab?.getBoundingClientRect();
      if (!lr || lr.height < minTouch) problems.push(`checkbox target too small: ${label(el)}`);
      continue;
    }
    // layout size, not the transformed box: a button mid "pop" animation is still a 48 px target
    const w = el.offsetWidth || r.width, hgt = el.offsetHeight || r.height;
    if (w < minTouch - 0.5 || hgt < minTouch - 0.5) problems.push(`touch target ${Math.round(w)}×${Math.round(hgt)}: ${label(el)}`);
    if ((r.right > vw + 1 || r.left < -1) && !inScroller(el, win)) problems.push(`outside viewport (${Math.round(r.left)}–${Math.round(r.right)}): ${label(el)}`);
  }
  for (const el of app.querySelectorAll('h1, h2, h3, p, span, strong, div, label, li, td, th')) {
    if (el.children.length || el.closest('.sr')) continue; // visually hidden screen-reader text is clipped on purpose
    if (el.scrollWidth > el.clientWidth + 1 && win.getComputedStyle(el).overflow !== 'visible') problems.push(`clipped text: ${el.textContent.slice(0, 40)}`);
    const r = el.getBoundingClientRect();
    if (r.width && r.right > vw + 1 && !inScroller(el, win)) problems.push(`text beyond viewport: ${el.textContent.slice(0, 40)}`);
  }
  return [...new Set(problems)];
}
/** Chips in a horizontally scrollable row may extend past the edge; that is the point of the row. */
function inScroller(el, win) {
  for (let p = el.parentElement; p; p = p.parentElement) if (['auto', 'scroll'].includes(win.getComputedStyle(p).overflowX)) return true;
  return false;
}
function label(el) {
  return (el.getAttribute('aria-label') || el.textContent || el.getAttribute('data-key') || el.tagName).trim().slice(0, 40);
}
