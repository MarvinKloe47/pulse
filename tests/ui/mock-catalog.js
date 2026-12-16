// Test catalog for the UI test double only. Shapes follow contract/exercise-api.md (catalog model);
// names follow the Pulse pilot list. Descriptions, authors and links are placeholders marked as test data.
// The production catalog lives in the core (dist/core/data) and reaches the UI only through the engine.
const lic = {name: 'Testlizenz', url: 'https://example.org/test-license', author: 'Testdaten', sourceUrl: 'https://example.org/test-source', modified: false};
let n = 0;
const e = (name, nameEn, muscleGroup, equipment, metric = 'kgReps', extra = {}) => ({
  id: extra.id ?? `pulse:test-${++n}`, name, nameDe: name, nameEn, searchTerms: [name, nameEn, muscleGroup, equipment, ...(extra.terms ?? [])],
  muscleGroup, secondaryMuscles: extra.secondary ?? [], equipment, description: extra.description ?? '', descriptionEn: extra.descriptionEn ?? '',
  images: extra.images ?? [], metric, metricSource: 'preset', translationStatus: extra.translationStatus ?? 'native',
  source: {provider: extra.provider ?? 'pulse', id: String(n), url: 'https://example.org/test-source', version: 'test'}, licenses: [lic]
});

export const MOCK_CATALOG = [
  e('Butterfly', 'Pec Deck', 'Brust', 'Maschine', 'kgReps', {id: 'pulse:butterfly', terms: ['Fliegende', 'Chest Fly']}),
  e('Bankdrücken', 'Barbell Bench Press', 'Brust', 'Langhantel', 'kgReps', {id: 'pulse:bench-barbell', secondary: ['Schultern', 'Trizeps'],
    description: 'Testtext: Lege dich flach auf die Bank. Senke die Stange kontrolliert zur Brust und drücke sie wieder nach oben.',
    images: [{url: new URL('../../dist/core/data/images/test-bench.png', import.meta.url).href, // absolute like the real engine; file absent → own illustration
      author: 'Testdaten', license: 'Testlizenz', licenseUrl: 'https://example.org/test-license', sourceUrl: 'https://example.org/test-image'}],
    provider: 'wger'}),
  e('Bankdrücken', 'Dumbbell Bench Press', 'Brust', 'Kurzhanteln', 'kgReps', {id: 'pulse:bench-dumbbell'}),
  e('Schrägbankdrücken', 'Incline Dumbbell Press', 'Brust', 'Kurzhanteln', 'kgReps', {id: 'pulse:incline-dumbbell'}),
  e('Brustpresse', 'Chest Press', 'Brust', 'Maschine', 'kgReps', {id: 'pulse:chest-press'}),
  e('Kabelzug-Flys', 'Cable Fly', 'Brust', 'Kabelzug', 'kgReps', {id: 'pulse:cable-fly'}),
  e('Liegestütze', 'Push-up', 'Brust', 'Körpergewicht', 'reps', {id: 'pulse:push-up'}),
  e('Latzug', 'Lat Pulldown', 'Rücken', 'Kabelzug', 'kgReps', {id: 'pulse:lat-pulldown'}),
  e('Sitzendes Rudern', 'Seated Cable Row', 'Rücken', 'Kabelzug', 'kgReps', {id: 'pulse:seated-row'}),
  e('Klimmzüge', 'Pull-up', 'Rücken', 'Körpergewicht', 'reps', {id: 'pulse:pull-up'}),
  e('Kreuzheben', 'Deadlift', 'Rücken', 'Langhantel', 'kgReps', {id: 'pulse:deadlift'}),
  e('Beinpresse', 'Leg Press', 'Beine', 'Maschine', 'kgReps', {id: 'pulse:leg-press'}),
  e('Beinbeuger', 'Leg Curl', 'Beine', 'Maschine', 'kgReps', {id: 'pulse:leg-curl'}),
  e('Kniebeuge', 'Back Squat', 'Beine', 'Langhantel', 'kgReps', {id: 'pulse:squat'}),
  e('Wadenheben', 'Calf Raise', 'Waden', 'Maschine', 'kgReps', {id: 'pulse:calf-raise'}),
  e('Seitheben', 'Dumbbell Lateral Raise', 'Schultern', 'Kurzhanteln', 'kgReps', {id: 'pulse:lateral-raise'}),
  e('Schulterdrücken', 'Overhead Press', 'Schultern', 'Kurzhanteln', 'kgReps', {id: 'pulse:overhead-press'}),
  e('Bizepscurls', 'Biceps Curl', 'Arme', 'Kurzhanteln', 'kgReps', {id: 'pulse:biceps-curl'}),
  e('Trizepsdrücken', 'Triceps Pushdown', 'Arme', 'Kabelzug', 'kgReps', {id: 'pulse:triceps-pushdown'}),
  e('Unterarmstütz', 'Plank', 'Bauch', 'Körpergewicht', 'holdSec', {id: 'pulse:plank'}),
  e('Crunches', 'Crunch', 'Bauch', 'Matte', 'reps', {id: 'pulse:crunch', description: '', descriptionEn: 'Test text in English only.', translationStatus: 'missing'}),
  e('Laufband', 'Treadmill', 'Ausdauer', 'Maschine', 'durationSec', {id: 'pulse:treadmill'})
];

/** Editorial movement variants for the swap test (shape proposed for alternatives(), not yet in the contract). */
export const MOCK_VARIANTS = {
  'pulse:butterfly': [{id: 'pulse:cable-fly', reason: 'Brust · horizontale Armführung · Kabelzug'}, {id: 'pulse:chest-press', reason: 'Brust · Drückbewegung · Maschine'}]
};
