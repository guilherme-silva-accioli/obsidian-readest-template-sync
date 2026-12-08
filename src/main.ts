import { App, FuzzySuggestModal, Notice, Plugin } from 'obsidian';
import { ReadestTemplateSyncSettingTab } from './settingsTab';
import { ReadestSyncService } from './syncService';
import { DEFAULT_SETTINGS, LoadedReadestBook, ReadestTemplateSyncSettings } from './types';

class ReadestBookPickerModal extends FuzzySuggestModal<LoadedReadestBook> {
  private books: LoadedReadestBook[];
  private onChoose: (book: LoadedReadestBook) => void;

  constructor(app: App, books: LoadedReadestBook[], onChoose: (book: LoadedReadestBook) => void) {
    super(app);
    this.books = books;
    this.onChoose = onChoose;
    this.setPlaceholder('Pick a Readest book or PDF to sync...');
  }

  getItems(): LoadedReadestBook[] {
    return this.books;
  }

  getItemText(book: LoadedReadestBook): string {
    const authorPart = book.author ? ` — ${book.author}` : '';
    return `${book.title}${authorPart} (${book.annotations.length})`;
  }

  onChooseItem(book: LoadedReadestBook): void {
    this.onChoose(book);
  }
}

export default class ReadestTemplateSyncPlugin extends Plugin {
  settings: ReadestTemplateSyncSettings = DEFAULT_SETTINGS;
  private syncService!: ReadestSyncService;
  private autoSyncTimerId: number | null = null;
  private isSyncing = false;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.syncService = new ReadestSyncService(this.app);

    this.addRibbonIcon('book-open', 'Sync Readest highlights (template)', async () => {
      await this.runSyncAll(false);
    });

    this.addCommand({
      id: 'sync-all-readest-books',
      name: 'Sync all Readest books',
      callback: async () => {
        await this.runSyncAll(false);
      },
    });

    this.addCommand({
      id: 'sync-single-readest-book',
      name: 'Sync single Readest book...',
      callback: () => {
        this.openSingleBookSyncPicker();
      },
    });

    this.addSettingTab(new ReadestTemplateSyncSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      if (this.settings.syncOnStartup) {
        void this.runSyncAll(true);
      }
      this.refreshAutoSyncTimer();
    });
  }

  onunload(): void {
    this.clearAutoSyncTimer();
  }

  async loadSettings(): Promise<void> {
    const saved = (await this.loadData()) as Partial<ReadestTemplateSyncSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  clearAutoSyncTimer(): void {
    if (this.autoSyncTimerId !== null) {
      window.clearInterval(this.autoSyncTimerId);
      this.autoSyncTimerId = null;
    }
  }

  refreshAutoSyncTimer(): void {
    this.clearAutoSyncTimer();
    const minutes = this.settings.autoSyncIntervalMinutes;
    if (minutes > 0) {
      this.autoSyncTimerId = this.registerInterval(
        window.setInterval(() => {
          void this.runSyncAll(true);
        }, minutes * 60 * 1000),
      );
    }
  }

  private openSingleBookSyncPicker(): void {
    try {
      const { books, exportConfig } = this.syncService.loadBooks(this.settings);
      if (books.length === 0) {
        new Notice('Readest Template Sync: no annotated books found.');
        return;
      }
      new ReadestBookPickerModal(this.app, books, (book) => {
        void this.syncService
          .syncSingleBook(book, this.settings, exportConfig)
          .then((result) => {
            new Notice(`Readest Template Sync: "${book.title}" (${result}).`);
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            new Notice(`Readest Template Sync error: ${msg}`);
          });
      }).open();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      new Notice(`Readest Template Sync error: ${msg}`);
    }
  }

  private async runSyncAll(quiet: boolean): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;
    try {
      const summary = await this.syncService.syncAllBooks(this.settings);
      const changed = summary.created + summary.updated;
      if (!quiet || changed > 0 || summary.errors.length > 0) {
        const errSuffix = summary.errors.length > 0 ? ` | ${summary.errors.length} error(s)` : '';
        new Notice(
          `Readest Template Sync: ${summary.created} created, ${summary.updated} updated, ${summary.unchanged} unchanged${errSuffix}.`,
        );
      }
      if (summary.errors.length > 0) {
        console.error('[Readest Template Sync] Errors:', summary.errors);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      new Notice(`Readest Template Sync failed: ${msg}`);
      console.error('[Readest Template Sync]', err);
    } finally {
      this.isSyncing = false;
    }
  }
}
