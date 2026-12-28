// Moods a new diary starts with. After that, the Moods tab in the Sheet decides.
export const STARTER_MOODS = [
  ['grateful', '🙏', 'Grateful'],
  ['calm', '😌', 'Calm'],
  ['excited', '🤩', 'Excited'],
  ['proud', '😎', 'Proud'],
  ['loved', '🥰', 'Loved'],
  ['tired', '😴', 'Tired'],
  ['stressed', '😣', 'Stressed'],
  ['anxious', '😟', 'Anxious'],
  ['lonely', '🥺', 'Lonely'],
  ['unwell', '🤒', 'Unwell'],
];

// What colour a day gets in the calendar. Moods that are not listed, such as old
// ones that have no name yet, get no colour.
export const MOOD_GROUPS = [
  { id: 'good', label: 'Good', moods: ['excited', 'loved', 'proud', 'grateful'] },
  { id: 'calm', label: 'Calm', moods: ['calm'] },
  { id: 'low', label: 'Low', moods: ['tired', 'lonely'] },
  { id: 'hard', label: 'Hard', moods: ['stressed', 'anxious', 'unwell'] },
];

// The groups of a day's moods, each once, in the order the moods were picked.
export const groupsOf = (moodIds) => [...new Set(moodIds.map((id) => MOOD_GROUPS.find((group) => group.moods.includes(id))?.id).filter(Boolean))];

// One colour fills the day. Two or more share it in equal parts, side by side.
export function groupBackground(groups) {
  const share = 100 / groups.length;
  const parts = groups.map((id, i) => `var(--mood-${id}) ${+(i * share).toFixed(2)}% ${+((i + 1) * share).toFixed(2)}%`);
  return groups.length ? `linear-gradient(90deg, ${parts.join(', ')})` : '';
}
