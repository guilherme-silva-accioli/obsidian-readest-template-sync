import { App, Notice, PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import type ReadestTemplateSyncPlugin from './main';
import { getDefaultReadestDataDir, readReadestExportConfig, resolveReadestPaths } from './readestReader';
import { ReadestTemplateSyncSettings } from './types';

export class ReadestTemplateSyncSettingTab extends PluginSettingTab {
  plugin: ReadestTemplateSyncPlugin;

  constructor(app: App, plugin: ReadestTemplateSyncPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const defaultDataDir = getDefaultReadestDataDir();

    return [
      {
        name: 'Readest data folder',
        desc: `Leave blank to auto-detect (${defaultDataDir}). Folder containing settings.json and Readest/Books.`,
        control: {
          type: 'text',
          key: 'readestDataDir',
          placeholder: defaultDataDir,
        },
      },
      {
        name: 'Output folder in vault',
        desc: 'Vault folder where synced book/PDF notes will be created (e.g., Readest).',
        control: {
          type: 'text',
          key: 'outputFolder',
          placeholder: 'Readest',
          defaultValue: 'Readest',
        },
      },
      {
        name: 'Copy book covers (cover.png)',
        desc: 'Copy each book cover into the vault so coverImageUrl renders locally.',
        control: {
          type: 'toggle',
          key: 'copyCovers',
          defaultValue: true,
        },
      },
      {
        name: 'Cover folder in vault',
        desc: 'Where copied cover.png images are stored (named by Readest book hash).',
        visible: () => this.plugin.settings.copyCovers,
        control: {
          type: 'text',
          key: 'coverFolder',
          placeholder: 'Attachments/ReadestCovers',
          defaultValue: 'Attachments/ReadestCovers',
        },
      },
      {
        type: 'group',
        heading: 'Template and formatting',
        items: [
          {
            name: 'Use custom template from Readest settings.json',
            desc: 'Automatically reads globalViewSettings.noteExportConfig.customTemplate from Readest. Turn off to use the override template below.',
            control: {
              type: 'toggle',
              key: 'useReadestTemplate',
              defaultValue: true,
            },
          },
          {
            name: 'Import current template from Readest',
            desc: 'Load the current customTemplate from Readest settings.json into the editor below.',
            visible: () => !this.plugin.settings.useReadestTemplate,
            render: (setting) => {
              setting.addButton((btn) =>
                btn.setButtonText('Load from Readest').onClick(async () => {
                  const { settingsPath } = resolveReadestPaths(this.plugin.settings.readestDataDir);
                  const cfg = readReadestExportConfig(settingsPath);
                  if (cfg?.customTemplate) {
                    this.plugin.settings.overrideTemplate = cfg.customTemplate;
                    await this.plugin.saveSettings();
                    new Notice('Loaded customTemplate from Readest settings.json.');
                    this.update();
                  } else {
                    new Notice('No customTemplate found in Readest settings.json.');
                  }
                }),
              );
            },
          },
          {
            name: 'Override Nunjucks template',
            desc: 'Used only when reading the template from Readest settings.json is disabled.',
            visible: () => !this.plugin.settings.useReadestTemplate,
            control: {
              type: 'textarea',
              key: 'overrideTemplate',
              rows: 10,
            },
          },
          {
            name: 'Group annotations by',
            desc: 'How chapter.title is populated when syncing from local config.json.',
            control: {
              type: 'dropdown',
              key: 'groupBy',
              defaultValue: 'page',
              options: {
                page: 'Page N (e.g., Page 7)',
                flat: 'Single Highlights section',
              },
            },
          },
          {
            name: 'Annotation link format',
            desc: 'Use Readest setting, always app link (readest://), or always web link.',
            control: {
              type: 'dropdown',
              key: 'linkMode',
              defaultValue: 'readest',
              options: {
                readest: 'Follow Readest setting',
                app: 'App link (readest://)',
                web: 'Web link (https://web.readest.com/...)',
              },
            },
          },
        ],
      },
      {
        type: 'group',
        heading: 'Sync behavior',
        items: [
          {
            name: 'Skip books with no annotations',
            desc: 'Only create notes for books/PDFs that have at least one highlight or note.',
            control: {
              type: 'toggle',
              key: 'skipEmptyBooks',
              defaultValue: true,
            },
          },
          {
            name: 'Preserve manual edits on re-sync',
            desc: 'Keep your frontmatter edits and any notes written outside <!-- readest-template-start/end --> markers.',
            control: {
              type: 'toggle',
              key: 'preserveManualEdits',
              defaultValue: true,
            },
          },
          {
            name: 'Auto-sync on startup',
            desc: 'Disabled by default. Enable to run a full sync automatically on startup.',
            control: {
              type: 'toggle',
              key: 'syncOnStartup',
              defaultValue: false,
            },
          },
          {
            name: 'Auto-sync interval (minutes)',
            desc: '0 disables periodic auto-sync. Set to e.g. 5 or 15 to sync in the background.',
            control: {
              type: 'number',
              key: 'autoSyncIntervalMinutes',
              placeholder: '0',
              defaultValue: 0,
              min: 0,
              step: 1,
            },
          },
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    const k = key as keyof ReadestTemplateSyncSettings;
    return this.plugin.settings[k];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    switch (key as keyof ReadestTemplateSyncSettings) {
      case 'readestDataDir':
        this.plugin.settings.readestDataDir = typeof value === 'string' ? value.trim() : '';
        break;
      case 'outputFolder':
        this.plugin.settings.outputFolder =
          typeof value === 'string' && value.trim() ? value.trim() : 'Readest';
        break;
      case 'copyCovers':
        this.plugin.settings.copyCovers = Boolean(value);
        await this.plugin.saveSettings();
        this.refreshDomState();
        return;
      case 'coverFolder':
        this.plugin.settings.coverFolder =
          typeof value === 'string' && value.trim() ? value.trim() : 'Attachments/ReadestCovers';
        break;
      case 'useReadestTemplate':
        this.plugin.settings.useReadestTemplate = Boolean(value);
        await this.plugin.saveSettings();
        this.refreshDomState();
        return;
      case 'overrideTemplate':
        this.plugin.settings.overrideTemplate = typeof value === 'string' ? value : '';
        break;
      case 'groupBy':
        if (value === 'page' || value === 'flat') {
          this.plugin.settings.groupBy = value;
        }
        break;
      case 'linkMode':
        if (value === 'readest' || value === 'app' || value === 'web') {
          this.plugin.settings.linkMode = value;
        }
        break;
      case 'skipEmptyBooks':
        this.plugin.settings.skipEmptyBooks = Boolean(value);
        break;
      case 'preserveManualEdits':
        this.plugin.settings.preserveManualEdits = Boolean(value);
        break;
      case 'syncOnStartup':
        this.plugin.settings.syncOnStartup = Boolean(value);
        break;
      case 'autoSyncIntervalMinutes': {
        const parsed = typeof value === 'number' ? Math.trunc(value) : Number.parseInt(String(value), 10);
        this.plugin.settings.autoSyncIntervalMinutes = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        await this.plugin.saveSettings();
        this.plugin.refreshAutoSyncTimer();
        return;
      }
    }
    await this.plugin.saveSettings();
  }
}
