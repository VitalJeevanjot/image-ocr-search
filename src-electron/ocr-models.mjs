import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

// Git blob IDs and sizes for tessdata_fast 4.1.0, pinned to its release commit.
const revision = "65727574dfcd264acbb0c3e07860e4e9e9b22185";
const fastModels = {
  chi_sim: ["388bac276d033d06e5ed5ba7a7ad14ae58f97dab", 2469156],
  deu: ["97ed7b2b60f2771c07040660ef0f6daf596dc7bf", 1525436],
  fra: ["d9e2b2160be0d1ca3b8f1bf2730fae476ef3b4a6", 1130365],
  hin: ["a8f0aaec09378115b12a2c6287c57695d082aea2", 1122751],
  ind: ["3013f50cd2af9aceca00e865ed889144865f0848", 1122661],
  ita: ["edbffbe0e51892b240630b5eeabededa7e7c9c4f", 2701314],
  jpn: ["c4178f89991bde90b7fdc647e3e1901868423bd0", 2471260],
  kor: ["60986d44497689f3abace0b148199476d93292e1", 1677415],
  nld: ["53ce95a9c2488a9a0228939944a184157373d0ae", 6050296],
  pol: ["2382f568f0ce0c4c0a7f4380a291255514e5e97f", 4765518],
  por: ["e9f373e95c66b4bf557c263721ef31f78e5bc301", 1982756],
  rus: ["b146cb2263acbc6383f8e92ea0ce759537687bb8", 3861738],
  spa: ["72e901f13ca52cfe34cf239a368b9ed3c0ddaf26", 2294433],
  tur: ["1f0b331ef29f50ceb7c44da58e38c7ec42314d0a", 4550554],
};

async function exists(file) {
  try {
    const entry = await stat(file);
    return entry.isFile() && entry.size > 0;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return false;
  }
}

async function downloadModel(language, output, onProgress) {
  const [checksum, total] = fastModels[language];
  const source = `https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/${revision}/${language}.traineddata`;
  const response = await fetch(source, {
    redirect: "error",
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok || !response.body) {
    throw new Error(
      `OCR model ${language} request failed (${response.status})`
    );
  }

  let received = 0;
  let lastPercent = -1;
  const hash = createHash("sha1").update(`blob ${total}\0`);
  const report = (percent) => {
    if (percent === lastPercent) return;
    lastPercent = percent;
    onProgress({ language, percent });
  };
  report(0);
  const verify = new Transform({
    transform(chunk, encoding, callback) {
      received += chunk.length;
      if (received > total) {
        callback(new Error(`OCR model ${language} exceeded its expected size`));
        return;
      }
      hash.update(chunk);
      report(Math.min(99, Math.floor((received * 100) / total)));
      callback(null, chunk);
    },
    flush(callback) {
      if (received !== total || hash.digest("hex") !== checksum) {
        callback(
          new Error(`OCR model ${language} failed integrity verification`)
        );
        return;
      }
      callback();
    },
  });
  await pipeline(
    Readable.fromWeb(response.body),
    verify,
    createGzip(),
    createWriteStream(output, { flags: "wx" })
  );
  report(100);
}

export async function prepareModels(
  languages,
  { bundledPath, userData, onProgress = () => {} }
) {
  if (languages.length === 1 && languages[0] === "eng") return bundledPath;

  const cacheDir = path.join(userData, "ocr-models", "fast-4.1.0");
  await mkdir(cacheDir, { recursive: true });
  for (const language of languages) {
    if (language !== "eng" && !Object.hasOwn(fastModels, language)) {
      throw new Error("Unsupported OCR model");
    }
    const model = path.join(cacheDir, `${language}.traineddata.gz`);
    if (await exists(model)) continue;

    const pending = `${model}.${randomUUID()}.part`;
    try {
      if (language === "eng") {
        await copyFile(path.join(bundledPath, "eng.traineddata.gz"), pending);
      } else {
        await downloadModel(language, pending, onProgress);
      }
      await rename(pending, model);
    } finally {
      await rm(pending, { force: true });
    }
  }
  return cacheDir;
}
