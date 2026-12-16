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

// ---------- Muscle groups ----------
// The catalog (engine) speaks German group names: Brust, Rücken, Beine, Schultern, Arme, Bauch, Waden, Ausdauer.
// Own exercises may carry free text in `area`; groupOf() maps it to one of these ids.
export const GROUPS = [
  {id: 'chest', label: 'Brust'}, {id: 'back', label: 'Rücken'}, {id: 'legs', label: 'Beine'}, {id: 'shoulders', label: 'Schultern'},
  {id: 'arms', label: 'Arme'}, {id: 'core', label: 'Bauch'}, {id: 'calves', label: 'Waden'}, {id: 'cardio', label: 'Ausdauer'}
];
const ALIASES = {
  chest: ['brust', 'chest', 'pec'], back: ['rücken', 'ruecken', 'back', 'lat', 'nacken'], calves: ['wade', 'calf', 'calves'],
  legs: ['bein', 'legs', 'po', 'gesäß', 'oberschenkel', 'knie', 'hüfte', 'quad', 'hamstring'],
  shoulders: ['schulter', 'shoulder', 'delt'], arms: ['arm', 'bizeps', 'trizeps', 'unterarm', 'biceps', 'triceps'], core: ['bauch', 'core', 'rumpf', 'abs'],
  full: ['ganzkörper', 'ganzkoerper', 'full'], cardio: ['cardio', 'ausdauer', 'lauf'], mobility: ['mobil', 'dehn', 'stretch', 'physio']
};
/** Maps a catalog muscle group or free text to a group id; unknown text stays 'other'. */
export function groupOf(area) {
  const a = String(area ?? '').toLowerCase();
  if (!a) return 'other';
  for (const [g, words] of Object.entries(ALIASES)) if (words.some(w => a.includes(w))) return g;
  return 'other';
}
export const groupLabel = id => GROUPS.find(g => g.id === id)?.label ?? '';
export const GROUP_COLOR = {chest: 'var(--move)', back: 'var(--water)', legs: 'var(--level)', shoulders: 'var(--protein)', arms: 'var(--move)',
  core: 'var(--warn)', calves: 'var(--level)', full: 'var(--level)', cardio: 'var(--water)', mobility: 'var(--protein)', other: 'var(--muted)'};

