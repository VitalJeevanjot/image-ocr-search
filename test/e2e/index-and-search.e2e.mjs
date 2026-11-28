// Drives the built Electron app with Playwright and the real Tesseract
// worker pool. Linux CI supplies a display through xvfb-run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import playwright from "playwright-core";

const { _electron } = playwright;
const require = createRequire(import.meta.url);
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const electronBinary = require("electron");
const appDir = path.join(root, "dist/electron/UnPackaged");
const fixtures = path.join(root, "test/e2e/fixtures");
const isLinux = process.platform === "linux";

const bodyIncludes = (win, text) =>
  win.waitForFunction(
    (target) => document.body.innerText.includes(target),
    text,
    { timeout: 30_000 }
  );

async function launch(directory, userData, offline = false) {
  const app = await _electron.launch({
    executablePath: electronBinary,
    args: [
      ...(isLinux ? ["--no-sandbox"] : []),
      `--user-data-dir=${userData}`,
      "--lang=en-GB",
      appDir,
    ],
  });
  try {
    const activeData = await app.evaluate(
      ({ app, dialog, nativeImage }, { directory, isLinux, offline }) => {
        if (offline)
          globalThis.fetch = async () => {
            throw new Error("Network disabled for this test");
          };
        dialog.showOpenDialog = async (parent, options) => {
          globalThis.lastFolderDialog = options.title;
          return { canceled: false, filePaths: [directory] };
        };
        if (isLinux) {
          nativeImage.createThumbnailFromPath = async (file, size) =>
            nativeImage.createFromPath(file).resize({ width: size.width });
        }
        return app.getPath("userData");
      },
      { directory, isLinux, offline }
    );
    assert.equal(await realpath(activeData), await realpath(userData));
    const win = await app.firstWindow();
    return { app, win };
  } catch (error) {
    await app.close();
    throw error;
  }
}

async function indexFolder(win) {
  await win.click("#button_main");
  await win.waitForURL(/filesIndexing/);
  await win.click("#button_main");
  await win.waitForSelector("#button_main", { state: "detached" });
  await waitForIndexing(win);
}

async function waitForIndexing(win) {
  await win.waitForSelector("#button_main", { timeout: 120_000 });
}

async function search(win, input) {
  await win.fill("input.q-field__native", input);
  await win.press("input.q-field__native", "Enter");
}

