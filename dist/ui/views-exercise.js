// Exercise details: media (only released images with their credits, otherwise our own illustration), overview,
// instructions as plain text, my history and bests (engine: lastValues, personalBests), alternatives and source/licence.
// Opened from the library ("Auswählen") and from a running session ("Für heute tauschen").
import {exerciseArt, bodyFigure, groupOf, GROUP_COLOR} from './art.js';
import {METRICS, engineOf, imageUrl, setText, alternativesOf, othersTitle, flushOpenDrafts} from './training-shared.js';

const PROVIDER = {pulse: 'Pulse-Startkatalog', wger: 'wger (Community-Datenbank)', free: 'Free Exercise DB', user: 'Eigene Übung'};

/** Small exercise picture: a released catalog image if there is one, else the body illustration. */
export function thumb(ctx, ex, size = 48) {
  const url = imageUrl(ex?.images?.[0]);
  const art = () => exerciseArt(ex?.muscleGroup || ex?.area, {size});
  if (!url) return art();
  const wrap = ctx.h('span', {class: 'thumb', style: {width: `${size}px`, height: `${size}px`}});
  const img = ctx.h('img', {src: url, alt: '', loading: 'lazy', decoding: 'async', width: size, height: size,
    onError: () => wrap.replaceWith(art())});
  wrap.append(img);
  return wrap;
}

function media(ctx, ex, st) {
  const {h} = ctx;
  const img = ex.images?.find(i => imageUrl(i));
  if (img && !st.imgFailed) {
    return h('figure', {class: 'ex-media'},
      h('img', {src: imageUrl(img), alt: `Abbildung: ${ex.name}`, decoding: 'async', onError: () => { st.imgFailed = true; ctx.render(); }}),
      h('figcaption', {class: 'credit'}, 'Bild: ', img.author || 'unbekannt', ' · ',
        link(h, img.licenseUrl, img.license || 'Lizenz'), ' · ', link(h, img.sourceUrl, 'Quelle')));
  }
  // No movement sequence exists yet: an own, labelled muscle preview with play/pause/replay instead of invented technique.
  const g = groupOf(ex.muscleGroup || ex.area);
  const autoplay = !ctx.reduced();
  const playing = st.playing ?? autoplay;
  return h('figure', {class: 'ex-media art' + (playing ? ' playing' : ''), style: {color: GROUP_COLOR[g]}},
    h('span', {class: 'media-stage', 'aria-hidden': 'true'}, ['cardio', 'mobility', 'other'].includes(g) ? exerciseArt(ex.muscleGroup || ex.area, {size: 120})
      : [bodyFigure(g, {size: 150}), bodyFigure(g, {size: 150, view: g === 'back' || g === 'calves' ? 'front' : 'back'})]),
    h('figcaption', {class: 'credit'}, img && st.imgFailed ? 'Bild nicht verfügbar. ' : '', 'Eigene Illustration der Muskelgruppe, keine Bewegungsanleitung.'),
    h('div', {class: 'row media-ctl'},
      ctx.btn(playing ? 'Pause' : 'Abspielen', () => { st.playing = !playing; ctx.ui.focusKey = 'media-play'; ctx.render(); },
        {class: 'small', 'data-key': 'media-play', 'aria-pressed': String(playing), 'aria-label': playing ? 'Vorschau anhalten' : 'Vorschau abspielen'}),
      ctx.btn('Von vorn', () => { st.playing = true; st.replay = (st.replay ?? 0) + 1; ctx.ui.focusKey = 'media-replay'; ctx.render(); },
        {class: 'small ghost', 'data-key': 'media-replay', 'aria-label': 'Vorschau von vorn abspielen'})));
}
function link(h, href, text) {
  return /^https?:\/\//.test(String(href ?? '')) ? h('a', {href, target: '_blank', rel: 'noopener noreferrer'}, text) : text;
}
function dl(h, rows) {
  const list = rows.filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length));
  return list.length ? h('dl', {class: 'facts'}, list.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, Array.isArray(v) ? v.join(', ') : v)])) : null;
}

