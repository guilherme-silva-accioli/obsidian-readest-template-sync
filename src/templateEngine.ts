import nunjucks from 'nunjucks';
import { NoteTemplateData } from './types';

export const SYNC_START_MARKER = '<!-- readest-template-start -->';
export const SYNC_END_MARKER = '<!-- readest-template-end -->';

function getDayOfYear(date: Date, useUTC = false): number {
  const year = useUTC ? date.getUTCFullYear() : date.getFullYear();
  const start = useUTC ? new Date(Date.UTC(year, 0, 0)) : new Date(year, 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

function getWeekNumber(date: Date, mondayFirst = false, useUTC = false): number {
  const year = useUTC ? date.getUTCFullYear() : date.getFullYear();
  const month = useUTC ? date.getUTCMonth() : date.getMonth();
  const day = useUTC ? date.getUTCDate() : date.getDate();
  const d = new Date(Date.UTC(year, month, day));
  const dayNum = mondayFirst ? d.getUTCDay() || 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function createReadestNunjucksEnv(): nunjucks.Environment {
  const env = new nunjucks.Environment(null, {
    autoescape: false,
    throwOnUndefined: false,
    trimBlocks: false,
    lstripBlocks: true,
  });

  env.addFilter('date', (value: number | string | undefined, format?: string) => {
    if (value === undefined || value === null || value === '') return '';
    const isDateOnlyString = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    const date = new Date(value);
    if (isNaN(date.getTime())) return '';
    if (!format) return date.toLocaleString();

    const getYear = () => (isDateOnlyString ? date.getUTCFullYear() : date.getFullYear());
    const getMonth = () => (isDateOnlyString ? date.getUTCMonth() : date.getMonth());
    const getDate = () => (isDateOnlyString ? date.getUTCDate() : date.getDate());
    const getHours = () => (isDateOnlyString ? date.getUTCHours() : date.getHours());
    const getMinutes = () => (isDateOnlyString ? date.getUTCMinutes() : date.getMinutes());
    const getSeconds = () => (isDateOnlyString ? date.getUTCSeconds() : date.getSeconds());
    const getDay = () => (isDateOnlyString ? date.getUTCDay() : date.getDay());

    return format
      .replace(/%Y/g, getYear().toString())
      .replace(/%m/g, String(getMonth() + 1).padStart(2, '0'))
      .replace(/%d/g, String(getDate()).padStart(2, '0'))
      .replace(/%H/g, String(getHours()).padStart(2, '0'))
      .replace(/%M/g, String(getMinutes()).padStart(2, '0'))
      .replace(/%S/g, String(getSeconds()).padStart(2, '0'))
      .replace(/%I/g, String(getHours() % 12 || 12).padStart(2, '0'))
      .replace(/%p/g, getHours() >= 12 ? 'PM' : 'AM')
      .replace(/%w/g, String(getDay()))
      .replace(/%j/g, getDayOfYear(date, isDateOnlyString).toString().padStart(3, '0'))
      .replace(/%U/g, getWeekNumber(date, false, isDateOnlyString).toString().padStart(2, '0'))
      .replace(/%W/g, getWeekNumber(date, true, isDateOnlyString).toString().padStart(2, '0'))
      .replace(
        /%a/g,
        date.toLocaleDateString('en-US', {
          weekday: 'short',
          timeZone: isDateOnlyString ? 'UTC' : undefined,
        }),
      )
      .replace(
        /%A/g,
        date.toLocaleDateString('en-US', {
          weekday: 'long',
          timeZone: isDateOnlyString ? 'UTC' : undefined,
        }),
      )
      .replace(
        /%b/g,
        date.toLocaleDateString('en-US', {
          month: 'short',
          timeZone: isDateOnlyString ? 'UTC' : undefined,
        }),
      )
      .replace(
        /%B/g,
        date.toLocaleDateString('en-US', {
          month: 'long',
          timeZone: isDateOnlyString ? 'UTC' : undefined,
        }),
      )
      .replace(/%%/g, '%');
  });

  env.addFilter('default', (value: unknown, defaultValue: unknown = '') =>
    value === undefined || value === null || value === '' ? defaultValue : value,
  );
  env.addFilter('truncate', (value: string, length: number = 255, killwords: boolean = false, end: string = '...') => {
    if (!value || typeof value !== 'string') return '';
    const maxLen = typeof length === 'number' ? length : 255;
    if (value.length <= maxLen) return value;
    if (killwords) return value.slice(0, maxLen) + end;
    const truncated = value.slice(0, maxLen);
    const lastSpace = truncated.lastIndexOf(' ');
    return (lastSpace > 0 ? truncated.slice(0, lastSpace) : truncated) + end;
  });
  env.addFilter('trim', (value: string) => (typeof value === 'string' ? value.trim() : ''));
  env.addFilter('replace', (value: string, search: string, replacement: string) =>
    typeof value === 'string' ? value.split(search).join(replacement) : '',
  );
  env.addFilter('upper', (value: string) => (typeof value === 'string' ? value.toUpperCase() : ''));
  env.addFilter('lower', (value: string) => (typeof value === 'string' ? value.toLowerCase() : ''));
  env.addFilter('capitalize', (value: string) =>
    typeof value === 'string' && value.length > 0
      ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()
      : '',
  );
  env.addFilter('title', (value: string) =>
    typeof value === 'string'
      ? value.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase())
      : '',
  );
  env.addFilter('length', (value: string | unknown[]) => (value ? value.length : 0));
  env.addFilter('first', (value: unknown[]) =>
    Array.isArray(value) && value.length > 0 ? value[0] : undefined,
  );
  env.addFilter('last', (value: unknown[]) =>
    Array.isArray(value) && value.length > 0 ? value[value.length - 1] : undefined,
  );
  env.addFilter('join', (value: unknown[], separator: string = '') => {
    if (!Array.isArray(value)) return '';
    return value.join(typeof separator === 'string' ? separator : '');
  });
  env.addFilter('nl2br', (value: string) =>
    typeof value === 'string' ? value.replace(/\n/g, '<br>\n') : '',
  );
  env.addFilter('blockquote', (value: string) =>
    typeof value === 'string'
      ? value
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n')
      : '',
  );
  env.addFilter('quoteRest', (value: unknown, prefix: string) => {
    if (typeof value === 'string') return value.replace(/\n/g, `\n${prefix}`);
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return '';
  });

  return env;
}

const nunjucksEnv = createReadestNunjucksEnv();

const STRING = String.raw`"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'`;
const TAG = String.raw`\{%(?:${STRING}|[^"'%]|%(?!\}))*%\}`;
const TEMPLATE_TOKEN = new RegExp(
  [
    String.raw`\{%-?\s*(raw|verbatim)\s*-?%\}[\s\S]*?\{%-?\s*end\1\s*-?%\}`,
    String.raw`\{#[\s\S]*?#\}`,
    TAG,
    String.raw`\{\{(-?)((?:${STRING}|[^"'}]|\}(?!\}))*?)(-?)\}\}`,
  ].join('|'),
  'g',
);
const QUOTE_LINE_HEAD = new RegExp(String.raw`^(?:[ \t]*${TAG})*([ \t]*(?:>[ \t]*)+)`);

function quoteTemplateLines(template: string): string {
  return template.replace(
    TEMPLATE_TOKEN,
    (token, _raw, open: string, expr: string | undefined, close: string, offset: number) => {
      if (expr === undefined) return token;
      const head = template.slice(template.lastIndexOf('\n', offset - 1) + 1, offset);
      const markers = QUOTE_LINE_HEAD.exec(head)?.[1];
      if (!markers) return token;
      const prefix = JSON.stringify(markers.replace(/>[ \t]*/g, '> '));
      return `{{${open} (${expr}) | quoteRest(${prefix}) ${close}}}`;
    },
  );
}

/**
 * Strips common accidental leading indentation (e.g., 4 spaces pasted into Readest settings)
 * and normalizes CRLF line endings so YAML frontmatter always begins on line 1.
 */
export function normalizeTemplate(template: string): string {
  const normalized = template.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  // Ignore empty lines and bare YAML fences (`---`) when computing common indentation,
  // since pasted templates often keep 4 spaces on content lines while `---` (or line 1) sits at col 0.
  const measurable = lines.filter((l) => l.trim().length > 0 && l.trim() !== '---');
  if (measurable.length === 0) return normalized;
  const indents = measurable.map((l) => {
    const m = /^[ \t]*/.exec(l);
    return m ? m[0].length : 0;
  });
  let minIndent = Math.min(...indents);
  // Handle copy-paste where only the first line was trimmed to col 0 while all subsequent lines are indented
  if (minIndent === 0 && indents.length > 1 && indents[0] === 0) {
    const restMin = Math.min(...indents.slice(1));
    if (restMin >= 2) {
      minIndent = restMin;
    }
  }
  if (minIndent > 0) {
    return lines
      .map((l) => {
        if (l.trim() === '---') return '---';
        const m = /^[ \t]*/.exec(l);
        const lead = m ? m[0].length : 0;
        return l.slice(Math.min(lead, minIndent));
      })
      .join('\n');
  }
  return normalized;
}

export function renderReadestTemplate(template: string, data: NoteTemplateData): string {
  const cleanTemplate = normalizeTemplate(template);
  const rendered = nunjucksEnv.renderString(quoteTemplateLines(cleanTemplate), data);
  return rendered.replace(/^\s*(?=---\n)/, '').trimEnd() + '\n';
}

/**
 * Ensures `readest_book_id: <bookHash>` exists in YAML frontmatter so notes
 * can be safely renamed or moved in Obsidian without creating duplicates on re-sync.
 */
export function ensureBookIdInFrontmatter(markdown: string, bookHash: string): string {
  const fmMatch = /^---\n([\s\S]*?)\n---(\n|$)/.exec(markdown);
  if (fmMatch) {
    const fmBody = fmMatch[1];
    if (/^\s*readest_book_id\s*:/m.test(fmBody)) {
      return markdown;
    }
    const updatedFm = `---\n${fmBody}\nreadest_book_id: ${bookHash}\n---${fmMatch[2]}`;
    return updatedFm + markdown.slice(fmMatch[0].length);
  }
  return `---\nreadest_book_id: ${bookHash}\n---\n\n${markdown}`;
}

/**
 * Splits a rendered Readest template output into:
 * - `header`: YAML frontmatter + cover + metadata callout
 * - `highlights`: the synced annotations section (chapter headings + callouts)
 *
 * Uses the template itself by rendering with `chapters: []` vs. actual `chapters`,
 * which works cleanly for ANY custom Nunjucks template!
 */
export function splitHeaderAndHighlights(
  template: string,
  data: NoteTemplateData,
): { fullWithMarkers: string; highlightsBlock: string } {
  const fullRendered = ensureBookIdInFrontmatter(renderReadestTemplate(template, data), data.bookHash);

  // If the user already placed explicit sync markers inside their template, honor them directly.
  const startIdx = fullRendered.indexOf(SYNC_START_MARKER);
  const endIdx = fullRendered.indexOf(SYNC_END_MARKER);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const highlightsBlock = fullRendered
      .slice(startIdx + SYNC_START_MARKER.length, endIdx)
      .trim();
    return { fullWithMarkers: fullRendered, highlightsBlock };
  }

  // Render header-only version with empty chapters array to find exact boundary
  const headerOnly = ensureBookIdInFrontmatter(
    renderReadestTemplate(template, { ...data, chapters: [] }),
    data.bookHash,
  ).trimEnd();

  if (fullRendered.startsWith(headerOnly)) {
    const highlightsBody = fullRendered.slice(headerOnly.length).trim();
    const wrapped = `${headerOnly}\n\n${SYNC_START_MARKER}\n${highlightsBody}\n${SYNC_END_MARKER}\n`;
    return { fullWithMarkers: wrapped, highlightsBlock: highlightsBody };
  }

  // Fallback: wrap everything after frontmatter
  const fmMatch = /^---\n[\s\S]*?\n---\n*/.exec(fullRendered);
  const prefix = fmMatch ? fmMatch[0].trimEnd() : '';
  const body = (fmMatch ? fullRendered.slice(fmMatch[0].length) : fullRendered).trim();
  const wrapped = prefix
    ? `${prefix}\n\n${SYNC_START_MARKER}\n${body}\n${SYNC_END_MARKER}\n`
    : `${SYNC_START_MARKER}\n${body}\n${SYNC_END_MARKER}\n`;
  return { fullWithMarkers: wrapped, highlightsBlock: body };
}

/**
 * Non-destructively merges a newly rendered highlights block into an existing vault note.
 * Preserves all YAML frontmatter edits and any manual notes written outside the markers.
 */
export function mergeExistingNote(
  existingContent: string,
  newHighlightsBlock: string,
  fullWithMarkers: string,
  preserveManualEdits: boolean,
): string {
  if (!preserveManualEdits) {
    return fullWithMarkers;
  }

  const normalized = existingContent.replace(/\r\n/g, '\n');
  const startIdx = normalized.indexOf(SYNC_START_MARKER);
  const endIdx = normalized.indexOf(SYNC_END_MARKER);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = normalized.slice(0, startIdx + SYNC_START_MARKER.length);
    const after = normalized.slice(endIdx);
    return `${before}\n${newHighlightsBlock}\n${after}`;
  }

  // Existing note has no markers yet (e.g. previously created manually): append safely without deleting anything
  const trimmed = normalized.trimEnd();
  return `${trimmed}\n\n${SYNC_START_MARKER}\n${newHighlightsBlock}\n${SYNC_END_MARKER}\n`;
}
