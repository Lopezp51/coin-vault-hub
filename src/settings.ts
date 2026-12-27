import { PluginSettingTab, type App } from "obsidian";
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import type CoinVaultHubPlugin from "./main";
import { SettingsView } from "./views/SettingsView";

export class CoinVaultSettingTab extends PluginSettingTab {
  private readonly plugin: CoinVaultHubPlugin;
  private root: Root | null = null;

  constructor(app: App, plugin: CoinVaultHubPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    if (!this.root) {
      this.root = createRoot(containerEl);
    }
    this.render();
  }

  render(): void {
    if (!this.root) return;
    this.root.render(
      React.createElement(SettingsView, {
        settings: this.plugin.settings,
        resolvedLang: this.plugin.getResolvedLanguage(),
        version: this.plugin.manifest.version,
        demoCount: this.plugin.getDemoFilesCount(),
        onUpdateSettings: (patch) => {
          void this.plugin.updateSettings(patch).then(() => this.render());
        },
        onCreateFolders: async () => {
          await this.plugin.runCreateDefaultFolders();
          this.render();
        },
        onGenerateDemo: async () => {
          await this.plugin.runGenerateDemoData();
          this.render();
        },
        onRemoveDemo: async () => {
          await this.plugin.runRemoveDemoData();
          this.render();
        },
        onGenerateBases: async () => {
          await this.plugin.runGenerateObsidianBases();
        },
        onExportSettingsJson: () => {
          this.plugin.runExportSettingsJson();
        },
        onRestoreSettingsJson: async (rawJson) => {
          await this.plugin.runRestoreSettingsJson(rawJson);
          this.render();
        },
        onExportEntriesCsv: () => {
          this.plugin.runExportEntriesCsv();
        },
        onExportWishesCsv: () => {
          this.plugin.runExportWishesCsv();
        },
      })
    );
  }

  hide(): void {
    this.root?.unmount();
    this.root = null;
  }
}
