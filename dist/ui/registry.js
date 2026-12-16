// View, sheet and card registry shared by app.js and the feature modules.
export const VIEWS = {};
export const SHEETS = {};
/** Today cards by area, rendered in the order of AREA_ORDER. */
export const CARDS = {};
export const AREA_ORDER = ['water', 'protein', 'supplement', 'movement', 'evening'];
/** register({views:{name:fn(ctx, snapshot, params)}, sheets:{name:fn(ctx, params)}, cards:{area:fn(ctx, snapshot)}}) */
export function register({views = {}, sheets = {}, cards = {}}) {
  Object.assign(VIEWS, views); Object.assign(SHEETS, sheets); Object.assign(CARDS, cards);
}
