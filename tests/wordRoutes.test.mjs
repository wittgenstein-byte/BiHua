import { expect, it } from 'vitest';
import { useDictionary } from '../src/hooks/useDictionary.js';
import { resolveWordRoute, wordPath } from '../src/utils/wordRoutes.js';

const dictionary = useDictionary();
const resolve = params => resolveWordRoute(params, dictionary);

it('indexes every meaning exactly once and keeps the full entry available by ID', () => {
  const { words, byId, idsByWord, getWordById } = dictionary;
  expect(byId.size).toBe(words.length);
  const indexed = [...idsByWord].flatMap(([word, ids]) => ids.map(id => [word, id]));
  expect(indexed.sort()).toEqual(words.map(w => [w.word, w.id]).sort());
  expect(words.every(w => getWordById(w.id) === w)).toBe(true);
});

it.each([
  ['w_66', '地', 'de', 1, 'auxiliary word'],
  ['w_69', '地', 'dì', 1, 'ground'],
  ['w_6', '白', 'bái', 1, 'white'],
  ['w_1281', '白', 'bái', 3, 'without results']
])('opens the exact entry for %s and retains other meanings in related vocabulary', (wordId, word, pinyin, level, meaning) => {
  const { entry } = resolve({ wordId });
  expect(entry).toMatchObject({ id: wordId, word, pinyin, level });
  expect(entry.english).toContain(meaning);
  expect(wordPath(wordId)).toBe(`/word/${wordId}`);
  expect(wordPath(wordId, 'practice')).toBe(`/word/${wordId}?mode=practice`);
  const related = dictionary.getWordsByChar(word).filter(w => w.word === word && w.id !== wordId);
  expect(related.map(w => w.id)).toEqual(dictionary.idsByWord.get(word).filter(id => id !== wordId));
});

it.each(['word', 'char'])('resolves legacy :%s paths without guessing a meaning', param => {
  for (const [word, ids] of dictionary.idsByWord) {
    const route = resolve({ [param]: word });
    if (ids.length === 1) {
      expect(route).toEqual({ kind: 'redirect', id: ids[0] });
    } else {
      expect(route.kind).toBe('choose');
      expect(route.entries.map(w => w.id)).toEqual(ids);
    }
  }
  expect(resolve({ [param]: '爸' })).toEqual({
    kind: 'character', entry: { word: '爸', chars: ['爸'] }
  });
});

it('rejects unknown IDs and unsupported characters without inventing entries', () => {
  for (const params of [{ wordId: '地' }, { wordId: 'w_0' }, { wordId: '爸' }, { word: 'missing' }, { char: '%' }]) {
    expect(resolve(params)).toEqual({ kind: 'missing' });
  }
});