async function backToHome(win) {
  await win.click('button:has(i:text-is("arrow_back"))');
  await win.waitForURL(/#\/$/);
}

test(
  "indexes a folder and finds English text with the network disabled",
  { timeout: 180_000 },
  async (context) => {
    const userData = await mkdtemp(path.join(tmpdir(), "image-ocr-e2e-"));
    context.after(() =>
      rm(userData, { recursive: true, force: true, maxRetries: 3 })
    );
    const { app, win } = await launch(fixtures, userData, true);
    try {
      await indexFolder(win);
      await backToHome(win);
      await win.click('button:has(i:text-is("image_search"))');

      // Uppercase JPEG and .jpeg count, the text file and subfolder do not.
      await bodyIncludes(win, "1 / 1 (5)");
      await search(win, "invoice");
      await bodyIncludes(win, "1 / 1 (2)");
      const body = await win.innerText("body");
      assert.match(body, /invoice-1042\.png/);
      assert.match(body, /meeting-notes\.jpeg/);
    } finally {
      await app.close();
    }
  }
);

test(
  "switches the UI, downloads French OCR, and re-indexes saved folders",
  { timeout: 240_000 },
  async (context) => {
    const userData = await mkdtemp(path.join(tmpdir(), "image-ocr-i18n-e2e-"));
    context.after(() =>
      rm(userData, { recursive: true, force: true, maxRetries: 3 })
    );
    const directory = path.join(fixtures, "multilingual");
    const { app, win } = await launch(directory, userData);
    const preferencesPath = path.join(userData, "preferences.json");
    const modelPath = path.join(
      userData,
      "ocr-models",
      "fast-4.1.0",
      "fra.traineddata.gz"
    );
    try {
      await win.getByRole("button", { name: "Settings" }).click();
      await win.getByTestId("ui-language").click();
      await win.getByRole("option", { name: "Français", exact: true }).click();
      await bodyIncludes(win, "Langue de l’interface");
      const menus = await app.evaluate(({ Menu }) =>
        Menu.getApplicationMenu().items.map(({ label }) => label)
      );
      assert.ok(menus.includes("Fichier"));

      await win.reload();
      await win
        .getByRole("button", { name: /démarrer l’indexation/i })
        .waitFor();
      assert.equal(await win.locator("html").getAttribute("lang"), "fr");
      assert.equal(
        await win.evaluate(
          () =>
            document.querySelector("#q-app").__vue_app__.config.globalProperties
              .$q.lang.isoName
        ),
        "fr"
      );
      assert.deepEqual(JSON.parse(await readFile(preferencesPath, "utf8")), {
        uiPreference: "fr",
        ocrLanguages: ["eng"],
      });

      await indexFolder(win);
      assert.equal(
        await app.evaluate(() => globalThis.lastFolderDialog),
        "Sélectionner les dossiers contenant des images"
      );
      await backToHome(win);
      await bodyIncludes(win, "Chemins indexés (1)");
      const original = await win.evaluate(() =>
        window.indexedDb.pathsIndexed.toArray()
      );
      assert.equal(original.length, 1);

      await win.evaluate(() => {
        window.receivedOcrProgress = [];
        window.imgSearchAPI.onOcrDownloadProgress((update) =>
          window.receivedOcrProgress.push(update)
        );
      });
      await win.getByRole("button", { name: "Paramètres" }).click();
      await win.getByTestId("ocr-languages").click();
      await win.getByRole("option", { name: "Français", exact: true }).click();
      await win.keyboard.press("Escape");
      await win.getByTestId("apply-ocr").click();
      await bodyIncludes(win, "Réindexer les dossiers enregistrés");
      const progress = await win.evaluate(() => window.receivedOcrProgress);
      assert.deepEqual(progress[0], { language: "fra", percent: 0 });
      assert.deepEqual(progress.at(-1), { language: "fra", percent: 100 });
      assert.ok((await stat(modelPath)).size > 0);
      assert.deepEqual(
        JSON.parse(await readFile(preferencesPath, "utf8")).ocrLanguages,
        ["eng", "fra"]
      );

      // Re-index from the saved folders using only the locally cached models.
      await app.evaluate(() => {
        globalThis.fetch = async () => {
          throw new Error("Network disabled after download");
        };
      });
      await win
        .getByRole("button", {
          name: /^réindexer les dossiers enregistrés$/i,
        })
        .click();
      await win.waitForURL(/filesIndexing/);
      await waitForIndexing(win);
      const replacement = await win.evaluate(() =>
        window.indexedDb.pathsIndexed.toArray()
      );
      assert.equal(replacement.length, 1);
      assert.equal(replacement[0].uuid, original[0].uuid);
      assert.notEqual(replacement[0].id, original[0].id);
      await backToHome(win);
      await bodyIncludes(win, "Chemins indexés (1)");
      await win
        .getByRole("button", { name: "Rechercher dans l’index" })
        .click();
      await bodyIncludes(win, "library-receipt.png");

      await search(win, "zzzxxyy");
      await bodyIncludes(win, "1 / 1 (0)");
      await search(win, "Ｅ\u0301ＬＥ\u0300ＶＥ");
      await bodyIncludes(win, "1 / 1 (1)");
      await win.getByRole("button", { name: "Plus d’informations" }).click();
      const recognized = await win.getByRole("dialog").innerText();
      assert.match(
        recognized.normalize("NFKC"),
        /ÉL[ÈE]VE|BIBLIOTHÈQUE|REÇU|PRÊT/u
      );
    } finally {
      await app.close();
    }
  }
);
