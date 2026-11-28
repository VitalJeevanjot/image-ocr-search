import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createI18n } from "vue-i18n";
import {
  languages,
  isUiPreference,
  normalizeOcrLanguages,
  resolveLocale,
} from "../src/i18n/locales.mjs";
import { makeTextMatcher } from "../src/stores/ocr-search.mjs";

test("matches Electron's regional locales and falls back to English", () => {
  assert.equal(resolveLocale("es-MX"), "es");
  assert.equal(resolveLocale("pt_PT"), "pt-BR");
  assert.equal(resolveLocale("zh-Hans-SG"), "zh-Hans");
  assert.equal(resolveLocale("zh-CN"), "zh-Hans");
  assert.equal(resolveLocale("zh-Hant-TW"), "en");
  assert.equal(resolveLocale("zh-HK"), "en");
  assert.equal(resolveLocale("hi-IN"), "hi");
  assert.equal(resolveLocale("ar-SA"), "en");
  assert.equal(resolveLocale(), "en");
  assert.equal(isUiPreference("system"), true);
  assert.equal(isUiPreference("pt-PT"), false);
});

function flatten(object, prefix = "") {
  return Object.fromEntries(
    Object.entries(object).flatMap(([key, value]) =>
      typeof value === "object"
        ? Object.entries(flatten(value, `${prefix}${key}.`))
        : [[prefix + key, value]]
    )
  );
}

test("every locale covers the English keys and keeps interpolation parameters", async () => {
  const messages = Object.fromEntries(
    await Promise.all(
      languages.map(async ({ locale }) => [
        locale,
        JSON.parse(
          await readFile(
            new URL(`../src/i18n/${locale}.json`, import.meta.url),
            "utf8"
          )
        ),
      ])
    )
  );
  const source = flatten(messages.en);
  const parameters = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  const i18n = createI18n({
    legacy: false,
    locale: "en",
    fallbackLocale: "en",
    messages,
  });
  for (const { locale } of languages) {
    const translated = flatten(messages[locale]);
    assert.deepEqual(
      Object.keys(translated).sort(),
      Object.keys(source).sort(),
      locale
    );
    i18n.global.locale.value = locale;
    for (const [key, text] of Object.entries(source)) {
      assert.deepEqual(
        parameters(translated[key]),
        parameters(text),
        `${locale} ${key}`
      );
      const values = Object.fromEntries(
        parameters(text).map((name) => [name.slice(1, -1), "42"])
      );
      const rendered = i18n.global.t(key, values);
      assert.ok(rendered && rendered !== key, `${locale} ${key}`);
    }
  }
  i18n.global.locale.value = "fr";
  assert.equal(i18n.global.t("home.start"), "Démarrer l’indexation");
});

test("OCR language choices are nonempty, supported, deduplicated and ordered", () => {
  assert.deepEqual(normalizeOcrLanguages(["hin", "eng", "hin"]), [
    "eng",
    "hin",
  ]);
  assert.throws(() => normalizeOcrLanguages([]), /at least one/);
  assert.throws(() => normalizeOcrLanguages(["../eng"]), /Unsupported/);
});

test("matches normalized and accented text, while keeping non-Latin marks", () => {
  assert.ok(makeTextMatcher(" Ｅ\u0301ＬＥ\u0300ＶＥ ", ["fr"])("Élève"));
  assert.ok(makeTextMatcher("eleve", ["fr"])("Élève"));
  assert.ok(makeTextMatcher("STRASSE", ["de"])("Straße"));
  assert.ok(makeTextMatcher("ıslak", ["tr"])("ISLAK"));
  assert.ok(makeTextMatcher("İZMİR", ["tr"])("izmir"));
  assert.equal(makeTextMatcher("is", ["tr"])("ISLAK"), false);
  assert.ok(makeTextMatcher("東京", ["ja"])("東京駅"));
  assert.ok(makeTextMatcher("किताब", ["hi"])("मेरी किताब"));
  assert.equal(makeTextMatcher("कताब", ["hi"])("मेरी किताब"), false);
  assert.ok(makeTextMatcher("ος", ["en"])("ΟΣ"));
});
