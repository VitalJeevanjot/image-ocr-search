import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createOcrPool } from "../src-electron/ocr-pool.mjs";
import { prepareModels } from "../src-electron/ocr-models.mjs";

test("a new OCR selection replaces the pool and also applies to added workers", async () => {
  const spawned = [];
  const pool = createOcrPool({
    prepareModels: async (codes) => codes.join("+"),
    createWorker: async (codes, modelPath) => {
      assert.equal(modelPath, codes.join("+"));
      const worker = {
        modelPath,
        closed: false,
        recognize: async () => ({ data: { text: modelPath } }),
        terminate: async () => {
          worker.closed = true;
        },
      };
      spawned.push(worker);
      return worker;
    },
  });
  let selection = ["eng"];
  assert.equal(await pool.configure(selection, undefined, () => {}), true);
  assert.equal(
    await pool.configure(["eng", "hin"], undefined, () => {
      selection = ["eng", "hin"];
    }),
    true
  );
  assert.ok(spawned[0].closed);

  assert.equal(await pool.start(() => selection), 4);
  assert.equal(
    await pool.configure(["fra"], undefined, () =>
      assert.fail("saved while scanning")
    ),
    false
  );
  assert.equal(await pool.increase(() => selection), 5);
  const batch = Array.from({ length: 5 }, (_, index) =>
    path.join(tmpdir(), `${index}.png`)
  );
  assert.deepEqual(await pool.recognize(batch), Array(5).fill("eng+hin"));
  await pool.stop();
  assert.equal(pool.count, 0);
  assert.ok(spawned.every((worker) => worker.closed));
});

test("English uses the bundled language and a failed download leaves no cache entry", async (context) => {
  const userData = await mkdtemp(path.join(tmpdir(), "ocr-models-test-"));
  context.after(() => rm(userData, { recursive: true, force: true }));
  const bundledPath = path.join(userData, "bundle");
  assert.equal(
    await prepareModels(["eng"], { bundledPath, userData }),
    bundledPath
  );

  context.mock.method(
    globalThis,
    "fetch",
    async () => new Response("truncated")
  );
  const progress = [];
  await assert.rejects(
    prepareModels(["fra"], {
      bundledPath,
      userData,
      onProgress: (update) => progress.push(update),
    }),
    /integrity verification/
  );
  assert.deepEqual(
    await readdir(path.join(userData, "ocr-models", "fast-4.1.0")),
    []
  );
  assert.deepEqual(progress, [{ language: "fra", percent: 0 }]);
});
