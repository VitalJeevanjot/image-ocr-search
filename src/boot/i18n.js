import { boot } from "quasar/wrappers";
import { Quasar } from "quasar";
import { createI18n } from "vue-i18n";
import en from "quasar/lang/en-GB";
import es from "quasar/lang/es";
import ptBR from "quasar/lang/pt-BR";
import fr from "quasar/lang/fr";
import de from "quasar/lang/de";
import it from "quasar/lang/it";
import nl from "quasar/lang/nl";
import pl from "quasar/lang/pl";
import tr from "quasar/lang/tr";
import ru from "quasar/lang/ru";
import ja from "quasar/lang/ja";
import ko from "quasar/lang/ko-KR";
import zhHans from "quasar/lang/zh-CN";
import id from "quasar/lang/id";
import hi from "quasar/lang/hi";
import messages from "../i18n/messages.mjs";
import { DEFAULT_LOCALE } from "../i18n/locales.mjs";
import { settings } from "../stores/settings.js";

const packs = {
  en,
  es,
  "pt-BR": ptBR,
  fr,
  de,
  it,
  nl,
  pl,
  tr,
  ru,
  ja,
  ko,
  "zh-Hans": zhHans,
  id,
  hi,
};
const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: DEFAULT_LOCALE,
  fallbackLocale: DEFAULT_LOCALE,
  messages,
});

export function applyUiLocale({ uiLocale, uiPreference }) {
  settings.uiLocale = uiLocale;
  settings.uiPreference = uiPreference;
  i18n.global.locale.value = uiLocale;
  Quasar.lang.set(packs[uiLocale]);
  document.documentElement.lang = uiLocale;
  document.title = i18n.global.t("appName");
}

export default boot(async ({ app }) => {
  app.use(i18n);
  window.imgSearchAPI?.onOcrDownloadProgress((progress) => {
    settings.ocrDownload = progress;
  });
  const saved = await window.imgSearchAPI?.getSettings();
  if (saved) settings.ocrLanguages = saved.ocrLanguages;
  applyUiLocale(saved ?? settings);
});