/**
 * Detail page. opts: back(), backKey, sessionId, selected, onToggle (library), onPickAlternative(ex) (library),
 * onSwap(ex) (session), noAlternatives (physio).
 */
export function exerciseDetail(ctx, ex, opts) {
  const {h, f} = ctx;
  const e = engineOf(ctx);
  const st = ctx.form(`ex-detail-${ex.id}`, {});
  const favs = new Set(e.favorites());
  const fav = favs.has(ex.id);
  const toggleFav = async () => {
    const key = `fav-${ex.id}`;
    ctx.ui.pending[key] = {busy: true}; ctx.render();
    const flushed = await flushOpenDrafts(ctx);
    const r = flushed.ok ? await e.setFavorite(ex.id, !fav) : flushed;
    delete ctx.ui.pending[key];
    if (!r.ok) ctx.ui.errors[key] = f.errorText(r.code ?? 'STORAGE'); else { delete ctx.ui.errors[key]; ctx.announce(fav ? 'Favorit entfernt' : 'Als Favorit gespeichert'); }
    ctx.ui.focusKey = 'detail-fav'; ctx.render();
  };
  const metric = METRICS[ex.metric];
  const last = e.lastValues(ex.id, {equipment: ex.equipment, metric: ex.metric, excludeSessionId: opts.sessionId});
  const bests = e.personalBests(ex.id, {equipment: ex.equipment, metric: ex.metric});
  const work = last?.sets.filter(x => x.kind !== 'warmup') ?? [], warm = last?.sets.filter(x => x.kind === 'warmup') ?? [];
  const bestRows = [['Höchstes Gewicht', bests.maxWeightKg != null ? `${f.num(bests.maxWeightKg)} kg` : null], ['Meiste Wiederholungen', bests.maxReps],
    ['Längste Zeit', bests.maxSeconds != null ? `${bests.maxSeconds} s` : null], ['Weiteste Strecke', bests.maxMetres != null ? `${f.num(bests.maxMetres)} m` : null],
    ['Bester Satz (kg × Wdh.)', bests.maxSetVolumeKgReps != null ? `${f.num(bests.maxSetVolumeKgReps)} kg` : null]];
  const desc = (ex.description ?? '').trim(), descEn = (ex.descriptionEn ?? '').trim();
  const provider = ex.source?.provider ?? 'user';

  const alts = opts.noAlternatives ? {variants: [], others: []} : alternativesOf(ctx, ex, {limit: 5});
  const reasonText = r => String(r ?? '').replace(/ · keine zugesicherte Gleichwertigkeit$/, '');
  const altRow = ({exercise: a, reason}) => h('li', {class: 'alt-row'},
    thumb(ctx, a, 40),
    h('span', {class: 'grow ex-text'}, h('strong', {}, a.name), h('span', {class: 'muted ex-meta'}, reasonText(reason) || [a.equipment, a.muscleGroup].filter(Boolean).join(' · '))),
    opts.onSwap ? ctx.btn('Für heute tauschen', () => opts.onSwap(a), {class: 'small', 'data-key': `alt-swap-${a.id}`, 'aria-label': `${a.name} für heute tauschen`})
      : opts.onPickAlternative ? ctx.btn(opts.isPicked?.(a.id) ? 'Ausgewählt' : 'Auswählen', () => opts.onPickAlternative(a),
        {class: 'small', 'data-key': `alt-pick-${a.id}`, 'aria-pressed': String(!!opts.isPicked?.(a.id)), 'aria-label': `${a.name} auswählen`}) : null);

  return h('div', {class: 'lib stack ex-detail'},
    h('div', {class: 'lib-top'},
      h('button', {type: 'button', class: 'ghost icon-btn', 'aria-label': 'Zurück', 'data-key': opts.backKey ?? 'detail-back', onClick: opts.back}, ctx.icon.back()),
      h('h2', {id: 'sheet-title', class: 'grow'}, ex.name),
      h('button', {type: 'button', class: 'ghost icon-btn star' + (fav ? ' on' : ''), 'data-key': 'detail-fav', 'aria-pressed': String(fav), disabled: ctx.busy(`fav-${ex.id}`),
        'aria-label': fav ? `${ex.name} aus Favoriten entfernen` : `${ex.name} als Favorit speichern`, onClick: toggleFav}, ctx.ico.star(24, fav))),
    ctx.errorFor(`fav-${ex.id}`),
    media(ctx, ex, st),
    h('section', {'aria-labelledby': 'd-overview'}, h('h3', {id: 'd-overview'}, 'Überblick'),
      dl(h, [['Gerät', ex.equipment], ['Hauptmuskel', ex.muscleGroup || ex.area], ['Unterstützend', ex.secondaryMuscles], ['Messart', metric?.label],
        ['Englisch', ex.nameEn && ex.nameEn !== ex.name ? ex.nameEn : null]])),
    h('section', {'aria-labelledby': 'd-how'}, h('h3', {id: 'd-how'}, 'Ausführung'),
      desc ? h('p', {class: 'prose'}, desc)
        : descEn ? [h('p', {class: 'hint'}, 'Nur auf Englisch verfügbar, nicht übersetzt.'), h('p', {class: 'prose', lang: 'en'}, descEn)]
          : h('p', {class: 'muted'}, 'Für diese Übung liegt noch keine geprüfte Anleitung vor.'),
      (desc || descEn) && provider === 'wger' && h('p', {class: 'hint'}, 'Text aus der Community-Datenbank wger, nicht von Pulse geprüft.')),
    h('section', {'aria-labelledby': 'd-mine'}, h('h3', {id: 'd-mine'}, 'Mein Verlauf'),
      !last ? h('p', {class: 'muted', 'data-key': 'first-time'}, 'Zum ersten Mal hier.') : [
        h('p', {class: 'muted'}, `Zuletzt ${f.relativeDayLabel(last.date, ctx.today())}${ex.equipment ? ` · ${ex.equipment}` : ''}`),
        work.length > 0 && h('ol', {class: 'hist'}, work.map(x => h('li', {}, setText(f, x)))),
        warm.length > 0 && h('p', {class: 'hint'}, `Aufwärmen: ${warm.map(x => setText(f, x)).join(' · ')}`)],
      bestRows.some(([, v]) => v != null) && [h('h4', {}, 'Bestwerte mit diesem Gerät'), dl(h, bestRows)]),
    !opts.noAlternatives && (alts.variants.length > 0 || alts.others.length > 0) && h('section', {'aria-labelledby': 'd-alt'},
      h('h3', {id: 'd-alt'}, 'Alternativen'),
      alts.variants.length > 0 && h('ul', {class: 'ex-list alt'}, alts.variants.map(altRow)),
      alts.others.length > 0 && [h('h4', {}, othersTitle(ex.muscleGroup)),
        h('p', {class: 'hint'}, 'Gleiche Muskelgruppe, nicht automatisch gleichwertig.'),
        h('ul', {class: 'ex-list alt'}, alts.others.map(altRow))]),
    h('section', {'aria-labelledby': 'd-src'}, h('h3', {id: 'd-src'}, 'Quelle und Lizenz'),
      h('p', {}, PROVIDER[provider] ?? provider, ex.source?.url ? [' · ', link(h, ex.source.url, 'Originaleintrag')] : null),
      (ex.licenses ?? []).length > 0 && h('ul', {class: 'plain-list'}, ex.licenses.map(l => h('li', {},
        link(h, l.url, l.name), l.author ? ` · ${l.author}` : '', l.sourceUrl ? [' · ', link(h, l.sourceUrl, 'Herkunft')] : null, l.modified ? ' · bearbeitet' : '')))),
    opts.onToggle && h('div', {class: 'sheet-foot'},
      h('button', {type: 'button', class: opts.selected ? 'full' : 'primary full', 'data-key': 'detail-pick', 'aria-pressed': String(!!opts.selected), onClick: opts.onToggle},
        opts.selected ? '✓ Ausgewählt' : 'Auswählen')));
}
