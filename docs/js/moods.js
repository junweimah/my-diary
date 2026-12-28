// Moods a new diary starts with. After that, the Moods tab in the Sheet decides.
export const STARTER_MOODS = [
  ['happy', '😊', 'Happy'],
  ['joyful', '😄', 'Joyful'],
  ['grateful', '🙏', 'Grateful'],
  ['calm', '😌', 'Calm'],
  ['excited', '🤩', 'Excited'],
  ['loved', '🥰', 'Loved'],
  ['neutral', '😐', 'Neutral'],
  ['tired', '😴', 'Tired'],
  ['stressed', '😣', 'Stressed'],
  ['anxious', '😟', 'Anxious'],
  ['lonely', '🥺', 'Lonely'],
  ['unwell', '🤒', 'Unwell'],
];

// Changes made to the list since the first version. Each reaches an existing diary
// once. After that, whatever is changed in the Sheet by hand stays.
const CHANGES = [
  { version: 2, add: { happy: '0.4', joyful: '0.6' }, hide: ['proud'] }, // ahead of the first mood
  { version: 3, add: { neutral: '5.5' }, hide: [] }, // between Loved and Tired
];
export const MOODS_VERSION = String(CHANGES.at(-1).version);

// The rows to change in the Moods and Settings tabs to bring a diary up to date.
export function moodUpdates(moods, settings) {
  const saved = settings.find((row) => row.key === 'moods_version');
  const missing = CHANGES.filter(({ version }) => version > (Number(saved?.value) || 1));
  if (!missing.length) return [];
  const added = missing.flatMap(({ add }) => Object.entries(add)).map(([id, sort_order]) => {
    const [mood_id, emoji, label] = STARTER_MOODS.find((mood) => mood[0] === id);
    return { tab: 'Moods', after: { mood_id, emoji, label, old_app_code: '', sort_order, active: 'yes' } };
  });
  // Hidden, not deleted, so an entry that uses it still shows its name.
  const hide = missing.flatMap((change) => change.hide);
  const hidden = moods.filter((row) => hide.includes(row.mood_id) && row.active !== 'no')
    .map((row) => ({ tab: 'Moods', before: row, after: { ...row, active: 'no' } }));
  return [...added, ...hidden, { tab: 'Settings', ...(saved && { before: saved }), after: { ...saved, key: 'moods_version', value: MOODS_VERSION } }];
}

// What colour a day gets in the calendar. Moods that are not listed, such as old
// ones that have no name yet, get no colour.
export const MOOD_GROUPS = [
  { id: 'good', label: 'Good', moods: ['happy', 'joyful', 'excited', 'loved', 'grateful', 'proud'] },
  { id: 'calm', label: 'Calm', moods: ['calm'] },
  { id: 'neutral', label: 'Neutral', moods: ['neutral'] },
  { id: 'low', label: 'Low', moods: ['tired', 'lonely'] },
  { id: 'hard', label: 'Hard', moods: ['stressed', 'anxious', 'unwell'] },
];

// The groups of a day's moods, each once, in the order the moods were picked.
export const groupsOf = (moodIds) => [...new Set(moodIds.map((id) => MOOD_GROUPS.find((group) => group.moods.includes(id))?.id).filter(Boolean))];

// One colour fills the day. Two or more fade into each other across the whole day.
export function groupBackground(groups) {
  if (groups.length === 1) return `linear-gradient(var(--mood-${groups[0]}) 0% 100%)`;
  const stops = groups.map((id, i) => `var(--mood-${id}) ${Math.round(10 + (i / (groups.length - 1)) * 80)}%`);
  return groups.length ? `linear-gradient(115deg in oklab, ${stops.join(', ')})` : '';
}
