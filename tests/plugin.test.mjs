import test from 'node:test';
import assert from 'node:assert/strict';
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Compile pure TS helper modules to ESM in a temp folder for direct unit testing
const outDir = path.resolve('tests/.built');
fs.mkdirSync(outDir, { recursive: true });
await esbuild.build({
  entryPoints: ['src/readestReader.ts', 'src/templateEngine.ts', 'src/types.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outdir: outDir,
  packages: 'external',
});

const reader = await import(pathToFileURL(path.join(outDir, 'readestReader.js')).href);
const engine = await import(pathToFileURL(path.join(outDir, 'templateEngine.js')).href);
const types = await import(pathToFileURL(path.join(outDir, 'types.js')).href);

test('normalizeTemplate removes accidental leading 4-space indentation even when --- is at col 0', () => {
  const indented = types.FALLBACK_DEFAULT_TEMPLATE.split('\n')
    .map((l) => (l && l !== '---' ? '    ' + l : l))
    .join('\n');
  const norm = engine.normalizeTemplate(indented);
  assert.ok(norm.startsWith('{%- set a ='), 'Leading indentation should be stripped');
  assert.ok(norm.includes('\nTitle: '), 'YAML keys should be dedented to column 0');
  assert.ok(norm.includes('\n  - literature/unfiled'), 'YAML list item keeps 2-space indent');
  assert.ok(norm.includes('\n> **Link:**'), 'Callout lines should start at column 0');
});

test('isExportableAnnotation filters ink, deleted, empty, and excluded colors', () => {
  assert.equal(reader.isExportableAnnotation({ id: '1', type: 'ink', text: 'x' }), false);
  assert.equal(reader.isExportableAnnotation({ id: '2', type: 'bookmark', text: 'x' }), false);
  assert.equal(reader.isExportableAnnotation({ id: '3', type: 'annotation', text: 'x', deletedAt: 123 }), false);
  assert.equal(reader.isExportableAnnotation({ id: '4', type: 'annotation', text: '   ', note: '' }), false);
  assert.equal(
    reader.isExportableAnnotation({ id: '5', type: 'annotation', text: 'ok', color: 'red' }, ['red'], []),
    false,
  );
  assert.equal(
    reader.isExportableAnnotation({ id: '6', type: 'annotation', text: 'Valid highlight', color: 'green' }),
    true,
  );
  assert.equal(
    reader.isExportableAnnotation({ id: '7', type: 'annotation', text: '', note: 'Standalone note' }),
    true,
  );
});

test('buildTemplateData groups by Page N numerically and builds official Readest deeplinks', () => {
  const book = {
    hash: 'cc09bfbf8dc6dfe6cc4dd67cfe37a4b8',
    title: 'Beyond "Bactericidal": Plasmid Curing',
    author: 'Jia Wang; X. Liang and J. Doe',
    format: 'PDF',
    coverDiskPath: null,
    updatedAt: 1796676849723,
    annotations: [
      { id: 'n10', type: 'annotation', page: 10, color: 'violet', text: 'Summary', cfi: 'epubcfi(/6/20)', createdAt: 200 },
      { id: 'n2', type: 'annotation', page: 2, color: 'green', text: 'Key point\nSecond line', note: 'My note\nLine 2', cfi: 'epubcfi(/6/4)', createdAt: 100 },
    ],
  };

  const data = reader.buildTemplateData(book, {
    linkType: 'app',
    groupBy: 'page',
    coverImageUrl: 'Attachments/ReadestCovers/cc09bfbf8dc6dfe6cc4dd67cfe37a4b8.png',
    exportDate: Date.UTC(2026, 11, 8, 12, 0, 0),
  });

  assert.equal(data.chapters.length, 2);
  assert.equal(data.chapters[0].title, 'Page 2');
  assert.equal(data.chapters[1].title, 'Page 10');
  assert.equal(
    data.chapters[0].annotations[0].link,
    'readest://book/cc09bfbf8dc6dfe6cc4dd67cfe37a4b8/annotation/n2?cfi=epubcfi(%2F6%2F4)',
  );
  assert.equal(
    data.chapters[0].annotations[0].webLink,
    'https://web.readest.com/o/book/cc09bfbf8dc6dfe6cc4dd67cfe37a4b8/annotation/n2?cfi=epubcfi(%2F6%2F4)',
  );

  const { fullWithMarkers, highlightsBlock } = engine.splitHeaderAndHighlights(
    types.FALLBACK_DEFAULT_TEMPLATE,
    data,
  );

  assert.ok(fullWithMarkers.startsWith('---\nTitle: "Beyond \'Bactericidal\': Plasmid Curing"'));
  assert.ok(fullWithMarkers.includes('author: "[[Jia Wang]]"'));
  assert.ok(fullWithMarkers.includes('cover: "[[Attachments/ReadestCovers/cc09bfbf8dc6dfe6cc4dd67cfe37a4b8.png]]"'));
  assert.ok(fullWithMarkers.includes('readest_book_id: cc09bfbf8dc6dfe6cc4dd67cfe37a4b8'));
  assert.ok(fullWithMarkers.includes('![book-cover](Attachments/ReadestCovers/cc09bfbf8dc6dfe6cc4dd67cfe37a4b8.png)'));
  assert.ok(fullWithMarkers.includes(engine.SYNC_START_MARKER));
  assert.ok(fullWithMarkers.includes(engine.SYNC_END_MARKER));
  assert.ok(highlightsBlock.includes('### Page 2'));
  assert.ok(highlightsBlock.includes('> [!tip]+ **important - highlight'));
  assert.ok(highlightsBlock.includes('> **Content:** Key point\n> Second line'));
  assert.ok(highlightsBlock.includes('> **Note:** My note\n> Line 2'));
  assert.ok(highlightsBlock.includes('> [!abstract]+ **tldr - highlight'));
});

test('mergeExistingNote preserves manual frontmatter edits and notes outside markers', () => {
  const existing = `---
Title: "My Book"
tags:
  - literature/fapesp
author: "[[Jia Wang]]"
Year: 2026
type: paper
date: 2026-12-08
summary: "Great review on plasmid curing"
keywords: COINs, T4SS
readest_book_id: abc123
---

My custom synthesis above the highlights.

<!-- readest-template-start -->
### Page 2

> [!note]+ **note - highlight**
> **Content:** Old highlight
<!-- readest-template-end -->

My custom reflections below the highlights.
`;

  const updatedHighlights = `### Page 2

> [!note]+ **note - highlight**
> **Content:** Old highlight

### Page 5

> [!question]+ **question - highlight**
> **Content:** Brand new highlight`;

  const merged = engine.mergeExistingNote(existing, updatedHighlights, 'IGNORED', true);
  assert.ok(merged.includes('Year: 2026'));
  assert.ok(merged.includes('type: paper'));
  assert.ok(merged.includes('summary: "Great review on plasmid curing"'));
  assert.ok(merged.includes('My custom synthesis above the highlights.'));
  assert.ok(merged.includes('My custom reflections below the highlights.'));
  assert.ok(merged.includes('Brand new highlight'));
});
