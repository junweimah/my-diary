import { connectionLine, count, el, iconButton, number, table } from './ui.js';
import { fullDate as day, today } from './dates.js';
import { photoTools } from './photos.js';
import { compareBackup, readBackup } from './import-check.js';
import { DECIDE, LOOK } from './import-rows.js';
import { importProgress, importSteps } from './view-import-steps.js';

const SHOWN = 20;
const megabytes = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(0.1, bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);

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

function reportView(app, report) {
  const { counts, photos, years, flags } = report;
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
    counts.imported > 0 && el('p', { class: 'hint' }, `${count(counts.imported, 'entry is', 'entries are')} already imported. Below is only what is new.`),
    report.repeats > 0 && el('p', { class: 'hint' }, `${count(report.repeats, 'older copy', 'older copies')} of the same entries left out. The newest copy is used.`),
    report.looksUnfinished && el('p', { class: 'warning' }, 'Many entries are only in the TXT export. The Dropbox backup may not be finished or fully downloaded.'),
    counts.entries > 0 && !counts.txt && el('p', { class: 'hint' }, 'No TXT export was chosen, so missing entries can\'t be spotted.'),
    !counts.entries && counts.txt > 0 && el('p', { class: 'hint' }, 'No backup zips were chosen, so there is nothing to compare the TXT export with.'),
    years.length > 0 && table(['Year', 'Backup', 'TXT', 'Photos', 'Gratitudes', 'Empty days'], years.map((y) => [y.year, y.entries, y.txt, y.photos, y.gratitudes, y.missing])),
    el('h2', {}, 'Needs your decision'),
    ...(decide.length ? decide : [el('p', { class: 'hint' }, 'Nothing. The files look fine.')]),
    look.length > 0 && el('h2', {}, 'Worth a look'), ...look,
    report.moods.length > 0 && el('h2', {}, 'Old moods'),
    report.moods.length > 0 && el('p', { class: 'hint' }, `${report.moods.some((mood) => !mood.becomes) ? 'For a mood with no name yet, open the dates in the old app to see what it is.' : 'Each old mood becomes one of yours.'}${counts.noMood ? ` ${count(counts.noMood, 'entry has', 'entries have')} no mood.` : ''}`),
    report.moods.length > 0 && table(['Old mood', 'Entries', 'Becomes'], report.moods.map(({ code, count: total, becomes, dates }) => {
      const mood = becomes && app.mood(becomes);
      return [code.replace(/^mood_(basic_)?/, '').replaceAll('_', ' '), number(total), mood ? `${mood.emoji} ${mood.label}` : `No name yet. See ${dates.map(day).join(' · ')}`];
    })));
}

// The report follows the Sheet: after importing or reviewing it is worked out again.
function currentReport(app) {
  const { backup } = app;
  const { rows } = app.journal;
  if (backup.rows?.entries !== rows.entries || backup.rows?.gratitude !== rows.gratitude || backup.rows?.log !== rows.log) {
    backup.rows = rows;
    // Every sync loads fresh rows. Unless one really changed, keep the page as it is.
    const version = JSON.stringify([today(), ...Object.values(rows).map((list) => list.map((row) => [row.id ?? row.item, row.updated_at]))]);
    if (version !== backup.version) {
      backup.version = version;
      backup.report = compareBackup(backup.found, { today: today(), rows });
    }
  }
  return backup.report;
}

