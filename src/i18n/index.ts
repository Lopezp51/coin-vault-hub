import type {
  CurrencySetting,
  LanguageSetting,
  ResolvedCurrency,
  ResolvedLanguage,
} from "../types";
import { en } from "./en";
import { ptBR, type TranslationKey } from "./pt-BR";

export type { ResolvedCurrency, ResolvedLanguage };
export type { TranslationKey };

const DICTS: Record<ResolvedLanguage, Record<TranslationKey, string>> = {
  "pt-BR": ptBR,
  en,
};

export function resolveLanguage(
  setting: LanguageSetting,
  obsidianLang?: string
): ResolvedLanguage {
  if (setting === "pt-BR" || setting === "en") return setting;
  const raw = (obsidianLang ?? "").toLowerCase();
  if (raw.startsWith("pt")) return "pt-BR";
  return raw ? "en" : "pt-BR";
}

export function resolveCurrency(
  setting: CurrencySetting,
  lang: ResolvedLanguage
): ResolvedCurrency {
  if (setting === "BRL" || setting === "USD" || setting === "EUR") return setting;
  return lang === "pt-BR" ? "BRL" : "USD";
}

export function createTranslator(lang: ResolvedLanguage) {
  const dict = DICTS[lang];
  return function t(
    key: TranslationKey,
    params?: Record<string, string | number>
  ): string {
    let text = dict[key] ?? ptBR[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      }
    }
    return text;
  };
}

export function formatMonthLabel(month: string, lang: ResolvedLanguage): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return month;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return month;
  const date = new Date(Date.UTC(year, monthIdx, 15));
  const locale = lang === "pt-BR" ? "pt-BR" : "en-US";
  const formatted = new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1).replace(/\.$/, "");
}

export { ptBR, en };
