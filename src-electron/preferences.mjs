import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  isUiPreference,
  normalizeOcrLanguages,
  SYSTEM_LOCALE,
} from "../src/i18n/locales.mjs";

export async function openPreferences(userData) {
  const file = path.join(userData, "preferences.json");
  let state = { uiPreference: SYSTEM_LOCALE, ocrLanguages: ["eng"] };
  let writes = Promise.resolve();
  try {
    const saved = JSON.parse(await readFile(file, "utf8"));
    if (isUiPreference(saved.uiPreference))
      state.uiPreference = saved.uiPreference;
    state.ocrLanguages = normalizeOcrLanguages(saved.ocrLanguages);
  } catch (error) {
    if (error.code !== "ENOENT")
      console.warn("Could not read preferences:", error);
  }

  return {
    get state() {
      return state;
    },
    update(patch) {
      const write = writes.then(async () => {
        const next = { ...state, ...patch };
        const temporary = `${file}.${randomUUID()}.tmp`;
        try {
          await writeFile(temporary, JSON.stringify(next), {
            mode: 0o600,
            flag: "wx",
          });
          await rename(temporary, file);
          state = next;
        } finally {
          await rm(temporary, { force: true });
        }
      });
      writes = write.catch(() => {});
      return write;
    },
  };
}
