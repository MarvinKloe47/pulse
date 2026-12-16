// Built-in exercise suggestions for the library. These are names, not user data:
// nothing here is written until the user picks an exercise. A picked suggestion is stored once via EXERCISE_SAVE
// under a stable id (cat-…), so picking it again later reuses the same library exercise.
export const EQUIPMENT = ['Langhantel', 'Kurzhantel', 'Maschine', 'Kabelzug', 'Körpergewicht', 'Kettlebell', 'Band'];

const C = (slug, name, area, equipment, metric = 'kgReps') => ({id: 'cat-' + slug, name, area, equipment, metric, archived: false});

export const CATALOG = [
  C('bench-press', 'Bankdrücken', 'Brust', 'Langhantel'),
  C('incline-db-press', 'Schrägbankdrücken', 'Brust', 'Kurzhantel'),
  C('butterfly', 'Butterfly', 'Brust', 'Maschine'),
  C('cable-fly', 'Cable Crossover', 'Brust', 'Kabelzug'),
  C('push-up', 'Liegestütz', 'Brust', 'Körpergewicht', 'reps'),
  C('dips', 'Dips', 'Brust', 'Körpergewicht', 'reps'),
  C('pull-up', 'Klimmzug', 'Rücken', 'Körpergewicht', 'reps'),
  C('lat-pulldown', 'Latzug', 'Rücken', 'Kabelzug'),
  C('seated-row', 'Rudern sitzend', 'Rücken', 'Kabelzug'),
  C('barbell-row', 'Langhantelrudern', 'Rücken', 'Langhantel'),
  C('one-arm-row', 'Einarmiges Rudern', 'Rücken', 'Kurzhantel'),
  C('back-extension', 'Hyperextension', 'Rücken', 'Körpergewicht', 'reps'),
  C('squat', 'Kniebeuge', 'Beine', 'Langhantel'),
  C('leg-press', 'Beinpresse', 'Beine', 'Maschine'),
  C('romanian-deadlift', 'Rumänisches Kreuzheben', 'Beine', 'Langhantel'),
  C('lunge', 'Ausfallschritte', 'Beine', 'Kurzhantel'),
  C('leg-curl', 'Beinbeuger', 'Beine', 'Maschine'),
  C('leg-extension', 'Beinstrecker', 'Beine', 'Maschine'),
  C('calf-raise', 'Wadenheben', 'Beine', 'Maschine'),
  C('hip-thrust', 'Hip Thrust', 'Beine', 'Langhantel'),
  C('overhead-press', 'Schulterdrücken', 'Schultern', 'Kurzhantel'),
  C('lateral-raise', 'Seitheben', 'Schultern', 'Kurzhantel'),
  C('face-pull', 'Face Pull', 'Schultern', 'Kabelzug'),
  C('reverse-fly', 'Reverse Butterfly', 'Schultern', 'Maschine'),
  C('biceps-curl', 'Bizepscurl', 'Arme', 'Kurzhantel'),
  C('hammer-curl', 'Hammercurl', 'Arme', 'Kurzhantel'),
  C('triceps-pushdown', 'Trizepsdrücken', 'Arme', 'Kabelzug'),
  C('skull-crusher', 'French Press', 'Arme', 'Langhantel'),
  C('plank', 'Unterarmstütz', 'Bauch', 'Körpergewicht', 'holdSec'),
  C('crunch', 'Crunch', 'Bauch', 'Körpergewicht', 'reps'),
  C('hanging-leg-raise', 'Beinheben hängend', 'Bauch', 'Körpergewicht', 'reps'),
  C('deadlift', 'Kreuzheben', 'Ganzkörper', 'Langhantel'),
  C('kettlebell-swing', 'Kettlebell Swing', 'Ganzkörper', 'Kettlebell'),
  C('burpee', 'Burpees', 'Ganzkörper', 'Körpergewicht', 'reps'),
  C('rowing-machine', 'Rudergerät', 'Cardio', 'Maschine', 'distanceTime'),
  C('treadmill', 'Laufband', 'Cardio', 'Maschine', 'distanceTime'),
  C('bike', 'Ergometer', 'Cardio', 'Maschine', 'durationSec'),
  C('band-pull-apart', 'Band Pull-Apart', 'Mobilität', 'Band', 'reps'),
  C('hip-flexor-stretch', 'Hüftbeuger dehnen', 'Mobilität', 'Körpergewicht', 'holdSec')
];
