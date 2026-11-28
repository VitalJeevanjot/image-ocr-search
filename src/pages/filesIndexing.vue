<template>
  <q-page padding>
    <q-page-sticky position="top-left" :offset="[18, 18]">
      <q-btn
        class="text-white self-center"
        dense
        flat
        icon="arrow_back"
        rounded
        :disable="stopping"
        :aria-label="$t('common.back')"
        @click="stopAndGoBack"
      />
    </q-page-sticky>

    <div class="row justify-center">
      <q-btn
        v-if="!running"
        icon="folder_open"
        id="button_main"
        round
        unelevated
        :disable="selecting || settings.applyingOcr"
        :aria-label="$t('index.pickFolders')"
        @click="pickFolders"
      >
        <q-tooltip>{{ $t("index.pickFolders") }}</q-tooltip>
      </q-btn>
      <q-btn
        v-if="folders.length"
        icon="content_paste"
        round
        unelevated
        size="sm"
        class="self-center q-ml-sm text-grey-2 bg-grey-10"
        :aria-label="$t('index.copyPaths')"
        @click="copyPaths"
      >
        <q-tooltip>{{ $t("index.copyPaths") }}</q-tooltip>
      </q-btn>
    </div>

    <div v-if="running" class="row justify-center q-mt-lg">
      <q-btn
        dense
        round
        size="0.5rem"
        icon="close"
        class="bg-red-9 text-white"
        :disable="stopping"
        :aria-label="$t('index.stop')"
        @click="stopAndGoBack"
      >
        <q-tooltip>{{ $t("index.stop") }}</q-tooltip>
      </q-btn>
    </div>
    <div class="row justify-center q-mt-xs">
      <q-circular-progress
        show-value
        class="text-white q-ma-md"
        :value="progress"
        size="90px"
        :thickness="0.2"
        color="grey-7"
        center-color="grey-9"
        track-color="transparent"
      >
        {{ progress }}%
      </q-circular-progress>
    </div>
    <div v-if="running" class="row justify-center q-mt-sm">
      <OcrModelProgress v-if="workerCount === 0" class="text-grey-4" />
      <q-spinner v-else color="grey-8" size="1rem" />
    </div>
    <div class="row justify-center q-mt-sm">
      <p class="text-caption text-grey-5">{{ processed }} / {{ total }}</p>
    </div>
    <div v-if="workerCount > 0" class="row justify-center q-mt-sm items-center">
      <span class="text-caption text-grey-1">{{
        $t("index.workers", { count: workerCount })
      }}</span>
      <q-btn
        class="text-white bg-grey-10 q-ml-sm"
        dense
        icon="add"
        squared
        :aria-label="$t('index.addWorker')"
        :disable="addingWorker || stopping"
        @click="increaseWorkers"
      />
    </div>
    <div
      v-for="folder in folders"
      :key="folder"
      class="row justify-center q-mt-sm"
    >
      <p class="text-caption self-center q-ml-sm text-grey">
        {{ $t("index.path", { path: folder }) }}
      </p>
    </div>
  </q-page>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { Notify, copyToClipboard } from "quasar";
import OcrModelProgress from "../components/OcrModelProgress.vue";
import { getIndexFolders, getSavedIndexes, saveIndex } from "../stores/indexes";
import { settings } from "../stores/settings";

const api = window.imgSearchAPI;
const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const folders = ref([]);
const total = ref(0);
const processed = ref(0);
const workerCount = ref(0);
const addingWorker = ref(false);
const selecting = ref(false);
const stopping = ref(false);
const running = ref(false);
const progress = computed(() =>
  total.value ? Math.floor((processed.value * 100) / total.value) : 0
);
let scanTask;
let leaving = false;

function notifyError(error, key, values) {
  console.error(error);
  Notify.create({ type: "negative", message: t(key, values ?? {}) });
}

