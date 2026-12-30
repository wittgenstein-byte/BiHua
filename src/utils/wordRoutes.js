export function wordPath(id, mode = 'animate') {
  return `/word/${encodeURIComponent(id)}${mode === 'practice' ? '?mode=practice' : ''}`;
}

// React Router already decodes path parameters. Only legacy routes accept spellings.
export function resolveWordRoute({ wordId, word, char }, { byId, idsByWord, getCharDetails }) {
  if (wordId !== undefined) {
    const entry = byId.get(wordId);
    return entry ? { kind: 'word', entry } : { kind: 'missing' };
  }

  const spelling = word ?? char;
  const ids = idsByWord.get(spelling) ?? [];
  if (ids.length === 1) return { kind: 'redirect', id: ids[0] };
  if (ids.length > 1) return { kind: 'choose', entries: ids.map(id => byId.get(id)) };
  if (getCharDetails(spelling)) {
    return { kind: 'character', entry: { word: spelling, chars: [spelling] } };
  }
  return { kind: 'missing' };
}
