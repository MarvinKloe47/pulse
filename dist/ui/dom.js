// Minimal DOM builder. User text is always inserted as text nodes, never as HTML.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

const SVG = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of children) if (c) el.appendChild(c);
  return el;
}

/**
 * Pip placeholder. The Figma original (node 1:2) could not be exported in this environment;
 * replace the SVG below with the exported vector (stored locally, no external URL) and keep the same API.
 * The placeholder is visibly marked so it is never mistaken for the final asset.
 */
export function pip({size = 64, mood = 'happy', headband = '#D1FC65'} = {}) {
  const s = svg('svg', {viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': 'true', class: 'pip-svg'},
    svg('ellipse', {cx: 32, cy: 58, rx: 16, ry: 3, fill: '#000', opacity: '.25'}),
    svg('path', {d: 'M32 8c13 0 22 10 22 24 0 13-9 22-22 22S10 45 10 32C10 18 19 8 32 8z', fill: '#84DAFF'}),
    svg('rect', {x: 12, y: 19, width: 40, height: 6, rx: 3, fill: headband}),
    svg('circle', {cx: 25, cy: 34, r: 3.2, fill: '#17171D'}),
    svg('circle', {cx: 39, cy: 34, r: 3.2, fill: '#17171D'}),
    svg('path', {d: mood === 'calm' ? 'M26 44h12' : 'M25 42c4 5 10 5 14 0', stroke: '#17171D', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round'})
  );
  return h('span', {class: 'pip', title: 'Pip (Platzhalter – Figma-Original offen)'}, s,
    h('span', {class: 'pip-tag', 'aria-hidden': 'true'}, 'Platzhalter'));
}

export const icon = {
  plus: () => svg('svg', {viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true'},
    svg('path', {d: 'M12 5v14M5 12h14', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round'})),
  back: () => svg('svg', {viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true'},
    svg('path', {d: 'M15 5l-7 7 7 7', stroke: 'currentColor', 'stroke-width': 2.6, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'})),
  check: () => svg('svg', {viewBox: '0 0 24 24', width: 20, height: 20, 'aria-hidden': 'true'},
    svg('path', {d: 'M5 12.5l4.5 4.5L19 7.5', stroke: 'currentColor', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}))
};
