import { el, iconButton } from './ui.js';
import { format, today } from './dates.js';
import { hasDiary } from './journal.js';
import { photoTools } from './photos.js';
import { compareBackup, readBackup } from './import-check.js';

const SHOWN = 20;
const number = (n) => n.toLocaleString('en-GB');
const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const day = (date) => format(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const megabytes = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(0.1, bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);

// Everything that may need a decision, most important first.
const DECIDE = [
  ['doubled', 'Two or more entries on one date', 'You may have skipped a day and written twice on the next. Where the day before or after is empty, it is suggested for one of them.'],
  ['dates_differ', 'Different dates in the two exports', 'The backup and the TXT export have the same text on different dates.'],
  ['photos', 'Photo problems', 'Photos that are missing, damaged, or not used by their entry.'],
  ['only_backup', 'Only in the backup', 'These entries are not in the TXT export.'],
  ['only_txt', 'Only in the TXT export', 'These entries have no zip in the backup, so their photos and moods are missing too.'],
  ['text_differs', 'Different text in the two exports', 'Both have an entry on this date, but the words are not the same.'],
  ['skipped_in_txt', 'Drafts or deleted entries that are in the TXT', 'The backup says to leave these out, but the TXT export has them.'],
  ['versions', 'Two versions of one entry', 'Both were saved at the same moment, so the app can\'t tell which is newer.'],
  ['in_app', 'Dates already written in this app', 'Both would be kept until you choose.'],
  ['gratitude_doubled', 'Two or more gratitude rows on one date', ''],
  ['gratitude_in_app', 'Gratitudes already written in this app', ''],
  ['extras', 'Things this app can\'t import', 'For example tags, stickers, videos or unknown parts.'],
  ['too_long', 'Very long text', 'One Google Sheets cell holds up to 50,000 characters.'],
];
const LOOK = [
  ['overseas', 'Possibly shifted by an overseas trip', 'Written late at night or early in the morning, Malaysia time, beside an empty or doubled day.'],
  ['late', 'Written more than 3 days from its date', 'Fine if you were catching up on older days.'],
  ['title_break', 'Titles with more than one line', 'The lines would be kept.'],
];

// A long list that starts short.
function longList(items, toNode) {
  const list = el('ul', { class: 'findings' }, items.slice(0, SHOWN).map(toNode));
  if (items.length <= SHOWN) return [list];
  const more = el('button', {
    type: 'button', class: 'link', onclick() { list.append(...items.slice(SHOWN).map(toNode)); more.remove(); },
  }, `Show all ${number(items.length)}`);
  return [list, more];
}

const section = (title, total, about, items, toNode) => el('details', { class: 'finding' },
  el('summary', {}, `${title} `, el('b', {}, number(total))), about && el('p', { class: 'hint' }, about), ...longList(items, toNode));

const flagLine = ({ date, title, text, suggest, otherDate, time }) => el('li', {},
  el('b', {}, day(date)), title && ` ${title.replace(/\s+/g, ' ').slice(0, 120)}`,
  el('span', { class: 'hint' }, [text, time && `Written at ${time}.`, otherDate && `Other date: ${day(otherDate)}.`].filter(Boolean).join(' ')),
  suggest && el('span', { class: 'suggest' }, `Suggested date: ${day(suggest)}`));

function reportView(report) {
  const { counts, photos, years, flags } = report;
  const table = (heads, rows) => el('div', { class: 'table' }, el('table', {},
    el('thead', {}, el('tr', {}, heads.map((head) => el('th', { scope: 'col' }, head)))),
    el('tbody', {}, rows.map((row) => el('tr', {}, row.map((cell) => el('td', {}, typeof cell === 'number' ? number(cell) : cell)))))));
  const groups = (kinds) => kinds.map(([kind, title, about]) => {
    const items = flags.filter((flag) => flag.kind === kind);
    return items.length > 0 && section(title, kind === 'doubled' ? new Set(items.map((item) => item.date)).size : items.length, about, items, flagLine);
  }).filter(Boolean);
  const decide = groups(DECIDE);
  if (report.problems.length) {
    decide.push(section('Files or entries that can\'t be read', report.problems.length, '', report.problems, ({ file, text }) => el('li', {}, el('b', {}, file), el('span', { class: 'hint' }, text))));
  }
  const look = groups(LOOK);
  if (report.gaps.length) {
    look.push(section('Days with nothing written', report.gaps.length, 'For information only.', report.gaps.toReversed(),
      ({ from, to }) => el('li', {}, from === to ? day(from) : `${day(from)} to ${day(to)}`)));
  }
  if (report.skipped.length) {
    look.push(section('Drafts and deleted entries, left out', report.skipped.length, '', report.skipped,
      ({ date, title, skip }) => el('li', {}, el('b', {}, day(date)), ` ${title}`, el('span', { class: 'hint' }, skip === 'draft' ? 'Draft' : 'Deleted'))));
  }
  if (report.unknown.length) {
    look.push(section('Other files, not used', report.unknown.length, 'These are not diary entries, photos of an entry, or exports the app knows.', report.unknown, (name) => el('li', {}, name)));
  }

  return el('div', { class: 'report' },
    el('h2', {}, 'What was found'),
    el('ul', { class: 'totals' },
      el('li', {}, el('b', {}, number(counts.entries)), counts.entries === 1 ? ' diary entry in the backup' : ' diary entries in the backup'),
      el('li', {}, el('b', {}, number(photos.count)), photos.count ? ` ${photos.count === 1 ? 'photo' : 'photos'}, ${megabytes(photos.bytes)}. About ${megabytes(photos.driveBytes)} in your Drive after shrinking` : ' photos'),
      el('li', {}, el('b', {}, number(counts.txt)), counts.txt === 1 ? ' diary entry in the TXT export' : ' diary entries in the TXT export'),
      el('li', {}, el('b', {}, number(counts.gratitudes)), counts.gratitudes === 1 ? ' gratitude day' : ' gratitude days')),
    report.repeats > 0 && el('p', { class: 'hint' }, `${count(report.repeats, 'older copy', 'older copies')} of the same entries left out. The newest copy is used.`),
    report.looksUnfinished && el('p', { class: 'warning' }, 'Many entries are only in the TXT export. The Dropbox backup may not be finished or fully downloaded.'),
    counts.entries > 0 && !counts.txt && el('p', { class: 'hint' }, 'No TXT export was chosen, so missing entries can\'t be spotted.'),
    !counts.entries && counts.txt > 0 && el('p', { class: 'hint' }, 'No backup zips were chosen, so there is nothing to compare the TXT export with.'),
    years.length > 0 && table(['Year', 'Backup', 'TXT', 'Photos', 'Gratitudes', 'Empty days'], years.map((y) => [y.year, y.entries, y.txt, y.photos, y.gratitudes, y.missing])),
    el('h2', {}, 'Needs your decision'),
    ...(decide.length ? decide : [el('p', { class: 'hint' }, 'Nothing. The files look fine.')]),
    look.length > 0 && el('h2', {}, 'Worth a look'), ...look,
    report.moods.length > 0 && el('h2', {}, 'Old moods'),
    report.moods.length > 0 && el('p', { class: 'hint' }, `Open these dates in the old app to see what each mood is.${counts.noMood ? ` ${count(counts.noMood, 'entry has', 'entries have')} no mood.` : ''}`),
    report.moods.length > 0 && table(['Mood', 'Entries', 'Dates to look at'], report.moods.map((mood) => [mood.code, mood.count, mood.dates.map(day).join(' · ')])));
}

export function importView(app) {
  let chosen = [];
  let running = null;
  const message = el('p', { class: 'message warning', role: 'alert' });
  const list = el('p', { role: 'status' });
  const bar = el('progress', { max: 1, value: 0, 'aria-label': 'Progress' });
  const progressText = el('p', { role: 'status' });
  const results = el('div');

  const picker = (props) => el('input', {
    type: 'file', multiple: true, hidden: true, ...props,
    onchange(event) {
      const known = new Set(chosen.map((file) => `${file.name} ${file.size}`));
      for (const file of event.target.files) {
        const item = { name: file.webkitRelativePath || file.name, size: file.size, blob: async () => file };
        if (!known.has(`${item.name} ${item.size}`)) chosen.push(item);
      }
      event.target.value = '';
      message.textContent = '';
      app.importReport = null; // it no longer matches the chosen files
      show();
    },
  });
  const folder = picker({ webkitdirectory: true });
  const files = picker({ accept: '.zip,.txt,.csv,.json' });

  async function start() {
    running = new AbortController();
    const { signal } = running;
    message.textContent = '';
    app.importReport = null;
    show();
    try {
      const found = await readBackup({
        files: chosen, photoTools, signal,
        onProgress({ done, total }) {
          bar.max = total || 1;
          bar.value = done;
          progressText.textContent = total ? `Checked ${number(done)} of ${count(total, 'zip file')}` : 'Checking…';
        },
      });
      const report = compareBackup(found, {
        today: today(), appDays: app.journal.listDays().map((item) => ({ date: item.date, hasDiary: hasDiary(item), hasGratitude: item.items.length > 0 })),
      });
      if (signal.aborted) return;
      const { entries, txt, gratitudes } = report.counts;
      if (entries + txt + gratitudes + report.problems.length + report.skipped.length) app.importReport = report;
      else message.textContent = 'No diary backup was found in these files.';
    } catch (error) {
      if (signal.aborted) return;
      message.textContent = `The check stopped: ${error.message}`;
    }
    running = null;
    show();
  }
  function stop() {
    running?.abort();
    running = null;
    show();
  }

  const button = (text, onclick, kind = 'quiet') => el('button', { type: 'button', class: kind, onclick }, text);
  const startButton = button('Start check', start, '');
  const clear = button('Clear', () => { chosen = []; app.importReport = null; show(); }, 'link');
  const choose = el('section', {},
    el('p', {}, 'Choose the folder with your Dropbox backup, and the TXT and CSV exports from your old apps. You can add them one after another.'),
    el('div', { class: 'choices' }, button('Choose a folder', () => folder.click()), button('Choose files', () => files.click())),
    el('p', { class: 'hint' }, 'Your browser may ask if you want to "upload" the folder. That only lets this page read it. The check runs on this device, and nothing is uploaded or saved.'),
    folder, files, list, el('div', { class: 'choices' }, startButton, clear), message);
  const progress = el('section', {}, bar, progressText,
    el('p', { class: 'hint' }, 'Keep this tab open. If you leave it for 5 minutes, the app locks and the check has to start again.'), button('Stop', stop));

  function show() {
    const zips = chosen.filter((file) => /\.zip$/i.test(file.name)).length;
    const others = chosen.length - zips;
    list.textContent = chosen.length ? `Chosen: ${[zips && count(zips, 'zip file'), others && count(others, 'other file')].filter(Boolean).join(' and ')}.` : '';
    startButton.hidden = !chosen.length;
    clear.hidden = !chosen.length && !app.importReport;
    choose.hidden = Boolean(running);
    progress.hidden = !running;
    results.replaceChildren(...(app.importReport && !running ? [reportView(app.importReport)] : []));
  }

  show();
  return {
    el: el('div', { class: 'page' },
      el('header', { class: 'page-head with-back' }, iconButton('back', 'Back', app.back), el('h1', {}, 'Check old backup')),
      el('main', { class: 'settings' }, choose, progress, results)),
    destroy: () => running?.abort(),
  };
}
