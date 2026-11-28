import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  ipcMain,
  shell,
} from "electron";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Tesseract from "tesseract.js";
import {
  IMAGE_EXTENSIONS,
  isAllowedImagePath,
  listImageFiles,
} from "./image-files.mjs";
import { applicationMenu } from "./menu.mjs";
import { prepareModels } from "./ocr-models.mjs";
import { createOcrPool } from "./ocr-pool.mjs";
import { openPreferences } from "./preferences.mjs";
import {
  isUiPreference,
  normalizeOcrLanguages,
  resolveLocale,
  SYSTEM_LOCALE,
} from "../src/i18n/locales.mjs";
import messages from "../src/i18n/messages.mjs";

const isMac = process.platform === "darwin";
let mainWindow;
let preferences;
let systemLocale;

function viewSettings() {
  const { uiPreference, ocrLanguages } = preferences.state;
  return {
    uiLocale: uiPreference === SYSTEM_LOCALE ? systemLocale : uiPreference,
    uiPreference,
    ocrLanguages,
  };
}

function updateMenu() {
  const template = applicationMenu(
    messages[viewSettings().uiLocale],
    isMac,
    Boolean(process.env.DEBUGGING)
  );
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function modelProgressFor(sender) {
  return (progress) => {
    if (!sender.isDestroyed()) sender.send("ocr-download-progress", progress);
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    icon: path.resolve(__dirname, "icons/icon.png"),
    title: messages[viewSettings().uiLocale].appName,
    width: 1000,
    height: 600,
    useContentSize: true,
    webPreferences: {
      contextIsolation: true,
      preload: path.resolve(__dirname, process.env.QUASAR_ELECTRON_PRELOAD),
    },
  });

  mainWindow.webContents.on(
    "did-start-navigation",
    (event, url, sameDocument, mainFrame) => {
      if (mainFrame && !sameDocument) void pool.stop();
    }
  );
  mainWindow.loadURL(process.env.APP_URL);
  if (process.env.DEBUGGING) {
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.webContents.on("devtools-opened", () =>
      mainWindow.webContents.closeDevTools()
    );
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
    void pool.stop();
  });
}

app.on("window-all-closed", () => {
  if (!isMac) app.quit();
});
app.on("activate", () => {
  if (mainWindow === null) createWindow();
});

const getLanguages = () => preferences.state.ocrLanguages;

const pool = createOcrPool({
  prepareModels: (languages, onProgress) =>
    prepareModels(languages, {
      bundledPath: __dirname,
      userData: app.getPath("userData"),
      onProgress,
    }),
  createWorker(languages, langPath) {
    // Tesseract.js 5 reports language initialization errors through
    // errorHandler without settling createWorker's promise.
    let rejectStartup;
    const startupError = new Promise((resolve, reject) => {
      rejectStartup = reject;
    });
    const start = Tesseract.createWorker(languages, Tesseract.OEM.LSTM_ONLY, {
      langPath,
      cacheMethod: "none",
      errorHandler: (error) => rejectStartup(new Error(error)),
    });
    return Promise.race([start, startupError]);
  },
});

app.whenReady().then(async () => {
  systemLocale = resolveLocale(app.getLocale());
  preferences = await openPreferences(app.getPath("userData"));
  ipcMain.handle("select-file", handleFileSelect);
  ipcMain.handle("open-folder", handleFolderOpen);
  ipcMain.handle("list-index-images", (event, folders) => {
    if (
      !Array.isArray(folders) ||
      !folders.length ||
      !folders.every(
        (folder) => typeof folder === "string" && path.isAbsolute(folder)
      )
    ) {
      throw new TypeError("Expected absolute folder paths");
    }
    return listImageFiles(folders, undefined, true);
  });
  ipcMain.handle("get-img", getImageData);
  ipcMain.handle("open-img", handleImageOpen);
  ipcMain.handle("get-img-thumbnail", getThumbnail);
  ipcMain.handle("start-worker", async ({ sender }) => ({
    workerCount: await pool.start(getLanguages, modelProgressFor(sender)),
    ocrLanguages: getLanguages(),
  }));
  ipcMain.handle("terminate-worker", () => pool.stop());
  ipcMain.handle("process-img", (event, images) => pool.recognize(images));
  ipcMain.handle("search-text-in-app", (event, text) =>
    event.sender.findInPage(text)
  );
  ipcMain.handle("stop-search-text-in-app", (event) =>
    event.sender.stopFindInPage("clearSelection")
  );
  ipcMain.handle("increase-workers", () => pool.increase(getLanguages));
  ipcMain.handle("get-number-of-workers", () => pool.count);
  ipcMain.handle("get-settings", viewSettings);
  ipcMain.handle("set-ui-locale", async (event, uiPreference) => {
    if (!isUiPreference(uiPreference))
      throw new TypeError("Unsupported UI language");
    await preferences.update({ uiPreference });
    updateMenu();
    return viewSettings();
  });
  ipcMain.handle("set-ocr-languages", async ({ sender }, value) => {
    const ocrLanguages = normalizeOcrLanguages(value);
    const changed = await pool.configure(
      ocrLanguages,
      modelProgressFor(sender),
      () => preferences.update({ ocrLanguages })
    );
    return changed ? viewSettings() : null;
  });
  updateMenu();
  createWindow();
});

async function getThumbnail(event, imagePath) {
  if (!isAllowedImagePath(imagePath)) return null;
  const thumbnail = await nativeImage.createThumbnailFromPath(imagePath, {
    width: 300,
    height: 300,
  });
  return thumbnail.toDataURL();
}

async function handleImageOpen(event, imagePath) {
  if (!isAllowedImagePath(imagePath)) return;
  const error = await shell.openPath(imagePath);
  if (error) console.log(error);
}

async function handleFileSelect() {
  const { dialogs } = messages[viewSettings().uiLocale];
  const { filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: dialogs.selectImage,
    properties: ["openFile"],
    filters: [{ name: dialogs.images, extensions: IMAGE_EXTENSIONS }],
  });
  return filePaths[0];
}

async function handleFolderOpen() {
  const { dialogs } = messages[viewSettings().uiLocale];
  const { canceled, filePaths: folderPaths } = await dialog.showOpenDialog(
    mainWindow,
    {
      title: dialogs.selectFolders,
      properties: ["openDirectory", "multiSelections"],
    }
  );
  if (canceled) return null;
  const filesPaths = await listImageFiles(folderPaths);
  return { filesPaths, folderPaths };
}

async function getImageData(event, imagePath) {
  if (!isAllowedImagePath(imagePath)) return null;
  return readFile(imagePath);
}
