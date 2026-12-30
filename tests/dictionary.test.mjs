import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';

const project = fileURLToPath(new URL('../', import.meta.url));
const masterPath = 'public/data/hsk_master_dictionary.json';
const master = JSON.parse(fs.readFileSync(path.join(project, masterPath), 'utf8'));
const sampleIds = new Set(['w_66', 'w_69', 'w_6', 'w_1281', 'w_4']);
const sample = master.filter(w => sampleIds.has(w.id));
const retiredIds = Array.from({ length: 1281 }, (_, i) => 'w_' + (i + 1))
  .filter(id => !sampleIds.has(id));
let root;

// Exercise both CLIs against a temporary dictionary, never the working copy.
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'bihua-test-'));
  fs.cpSync(path.join(project, 'scripts'), path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public/data'), { recursive: true });
  fs.mkdirSync(path.join(root, 'public/stroke'));
  fs.mkdirSync(path.join(root, 'src/data'), { recursive: true });
});

afterEach(() => {
  if (root && path.dirname(root) === path.resolve(os.tmpdir()) && path.basename(root).startsWith('bihua-test-')) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function write(file, data) {
  fs.writeFileSync(path.join(root, file), JSON.stringify(data));
}

function read(file) {
  return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
}

function run(script) {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', script)], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

function build(entries, lastIssued = 1281, retired = retiredIds) {
  write('scripts/word-ids.json', { lastIssued, retiredIds: retired });
  write(masterPath, entries);
  return run('build-dictionary.mjs');
}

it('keeps each meaning attached to its ID after reordering and inserting a word', () => {
  const inserted = { id: 'w_1282', word: '爱' };
  const entries = [inserted, ...sample.slice().reverse()];
  const result = build(entries, 1282);
  expect(result.status, result.stderr).toBe(0);
  const byId = new Map(read('src/data/hsk-words.json').map(w => [w.id, w]));
  expect(byId.get('w_66')).toMatchObject({ word: '地', pinyin: 'de' });
  expect(byId.get('w_69')).toMatchObject({ word: '地', pinyin: 'dì' });
  expect(byId.get('w_6')).toMatchObject({ word: '白', pinyin: 'bái', level: 1 });
  expect(byId.get('w_1281')).toMatchObject({ word: '白', pinyin: 'bái', level: 3 });
  for (const entry of entries) expect(byId.get(entry.id)).toMatchObject(entry);
});

it('indexes all meanings once per character, including identical readings and repeated characters', () => {
  const result = build(sample);
  expect(result.status, result.stderr).toBe(0);
  const chars = read('src/data/hsk-chars.json');
  const ids = ch => chars.find(c => c.char === ch).appearsIn.map(w => w.id).sort();
  expect(ids('地')).toEqual(['w_66', 'w_69']);
  expect(ids('白')).toEqual(['w_1281', 'w_6']);
  expect(ids('爸')).toEqual(['w_4']);
});

it.each([
  ['missing', undefined, /Invalid or unissued/],
  ['malformed', 'w_00', /Invalid or unissued/],
  ['unissued', 'w_1282', /Invalid or unissued/],
  ['duplicate', 'w_66', /Duplicate or retired/],
  ['retired', 'w_1', /Duplicate or retired/]
])('rejects IDs that are %s before overwriting outputs', (_, id, reason) => {
  write('src/data/hsk-words.json', ['previous']);
  write('src/data/hsk-chars.json', ['previous']);
  const result = build([...sample, { id, word: '爱' }]);
  expect(result.status).toBe(1);
  expect(result.stderr).toMatch(reason);
  expect(read('src/data/hsk-words.json')).toEqual(['previous']);
  expect(read('src/data/hsk-chars.json')).toEqual(['previous']);
});

it('requires removed IDs to be recorded as retired', () => {
  const result = build(sample.filter(w => w.id !== 'w_69'));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Missing issued ID w_69');
});

it('removes a retired meaning from both indexes while keeping its homograph', () => {
  const result = build(sample.filter(w => w.id !== 'w_69'), 1281, [...retiredIds, 'w_69']);
  expect(result.status, result.stderr).toBe(0);
  const words = read('src/data/hsk-words.json').filter(w => w.word === '地');
  const links = read('src/data/hsk-chars.json').find(c => c.char === '地').appearsIn;
  expect(words.map(w => w.id)).toEqual(['w_66']);
  expect(links.map(w => w.id)).toEqual(['w_66']);
});

it('rebuilds both indexes deterministically with exactly the expected character-ID pairs', () => {
  write(masterPath, master);
  const first = run('build-dictionary.mjs');
  expect(first.status, first.stderr).toBe(0);
  const files = ['src/data/hsk-words.json', 'src/data/hsk-chars.json'];
  const outputs = () => files.map(file => fs.readFileSync(path.join(root, file), 'utf8'));
  const before = outputs();
  const pairs = JSON.parse(before[1]).flatMap(c => c.appearsIn.map(w => c.char + '/' + w.id));
  const expected = master.flatMap(w => [...new Set(w.chars ?? w.word)].map(ch => ch + '/' + w.id));
  expect(pairs.sort()).toEqual(expected.sort());
  for (const file of files) write(file, []);
  const second = run('build-dictionary.mjs');
  expect(second.status, second.stderr).toBe(0);
  expect(outputs()).toEqual(before);
});

it('reports missing and corrupt stroke files and exits nonzero until all are fixed', () => {
  const valid = { strokes: ['M0 0L1 1'], medians: [[[0, 0], [1, 1]]] };
  const chars = ['地', '白', '爸', '爱', '天', '大'];
  write('src/data/hsk-chars.json', chars.map(char => ({ char, appearsIn: [] })));
  // No file for 地.
  fs.writeFileSync(path.join(root, 'public/stroke/白.json'), '{');
  write('public/stroke/爸.json', { ...valid, medians: [] });
  write('public/stroke/爱.json', { ...valid, medians: [[[0, 0], [1, null]]] });
  write('public/stroke/天.json', { ...valid, strokes: [''] });
  write('public/stroke/大.json', valid);
  expect(run('check-stroke-coverage.mjs').status).toBe(1);
  const report = 'src/data/missing-chars.json';
  expect(read(report).map(f => f.char)).toEqual(chars.slice(0, -1));
  for (const ch of chars) write('public/stroke/' + ch + '.json', valid);
  expect(run('check-stroke-coverage.mjs').status).toBe(0);
  expect(read(report)).toEqual([]);
});