export function importView(app) {
  const { importer } = app;
  const connection = connectionLine(app);
  let checking = null;
  let shown = null;
  const message = el('p', { class: 'message warning', role: 'alert' });
  const list = el('p', { role: 'status' });
  const bar = el('progress', { max: 1, value: 0, 'aria-label': 'Progress' });
  const progressText = el('p', { role: 'status' });
  const results = el('div');
  const importing = importProgress(app);

  const picker = (props) => el('input', {
    type: 'file', multiple: true, hidden: true, ...props,
    onchange(event) {
      const chosen = app.backup?.chosen ?? [];
      const known = new Set(chosen.map((file) => `${file.name} ${file.size}`));
      const added = [...event.target.files].map((file) => ({ name: file.webkitRelativePath || file.name, size: file.size, blob: async () => file }))
        .filter((file) => !known.has(`${file.name} ${file.size}`));
      event.target.value = '';
      message.textContent = '';
      app.backup = { chosen: [...chosen, ...added] }; // an earlier report no longer matches the files
      update();
    },
  });
  const folder = picker({ webkitdirectory: true });
  const files = picker({ accept: '.zip,.txt,.csv,.json' });

  async function start() {
    checking = new AbortController();
    const { signal } = checking;
    const { chosen } = app.backup;
    message.textContent = '';
    app.backup = { chosen };
    update();
    try {
      const found = await readBackup({
        files: chosen, photoTools, signal,
        onProgress({ done, total }) {
          bar.max = total || 1;
          bar.value = done;
          progressText.textContent = total ? `Checked ${number(done)} of ${count(total, 'zip file')}` : 'Checking…';
        },
      });
      if (signal.aborted) return;
      if (found.entries.length + found.txt.length + found.gratitudes.length + found.problems.length) app.backup = { chosen, found };
      else message.textContent = 'No diary backup was found in these files.';
    } catch (error) {
      if (signal.aborted) return;
      message.textContent = `The check stopped: ${error.message}`;
    }
    checking = null;
    update();
  }
  function stop() {
    checking?.abort();
    checking = null;
    update();
  }

  const button = (text, onclick, kind = 'quiet') => el('button', { type: 'button', class: kind, onclick }, text);
  const startButton = button('Start check', start, '');
  const clear = button('Clear', () => { app.backup = null; message.textContent = ''; update(); }, 'link');
  const choose = el('section', {},
    el('p', {}, 'Choose the folder with your Dropbox backup, and the TXT and CSV exports from your old apps. You can add them one after another.'),
    el('div', { class: 'choices' }, button('Choose a folder', () => folder.click()), button('Choose files', () => files.click())),
    el('p', { class: 'hint' }, 'Your browser may ask if you want to "upload" the folder. That only lets this page read it. The check runs on this device and saves nothing. Importing is a separate step, and goes only to your own Google Drive.'),
    folder, files, list, el('div', { class: 'choices' }, startButton, clear), message);
  const progress = el('section', {}, bar, progressText,
    el('p', { class: 'hint' }, 'Keep this tab open. If you leave it for 5 minutes, the app locks and the check has to start again.'), button('Stop', stop));

  function update() {
    connection.update();
    importing.update();
    const isImporting = ['running', 'paused'].includes(importer.state.status);
    const chosen = app.backup?.chosen ?? [];
    const zips = chosen.filter((file) => /\.zip$/i.test(file.name)).length;
    const others = chosen.length - zips;
    list.textContent = chosen.length ? `Chosen: ${[zips && count(zips, 'zip file'), others && count(others, 'other file')].filter(Boolean).join(' and ')}.` : '';
    startButton.hidden = clear.hidden = !chosen.length;
    startButton.className = app.backup?.found ? 'quiet' : '';
    startButton.textContent = app.backup?.found ? 'Check again' : 'Start check';
    choose.hidden = Boolean(checking) || isImporting;
    progress.hidden = !checking;
    importing.el.hidden = !isImporting;
    results.hidden = Boolean(checking) || isImporting;
    if (results.hidden) return;
    const report = app.backup?.found ? currentReport(app) : null;
    const state = [report, importer.state.status, app.journal.rows.log.length > 0];
    if (shown && state.every((value, i) => value === shown[i])) return;
    shown = state;
    results.replaceChildren(...(report ? [reportView(app, report)] : []), importSteps(app, report));
  }

  update();
  return {
    el: el('div', { class: 'page' },
      el('header', { class: 'page-head with-back' }, iconButton('back', 'Back', app.back), el('h1', {}, 'Import old diary'), connection.el),
      el('main', { class: 'settings importing' }, choose, progress, importing.el, results)),
    update,
    destroy: () => checking?.abort(),
  };
}
