import type { App, TFile } from "obsidian";
import { parseFinanceFrontmatter } from "../data/parser";
import { DEMO_TAG } from "../data/sampleData";
import type {
  AccountNote,
  CardNote,
  CoinVaultSettings,
  EntryNote,
  GoalNote,
  MonthlyCloseNote,
  VaultFinanceSnapshot,
  WishNote,
} from "../types";

export function indexVaultFinance(
  app: App,
  settings: CoinVaultSettings
): VaultFinanceSnapshot {
  const accounts: AccountNote[] = [];
  const cards: CardNote[] = [];
  const entries: EntryNote[] = [];
  const closes: MonthlyCloseNote[] = [];
  const goals: GoalNote[] = [];
  const wishes: WishNote[] = [];

  const files = app.vault.getMarkdownFiles();
  for (const file of files) {
    const cache = app.metadataCache.getFileCache(file);
    const fm = cache?.frontmatter as Record<string, unknown> | undefined;
    if (!fm) continue;

    const parsed = parseFinanceFrontmatter(
      file.path,
      file.basename,
      fm,
      settings.folders,
      settings.primaryOwner
    );
    if (!parsed) continue;

    switch (parsed.kind) {
      case "account":
        accounts.push(parsed.data);
        break;
      case "card":
        cards.push(parsed.data);
        break;
      case "entry":
        entries.push(parsed.data);
        break;
      case "close":
        closes.push(parsed.data);
        break;
      case "goal":
        goals.push(parsed.data);
        break;
      case "wish":
        wishes.push(parsed.data);
        break;
    }
  }

  accounts.sort((a, b) => a.nome.localeCompare(b.nome));
  cards.sort((a, b) => a.nome.localeCompare(b.nome));
  entries.sort((a, b) => a.nome.localeCompare(b.nome));
  closes.sort((a, b) => b.mes.localeCompare(a.mes));
  goals.sort((a, b) => a.nome.localeCompare(b.nome));
  wishes.sort((a, b) => a.nome.localeCompare(b.nome));

  return {
    accounts,
    cards,
    entries,
    closes,
    goals,
    wishes,
    indexedAt: Date.now(),
  };
}

export function isDemoFile(app: App, file: TFile): boolean {
  const cache = app.metadataCache.getFileCache(file);
  const fmTags = cache?.frontmatter?.tags;
  if (Array.isArray(fmTags)) {
    if (fmTags.some((t) => String(t).replace(/^#/, "").trim() === DEMO_TAG)) {
      return true;
    }
  } else if (typeof fmTags === "string") {
    if (
      fmTags
        .split(",")
        .some((t) => t.replace(/^#/, "").trim() === DEMO_TAG)
    ) {
      return true;
    }
  }
  return false;
}

export function getDemoFiles(app: App): TFile[] {
  return app.vault.getMarkdownFiles().filter((file) => isDemoFile(app, file));
}

export function getTotalSnapshotCount(snapshot: VaultFinanceSnapshot): number {
  return (
    snapshot.accounts.length +
    snapshot.cards.length +
    snapshot.entries.length +
    snapshot.closes.length +
    snapshot.goals.length +
    snapshot.wishes.length
  );
}
