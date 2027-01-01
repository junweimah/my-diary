// Favourite days (starred) and first times, and finding first times in entries written before they had a place.

// What a list of highlights can hold: everything, only first times, or only favourites.
export const KINDS = [['all', 'All'], ['first', 'First times'], ['star', 'Favourites']];
const isKind = { all: (day) => day.starred || day.firsts.length > 0, first: (day) => day.firsts.length > 0, star: (day) => day.starred };
export const isHighlight = isKind.all;
export const highlightsOf = (days, kind = 'all') => days.filter(isKind[kind]);

// Newest year first, each with how many of both it has.
export const highlightYears = (days) => [...Map.groupBy(days, (day) => day.date.slice(0, 4))].map(([year, own]) => ({
  year, days: own, firsts: own.reduce((sum, day) => sum + day.firsts.length, 0), favourites: own.filter((day) => day.starred).length,
}));

// "…" stands for a few words in between, as in "never in my life before".
export const FINDER_WORDS = ['first time', 'my first', 'never … before'];
const NOTE = 80;
const keyOf = (day) => day.entryId ?? day.date;
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function patternFor(words) {
  const parts = words.trim().split(/\s*…\s*/).filter(Boolean).map((part) => escaped(part).replace(/\s+/g, '\\s+'));
  // "my first" must not be found inside "Tommy first". Chinese has no spaces, so there it may start anywhere.
  return new RegExp(`${/^[a-z]/i.test(words.trim()) ? '(?<!\\p{Script=Latin})' : ''}${parts.join('[^.!?\\n]{1,40}?')}`, 'iu');
}

// The sentence around a match, if it is short enough to be a note of its own.
function sentenceAt(text, index) {
  const start = Math.max(...['.', '!', '?', '。', '！', '？', '\n'].map((end) => text.lastIndexOf(end, index - 1))) + 1;
  const length = text.slice(index).search(/[.!?。！？\n]/);
  const sentence = text.slice(start, length < 0 ? undefined : index + length).trim();
  return sentence.length <= NOTE ? sentence : '';
}

// Days that sound like a first time and don't have one yet, in the order given.
export function findFirstTimes(days, words, skipped = []) {
  const patterns = words.filter((text) => text.replaceAll('…', '').trim()).map(patternFor);
  const isSkipped = new Set(skipped);
  return days.flatMap((day) => {
    if (day.firsts.length || isSkipped.has(keyOf(day))) return [];
    for (const text of [day.title, day.content]) {
      const match = patterns.map((pattern) => text.match(pattern)).find(Boolean);
      if (match) return [{ day, key: keyOf(day), found: match[0], note: (text === day.title ? '' : sentenceAt(text, match.index)) || day.title.trim() }];
    }
    return [];
  });
}
