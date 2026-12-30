import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Route, Routes, StaticRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CharacterDetailPage from '../src/pages/CharacterDetailPage';

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});
afterEach(() => vi.unstubAllGlobals());

function renderDetail(location) {
  return renderToStaticMarkup(
    <StaticRouter location={location}>
      <Routes>
        <Route path="/word/:wordId" element={<CharacterDetailPage />} />
        <Route path="/character/:word" element={<CharacterDetailPage />} />
        <Route path="/practice/:char" element={<CharacterDetailPage />} />
      </Routes>
    </StaticRouter>
  );
}

it('offers both readings of 地 instead of opening the first match', () => {
  const html = renderDetail('/character/%E5%9C%B0');
  expect(html).toContain('href="/word/w_66"');
  expect(html).toContain('href="/word/w_69"');
  expect(html).toContain('auxiliary word');
  expect(html).toContain('ground');
  expect(html).not.toContain('tianzige-grid');
});

it('distinguishes both 白 entries by meaning and HSK in legacy practice links', () => {
  const html = renderDetail('/practice/白');
  expect(html).toContain('href="/word/w_6?mode=practice"');
  expect(html).toContain('href="/word/w_1281?mode=practice"');
  for (const label of ['HSK 1', 'HSK 3', 'bái', '>white<', 'without results']) {
    expect(html).toContain(label);
  }
});

it('keeps the selected meaning and links to the other reading in the current mode', () => {
  const html = renderDetail('/word/w_69?mode=practice');
  const header = html.split('tianzige-grid')[0];
  expect(header).toContain('>dì<');
  expect(header).toContain('>ground<');
  expect(html).toContain('href="/word/w_66?mode=practice"');
  expect(html).not.toContain('href="/word/w_69');
  expect(html).toContain('Draw strokes');
});

it('allows standalone stroke practice without manufacturing a dictionary entry', () => {
  const html = renderDetail('/practice/爸');
  expect(html).toContain('Draw strokes');
  expect(html).toContain('href="/word/w_4?mode=practice"');
  expect(html).not.toContain('>Bookmark<');
});

it('sends unknown IDs back to search without starting a stroke session', () => {
  const html = renderDetail('/word/w_missing');
  expect(html).toContain('Word not found');
  expect(html).toContain('href="/dictionary"');
  expect(html).not.toContain('tianzige-grid');
});