// ---------- Body figure (own 2D silhouette, front and back) ----------
// viewBox 0 0 120 240. Each region names the group it belongs to; neutral parts have no group.
const mirror = d => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${+(120 - x).toFixed(1)} ${y}`);
const pair = (d, g, cls) => [[d, g, cls], [mirror(d), g, cls]];
const HEAD = [['M60 6 C69 6 74 13 74 22 C74 31 68 37 60 37 C52 37 46 31 46 22 C46 13 51 6 60 6 Z', null, 'head'], ['M54 36 L66 36 L67 45 L53 45 Z', null]];
const HANDS = pair('M15 132 C13 138 14 144 18 145 C22 145 24 139 23 132 Z', null);
const FEET = pair('M47 226 C44 231 45 235 52 235 C57 235 58 231 57 226 Z', null);
const PELVIS = [['M46 112 C52 116 68 116 74 112 L77 128 C70 133 50 133 43 128 Z', null]];
export const BODY = {
  front: [...HEAD,
    ...pair('M34 46 C27 46 21 51 21 59 C21 65 25 68 30 68 C33 61 37 54 41 49 Z', 'shoulders'),
    ...pair('M59 49 C51 47 43 48 38 52 C35 57 34 64 36 71 C42 77 52 78 59 74 Z', 'chest'),
    ['M48 79 C54 81 66 81 72 79 L71 110 C66 116 54 116 49 110 Z', 'core', 'abs'],
    ...pair('M37 74 C40 86 43 98 46 110 L49 110 L48 79 C43 78 39 76 37 74 Z', 'core'),
    ...pair('M21 66 C18 75 17 85 18 95 C21 97 25 97 28 95 C29 86 31 77 34 69 C30 70 25 69 21 66 Z', 'arms'),
    ...pair('M18 98 C15 109 14 120 15 130 C18 132 21 132 23 130 C24 120 26 110 28 99 C25 100 21 100 18 98 Z', 'arms'),
    ...HANDS, ...PELVIS,
    ...pair('M44 131 C41 150 42 168 46 184 C50 186 55 186 58 184 C60 168 60 149 59 134 C54 135 48 134 44 131 Z', 'legs'),
    ...pair('M46 189 C45 202 46 214 48 225 C51 227 54 227 57 225 C58 213 58 201 57 189 C53 190 49 190 46 189 Z', null),
    ...FEET],
  back: [...HEAD,
    ['M53 45 L67 45 C74 47 80 50 84 54 L72 62 L60 66 L48 62 L36 54 C40 50 46 47 53 45 Z', 'back', 'traps'],
    ...pair('M34 46 C27 46 21 51 21 59 C21 65 25 68 30 68 C33 61 35 56 37 53 Z', 'shoulders'),
    ...pair('M37 56 C36 68 39 82 46 96 L59 100 L59 68 L48 64 Z', 'back'),
    ['M47 99 C53 103 67 103 73 99 L74 112 C66 116 54 116 46 112 Z', 'back', 'lower'],
    ...pair('M21 66 C18 75 17 85 18 95 C21 97 25 97 28 95 C29 86 31 77 34 69 C30 70 25 69 21 66 Z', 'arms'),
    ...pair('M18 98 C15 109 14 120 15 130 C18 132 21 132 23 130 C24 120 26 110 28 99 C25 100 21 100 18 98 Z', 'arms'),
    ...HANDS,
    ...pair('M59 115 C52 115 46 116 44 120 C42 127 44 134 50 136 C55 137 59 135 59 131 Z', 'legs'),
    ...pair('M44 137 C42 154 43 170 46 184 C50 186 55 186 58 184 C60 170 60 154 59 139 C54 140 48 139 44 137 Z', 'legs'),
    ...pair('M46 189 C43 197 44 207 47 214 C50 217 55 217 57 213 C59 206 59 196 57 189 C53 190 49 190 46 189 Z', 'calves'),
    ...pair('M48 216 L56 216 L57 225 C54 227 51 227 48 225 Z', null),
    ...FEET]
};
const VIEW_OF = {back: 'back', calves: 'back'};
/** Where a region label sits on each view (for the selected group). */
export const LABEL_AT = {front: {chest: [60, 62], shoulders: [26, 46], core: [60, 96], arms: [14, 88], legs: [52, 160]},
  back: {back: [60, 82], shoulders: [26, 46], arms: [14, 88], legs: [52, 160], calves: [52, 204]}};

/** Plain body figure with one highlighted group. Decorative (aria-hidden); the caller provides the text. */
export function bodyFigure(group, {view = VIEW_OF[group] ?? 'front', size = 48, selected} = {}) {
  const hi = 'currentColor', lo = 'rgba(250,250,246,.22)';
  const on = g => g && (g === group || group === 'full');
  return svg('svg', {viewBox: '0 0 120 240', width: Math.round(size / 2), height: size, 'aria-hidden': 'true', focusable: 'false', class: 'body-fig'},
    ...BODY[view].map(([d, g]) => svg('path', {d, fill: on(g) ? hi : lo, 'data-group': g ?? '', class: g && selected === g ? 'sel' : ''})));
}

/** Exercise thumbnail fallback: body figure in a tinted tile. */
export function exerciseArt(area, {size = 48} = {}) {
  const g = groupOf(area);
  const inner = g === 'cardio' || g === 'mobility'
    ? svg('svg', {viewBox: '0 0 48 48', width: size * .7, height: size * .7, 'aria-hidden': 'true', focusable: 'false'},
      svg('path', {d: g === 'cardio' ? 'M4 26h9l4-9 6 16 4-8h17' : 'M6 34c8-16 28-16 36 0', stroke: 'currentColor', 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}))
    : bodyFigure(g, {size: Math.round(size * .86)});
  return h('span', {class: 'ex-art', style: {'--accent': GROUP_COLOR[g], color: GROUP_COLOR[g], width: `${size}px`, height: `${size}px`}}, inner);
}
