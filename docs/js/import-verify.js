// The final check: compares what is in Google with the backup, entry by entry.
import { parseDetails } from './import-check.js';
import { entryRowId, gratitudeRowId } from './import-rows.js';

const photosOf = (row) => JSON.parse(row.photo_ids || '[]');

// `rows` must be freshly loaded, and `drivePhotos` holds the IDs of all photo files in Drive.
export function verifyBackup({ entries, gratitudes }, rows, drivePhotos) {
  const log = new Map(rows.log.map((row) => [row.item, parseDetails(row)]));
  const byId = new Map([...rows.entries, ...rows.gratitude].map((row) => [row.id, row]));
  const result = { missing: [], different: [], lostPhotos: [], badPhotos: 0, changed: 0, removed: 0 };
  const years = new Map();
  const yearOf = ({ date }) => {
    const year = date.slice(0, 4);
    if (!years.has(year)) years.set(year, { year, entries: [0, 0], photos: [0, 0], gratitudes: [0, 0] });
    return years.get(year);
  };

  function compare(item, id, name, isSame) {
    const row = byId.get(id);
    if (!row) {
      if (log.has(id)) result.removed++;
      else result.missing.push({ date: item.date, title: name });
      return null;
    }
    // Same stamp means nobody touched it since the import, so any difference is a fault.
    if (!isSame(row)) {
      if (row.updated_at === log.get(id)?.stamp) result.different.push({ date: item.date, title: name });
      else result.changed++;
    }
    return row;
  }

  for (const entry of entries) {
    const year = yearOf(entry);
    const id = entryRowId(entry);
    year.entries[0]++;
    year.photos[0] += entry.photos.filter((photo) => !photo.problem).length;
    const row = compare(entry, id, entry.title, (saved) => saved.date === entry.date && saved.title === entry.title && saved.content === entry.content
      && saved.mood_id === entry.mood && photosOf(saved).length === (log.get(id)?.photos ?? photosOf(saved).length));
    if (!row) continue;
    // Photos the backup lists but that were missing or damaged there.
    result.badPhotos += entry.photos.length - (log.get(id)?.photos ?? entry.photos.length);
    year.entries[1]++;
    const lost = photosOf(row).filter((photo) => !drivePhotos.has(photo.id) || !drivePhotos.has(photo.thumb));
    year.photos[1] += photosOf(row).length - lost.length;
    if (lost.length) result.lostPhotos.push({ date: row.date, title: row.title, count: lost.length });
  }
  for (const gratitude of gratitudes) {
    const year = yearOf(gratitude);
    year.gratitudes[0]++;
    const row = compare(gratitude, gratitudeRowId(gratitude.date), 'Gratitudes',
      (saved) => saved.items === JSON.stringify(gratitude.items) && saved.original_text === gratitude.original);
    if (row) year.gratitudes[1]++;
  }

  const used = new Set(rows.entries.flatMap(photosOf).flatMap((photo) => [photo.id, photo.thumb]));
  return {
    ...result, unusedFiles: [...drivePhotos].filter((id) => !used.has(id)).length,
    years: [...years.values()].sort((a, b) => (a.year < b.year ? 1 : -1)),
    isGood: !result.missing.length && !result.different.length && !result.lostPhotos.length,
  };
}
