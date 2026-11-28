<template>
  <q-layout view="lHh Lpr lFf">
    <q-header
      class="text-white"
      style="
        background-color: rgb(38, 40, 40);
        border-bottom: 1px solid rgb(42, 55, 55);
      "
    >
      <q-toolbar>
        <q-toolbar-title>{{ $t("appName") }}</q-toolbar-title>
        <q-space />
        <q-btn
          round
          icon="settings"
          dense
          flat
          :aria-label="$t('settings.title')"
          @click="settingsOpen = true"
        >
          <q-tooltip>{{ $t("settings.title") }}</q-tooltip>
        </q-btn>
        <q-btn
          round
          icon="info"
          dense
          flat
          :aria-label="$t('home.help')"
          @click="openHelpPage"
        >
          <q-tooltip>{{ $t("home.help") }}</q-tooltip>
        </q-btn>
      </q-toolbar>
    </q-header>

    <SettingsDialog v-model="settingsOpen" />

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<style>
body {
  font-family: "Montserrat Alternates Regular";
  background-color: rgb(29, 32, 32);
  /* overflow: hidden; */
}

.q-drawer--left.q-drawer--bordered {
  border-right: 1px solid rgb(24, 32, 32);
}

::-webkit-scrollbar {
  width: 10px;
}
::-webkit-scrollbar-thumb {
  background: rgb(33, 43, 43);
  border-radius: 10px;
}

::-webkit-scrollbar-track {
  background: rgb(66, 68, 68);
}

/* Handle on hover */
::-webkit-scrollbar-thumb:hover {
  background: #646464;
}

#button_main {
  background-color: rgb(42, 55, 55);
  color: white;
  border: 1px solid rgb(24, 32, 32);
}
</style>

<script setup>
import { ref } from "vue";
import SettingsDialog from "../components/SettingsDialog.vue";

const settingsOpen = ref(false);

if (!window.indexedDb) {
  window.indexedDb = new Dexie("ImagesSearch");
  window.indexedDb.version(1).stores({
    pathsIndexed: "++id, uuid, processed_date, img_path, text_data",
  });
}

function openHelpPage() {
  window.open(
    "https://gist.github.com/VitalJeevanjot/3cb7921cfae09b99de98e04430fb8f85",
    "_blank"
  );
}
</script>
