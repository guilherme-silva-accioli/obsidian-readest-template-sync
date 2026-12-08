import { App, Notice, PluginSettingTab, Setting } from 'obsidian';
import type ReadestTemplateSyncPlugin from './main';
import { getDefaultReadestDataDir, readReadestExportConfig, resolveReadestPaths } from './readestReader';
import { GroupByMode, LinkModeSetting } from './types';

export class ReadestTemplateSyncSettingTab extends PluginSettingTab {
  plugin: ReadestTemplateSyncPlugin;

  constructor(app: App, plugin: ReadestTemplateSyncPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName('Readest data folder')
      .setDesc(
        `Leave blank to auto-detect (${getDefaultReadestDataDir()}). Folder containing settings.json and Readest/Books.`,
      )
      .addText((text) =>
        text
          .setPlaceholder(getDefaultReadestDataDir())
          .setValue(this.plugin.settings.readestDataDir)
          .onChange(async (value) => {
            this.plugin.settings.readestDataDir = value.trim();
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName('Output folder in vault')
      .setDesc('Vault folder where synced book/PDF notes will be created (e.g., Readest).')
      .addText((text) =>
        text
          .setPlaceholder('Readest')
          .setValue(this.plugin.settings.outputFolder)
          .onChange(async (value) => {
            this.plugin.settings.outputFolder = value.trim() || 'Readest';
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName('Copy book covers (cover.png)')
      .setDesc('Copy each book cover into the vault so coverImageUrl renders locally.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.copyCovers).onChange(async (value) => {
          this.plugin.settings.copyCovers = value;
          await this.plugin.saveSettings();
          this.display();
        }),
      );

    if (this.plugin.settings.copyCovers) {
      new Setting(containerEl)
        .setName('Cover folder in vault')
        .setDesc('Where copied cover.png images are stored (named by Readest book hash).')
        .addText((text) =>
          text
            .setPlaceholder('Attachments/ReadestCovers')
            .setValue(this.plugin.settings.coverFolder)
            .onChange(async (value) => {
              this.plugin.settings.coverFolder = value.trim() || 'Attachments/ReadestCovers';
              await this.plugin.saveSettings();
            }),
        );
    }

    new Setting(containerEl).setName('Template and formatting').setHeading();

    new Setting(containerEl)
      .setName('Use custom template from Readest settings.json')
      .setDesc(
        'Automatically reads globalViewSettings.noteExportConfig.customTemplate from Readest. Turn off to use the override template below.',
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.useReadestTemplate).onChange(async (value) => {
          this.plugin.settings.useReadestTemplate = value;
          await this.plugin.saveSettings();
          this.display();
        }),
      );

    if (!this.plugin.settings.useReadestTemplate) {
      new Setting(containerEl)
        .setName('Import current template from Readest')
        .setDesc('Load the current customTemplate from Readest settings.json into the editor below.')
        .addButton((btn) =>
          btn.setButtonText('Load from Readest').onClick(async () => {
            const { settingsPath } = resolveReadestPaths(this.plugin.settings.readestDataDir);
            const cfg = readReadestExportConfig(settingsPath);
            if (cfg?.customTemplate) {
              this.plugin.settings.overrideTemplate = cfg.customTemplate;
              await this.plugin.saveSettings();
              new Notice('Loaded customTemplate from Readest settings.json.');
              this.display();
            } else {
              new Notice('No customTemplate found in Readest settings.json.');
            }
          }),
        );

      const tplSetting = new Setting(containerEl)
        .setName('Override Nunjucks template')
        .setDesc('Used only when reading the template from Readest settings.json is disabled.');
      tplSetting.settingEl.addClass('readest-template-setting');
      const ta = tplSetting.controlEl.createEl('textarea', {
        cls: 'readest-template-textarea',
      });
      ta.value = this.plugin.settings.overrideTemplate;
      ta.addEventListener('change', async () => {
        this.plugin.settings.overrideTemplate = ta.value;
        await this.plugin.saveSettings();
      });
    }

    new Setting(containerEl)
      .setName('Group annotations by')
      .setDesc('How chapter.title is populated when syncing from local config.json.')
      .addDropdown((drop) =>
        drop
          .addOption('page', 'Page N (e.g., Page 7)')
          .addOption('flat', 'Single Highlights section')
          .setValue(this.plugin.settings.groupBy)
          .onChange(async (value) => {
            this.plugin.settings.groupBy = value as GroupByMode;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName('Annotation link format')
      .setDesc('Use Readest setting, always app link (readest://), or always web link.')
      .addDropdown((drop) =>
        drop
          .addOption('readest', 'Follow Readest setting')
          .addOption('app', 'App link (readest://)')
          .addOption('web', 'Web link (https://web.readest.com/...)')
          .setValue(this.plugin.settings.linkMode)
          .onChange(async (value) => {
            this.plugin.settings.linkMode = value as LinkModeSetting;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl).setName('Sync behavior').setHeading();

    new Setting(containerEl)
      .setName('Skip books with no annotations')
      .setDesc('Only create notes for books/PDFs that have at least one highlight or note.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.skipEmptyBooks).onChange(async (value) => {
          this.plugin.settings.skipEmptyBooks = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Preserve manual edits on re-sync')
      .setDesc(
        'Keep your frontmatter edits and any notes written outside <!-- readest-template-start/end --> markers.',
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.preserveManualEdits).onChange(async (value) => {
          this.plugin.settings.preserveManualEdits = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Auto-sync on Obsidian startup')
      .setDesc('Disabled by default. Enable to run a full sync automatically when Obsidian opens.')
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.syncOnStartup).onChange(async (value) => {
          this.plugin.settings.syncOnStartup = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName('Auto-sync interval (minutes)')
      .setDesc('0 disables periodic auto-sync. Set to e.g. 5 or 15 to sync in the background.')
      .addText((text) =>
        text
          .setPlaceholder('0')
          .setValue(String(this.plugin.settings.autoSyncIntervalMinutes))
          .onChange(async (value) => {
            const parsed = Number.parseInt(value, 10);
            this.plugin.settings.autoSyncIntervalMinutes = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
            await this.plugin.saveSettings();
            this.plugin.refreshAutoSyncTimer();
          }),
      );
  }
}
