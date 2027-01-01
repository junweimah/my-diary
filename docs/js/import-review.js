// Decisions about imported entries. Every decision is one all-or-nothing change to
// the Sheet and can be undone. Original dates and times stay in the review note.
import { addDays } from './dates.js';
import { parseNote, statusFor } from './import-rows.js';
import { makeStamp, parseMoods } from './journal.js';

const MAX_CELL = 50_000;
const WAITING = new Set(['review', 'look', 'held']);
const ONLY_ABOUT_SHARING = new Set(['doubled', 'in_app']);
const parse = (text) => JSON.parse(text || '[]');

export function createReview({ journal, now = () => new Date() }) {
  const decisions = [];

  const newer = (row) => makeStamp(now().getTime(), Date.parse(row.updated_at) || 0);
  const change = (tab, row, action, { note, ...changes } = {}) => ({
    tab, before: row,
    after: {
      ...row, review_status: 'done', ...changes, updated_at: newer(row),
      review_note: JSON.stringify({ ...parseNote(row), ...note, decided: { action, from: row.date, at: now().toISOString() } }),
    },
  });

  const entriesOn = (date) => journal.rows.entries.filter((row) => row.date === date);

  // When an entry leaves a shared date and one is left alone there, that one is settled too.
  function settleLeftAlone(date, leaving) {
    const others = entriesOn(date).filter((row) => !leaving.has(row.id));
    const [last] = others;
    if (others.length !== 1 || !WAITING.has(last.review_status)) return [];
    return parseNote(last).flags.every(({ kind }) => ONLY_ABOUT_SHARING.has(kind)) ? [change('Entries', last, 'alone')] : [];
  }

  async function commit(label, changes) {
    const result = await journal.change(changes);
    if (result.status !== 'saved') {
      await journal.sync();
      throw new Error('This was changed on another device meanwhile. Nothing was changed here. Look again, then decide.');
    }
    decisions.push({ label, changes });
  }

  const mineFor = (held) => journal.rows.gratitude.find((row) => row.date === held.date && row.id !== held.id && !['held', 'left_out'].includes(row.review_status));

  return {
    // What still needs a look: real decisions first, then by date.
    items() {
      const { entries, gratitude } = journal.rows;
      const pick = (tab, rows) => rows.filter((row) => WAITING.has(row.review_status))
        .map((row) => ({ tab, row, id: row.id, flags: parseNote(row).flags, isUrgent: row.review_status !== 'look' }));
      return [...pick('Entries', entries), ...pick('Gratitude', gratitude)]
        .sort((a, b) => b.isUrgent - a.isUrgent || (a.row.date < b.row.date ? -1 : a.row.date > b.row.date ? 1 : 0));
    },
    around: (date) => [-2, -1, 0, 1, 2].map((days) => addDays(date, days)).map((day) => ({ date: day, entries: entriesOn(day) })),
    entriesOn, mineFor,

    keep: (item) => commit('Kept as it is', [change(item.tab, item.row, 'keep')]),
    // Settles one reason for many items. Any other reasons an item has still wait for you.
    keepAll: (items, reason) => commit(`Kept ${items.length} as they are`, items.map(({ tab, row, flags }) => {
      const flagsLeft = flags.filter(({ kind }) => kind !== reason);
      const settled = [...(parseNote(row).settled ?? []), ...flags.filter(({ kind }) => kind === reason)];
      return change(tab, row, 'keep', { review_status: statusFor(flagsLeft) || 'done', note: { flags: flagsLeft, settled } });
    })),
    move: ({ row }, date) => commit('Moved', [change('Entries', row, 'move', { date }), ...settleLeftAlone(row.date, new Set([row.id]))]),

    // Moves a run of entries to their suggested dates in one change, so none gets in another's way.
    moveAll(items) {
      const moves = items.map(({ row, flags }) => ({ row, date: flags.find((flag) => flag.suggest)?.suggest })).filter(({ date }) => date);
      const moving = new Set(moves.map(({ row }) => row.id));
      const filled = new Set(moves.map(({ date }) => date));
      const settled = [...new Set(moves.map(({ row }) => row.date))].flatMap((from) => (filled.has(from) ? [] : settleLeftAlone(from, moving)));
      return commit(`Moved ${moves.length} entries`, [...moves.map(({ row, date }) => change('Entries', row, 'move', { date })), ...settled]);
    },

    // The earlier entry comes first. The one written in this app, or else the earlier one, is the row that stays.
    async merge({ row }, other) {
      const [first, second] = [row, other].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
      const kept = other.source === 'app' ? other : first;
      const gone = kept === first ? second : first;
      const title = first.title || second.title;
      const content = [first.content, second.title !== title && second.title, second.content].filter(Boolean).join('\n\n');
      if (content.length > MAX_CELL) throw new Error('Together these entries are too long for one Google Sheets cell, so they can\'t be merged.');
      const { flags, ...goneNote } = parseNote(gone);
      const after = {
        title, content, date: other.date, mood_id: [...new Set([...parseMoods(first.mood_id), ...parseMoods(second.mood_id)])].join(','),
        photo_ids: JSON.stringify([...parse(first.photo_ids), ...parse(second.photo_ids)]),
        starred: first.starred || second.starred || '', first_times: JSON.stringify([...parse(first.first_times), ...parse(second.first_times)]),
        note: { merged: [...(parseNote(kept).merged ?? []), { id: gone.id, date: gone.date, title: gone.title, ...goneNote }] },
      };
      await commit('Merged', [
        change('Entries', kept, 'merge', after), { tab: 'Entries', before: gone, after: null },
        ...(row.date === other.date ? [] : settleLeftAlone(row.date, new Set([row.id]))),
      ]);
    },

    // Old gratitudes for a date that already has a list. The list not used is hidden, not deleted.
    keepMine: ({ row }) => commit('Kept your list', [change('Gratitude', row, 'left_out', { review_status: 'left_out' })]),
    useOld({ row }) {
      const mine = mineFor(row);
      return commit('Used the old list', [change('Gratitude', row, 'use_old'), ...(mine ? [change('Gratitude', mine, 'left_out', { review_status: 'left_out' })] : [])]);
    },
    joinLists({ row }) {
      const mine = mineFor(row);
      return commit('Joined the lists', [
        change('Gratitude', mine, 'joined', { items: JSON.stringify([...parse(mine.items), ...parse(row.items)]), original_text: [mine.original_text, row.original_text].filter(Boolean).join('\n\n') }),
        change('Gratitude', row, 'left_out', { review_status: 'left_out' }),
      ]);
    },

    get lastDecision() { return decisions.at(-1)?.label ?? ''; },
    async undo() {
      const last = decisions.at(-1);
      if (!last) return;
      const undone = last.changes.map(({ tab, before, after }) => {
        if (!after) return { tab, before: null, after: before };
        return { tab, before: after, after: { ...before, updated_at: newer(after) } };
      });
      const result = await journal.change(undone);
      decisions.pop();
      if (result.status !== 'saved') {
        await journal.sync();
        throw new Error('This was changed again since, so it can\'t be undone.');
      }
      // The rows are back with a new time. Earlier decisions about the same rows must know it to be
      // undone too, unless the row was edited in between: then undoing further would lose that edit.
      last.changes.forEach(({ tab, before }, i) => {
        for (const change of decisions.flatMap((decision) => decision.changes)) {
          if (change.tab === tab && change.after?.id === before.id && change.after.updated_at === before.updated_at) change.after = undone[i].after;
        }
      });
    },
  };
}