async function copyPaths() {
  try {
    await copyToClipboard(folders.value.join("\n"));
    Notify.create({ message: t("common.copied") });
  } catch (error) {
    notifyError(error, "common.copyFailed");
  }
}

async function pickFolders() {
  if (selecting.value || running.value || settings.applyingOcr) return;
  selecting.value = true;
  try {
    const result = await api.openFolder();
    if (result && !leaving)
      startScan([{ folders: result.folderPaths, images: result.filesPaths }]);
  } catch (error) {
    notifyError(error, "index.scanFailed");
  } finally {
    selecting.value = false;
  }
}

async function stopAndGoBack() {
  if (leaving) return;
  leaving = true;
  stopping.value = true;
  await scanTask;
  router.back();
}

async function increaseWorkers() {
  addingWorker.value = true;
  try {
    workerCount.value = await api.increaseWorkerByOne();
  } catch (error) {
    notifyError(error, "index.scanFailed");
  } finally {
    addingWorker.value = false;
  }
}

function startScan(jobs) {
  if (!jobs.length || settings.scanning || settings.applyingOcr) return;
  running.value = true;
  settings.scanning = true;
  scanTask = scanJobs(jobs);
}

async function scanJobs(jobs) {
  processed.value = 0;
  total.value = 0;
  try {
    settings.ocrDownload = null;
    const started = await api.startWorker();
    settings.ocrDownload = null;
    workerCount.value = started.workerCount;
    settings.ocrLanguages = started.ocrLanguages;
    for (const job of jobs) {
      if (leaving) break;
      try {
        const paths = job.folders ?? (await getIndexFolders(job.index));
        const images = job.images ?? (await api.listIndexImages(paths));
        await scanFolder(paths, images, job.index);
      } catch (error) {
        notifyError(
          error,
          job.index ? "index.reindexFailed" : "index.scanFailed",
          { name: job.index?.name }
        );
      }
    }
  } catch (error) {
    notifyError(error, "index.scanFailed");
  } finally {
    try {
      await api.terminateWorker();
    } catch (error) {
      notifyError(error, "index.scanFailed");
    } finally {
      workerCount.value = 0;
      settings.ocrDownload = null;
      settings.scanning = false;
      running.value = false;
    }
  }
}

async function scanFolder(paths, images, existing) {
  folders.value = paths;
  total.value = images.length;
  processed.value = 0;
  if (leaving) return;

  const uuid = crypto.randomUUID();
  const date = new Date().toISOString();
  const details = {
    folders: paths,
    date,
    ocrLanguages: [...settings.ocrLanguages],
  };
  const table = window.indexedDb.pathsIndexed;
  if (!existing) saveIndex({ ...details, uuid, name: uuid });

  try {
    for (let offset = 0; offset < images.length && !leaving; ) {
      const batch = images.slice(offset, offset + workerCount.value);
      const texts = await api.processImg(batch);
      if (leaving) break;
      await table.bulkAdd(
        batch.map((img_path, i) => ({
          uuid,
          img_path,
          text_data: texts[i],
          processed_date: date,
        }))
      );
      offset += batch.length;
      processed.value = offset;
    }

    if (existing && !leaving) {
      await window.indexedDb.transaction("rw", table, async () => {
        await table.where("uuid").equals(existing.uuid).delete();
        await table.where("uuid").equals(uuid).modify({ uuid: existing.uuid });
      });
      saveIndex({ ...details, uuid: existing.uuid, name: existing.name });
    }
  } finally {
    if (existing) await table.where("uuid").equals(uuid).delete();
  }
}

watch(
  () => route.query.reindex,
  (request) => {
    if (typeof request !== "string" || route.path !== "/filesIndexing") return;
    const jobs = getSavedIndexes()
      .filter(({ uuid }) => request === "all" || uuid === request)
      .map((index) => ({ index }));
    void router.replace({ path: "/filesIndexing" });
    startScan(jobs);
  },
  { immediate: true }
);

onUnmounted(() => {
  leaving = true;
});
</script>
