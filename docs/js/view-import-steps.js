// The importing half of the import page: trial, everything, and the final check.
import { ask, count, el, number, table } from './ui.js';
import { fullDate, today } from './dates.js';
import { compareBackup } from './import-check.js';
import { entryRowId } from './import-rows.js';
import { canImport, pickTrial } from './import-run.js';
import { verifyBackup } from './import-verify.js';
import { unusedPhotosPanel } from './view-unused-photos.js';

const button = (text, onclick, kind = 'quiet') => el('button', { type: 'button', class: kind, onclick }, text);
const nameOf = (entry) => (entry.title || entry.content || 'Photos').replace(/\s+/g, ' ').slice(0, 80);

export function importProgress(app) {
  const { importer } = app;
  const bar = el('progress', { max: 1, value: 0, 'aria-label': 'Import progress' });
  const text = el('p', { role: 'status' });
  const message = el('p', { class: 'message warning', role: 'alert' });
  const pause = button('Pause', importer.pause);
  const go = button('Continue', async () => {
    if (importer.state.reason === 'signed_out') await app.connect(); // must follow the tap directly
    importer.resume();
  }, '');
  const end = button('Stop here', importer.end);
  return {
    el: el('section', {}, el('h2', {}, 'Importing'), bar, text, message,
      el('p', { class: 'hint' }, 'Keep this tab open and the PC awake. You can use other tabs meanwhile. After 5 minutes away the app asks for your PIN, and the import goes on behind it.'),
      el('div', { class: 'choices' }, pause, go, end)),
    update() {
      const { status, done, total, photos, message: note, reason } = importer.state;
      bar.max = total || 1;
      bar.value = done;
      text.textContent = `${status === 'paused' ? 'Paused. ' : ''}Saved ${number(done)} of ${number(total)}${photos ? `, with ${count(photos, 'photo')}` : ''}.`;
      message.textContent = note;
      pause.hidden = status !== 'running';
      go.hidden = status !== 'paused' || reason === 'files';
      go.textContent = reason === 'signed_out' ? 'Reconnect and continue' : 'Continue';
      end.hidden = status !== 'paused';
    },
  };
}

function verifyResult(result, waiting, report) {
  const onlyTxt = report.flags.filter((flag) => flag.kind === 'only_txt').length;
  const notImported = [
    result.badPhotos && `${count(result.badPhotos, 'photo')} that ${result.badPhotos === 1 ? 'was' : 'were'} missing or damaged in the backup itself`,
    report.problems.length && `${count(report.problems.length, 'file or entry', 'files or entries')} that can't be read`,
    onlyTxt && `${count(onlyTxt, 'entry', 'entries')} found only in the TXT export`,
    report.skipped.length && count(report.skipped.length, 'draft or deleted entry', 'drafts or deleted entries'),
  ].filter(Boolean);
  const list = (title, items, about) => items.length > 0 && el('details', { class: 'finding', open: items.length <= 10 },
    el('summary', {}, `${title} `, el('b', {}, number(items.length))), el('p', { class: 'hint' }, about),
    el('ul', { class: 'findings' }, items.slice(0, 200).map((item) => el('li', {}, el('b', {}, fullDate(item.date)), ` ${nameOf(item)}`)),
      items.length > 200 && el('li', {}, `And ${number(items.length - 200)} more.`)));
  const pair = ([source, saved]) => `${number(saved)} of ${number(source)}`;
  return el('div', { class: 'report' },
    el('p', { class: result.isGood ? 'good' : 'warning' }, result.isGood
      ? 'Everything that was imported matches the backup and is in your Google Drive.'
      : waiting ? `${count(waiting, 'item is', 'items are')} not imported yet, so the totals differ.` : 'Some things do not match. They are listed below.'),
    table(['Year', 'Entries in Google', 'Photos', 'Gratitudes'], result.years.map((year) => [year.year, pair(year.entries), pair(year.photos), pair(year.gratitudes)])),
    notImported.length > 0 && el('div', {}, el('p', {}, 'Not imported:'), el('ul', {}, notImported.map((text) => el('li', {}, text)))),
    list('Not in Google', result.missing, 'In the backup, but not imported.'),
    list('Different from the backup', result.different, 'Nobody changed these since the import, so something went wrong. Keep your old backup.'),
    list('Photos missing from Drive', result.lostPhotos, 'The entry is there, but a photo file is not. Look in Drive\'s trash.'),
    result.changed > 0 && el('p', { class: 'hint' }, `${count(result.changed, 'item was', 'items were')} moved, merged or edited by you since importing. That is fine.`),
    result.removed > 0 && el('p', { class: 'hint' }, `${count(result.removed, 'item was', 'items were')} merged into another or deleted by you, so totals can be lower.`),
    result.unusedFiles > 0 && el('p', { class: 'hint' }, `${count(result.unusedFiles, 'photo file')} in Drive ${result.unusedFiles === 1 ? 'is' : 'are'} not used by any entry. See Unused photos below.`));
}

