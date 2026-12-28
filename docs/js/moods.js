// Moods a new diary starts with. After that, the Moods tab in the Sheet decides.
export const STARTER_MOODS = [
  ['happy', '😊', 'Happy'],
  ['joyful', '😄', 'Joyful'],
  ['grateful', '🙏', 'Grateful'],
  ['calm', '😌', 'Calm'],
  ['excited', '🤩', 'Excited'],
  ['loved', '🥰', 'Loved'],
  ['tired', '😴', 'Tired'],
  ['stressed', '😣', 'Stressed'],
  ['anxious', '😟', 'Anxious'],
  ['lonely', '🥺', 'Lonely'],
  ['unwell', '🤒', 'Unwell'],
];

// Brings the Moods tab of a diary made with an earlier list up to date, once. After
// that, whatever is changed in the Sheet by hand stays. Returns the rows to change.
export const MOODS_VERSION = '2';
export function moodUpdates(moods, settings) {
  if (settings.some((row) => row.key === 'moods_version')) return [];
  const added = [['happy', '0.4'], ['joyful', '0.6']].map(([id, order]) => { // ahead of the first mood
    const [mood_id, emoji, label] = STARTER_MOODS.find((mood) => mood[0] === id);
    return { tab: 'Moods', after: { mood_id, emoji, label, old_app_code: '', sort_order: order, active: 'yes' } };
  });
  // Hidden, not deleted, so an entry that uses it still shows its name.
  const hidden = moods.filter((row) => row.mood_id === 'proud' && row.active !== 'no')
    .map((row) => ({ tab: 'Moods', before: row, after: { ...row, active: 'no' } }));
  return [...added, ...hidden, { tab: 'Settings', after: { key: 'moods_version', value: MOODS_VERSION } }];
}

// What colour a day gets in the calendar. Moods that are not listed, such as old
// ones that have no name yet, get no colour.
export const MOOD_GROUPS = [
  { id: 'good', label: 'Good', moods: ['happy', 'joyful', 'excited', 'loved', 'grateful', 'proud'] },
  { id: 'calm', label: 'Calm', moods: ['calm'] },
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
