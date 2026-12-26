export interface InstitutionThemePreset {
  id: string;
  keywords: readonly string[];
  accent: string;
}

/**
 * Generic brand color presets for common Brazilian and international banks/cards.
 * Used only when dynamic bank theme is enabled and no explicit `cor:` is set on the note.
 */
export const INSTITUTION_PRESETS: readonly InstitutionThemePreset[] = [
  { id: "nubank", keywords: ["nubank", "nuconta", "roxo"], accent: "#8A05BE" },
  { id: "sicredi", keywords: ["sicredi", "verde"], accent: "#3FA110" },
  { id: "mercadopago", keywords: ["mercado pago", "mercadopago", "meli"], accent: "#009EE3" },
  { id: "picpay", keywords: ["picpay"], accent: "#21C25E" },
  { id: "digio", keywords: ["digio"], accent: "#0B3D91" },
  { id: "credicard", keywords: ["credicard"], accent: "#1F2937" },
  { id: "renner", keywords: ["renner", "realize"], accent: "#D9232E" },
  { id: "havan", keywords: ["havan"], accent: "#0046AD" },
  { id: "itau", keywords: ["itau", "itaú"], accent: "#EC7000" },
  { id: "bradesco", keywords: ["bradesco"], accent: "#CC092F" },
  { id: "bb", keywords: ["banco do brasil", "bb"], accent: "#EAB308" },
  { id: "inter", keywords: ["inter"], accent: "#FF7A00" },
  { id: "santander", keywords: ["santander"], accent: "#EC0000" },
  { id: "caixa", keywords: ["caixa"], accent: "#005CA9" },
  { id: "c6", keywords: ["c6"], accent: "#242424" },
  { id: "btg", keywords: ["btg"], accent: "#001E62" },
  { id: "xp", keywords: ["xp"], accent: "#F59E0B" },
];

export function isValidHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(value.trim());
}

export function resolveInstitutionColor(
  nameOrInstitution: string,
  explicitColor?: string | null
): string | null {
  if (explicitColor && isValidHexColor(explicitColor)) {
    return explicitColor.trim();
  }
  const normalized = nameOrInstitution.trim().toLowerCase();
  if (!normalized) return null;
  for (const preset of INSTITUTION_PRESETS) {
    if (preset.keywords.some((kw) => normalized.includes(kw))) {
      return preset.accent;
    }
  }
  return null;
}

function expandHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean.charAt(0) + clean.charAt(0), 16);
    const g = parseInt(clean.charAt(1) + clean.charAt(1), 16);
    const b = parseInt(clean.charAt(2) + clean.charAt(2), 16);
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Picks dark or light foreground text color to guarantee readable WCAG contrast
 * against a given accent hex color.
 */
export function pickContrastForeground(hexColor: string): "#0b1116" | "#ffffff" {
  const rgb = expandHex(hexColor);
  if (!rgb) return "#ffffff";
  const [r, g, b] = rgb;
  const luminance =
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b);
  return luminance > 0.36 ? "#0b1116" : "#ffffff";
}