// Built again whenever the report changes.
export function importSteps(app, report) {
  const { importer, journal, backup } = app;
  const message = el('p', { class: 'message warning', role: 'alert' });
  const steps = el('div', { class: 'report' });
  const trial = importer.trialRows();
  const hasTrial = trial.log.length > 0 && !trial.hasFullImport;
  const waiting = app.review.items().length;
  const attempt = (action) => async (event) => {
    const { currentTarget } = event;
    currentTarget.disabled = true;
    message.textContent = '';
    try {
      await action();
    } catch (error) {
      message.textContent = app.describe(error);
    }
    currentTarget.disabled = false;
  };

  if (importer.state.status === 'done') {
    steps.append(el('p', { class: 'good' }, `Done. ${count(importer.state.done, 'item')} saved to Google${importer.state.photos ? `, with ${count(importer.state.photos, 'photo')}` : ''}.`));
  }
  if (waiting) {
    steps.append(el('div', { class: 'reminder' }, el('span', {}, `${count(waiting, 'imported item is', 'imported items are')} waiting for you to look at.`),
      el('button', { type: 'button', class: 'small', onclick: () => app.go({ view: 'review' }) }, 'Review')));
  }

  if (hasTrial) {
    steps.append(el('h2', {}, 'Your trial'),
      el('p', {}, `The trial brought in ${count(trial.entries.length, 'entry', 'entries')} and ${count(trial.gratitude.length, 'gratitude day')}. Open a few to check the text, photos and moods.`),
      el('ul', { class: 'findings' }, trial.entries.toSorted((a, b) => (a.date < b.date ? 1 : -1)).map((row) => el('li', {},
        el('button', { type: 'button', class: 'link', onclick: () => app.go({ view: 'day', date: row.date, entryId: row.id }) }, `${fullDate(row.date)}: ${nameOf(row)}`)))),
      el('p', { class: 'hint' }, 'If they look right, keep them and import everything. They won\'t be imported twice.'),
      button('Remove trial data', attempt(async () => {
        const sure = await ask({
          title: 'Remove the trial?', body: 'This removes the trial\'s entries and gratitudes from your diary, with any changes you made to them. Their photos go to Google Drive\'s trash. Entries you wrote yourself are not touched.',
          actions: [{ label: 'Cancel' }, { label: 'Remove', value: true, kind: 'danger' }],
        });
        if (!sure) return;
        await importer.removeTrial();
        await journal.sync();
      }), 'quiet danger-text'));
  }
  const unusedPhotos = journal.rows.log.length > 0 && unusedPhotosPanel(app, attempt);
  if (!report) {
    steps.append(...[unusedPhotos, message].filter(Boolean));
    return steps;
  }

  const entries = report.entries.filter(canImport);
  const gratitudes = report.gratitudes.filter((gratitude) => !gratitude.done);
  const left = entries.length + gratitudes.length;

  if (entries.length && !hasTrial && !trial.hasFullImport) {
    backup.trial ??= new Set(pickTrial(report.entries).map(entryRowId));
    const chosen = () => entries.filter((entry) => backup.trial.has(entryRowId(entry)));
    const picks = el('ul', { class: 'findings picks' });
    const go = button('', attempt(() => {
      const picked = chosen();
      const dates = new Set(picked.map((entry) => entry.date));
      return importer.start('trial', { entries: picked, gratitudes: gratitudes.filter((gratitude) => dates.has(gratitude.date)) });
    }), '');
    const label = () => {
      const total = chosen().length;
      go.textContent = `Import ${count(total, 'entry', 'entries')} as a trial`;
      go.disabled = !total;
    };
    const line = (entry) => el('li', {}, el('label', {},
      el('input', {
        type: 'checkbox', checked: true, onchange(event) { backup.trial[event.target.checked ? 'add' : 'delete'](entryRowId(entry)); label(); },
      }),
      el('span', {}, el('b', {}, fullDate(entry.date)), ` ${nameOf(entry)}`,
        el('span', { class: 'hint' }, [entry.photos.length && count(entry.photos.length, 'photo'), entry.flags.length && 'needs a look'].filter(Boolean).join(', ')))));
    picks.append(...chosen().map(line));
    const date = el('input', { type: 'date', max: today(), 'aria-label': 'Date to add' });
    const add = () => {
      message.textContent = '';
      const found = entries.filter((entry) => entry.date === date.value);
      if (!found.length) message.textContent = 'There is no entry to import on that date.';
      const fresh = found.filter((entry) => !backup.trial.has(entryRowId(entry)));
      fresh.forEach((entry) => backup.trial.add(entryRowId(entry)));
      picks.append(...fresh.map(line));
      label();
    };
    label();
    steps.append(el('h2', {}, 'Try a few first'),
      el('p', {}, 'These were picked for you: some with photos, and some that need a decision. Untick any, or add a date you know well. Gratitudes from the same dates come along.'),
      picks, el('div', { class: 'choices add-date' }, date, button('Add this date', add)), go);
  }

  steps.append(el('h2', {}, 'Import everything'));
  if (left) {
    steps.append(
      el('p', {}, `Still to import: ${[entries.length && count(entries.length, 'entry', 'entries'), gratitudes.length && count(gratitudes.length, 'gratitude day')].filter(Boolean).join(' and ')}.`),
      button('Import everything', attempt(async () => {
        const sure = await ask({
          title: 'Import everything?',
          body: [
            report.looksUnfinished && el('p', { class: 'warning' }, 'Many entries are only in the TXT export, so the backup may not be complete. You can import the rest later.'),
            'Your diary is saved to your own Google Drive. You can pause at any time, and nothing is imported twice.',
            'Entries that need a decision are imported too, with their original dates, and wait for you in Review.',
          ],
          actions: [{ label: 'Cancel' }, { label: 'Import', value: true, kind: 'main' }],
        });
        if (!sure) return;
        backup.checked = null;
        await importer.start('full', { entries, gratitudes });
      }), hasTrial || trial.hasFullImport || !entries.length ? '' : 'quiet'));
  } else {
    const tooLong = report.entries.filter((entry) => !entry.done).length;
    steps.append(el('p', {}, tooLong
      ? `Everything else is imported. ${count(tooLong, 'entry is', 'entries are')} too long for one Google Sheets cell and can't be.`
      : 'Every entry and gratitude found in this backup is imported.'));
  }

  if (report.counts.imported || trial.log.length) {
    const result = el('div', {}, backup.checked ?? '');
    steps.append(el('h2', {}, 'Final check'),
      el('p', {}, 'Reads your diary back from Google and compares it with the backup, entry by entry.'),
      button('Compare with the backup', attempt(async () => {
        backup.checked = null;
        result.replaceChildren(el('p', { role: 'status' }, 'Comparing…'));
        try {
          await journal.sync();
          if (journal.connection.state !== 'ok') throw new Error('Connect to Google first, then try again.');
          const photoIds = await app.listPhotoIds();
          const fresh = compareBackup(backup.found, { today: today(), rows: journal.rows });
          backup.checked = verifyResult(verifyBackup(fresh, journal.rows, photoIds), left, fresh);
          result.replaceChildren(backup.checked);
        } catch (error) {
          result.replaceChildren();
          throw error;
        }
      }), left ? 'quiet' : ''), result);
  }
  steps.append(...[unusedPhotos, message].filter(Boolean));
  return steps;
}
