import { getNodeProcess, nodeFs, nodeOs, nodePath } from './nodeCompat';
import {
  AnnotationLinkType,
  GroupByMode,
  LoadedReadestBook,
  NoteTemplateData,
  ReadestBookConfig,
  ReadestBookNote,
  ReadestLibraryEntry,
  ReadestNoteExportConfig,
  ReadestSettingsFile,
  TemplateAnnotation,
  TemplateChapter,
} from './types';

const READEST_WEB_BASE_URL = 'https://web.readest.com';

export function getDefaultReadestDataDir(): string {
  const proc = getNodeProcess();
  const platform = proc.platform;
  if (platform === 'win32') {
    const appData = proc.env?.APPDATA || nodePath.join(nodeOs.homedir(), 'AppData', 'Roaming');
    return nodePath.join(appData, 'com.bilingify.readest');
  }
  if (platform === 'darwin') {
    return nodePath.join(nodeOs.homedir(), 'Library', 'Application Support', 'com.bilingify.readest');
  }
  const xdg = proc.env?.XDG_DATA_HOME || nodePath.join(nodeOs.homedir(), '.local', 'share');
  return nodePath.join(xdg, 'com.bilingify.readest');
}

export function resolveReadestPaths(configuredDir: string): {
  dataDir: string;
  settingsPath: string;
  booksDir: string;
} {
  const dataDir = configuredDir?.trim() ? configuredDir.trim() : getDefaultReadestDataDir();
  const settingsPath = nodePath.join(dataDir, 'settings.json');

  let booksDir = nodePath.join(dataDir, 'Readest', 'Books');
  if (nodeFs.existsSync(nodePath.join(dataDir, 'library.json'))) {
    booksDir = dataDir;
  } else if (nodeFs.existsSync(nodePath.join(dataDir, 'Books', 'library.json'))) {
    booksDir = nodePath.join(dataDir, 'Books');
  } else if (nodeFs.existsSync(settingsPath)) {
    try {
      const settings = JSON.parse(nodeFs.readFileSync(settingsPath, 'utf-8')) as ReadestSettingsFile;
      if (settings.localBooksDir && nodeFs.existsSync(nodePath.join(settings.localBooksDir, 'library.json'))) {
        booksDir = settings.localBooksDir;
      }
    } catch {
      // Fall back to default booksDir
    }
  }

  return { dataDir, settingsPath, booksDir };
}

export function readReadestExportConfig(settingsPath: string): ReadestNoteExportConfig | null {
  if (!nodeFs.existsSync(settingsPath)) return null;
  try {
    const raw = nodeFs.readFileSync(settingsPath, 'utf-8');
    const parsed = JSON.parse(raw) as ReadestSettingsFile;
    return parsed.globalViewSettings?.noteExportConfig ?? null;
  } catch {
    return null;
  }
}

export function buildAnnotationAppUrl(bookHash: string, noteId: string, cfi?: string): string {
  const base = `readest://book/${bookHash}/annotation/${noteId}`;
  return cfi ? `${base}?cfi=${encodeURIComponent(cfi)}` : base;
}

export function buildAnnotationWebUrl(bookHash: string, noteId: string, cfi?: string): string {
  const base = `${READEST_WEB_BASE_URL}/o/book/${bookHash}/annotation/${noteId}`;
  return cfi ? `${base}?cfi=${encodeURIComponent(cfi)}` : base;
}

export function isExportableAnnotation(
  note: ReadestBookNote,
  excludedColors: string[] = [],
  excludedStyles: string[] = [],
): boolean {
  if (!note || note.deletedAt) return false;
  // Skip freehand ink drawings and pure bookmarks without text/note
  if (note.type === 'ink' || note.type === 'bookmark') return false;
  const hasText = Boolean(note.text && note.text.trim().length > 0);
  const hasNote = Boolean(note.note && note.note.trim().length > 0);
  if (!hasText && !hasNote) return false;

  if (note.color && excludedColors.includes(note.color)) return false;
  if (note.style && excludedStyles.includes(note.style)) return false;
  return true;
}

function cleanInvisibleChars(value: string): string {
  return value.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
}

