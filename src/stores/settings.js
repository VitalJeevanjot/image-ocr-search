import { reactive } from "vue";
import { DEFAULT_LOCALE, SYSTEM_LOCALE } from "../i18n/locales.mjs";

export const settings = reactive({
  uiLocale: DEFAULT_LOCALE,
  uiPreference: SYSTEM_LOCALE,
  ocrLanguages: ["eng"],
  scanning: false,
  applyingOcr: false,
  ocrDownload: null,
});
