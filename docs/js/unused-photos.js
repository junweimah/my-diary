// Photo files in Drive that no entry uses, for example after an interrupted removal.
// Whenever it isn't certain that a photo is unused, it is left out.
import { isRealDate } from './dates.js';

const SETTLING_MS = 60 * 60 * 1000;
const photosOf = (row) => JSON.parse(row.photo_ids || '[]');

export function createUnusedPhotos({ journal, cloud, vault, now = () => Date.now() }) {
  // `photos` can go. `waiting` counts photos that something unfinished may still need.
  async function find() {
    // Files first, rows second: a photo saved in between then counts as used.
    const files = await cloud.listPhotoFiles();
    await journal.sync();
    if (journal.connection.state !== 'ok') throw new Error('Connect to Google first, then try again.');
    if (journal.unreadable) throw new Error('Some rows in your Sheet can\'t be read, so the app can\'t tell which photos they use. Fix those rows first.');

    const dateOf = new Map(journal.rows.entries.flatMap((row) => photosOf(row).flatMap(({ id, thumb }) => [[id, row.date], [thumb, row.date]])));
    const held = new Set([...journal.draftPhotoIds(), ...Object.values(await vault.loadImport() ?? {}).flat()]);
    const copies = new Map(files.filter((file) => file.md5Checksum && dateOf.has(file.id)).map((file) => [file.md5Checksum, dateOf.get(file.id)]));

    // The full photo and its small version share a name, up to the ending.
    const groups = Map.groupBy(files.filter((file) => !dateOf.has(file.id)), (file) => file.name.replace(/(_small)?\.\w+$/, ''));
    const photos = [];
    let waiting = 0;
    for (const [name, group] of groups) {
      if (group.some((file) => held.has(file.id) || !(now() - Date.parse(file.createdTime) >= SETTLING_MS))) {
        waiting++;
        continue;
      }
      const full = group.find((file) => !/_small\.\w+$/.test(file.name)) ?? group[0];
      const thumb = group.find((file) => file !== full) ?? full;
      photos.push({
        name, date: isRealDate(name.slice(0, 10)) ? name.slice(0, 10) : '', uploaded: full.createdTime,
        id: full.id, thumb: thumb.id, files: group.map((file) => file.id), copyOn: copies.get(full.md5Checksum) ?? '',
      });
    }
    return { photos: photos.sort((a, b) => (a.name < b.name ? 1 : -1)), waiting };
  }

  // Looks again first, because another device may have started using one meanwhile.
  async function trash(chosen) {
    const wanted = new Set(chosen.flatMap((photo) => photo.files));
    const { photos } = await find();
    const sure = photos.filter((photo) => photo.files.every((id) => wanted.has(id)));
    for (const id of sure.flatMap((photo) => photo.files)) await cloud.trashPhoto(id);
    return sure.length;
  }

  return { find, trash };
}
