import { isAllowedImagePath } from "./image-files.mjs";

const initialWorkerCount = 4;

export function createOcrPool({ createWorker, prepareModels }) {
  let workers = [];
  let modelPath;
  let active = false;
  let queue = Promise.resolve();

  function enqueue(operation) {
    const task = queue.then(operation);
    queue = task.catch(() => {});
    return task;
  }

  async function terminateWorkers(current) {
    await Promise.allSettled(current.map(async (worker) => worker.terminate()));
  }

  return {
    get count() {
      return active ? workers.length : 0;
    },

    configure(languages, onProgress, save) {
      return enqueue(async () => {
        if (active) return false;

        const nextPath = await prepareModels(languages, onProgress);
        const replacement = await createWorker(languages, nextPath);
        try {
          await save();
        } catch (error) {
          await terminateWorkers([replacement]);
          throw error;
        }

        const old = workers;
        workers = [replacement];
        modelPath = nextPath;
        await terminateWorkers(old);
        return true;
      });
    },

    start(getLanguages, onProgress) {
      return enqueue(async () => {
        if (active) throw new Error("OCR is already running");
        const languages = getLanguages();
        try {
          modelPath = await prepareModels(languages, onProgress);
          while (workers.length < initialWorkerCount) {
            workers.push(await createWorker(languages, modelPath));
          }
          active = true;
          return workers.length;
        } catch (error) {
          await terminateWorkers(workers);
          workers = [];
          throw error;
        }
      });
    },

    increase(getLanguages) {
      return enqueue(async () => {
        if (!active) return 0;
        workers.push(await createWorker(getLanguages(), modelPath));
        return workers.length;
      });
    },

    recognize(images) {
      return enqueue(async () => {
        if (
          !active ||
          !Array.isArray(images) ||
          images.length > workers.length
        ) {
          throw new Error("Invalid OCR batch");
        }
        const results = await Promise.allSettled(
          images.map(async (image, index) => {
            if (!isAllowedImagePath(image)) return "";
            const { data } = await workers[index].recognize(
              image,
              {},
              { text: true }
            );
            return data.text;
          })
        );
        return results.map((result) => {
          if (result.status === "rejected") throw result.reason;
          return result.value;
        });
      });
    },

    stop() {
      return enqueue(async () => {
        active = false;
        await terminateWorkers(workers);
        workers = [];
      });
    },
  };
}
