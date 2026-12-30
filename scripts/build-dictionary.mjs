import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = path.dirname(fileURLToPath(import.meta.url));
const inputPath = path.resolve(scripts, '../public/data/hsk_master_dictionary.json');
const outputDir = path.resolve(scripts, '../src/data');
const wordsData = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const { lastIssued, retiredIds } = JSON.parse(
  fs.readFileSync(path.join(scripts, 'word-ids.json'), 'utf8')
);

// Every number up to lastIssued must belong to one active or retired entry.
if (!Number.isSafeInteger(lastIssued) || lastIssued < 1 || !Array.isArray(retiredIds)) {
  throw new Error('Invalid word ID registry in scripts/word-ids.json');
}
if (!Array.isArray(wordsData) || wordsData.length === 0) {
  throw new Error('Expected a non-empty master dictionary');
}

const issued = new Set();
function claimId(id, source) {
  if (typeof id !== 'string' || !/^w_[1-9]\d*$/.test(id) || Number(id.slice(2)) > lastIssued) {
    throw new Error(`Invalid or unissued word ID "${id}" in ${source}`);
  }
  if (issued.has(id)) {
    throw new Error(`Duplicate or retired word ID "${id}" in ${source}`);
  }
  issued.add(id);
}
for (const id of retiredIds) claimId(id, 'retiredIds');

const charMap = new Map();
const wordsList = wordsData.map((entry, index) => {
  claimId(entry.id, `row ${index + 1} (${entry.word})`);
  const chars = entry.chars ?? Array.from(entry.word);
  if (!Array.isArray(chars) || !chars.length ||
      chars.some(ch => typeof ch !== 'string' || Array.from(ch).length !== 1)) {
    throw new Error(`Invalid characters for ${entry.id}`);
  }
  const wordObj = {
    id: entry.id,
    word: entry.word,
    variants: entry.variants || [],
    pinyin: entry.pinyin || '',
    pinyin_search: entry.pinyin_search || '',
    english: entry.english || '',
    level: entry.level || 1,
    chars,
    stroke_files: entry.stroke_files || chars.map(c => `${c}.json`),
    is_ready: entry.is_ready !== false
  };

  // Repeated characters share one link per ID. Homographs keep all their IDs.
  const { id, word, pinyin, english, level } = wordObj;
  for (const ch of new Set(chars)) {
    if (!charMap.has(ch)) {
      charMap.set(ch, { char: ch, strokeFile: `${ch}.json`, appearsIn: [] });
    }
    charMap.get(ch).appearsIn.push({ id, word, pinyin, english, level });
  }
  return wordObj;
});

if (issued.size !== lastIssued) {
  let n = 1;
  while (issued.has(`w_${n}`)) n++;
  throw new Error(`Missing issued ID w_${n}. Restore the entry or add its ID to retiredIds.`);
}

// Always regenerate both files. Timestamps cannot detect changes to the index schema.
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, 'hsk-words.json'), JSON.stringify(wordsList, null, 2));
fs.writeFileSync(path.join(outputDir, 'hsk-chars.json'), JSON.stringify([...charMap.values()], null, 2));
console.log(`Generated ${wordsList.length} words and ${charMap.size} unique characters.`);
