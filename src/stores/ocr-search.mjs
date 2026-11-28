export function foldSearchText(value, locale) {
  return (
    value
      .normalize("NFKC")
      .toLocaleLowerCase(locale)
      .replace(/ß/g, "ss")
      .replace(/ς/g, "σ")
      .normalize("NFD")
      // Latin diacritics are optional in the query. Keep marks in scripts
      // such as Devanagari, where they may represent different vowels.
      .replace(/(\p{Script=Latin})\p{Mark}+/gu, "$1")
      .normalize("NFC")
  );
}

export function makeTextMatcher(query, locales) {
  const needles = [...new Set(locales)].map((locale) => [
    locale,
    foldSearchText(query, locale).trim(),
  ]);
  return (value) =>
    needles.some(([locale, needle]) =>
      foldSearchText(value ?? "", locale).includes(needle)
    );
}