export function loadReadestLibraryBooks(
  booksDir: string,
  exportConfig: ReadestNoteExportConfig | null,
  skipEmptyBooks: boolean,
): LoadedReadestBook[] {
  const libraryPath = nodePath.join(booksDir, 'library.json');
  if (!nodeFs.existsSync(libraryPath)) {
    throw new Error(`Readest library.json not found at: ${libraryPath}`);
  }

  const library = JSON.parse(nodeFs.readFileSync(libraryPath, 'utf-8')) as ReadestLibraryEntry[];
  const excludedColors = exportConfig?.excludedColors ?? [];
  const excludedStyles = exportConfig?.excludedStyles ?? [];
  const books: LoadedReadestBook[] = [];

  for (const entry of library) {
    if (!entry || !entry.hash || entry.deletedAt) continue;

    const bookFolder = nodePath.join(booksDir, entry.hash);
    const configPath = nodePath.join(bookFolder, 'config.json');
    if (!nodeFs.existsSync(configPath)) continue;

    let bookConfig: ReadestBookConfig;
    try {
      bookConfig = JSON.parse(nodeFs.readFileSync(configPath, 'utf-8')) as ReadestBookConfig;
    } catch {
      continue;
    }

    const rawNotes = Array.isArray(bookConfig.booknotes) ? bookConfig.booknotes : [];
    const annotations = rawNotes.filter((n) =>
      isExportableAnnotation(n, excludedColors, excludedStyles),
    );

    if (skipEmptyBooks && annotations.length === 0) continue;

    const coverCandidate = nodePath.join(bookFolder, 'cover.png');
    const title = cleanInvisibleChars(entry.title || entry.metadata?.title || entry.sourceTitle || entry.hash);
    const author = cleanInvisibleChars(entry.author || entry.metadata?.author || '');

    books.push({
      hash: entry.hash,
      title,
      author,
      format: entry.format || 'PDF',
      coverDiskPath: nodeFs.existsSync(coverCandidate) ? coverCandidate : null,
      annotations,
      updatedAt: bookConfig.updatedAt || entry.updatedAt || Date.now(),
    });
  }

  return books;
}

export function buildTemplateData(
  book: LoadedReadestBook,
  options: {
    linkType: AnnotationLinkType;
    groupBy: GroupByMode;
    coverImageUrl: string;
    exportDate?: number;
  },
): NoteTemplateData {
  // Sort annotations by page ascending, then by createdAt ascending
  const sorted = [...book.annotations].sort((a, b) => {
    const pa = typeof a.page === 'number' ? a.page : Number.MAX_SAFE_INTEGER;
    const pb = typeof b.page === 'number' ? b.page : Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    return (a.createdAt || a.updatedAt || 0) - (b.createdAt || b.updatedAt || 0);
  });

  const toTemplateAnnotation = (n: ReadestBookNote): TemplateAnnotation => {
    const appLink = buildAnnotationAppUrl(book.hash, n.id, n.cfi);
    const webLink = buildAnnotationWebUrl(book.hash, n.id, n.cfi);
    return {
      id: n.id,
      cfi: n.cfi || '',
      bookHash: book.hash,
      link: options.linkType === 'app' ? appLink : webLink,
      webLink,
      appLink,
      text: (n.text || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim(),
      context: '',
      note: (n.note || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim(),
      style: n.style || 'highlight',
      color: n.color || 'yellow',
      page: typeof n.page === 'number' ? n.page : '',
      timestamp: n.updatedAt || n.createdAt || Date.now(),
    };
  };

  let chapters: TemplateChapter[];
  if (options.groupBy === 'page') {
    const groupMap = new Map<string, TemplateAnnotation[]>();
    for (const ann of sorted) {
      const label = typeof ann.page === 'number' && ann.page > 0 ? `Page ${ann.page}` : 'Highlights';
      const list = groupMap.get(label) || [];
      list.push(toTemplateAnnotation(ann));
      groupMap.set(label, list);
    }
    chapters = Array.from(groupMap.entries()).map(([title, annotations]) => ({
      title,
      annotations,
    }));
  } else {
    chapters = [
      {
        title: 'Highlights',
        annotations: sorted.map(toTemplateAnnotation),
      },
    ];
  }

  return {
    title: book.title,
    author: book.author,
    exportDate: options.exportDate ?? Date.now(),
    coverImageUrl: options.coverImageUrl,
    bookHash: book.hash,
    chapters,
  };
}
