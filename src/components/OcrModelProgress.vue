<template>
  <div aria-live="polite">
    <div v-if="downloading" class="text-caption q-mb-xs">
      {{
        $t("settings.download", {
          language: modelName,
          percent: download.percent,
        })
      }}
    </div>
    <div v-else class="text-caption q-mb-xs">{{ $t("settings.prepare") }}</div>
    <q-linear-progress
      :indeterminate="!downloading"
      :value="(download?.percent ?? 0) / 100"
    />
  </div>
</template>

<script setup>
import { computed } from "vue";
import { languages } from "../i18n/locales.mjs";
import { settings } from "../stores/settings";

const download = computed(() => settings.ocrDownload);
const downloading = computed(
  () => download.value && download.value.percent < 100
);
const modelName = computed(
  () => languages.find(({ ocr }) => ocr === download.value?.language)?.name
);
</script>
