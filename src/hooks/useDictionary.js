import hskWords from '../data/hsk-words.json';
import hskChars from '../data/hsk-chars.json';

// Build once. Identical spellings and pronunciations can still be distinct entries.
const byId = new Map();
const idsByWord = new Map();
for (const entry of hskWords) {
  byId.set(entry.id, entry);
  if (!idsByWord.has(entry.word)) idsByWord.set(entry.word, []);
  idsByWord.get(entry.word).push(entry.id);
}
const charsMap = new Map(hskChars.map(c => [c.char, c]));

const dictionary = {
  words: hskWords,
  chars: hskChars,
  byId,
  idsByWord,
  loading: false,
  getWordById: id => byId.get(id) ?? null,
  getWordsByChar: char => charsMap.get(char)?.appearsIn ?? [],
  getCharDetails: char => charsMap.get(char) ?? null,
  totalWords: hskWords.length,
  totalChars: hskChars.length
};

export function useDictionary() {
  return dictionary;
}

export function prefetchDictionary() {
  // Synchronous static bundle - prefetch not needed
}

export default useDictionary;
