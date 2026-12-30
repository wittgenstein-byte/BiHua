import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dataDir = path.join(root, 'src/data');
const chars = JSON.parse(fs.readFileSync(path.join(dataDir, 'hsk-chars.json'), 'utf8'));
if (!Array.isArray(chars) || chars.length === 0) {
  throw new Error('Expected a non-empty character index');
}

function checkStrokeFile(char) {
  try {
    const file = path.join(root, 'public/stroke', `${char}.json`);
    const { strokes, medians } = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(strokes) || !strokes.length ||
        strokes.some(s => typeof s !== 'string' || !s.trim())) {
      return 'Expected non-empty stroke paths';
    }
    if (!Array.isArray(medians) || medians.length !== strokes.length) {
      return 'Expected one median per stroke';
    }
    for (const line of medians) {
      if (!Array.isArray(line) || line.length < 2 ||
          line.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))) {
        return 'Invalid median coordinates';
      }
    }
  } catch (error) {
    if (error.code === 'ENOENT') return 'Missing stroke file';
    if (error instanceof SyntaxError) return 'Invalid JSON';
    return error.message;
  }
}

const failures = [];
for (const { char, appearsIn } of chars) {
  const reason = checkStrokeFile(char);
  if (reason) failures.push({ char, appearsIn, reason });
}

fs.writeFileSync(path.join(dataDir, 'missing-chars.json'), JSON.stringify(failures, null, 2));
const covered = chars.length - failures.length;
console.log(`Covered Characters: ${covered} / ${chars.length} (${(100 * covered / chars.length).toFixed(2)}%)`);
if (failures.length) {
  for (const { char, reason } of failures.slice(0, 10)) console.error(`${char}: ${reason}`);
  console.error(`See src/data/missing-chars.json for all ${failures.length} failures.`);
  process.exitCode = 1;
}
