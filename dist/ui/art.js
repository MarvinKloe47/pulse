// Inline SVG icons and fallback illustrations for the training experience.
// No external assets: every picture is drawn here so it works offline and never leaks requests.
import {svg, h} from './dom.js';

const stroke = (d, w = 2.2) => svg('path', {d, stroke: 'currentColor', 'stroke-width': w, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});
const box = (size, ...kids) => svg('svg', {viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false'}, ...kids);

/** Navigation and UI icons (24×24, currentColor). */
export const ico = {
  home: (s = 24) => box(s, stroke('M4 11l8-6.5 8 6.5'), stroke('M6.5 9.5V19h11V9.5'), stroke('M10 19v-5h4v5')),
  training: (s = 24) => box(s, stroke('M3 12h18', 2.4), stroke('M6 8v8M9 6.5v11M15 6.5v11M18 8v8', 2.4)),
  week: (s = 24) => box(s, stroke('M5 6.5h14v13H5z'), stroke('M5 10.5h14M9 4v4M15 4v4'), stroke('M8.5 14h1M11.5 14h1M14.5 14h1M8.5 17h1M11.5 17h1')),
  shelf: (s = 24) => box(s, stroke('M9 4h6v3H9z'), stroke('M8 7h8a1 1 0 011 1v11a1 1 0 01-1 1H8a1 1 0 01-1-1V8a1 1 0 011-1z'), stroke('M7 12h10')),
  profile: (s = 24) => box(s, svg('circle', {cx: 12, cy: 8.5, r: 3.6, stroke: 'currentColor', 'stroke-width': 2.2, fill: 'none'}), stroke('M5 19.5c1.2-3.6 4-5 7-5s5.8 1.4 7 5')),
  dots: (s = 22) => box(s, ...[6, 12, 18].map(x => svg('circle', {cx: x, cy: 12, r: 1.9, fill: 'currentColor'}))),
  chevron: (s = 22) => box(s, stroke('M7 10l5 5 5-5', 2.6)),
  close: (s = 22) => box(s, stroke('M6 6l12 12M18 6L6 18', 2.6)),
  search: (s = 20) => box(s, svg('circle', {cx: 10.5, cy: 10.5, r: 6, stroke: 'currentColor', 'stroke-width': 2.4, fill: 'none'}), stroke('M15 15l5 5', 2.6)),
  star: (s = 22, filled = false) => box(s, svg('path', {d: 'M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7z',
    stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round', fill: filled ? 'currentColor' : 'none'})),
  timer: (s = 20) => box(s, svg('circle', {cx: 12, cy: 13, r: 7, stroke: 'currentColor', 'stroke-width': 2.2, fill: 'none'}), stroke('M12 9.5V13l2.5 1.6M9.5 3.5h5')),
  water: (s = 18) => box(s, svg('path', {d: 'M12 3.5s6 6.6 6 11a6 6 0 01-12 0c0-4.4 6-11 6-11z', fill: 'currentColor'})),
  protein: (s = 18) => box(s, svg('path', {d: 'M13.5 3L6 13.5h5.2L10 21l8-11h-5.4z', fill: 'currentColor'})),
  play: (s = 20) => box(s, svg('path', {d: 'M8 5.5v13l10.5-6.5z', fill: 'currentColor'})),
  plus: (s = 20) => box(s, stroke('M12 5v14M5 12h14', 2.6)),
  /** Check mark whose path can be drawn by CSS (class .draw). */
  check: (s = 22) => box(s, svg('path', {class: 'draw', d: 'M5 12.5l4.5 4.5L19 7.5', stroke: 'currentColor', 'stroke-width': 3, fill: 'none',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1}))
};

// ---------- Sport tiles ----------
const big = (...kids) => svg('svg', {viewBox: '0 0 64 64', width: 64, height: 64, 'aria-hidden': 'true', focusable: 'false', class: 'tile-art'}, ...kids);
const ink = 'currentColor';
const thick = (d, w = 4) => svg('path', {d, stroke: ink, 'stroke-width': w, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'});

const SPORT_ART = {
  gym: () => big(svg('rect', {x: 6, y: 22, width: 8, height: 20, rx: 3, fill: ink}), svg('rect', {x: 14, y: 26, width: 6, height: 12, rx: 2, fill: ink}),
    svg('rect', {x: 50, y: 22, width: 8, height: 20, rx: 3, fill: ink}), svg('rect', {x: 44, y: 26, width: 6, height: 12, rx: 2, fill: ink}),
    svg('rect', {x: 20, y: 29.5, width: 24, height: 5, rx: 2.5, fill: ink})),
  football: () => big(svg('circle', {cx: 32, cy: 32, r: 22, fill: 'none', stroke: ink, 'stroke-width': 4}),
    svg('path', {d: 'M32 22l8 6-3 9h-10l-3-9z', fill: ink}), thick('M32 22V12M40 28l9-4M37 37l6 8M27 37l-6 8M24 28l-9-4', 3)),
  endurance: () => big(thick('M10 46c8 0 10-10 18-10s8 10 16 10 10-12 10-12'), svg('circle', {cx: 44, cy: 16, r: 6, fill: ink}), thick('M10 30c6-8 14-14 22-14', 3)),
  custom: () => big(svg('path', {d: 'M32 8l6 16 17 1-13 11 5 17-15-9-15 9 5-17L9 25l17-1z', fill: 'none', stroke: ink, 'stroke-width': 4, 'stroke-linejoin': 'round'})),
  physio: () => big(thick('M32 52S10 39 10 24a11 11 0 0122-3 11 11 0 0122 3c0 15-22 28-22 28z'), thick('M16 30h9l4-7 6 13 4-6h9', 3.4)),
  rest: () => big(svg('path', {d: 'M40 10a22 22 0 1014 37A18 18 0 0140 10z', fill: ink}), thick('M46 14h8l-8 9h8', 3)),
  add: () => big(thick('M32 16v32M16 32h32', 5))
};
export function sportArt(kind) { return (SPORT_ART[kind] ?? SPORT_ART.custom)(); }
export const SPORT_COLOR = {gym: 'var(--move)', football: 'var(--level)', endurance: 'var(--water)', custom: 'var(--protein)', physio: 'var(--warn)', rest: 'var(--card2)'};

// ---------- Exercise fallback illustration ----------
// A small body figure with the trained region highlighted. Used whenever no photo exists (all exercises in 1.0).
export const GROUPS = [
  {id: 'chest', label: 'Brust'}, {id: 'back', label: 'Rücken'}, {id: 'legs', label: 'Beine'}, {id: 'shoulders', label: 'Schultern'},
  {id: 'arms', label: 'Arme'}, {id: 'core', label: 'Bauch'}, {id: 'full', label: 'Ganzkörper'}, {id: 'cardio', label: 'Cardio'}, {id: 'mobility', label: 'Mobilität'}
];
const ALIASES = {
  chest: ['brust', 'chest', 'pec'], back: ['rücken', 'ruecken', 'back', 'lat', 'nacken'], legs: ['bein', 'legs', 'po', 'gesäß', 'wade', 'oberschenkel', 'knie', 'hüfte'],
  shoulders: ['schulter', 'shoulder'], arms: ['arm', 'bizeps', 'trizeps', 'unterarm'], core: ['bauch', 'core', 'rumpf', 'abs'],
  full: ['ganzkörper', 'ganzkoerper', 'full'], cardio: ['cardio', 'ausdauer', 'lauf'], mobility: ['mobil', 'dehn', 'stretch', 'physio']
};
/** Maps a free-text area (own exercises) to a group id; unknown text stays 'other'. */
export function groupOf(area) {
  const a = String(area ?? '').toLowerCase();
  if (!a) return 'other';
  for (const [g, words] of Object.entries(ALIASES)) if (words.some(w => a.includes(w))) return g;
  return 'other';
}
export const GROUP_COLOR = {chest: 'var(--move)', back: 'var(--water)', legs: 'var(--level)', shoulders: 'var(--protein)', arms: 'var(--move)',
  core: 'var(--warn)', full: 'var(--level)', cardio: 'var(--water)', mobility: 'var(--protein)', other: 'var(--muted)'};

export function exerciseArt(area, {size = 48} = {}) {
  const g = groupOf(area);
  const on = (...ids) => ids.includes(g) || g === 'full';
  const hi = 'currentColor', lo = 'rgba(250,250,246,.3)';
  const part = (cond, el) => { el.setAttribute('fill', cond ? hi : lo); return el; };
  const fig = svg('svg', {viewBox: '0 0 48 48', width: size, height: size, 'aria-hidden': 'true', focusable: 'false'},
    svg('circle', {cx: 24, cy: 8.5, r: 4.5, fill: lo}),
    part(on('shoulders'), svg('rect', {x: 13, y: 14, width: 22, height: 5, rx: 2.5})),
    part(on('chest', 'back'), svg('rect', {x: 16.5, y: 18, width: 15, height: 9, rx: 2})),
    part(on('core'), svg('rect', {x: 17.5, y: 27, width: 13, height: 7, rx: 2})),
    part(on('arms'), svg('rect', {x: 9, y: 17, width: 5, height: 15, rx: 2.5})),
    part(on('arms'), svg('rect', {x: 34, y: 17, width: 5, height: 15, rx: 2.5})),
    part(on('legs'), svg('rect', {x: 17.5, y: 34.5, width: 5.5, height: 12, rx: 2.5})),
    part(on('legs'), svg('rect', {x: 25, y: 34.5, width: 5.5, height: 12, rx: 2.5})));
  if (g === 'cardio' || g === 'mobility') {
    fig.appendChild(svg('path', {d: g === 'cardio' ? 'M3 38h7l3-6 4 10 3-5h4' : 'M4 42c6-10 12-10 18 0', stroke: 'currentColor', 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}));
  }
  return h('span', {class: 'ex-art', style: {'--accent': GROUP_COLOR[g], color: GROUP_COLOR[g]}}, fig);
}
