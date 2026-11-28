<template>
  <q-dialog
    :model-value="modelValue"
    :persistent="settings.applyingOcr"
    @update:model-value="$emit('update:modelValue', $event)"
    @before-show="reset"
  >
    <q-card dark class="settings-card">
      <q-card-section class="row items-center">
        <div class="text-h6">{{ $t("settings.title") }}</div>
        <q-space />
        <q-btn
          v-close-popup
          flat
          round
          dense
          icon="close"
          :aria-label="$t('common.close')"
          :disable="settings.applyingOcr"
        />
      </q-card-section>

      <q-card-section class="q-gutter-md">
        <q-select
          :model-value="settings.uiPreference"
          :options="uiOptions"
          :label="$t('settings.uiLanguage')"
          :disable="savingUi"
          data-testid="ui-language"
          dark
          outlined
          emit-value
          map-options
          @update:model-value="changeUiLanguage"
        />
        <q-select
          v-model="selectedOcr"
          :options="ocrOptions"
          :label="$t('settings.ocrLanguages')"
          :disable="settings.scanning || settings.applyingOcr"
          data-testid="ocr-languages"
          dark
          outlined
          emit-value
          map-options
          multiple
          use-chips
        />
        <div v-if="settings.scanning" class="text-caption">
          {{ $t("settings.ocrBusy") }}
        </div>
        <div v-else class="text-caption">{{ $t("settings.ocrHint") }}</div>

        <OcrModelProgress v-if="settings.applyingOcr" />
      </q-card-section>

      <q-card-actions align="right">
        <q-btn
          flat
          :label="$t('common.apply')"
          :disable="!canApplyOcr"
          :loading="settings.applyingOcr"
          data-testid="apply-ocr"
          @click="changeOcrLanguages"
        />
      </q-card-actions>

      <template v-if="offerReindex">
        <q-separator dark />
        <q-card-section>
          <div class="text-subtitle1">{{ $t("settings.reindexTitle") }}</div>
          <div>{{ $t("settings.reindexHint") }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn
            flat
            :label="$t('settings.later')"
            @click="offerReindex = false"
          />
          <q-btn
            flat
            color="primary"
            :label="$t('settings.reindex')"
            @click="reindexSavedFolders"
          />
        </q-card-actions>
      </template>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { Notify } from "quasar";
import OcrModelProgress from "./OcrModelProgress.vue";
import { applyUiLocale } from "../boot/i18n";
import {
  languages,
  normalizeOcrLanguages,
  SYSTEM_LOCALE,
} from "../i18n/locales.mjs";
import { getSavedIndexes } from "../stores/indexes";
import { settings } from "../stores/settings";

defineProps({ modelValue: Boolean });
const emit = defineEmits(["update:modelValue"]);
const { t } = useI18n();
const router = useRouter();

const selectedOcr = ref([]);
const savingUi = ref(false);
const offerReindex = ref(false);
const uiOptions = computed(() => [
  { label: t("settings.systemDefault"), value: SYSTEM_LOCALE },
  ...languages.map(({ locale, name }) => ({ label: name, value: locale })),
]);
const ocrOptions = languages.map(({ ocr, name }) => ({
  label: name,
  value: ocr,
}));
const canApplyOcr = computed(
  () =>
    !settings.scanning &&
    !settings.applyingOcr &&
    selectedOcr.value.length > 0 &&
    normalizeOcrLanguages(selectedOcr.value).join("+") !==
      settings.ocrLanguages.join("+")
);

function reset() {
  selectedOcr.value = [...settings.ocrLanguages];
  offerReindex.value = false;
}

async function changeUiLanguage(preference) {
  savingUi.value = true;
  try {
    applyUiLocale(await window.imgSearchAPI.setUiLocale(preference));
  } catch (error) {
    console.error(error);
    Notify.create({ type: "negative", message: t("settings.saveFailed") });
  } finally {
    savingUi.value = false;
  }
}

async function changeOcrLanguages() {
  if (!canApplyOcr.value) return;
  settings.applyingOcr = true;
  settings.ocrDownload = null;
  offerReindex.value = false;
  try {
    const saved = await window.imgSearchAPI.setOcrLanguages([
      ...selectedOcr.value,
    ]);
    if (!saved) {
      Notify.create({ message: t("settings.ocrBusy") });
      return;
    }
    settings.ocrLanguages = saved.ocrLanguages;
    selectedOcr.value = [...saved.ocrLanguages];
    offerReindex.value = getSavedIndexes().length > 0;
  } catch (error) {
    console.error(error);
    Notify.create({ type: "negative", message: t("settings.ocrFailed") });
  } finally {
    settings.applyingOcr = false;
    settings.ocrDownload = null;
  }
}

function reindexSavedFolders() {
  emit("update:modelValue", false);
  router.push({ path: "/filesIndexing", query: { reindex: "all" } });
}
</script>

<style scoped>
.settings-card {
  width: 480px;
  max-width: calc(100vw - 40px);
}
</style>
