<template>
  <div
    style="
      overflow-y: scroll;
      width: 72vw;
      height: 75vh;
      border: rgba(255, 255, 255, 0.5) 2px solid;
      border-radius: 10px;
      background-color: #111414;
    "
  >
    <p class="text-subtitle1 q-ma-sm text-white">
      {{ $t("home.indexed", { count: stored_paths.length }) }}
    </p>
    <div
      class="row justify-center"
      v-for="value in stored_paths"
      :key="value.uuid"
    >
      <q-card
        class="q-ma-sm"
        style="
          min-width: 220px;
          min-height: 80px;
          width: 70vw;
          border-radius: 25px;
          background-color: #2a3737;
          color: white;
        "
      >
        <q-card-section
          >{{ value.name }}
          <q-btn
            dense
            round
            icon="edit"
            @click="openRenameDialog(value)"
            class="bg-grey-10 q-ml-sm"
            size="0.5rem"
            :aria-label="$t('home.rename')"
            ><q-tooltip>{{ $t("home.rename") }}</q-tooltip></q-btn
          ></q-card-section
        >
        <p class="q-ml-md text-grey-5 text-caption">
          {{ displayDate(value.date) }}
        </p>
        <q-card-actions align="right">
          <q-btn
            flat
            style="border: black 2px solid"
            class="text-black bg-grey-3"
            round
            @click="goToImageSearch(value)"
            icon="image_search"
            :aria-label="$t('home.searchIndex')"
          >
            <q-tooltip>{{ $t("home.searchIndex") }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            round
            icon="refresh"
            class="text-white q-ml-md"
            :disable="settings.applyingOcr || settings.scanning"
            :aria-label="$t('settings.reindexOne')"
            @click="reindex(value.uuid)"
          >
            <q-tooltip>{{ $t("settings.reindexOne") }}</q-tooltip>
          </q-btn>
          <q-btn
            flat
            dense
            style="border: black 2px solid"
            class="text-white bg-red q-ml-md"
            round
            icon="remove"
            :aria-label="$t('home.deleteIndex')"
            @click="askToRemoveIndexedData(value)"
          >
            <q-tooltip>{{ $t("home.deleteIndex") }}</q-tooltip>
          </q-btn>
        </q-card-actions>
      </q-card>
    </div>
  </div>

  <q-dialog v-model="askForDeletionDialog">
    <q-card dark style="min-width: 250px; width: 50vw">
      <q-card-section>
        <div class="row">
          <div class="text-subtitle1">{{ $t("home.deleteTitle") }}</div>
          <q-space />
          <q-btn
            flat
            round
            dense
            icon="close"
            :aria-label="$t('common.close')"
            color="grey-5 bg-grey-10"
            @click="closeAskForDeletionDialog"
          />
        </div>
      </q-card-section>
      <q-separator dark />
      <q-card-section class="q-pt-sm text-caption text-white">
        {{ uuidToDelete }}
      </q-card-section>
      <q-separator dark />
      <q-card-section
        class="q-pt-sm text-caption text-white"
        style="white-space: pre-line"
      >
        {{ pathsToDelete }}
      </q-card-section>
      <q-separator dark />
      <q-card-section>
        <div class="row">
          <q-space />
          <q-btn
            class="q-ml-sm text-white bg-red self-center"
            dense
            size="0.8rem"
            flat
            icon="delete"
            :aria-label="$t('home.deleteIndex')"
            round
            @click="deleteUUID"
          />
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>

  <q-dialog v-model="renameIndexedDataDialog" persistent>
    <q-card dark>
      <q-card-section>
        <div class="row">
          <div class="text-subtitle1">{{ nameSelectedForRename }}</div>
          <q-space />
          <q-btn
            flat
            round
            dense
            class="q-ml-sm"
            icon="close"
            :aria-label="$t('common.close')"
            color="grey-5 bg-grey-10"
            @click="renameIndexedDataDialog = false"
          />
        </div>
        <div class="row">
          <div class="text-caption">
            {{ $t("home.renameIndex", { name: uuidSelectedForRename }) }}
          </div>
        </div>
      </q-card-section>

      <q-card-section class="q-pt-none">
        <div class="row">
          <q-input
            v-model="add_a_name_text"
            :aria-label="$t('home.rename')"
            filled
            color="grey-8"
            dark
            dense
          ></q-input>
          <q-btn
            icon="edit"
            :aria-label="$t('home.rename')"
            class="q-ml-sm bg-grey-8 text-white"
            round
            @click="renameIndexedData"
          >
            <q-tooltip>{{ $t("home.rename") }}</q-tooltip>
          </q-btn>
        </div>
      </q-card-section>
    </q-card>
  </q-dialog>
</template>

<style scoped>
::-webkit-scrollbar {
  width: 15px;
}
::-webkit-scrollbar-thumb {
  background: #2a3737;
  border-radius: 5px;
}

::-webkit-scrollbar-track {
  background: rgb(113, 117, 117);
  border-radius: 5px;
}

/* Handle on hover */
::-webkit-scrollbar-thumb:hover {
  background: #354444;
}

#button_main {
  background-color: rgb(42, 55, 55);
  color: white;
  border: 1px solid rgb(24, 32, 32);
}
</style>
<script>
import { LocalStorage, Notify } from "quasar";
import {
  getSavedIndexes,
  removeIndex,
  saveIndex,
  selectedIndexKey,
} from "../stores/indexes";
import { settings } from "../stores/settings";

export default {
  data() {
    return {
      settings,
      stored_paths: getSavedIndexes(),
      askForDeletionDialog: false,
      uuidToDelete: null,
      pathsToDelete: "",
      renameIndexedDataDialog: false,
      uuidSelectedForRename: null,
      nameSelectedForRename: null,
      add_a_name_text: "",
    };
  },
  methods: {
    displayDate(value) {
      const date = new Date(value);
      return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString(this.$i18n.locale);
    },
    openRenameDialog(index) {
      this.uuidSelectedForRename = index.uuid;
      this.nameSelectedForRename = index.name;
      this.add_a_name_text = "";
      this.renameIndexedDataDialog = true;
    },
    renameIndexedData() {
      const index = this.stored_paths.find(
        ({ uuid }) => uuid === this.uuidSelectedForRename
      );
      const name = this.add_a_name_text.trim();
      if (index && name) {
        saveIndex({ ...index, name });
        this.stored_paths = getSavedIndexes();
      }
      this.renameIndexedDataDialog = false;
    },
    goToImageSearch(index) {
      LocalStorage.set(selectedIndexKey, index.uuid);
      this.$router.push("/filesSearch");
    },
    reindex(uuid) {
      this.$router.push({ path: "/filesIndexing", query: { reindex: uuid } });
    },
    askToRemoveIndexedData(index) {
      this.uuidToDelete = index.uuid;
      this.pathsToDelete = index.folders?.join("\n") ?? index.legacyPaths;
      this.askForDeletionDialog = true;
    },
    closeAskForDeletionDialog() {
      this.askForDeletionDialog = false;
    },
    async deleteUUID() {
      try {
        await window.indexedDb.pathsIndexed
          .where("uuid")
          .equals(this.uuidToDelete)
          .delete();
        removeIndex(this.uuidToDelete);
        this.stored_paths = getSavedIndexes();
      } catch (error) {
        console.error(error);
        Notify.create({
          type: "negative",
          message: this.$t("home.deleteFailed"),
        });
      }
      this.askForDeletionDialog = false;
    },
  },
};
</script>
