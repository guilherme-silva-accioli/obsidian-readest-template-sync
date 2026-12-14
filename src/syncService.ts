import { App, normalizePath, TFile } from 'obsidian';
import { nodeFs } from './nodeCompat';
import {
  buildTemplateData,
  loadReadestLibraryBooks,
  readReadestExportConfig,
  resolveReadestPaths,
} from './readestReader';
import { mergeExistingNote, splitHeaderAndHighlights } from './templateEngine';
import {
  AnnotationLinkType,
  FALLBACK_DEFAULT_TEMPLATE,
  LoadedReadestBook,
  ReadestNoteExportConfig,
  ReadestTemplateSyncSettings,
} from './types';

export interface SyncSummary {
  totalBooks: number;
  created: number;
  updated: number;
  unchanged: number;
  errors: string[];
}

export function sanitizeFilename(name: string): string {
  const withoutControl = Array.from(name, (ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch)).join('');
  const cleaned = withoutControl
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/, '')
    .trim();
  if (!cleaned) return 'Untitled';
  return cleaned.length > 180 ? cleaned.slice(0, 180).trim() : cleaned;
}

export function resolveActiveTemplate(
  settings: ReadestTemplateSyncSettings,
  exportConfig: ReadestNoteExportConfig | null,
): string {
  if (settings.useReadestTemplate && exportConfig?.customTemplate?.trim()) {
    return exportConfig.customTemplate;
  }
  if (settings.overrideTemplate?.trim()) {
    return settings.overrideTemplate;
  }
  return FALLBACK_DEFAULT_TEMPLATE;
}

export function resolveLinkType(
  settings: ReadestTemplateSyncSettings,
  exportConfig: ReadestNoteExportConfig | null,
): AnnotationLinkType {
  if (settings.linkMode === 'app' || settings.linkMode === 'web') {
    return settings.linkMode;
  }
  return exportConfig?.linkType === 'web' ? 'web' : 'app';
}

export class ReadestSyncService {
  constructor(private app: App) {}

  private async ensureFolderExists(folderPath: string): Promise<void> {
    const clean = normalizePath(folderPath);
    if (!clean || clean === '.') return;
    const parts = clean.split('/');
    let current = '';
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  private async syncBookCover(
    book: LoadedReadestBook,
    settings: ReadestTemplateSyncSettings,
  ): Promise<string> {
    if (!settings.copyCovers || !book.coverDiskPath) return '';
    if (!nodeFs.existsSync(book.coverDiskPath)) return '';

    const coverFolder = normalizePath(settings.coverFolder || 'Attachments/ReadestCovers');
    await this.ensureFolderExists(coverFolder);
    const targetPath = normalizePath(`${coverFolder}/${book.hash}.png`);

    const sourceBytes = nodeFs.readFileSync(book.coverDiskPath);
    const copy = new Uint8Array(sourceBytes.byteLength);
    copy.set(sourceBytes);
    const arrayBuf: ArrayBuffer = copy.buffer;

    const existing = this.app.vault.getAbstractFileByPath(targetPath);
    if (existing instanceof TFile) {
      const currentBytes = await this.app.vault.readBinary(existing);
      if (currentBytes.byteLength !== sourceBytes.byteLength) {
        await this.app.vault.modifyBinary(existing, arrayBuf);
      }
    } else if (!existing) {
      await this.app.vault.createBinary(targetPath, arrayBuf);
    }

    return targetPath;
  }

  private findExistingNoteByBookId(bookHash: string): TFile | null {
    const files = this.app.vault.getMarkdownFiles();
    for (const file of files) {
      const cache = this.app.metadataCache.getFileCache(file);
      const fm = cache?.frontmatter;
      if (!fm) continue;
      if (fm['readest_book_id'] === bookHash || fm['readest-hash'] === bookHash) {
        return file;
      }
    }
    return null;
  }

  public loadBooks(settings: ReadestTemplateSyncSettings): {
    books: LoadedReadestBook[];
    exportConfig: ReadestNoteExportConfig | null;
    settingsPath: string;
    booksDir: string;
  } {
    const { settingsPath, booksDir } = resolveReadestPaths(settings.readestDataDir);
    const exportConfig = readReadestExportConfig(settingsPath);
    const books = loadReadestLibraryBooks(booksDir, exportConfig, settings.skipEmptyBooks);
    return { books, exportConfig, settingsPath, booksDir };
  }

  public async syncSingleBook(
    book: LoadedReadestBook,
    settings: ReadestTemplateSyncSettings,
    exportConfig: ReadestNoteExportConfig | null,
  ): Promise<'created' | 'updated' | 'unchanged'> {
    const template = resolveActiveTemplate(settings, exportConfig);
    const linkType = resolveLinkType(settings, exportConfig);
    const coverImageUrl = await this.syncBookCover(book, settings);

    const templateData = buildTemplateData(book, {
      linkType,
      groupBy: settings.groupBy,
      coverImageUrl,
    });

    const { fullWithMarkers, highlightsBlock } = splitHeaderAndHighlights(template, templateData);

    const existing = this.findExistingNoteByBookId(book.hash);
    if (existing) {
      const currentContent = await this.app.vault.read(existing);
      const merged = mergeExistingNote(
        currentContent,
        highlightsBlock,
        fullWithMarkers,
        settings.preserveManualEdits,
      );
      if (merged === currentContent.replace(/\r\n/g, '\n')) {
        return 'unchanged';
      }
      await this.app.vault.modify(existing, merged);
      return 'updated';
    }

    const outFolder = normalizePath(settings.outputFolder || 'Readest');
    await this.ensureFolderExists(outFolder);

    const baseName = sanitizeFilename(book.title);
    let targetPath = normalizePath(
      outFolder && outFolder !== '.' ? `${outFolder}/${baseName}.md` : `${baseName}.md`,
    );

    if (this.app.vault.getAbstractFileByPath(targetPath)) {
      const shortHash = book.hash.slice(0, 8);
      targetPath = normalizePath(
        outFolder && outFolder !== '.'
          ? `${outFolder}/${baseName} (${shortHash}).md`
          : `${baseName} (${shortHash}).md`,
      );
    }

    await this.app.vault.create(targetPath, fullWithMarkers);
    return 'created';
  }

  public async syncAllBooks(settings: ReadestTemplateSyncSettings): Promise<SyncSummary> {
    const { books, exportConfig } = this.loadBooks(settings);
    const summary: SyncSummary = {
      totalBooks: books.length,
      created: 0,
      updated: 0,
      unchanged: 0,
      errors: [],
    };

    for (const book of books) {
      try {
        const result = await this.syncSingleBook(book, settings, exportConfig);
        summary[result] += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        summary.errors.push(`${book.title}: ${msg}`);
      }
    }

    return summary;
  }
}
