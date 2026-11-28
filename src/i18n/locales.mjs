export const DEFAULT_LOCALE = "en";
export const SYSTEM_LOCALE = "system";

export const languages = [
  { locale: "en", name: "English", ocr: "eng" },
  { locale: "es", name: "Español", ocr: "spa" },
  { locale: "pt-BR", name: "Português (Brasil)", ocr: "por" },
  { locale: "fr", name: "Français", ocr: "fra" },
  { locale: "de", name: "Deutsch", ocr: "deu" },
  { locale: "it", name: "Italiano", ocr: "ita" },
  { locale: "nl", name: "Nederlands", ocr: "nld" },
  { locale: "pl", name: "Polski", ocr: "pol" },
  { locale: "tr", name: "Türkçe", ocr: "tur" },
  { locale: "ru", name: "Русский", ocr: "rus" },
  { locale: "ja", name: "日本語", ocr: "jpn" },
  { locale: "ko", name: "한국어", ocr: "kor" },
  { locale: "zh-Hans", name: "简体中文", ocr: "chi_sim" },
  { locale: "id", name: "Bahasa Indonesia", ocr: "ind" },
  { locale: "hi", name: "हिन्दी", ocr: "hin" },
];

export function resolveLocale(value) {
  const tag =
    typeof value === "string"
      ? value.trim().replace(/_/g, "-").toLowerCase()
      : "";
  const [language, ...subtags] = tag.split("-");
  if (language === "pt") return "pt-BR";
  if (language === "zh") {
    if (subtags.includes("hant")) return DEFAULT_LOCALE;
    if (subtags.includes("hans")) return "zh-Hans";
    return subtags.some((part) => ["tw", "hk", "mo"].includes(part))
      ? DEFAULT_LOCALE
      : "zh-Hans";
  }
  return languages.some(({ locale }) => locale === language)
    ? language
    : DEFAULT_LOCALE;
}

export function isUiPreference(value) {
  return (
    value === SYSTEM_LOCALE || languages.some(({ locale }) => locale === value)
  );
}

export function normalizeOcrLanguages(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new TypeError("Choose at least one OCR language");
  }
  const selection = new Set(value);
  const ordered = languages
    .map(({ ocr }) => ocr)
    .filter((ocr) => selection.has(ocr));
  if (ordered.length !== selection.size) {
    throw new TypeError("Unsupported OCR language");
  }
  return ordered;
}
