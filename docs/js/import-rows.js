// How imported entries are stored in the Sheet, and the reasons an entry may need a decision.

export const DECIDE = [
  ['shifted', 'Entries in a row, one day late', 'Written after midnight, Malaysia time, as happens on a trip further west. Moving them all back one day fills the empty day before them and leaves one entry a day.'],
  ['doubled', 'Two or more entries on one date', 'You may have skipped a day and written twice on the next. Where the day before or after is empty, it is suggested for one of them.'],
  ['dates_differ', 'Different dates in the two exports', 'The backup and the TXT export have the same text on different dates.'],
  ['photos', 'Photo problems', 'Photos that are missing, damaged, or not used by their entry.'],
  ['only_backup', 'Only in the backup', 'These entries are not in the TXT export.'],
  ['only_txt', 'Only in the TXT export', 'These entries have no zip in the backup, so their photos and moods are missing too. They are not imported.'],
  ['text_differs', 'Different text in the two exports', 'Both have an entry on this date, but the words are not the same. The backup\'s text is the one imported.'],
  ['skipped_in_txt', 'Drafts or deleted entries that are in the TXT', 'The backup says to leave these out, but the TXT export has them. They are not imported.'],
  ['versions', 'Two versions of one entry', 'Both were saved at the same moment, so the app can\'t tell which is newer.'],
  ['in_app', 'Dates already written in this app', 'Both are kept until you choose.'],
  ['gratitude_doubled', 'Two or more gratitude rows on one date', 'They are joined into one list.'],
  ['gratitude_in_app', 'Gratitudes already written in this app', 'Yours stays as it is until you choose.'],
  ['extras', 'Things this app can\'t import', 'For example stickers, videos or unknown parts.'],
  ['too_long', 'Very long text', 'One Google Sheets cell holds up to 50,000 characters, so these are not imported.'],
];
export const LOOK = [
  ['overseas', 'Possibly shifted by an overseas trip', 'Written late at night or early in the morning, Malaysia time, beside an empty or doubled day.'],
  ['late', 'Written more than 3 days from its date', 'Fine if you were catching up on older days.'],
  ['title_break', 'Titles with more than one line', 'The lines are kept.'],
  ['changed', 'Changed in the old app after importing', 'The copy in this app is kept as it is.'],
];
const DECIDE_KINDS = new Set(DECIDE.map(([kind]) => kind));
export const kindTitle = (kind) => [...DECIDE, ...LOOK].find(([name]) => name === kind)?.[1] ?? 'Something to check';

// review_status: '' nothing to do, 'review' needs a decision, 'look' worth a look,
// 'done' decided. For gratitudes, 'held' waits beside your own list and 'left_out' was turned down.
export const HIDDEN = new Set(['held', 'left_out']);

export const entryRowId = (entry) => `import-${entry.sourceId}`;
export const gratitudeRowId = (date) => `import-gratitude-${date}`;

export function parseNote(row) {
  try {
    const note = JSON.parse(row?.review_note || '{}');
    return { ...note, flags: Array.isArray(note.flags) ? note.flags : [] };
  } catch {
    return { flags: [] };
  }
}

export const statusFor = (flags) => (flags.some(({ kind }) => DECIDE_KINDS.has(kind)) ? 'review' : flags.length ? 'look' : '');
const slim = (flags) => flags.map(({ kind, text, suggest, otherDate }) => ({ kind, text, suggest, otherDate }));
const isoTime = (ms) => (Number.isFinite(ms) && Math.abs(ms) < 8.64e15 ? new Date(ms).toISOString() : '');

export function entryRow(entry, photos, flags, stamp) {
  const created = isoTime(entry.created);
  return {
    id: entryRowId(entry), date: entry.date, title: entry.title, content: entry.content, mood_id: entry.mood,
    photo_ids: JSON.stringify(photos), created_at: created || stamp, updated_at: stamp, source: 'import', source_id: entry.sourceId,
    review_status: statusFor(flags),
    review_note: JSON.stringify({ written: `${entry.date} ${entry.time}`, created, flags: slim(flags) }),
  };
}

export const gratitudeRow = ({ date, items, original, flags }, stamp) => ({
  id: gratitudeRowId(date), date, items: JSON.stringify(items), original_text: original, created_at: stamp, updated_at: stamp, source: 'import',
  review_status: flags.some(({ kind }) => kind === 'gratitude_in_app') ? 'held' : statusFor(flags),
  review_note: flags.length ? JSON.stringify({ flags: slim(flags) }) : '',
});
