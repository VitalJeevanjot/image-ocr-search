<template>
  <q-page padding>
    <q-page-sticky position="top-left" :offset="[18, 18]">
      <q-btn
        class="text-white self-center"
        dense
        flat
        icon="arrow_back"
        rounded
        :aria-label="$t('common.back')"
        @click="$router.back()"
      />
    </q-page-sticky>

    <div class="row justify-center">
      <q-toggle
        v-model="isSearchByFileNameOn"
        icon="abc"
        @update:model-value="updateSearchStatus"
        :label="$t('search.byName')"
        style="color: white"
      >
        <q-tooltip class="text-subtitle1">{{
          $t("search.byNameHint")
        }}</q-tooltip>
      </q-toggle>
      <q-input
        v-model="search_text"
        :aria-label="$t('search.query')"
        @update:model-value="updateSearchStatus"
        @keyup.enter="
          inSearchMode == false ? searchImagesWithText() : clearSearchMode()
        "
        filled
        color="grey-8"
        dark
        dense
        style="min-width: 250px; width: 40vw"
        class="q-ml-md"
      ></q-input>
      <q-btn
        :icon="inSearchMode == false ? 'search' : 'close'"
        :aria-label="$t(inSearchMode ? 'search.clear' : 'search.run')"
        class="q-ml-sm bg-grey-8 text-white"
        round
        @click="
          inSearchMode == false ? searchImagesWithText() : clearSearchMode()
        "
      >
        <q-tooltip>{{
          $t(inSearchMode ? "search.clear" : "search.run")
        }}</q-tooltip>
      </q-btn>
    </div>
    <div class="row justify-center q-mt-xs">
      <span class="text-caption text-grey-3" v-if="inSearchMode">
        {{ $t("search.searching", { query: search_text }) }}</span
      >
    </div>

    <q-page-sticky position="top-right" :offset="[18, 18]" style="z-index: 1">
      <div
        style="
          background-color: rgb(42, 42, 42);
          padding: 5px;
          border-radius: 2px;
        "
      >
        <span class="text-white q-mr-md"
          >{{ currentPage + 1 }}
          <span v-if="totalResults > imagesPerPage"
            >({{ showingImagesInPage }})</span
          >
          / {{ totalPages }} ({{ totalResults }})</span
        >
        <q-btn
          class="text-white self-center bg-grey-10"
          dense
          icon="arrow_back"
          squared
          :aria-label="$t('search.previous')"
          :disable="currentPage <= 0"
          @click="decrementPage"
        />
        <q-btn
          class="text-white self-center bg-grey-10"
          dense
          icon="arrow_forward"
          squared
          :aria-label="$t('search.next')"
          :disable="currentPage + 1 >= totalPages"
          @click="incrementPage"
        />
        <q-btn
          class="text-white self-center bg-grey-10 q-ml-sm"
          dense
          icon="double_arrow"
          :aria-label="$t('search.jump')"
          squared
          @click="pageJumperDialog = true"
        />
      </div>
    </q-page-sticky>

    <div>
      <div class="row justify-center q-mt-lg">
        <div
          class="q-mx-md q-my-md"
          v-for="(path, index) in imagesPaths"
          :key="index"
        >
          <div class="container">
            <q-img
              class="self-start"
              :src="thumbnails[index]"
              :alt="nameOf(path)"
              @click="openImage(path)"
              style="height: 20vh; width: 20vw; border: 2px solid #efefef"
            />
            <q-btn
              class="text-white btn bg-grey-10"
              dense
              size="0.8rem"
              flat
              icon="info"
              :aria-label="$t('search.moreInfo')"
              rounded
              @click="openImageInfoDialog(index)"
              ><q-tooltip>{{ $t("search.moreInfo") }}</q-tooltip></q-btn
            >
          </div>
          <p
            style="width: 20vw; overflow-wrap: break-word"
            class="text-white q-pt-sm"
          >
            {{ nameOf(path) }}
          </p>
        </div>
      </div>
    </div>

    <q-dialog v-model="imageInfoDialog" persistent>
      <q-card dark style="min-width: 250px; width: 50vw">
        <q-card-section>
          <div class="row">
            <div class="text-subtitle1">{{ $t("search.ocrText") }}</div>
            <q-space />
            <q-btn
              flat
              round
              dense
              icon="close"
              :aria-label="$t('common.close')"
              color="grey-5 bg-grey-10"
              @click="closeImageInfoDialog"
            />
          </div>
        </q-card-section>
        <q-separator dark />
        <q-card-section class="q-pt-sm text-caption text-grey-6">
          {{ imagesPaths[currentIndex] }}
        </q-card-section>
        <q-separator dark />
        <q-card-section class="q-pt-md">
          <div class="row">
            <q-input
              v-model="search_local_text"
              :aria-label="$t('search.findInText')"
              @update:model-value="setTextStatus"
              @keyup.enter="highlightSearchedText"
              ref="local_search"
              filled
              color="grey-8"
              dark
              dense
              style="min-width: 250px; width: 10vw"
            ></q-input>
            <q-btn
              class="q-ml-sm text-white bg-grey-10 self-center"
              dense
              size="0.8rem"
              flat
              :icon="searchingLocalText ? 'close' : 'search'"
              :aria-label="
                $t(searchingLocalText ? 'search.clear' : 'search.findInText')
              "
              round
              @click="highlightSearchedText"
            />
          </div>
        </q-card-section>
        <q-card-section class="q-pt-xs">
          {{ textData[currentIndex] }}
        </q-card-section>
      </q-card>
    </q-dialog>

    <q-dialog v-model="pageJumperDialog" persistent>
      <q-card dark>
        <q-card-section>
          <div class="row">
            <div class="text-subtitle1">{{ $t("search.jump") }}</div>
            <q-space />
            <q-btn
              flat
              round
              dense
              class="q-ml-sm"
              icon="close"
              :aria-label="$t('common.close')"
              color="grey-5 bg-grey-10"
              @click="pageJumperDialog = false"
            />
          </div>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <div class="row">
            <q-input
              v-model="jumpToPageValue"
              :aria-label="$t('search.jump')"
              filled
              min="1"
              type="number"
              color="grey-8"
              dark
              dense
            ></q-input>
            <q-btn
              icon="auto_stories"
              :aria-label="$t('search.jump')"
              class="q-ml-sm bg-grey-8 text-white"
              round
              @click="jumpToPageFunction"
            >
              <q-tooltip>{{ $t("search.jump") }}</q-tooltip>
            </q-btn>
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<style scoped>
.container {
  position: relative;
}
.container .btn {
  position: absolute;
  transform: translate(-50%, -50%);
  -ms-transform: translate(-50%, -50%);
}
</style>

<script>
import { LocalStorage, Notify } from "quasar";
import { getSavedIndexes, selectedIndexKey } from "../stores/indexes";
import { DEFAULT_LOCALE, languages } from "../i18n/locales.mjs";
import { makeTextMatcher } from "../stores/ocr-search.mjs";
export default {
  name: "SearchFromImages",
  data() {
    return {
      search_text: "",
      search_local_text: "",
      imagesPerPage: 24,
      showingImagesInPage: 0,
      totalResults: 0,
      currentPage: 0,
      totalPages: 0,
      imagesPaths: [],
      thumbnails: [],
      textData: [],
      currentIndex: 0,
      imageInfoDialog: false,
      searchingLocalText: false,
      pageJumperDialog: false,
      jumpToPageValue: 1,
      searchRequest: 0,
      inSearchMode: false,
      isSearchByFileNameOn: false,
    };
  },
  methods: {
    setTextStatus(newVal) {
      if (!newVal) {
        this.searchingLocalText = false;
        window.imgSearchAPI.stopSearchTextInApp();
      }
    },
    updateSearchStatus() {
      if (this.inSearchMode == true) {
        this.inSearchMode = false;
      }
    },
    searchImagesWithText() {
      if (this.search_text.trim() == "") {
        this.clearSearchMode();
        return;
      }
      this.currentPage = 0;
      this.inSearchMode = true;
      this.getImagesData();
    },
    clearSearchMode() {
      this.currentPage = 0;
      this.search_text = "";
      this.inSearchMode = false;
      this.getImagesData();
    },
    jumpToPageFunction() {
      if (this.jumpToPageValue > this.totalPages) {
        this.currentPage = Math.max(0, this.totalPages - 1);
      } else if (this.jumpToPageValue < 1) {
        this.currentPage = 0;
      } else {
        this.currentPage = parseInt(this.jumpToPageValue) - 1;
      }
      this.jumpToPageValue = "";
      this.pageJumperDialog = false;
      this.getImagesData();
    },
    openImage(path) {
      window.imgSearchAPI.openImageInDefault(path);
    },
    openImageInfoDialog(index) {
      this.currentIndex = index;
      this.imageInfoDialog = true;
    },
    closeImageInfoDialog() {
      this.imageInfoDialog = false;
      this.searchingLocalText = false;
      window.imgSearchAPI.stopSearchTextInApp();
    },
    async highlightSearchedText() {
      if (!this.search_local_text || this.searchingLocalText == true) {
        window.imgSearchAPI.stopSearchTextInApp();
        this.searchingLocalText = false;
        return;
      }
      window.imgSearchAPI.searchTextInApp(this.search_local_text);
      this.searchingLocalText = true;
    },
    nameOf(filePath) {
      return filePath.split(/[\\/]/).pop();
    },
    async incrementPage() {
      this.currentPage++;
      await this.getImagesData();
    },
    async decrementPage() {
      this.currentPage--;
      await this.getImagesData();
    },
    async getImagesData() {
      const request = ++this.searchRequest;
      const uuid = LocalStorage.getItem(selectedIndexKey);
      if (!uuid) return;
      try {
        let rows = await window.indexedDb.pathsIndexed
          .where("uuid")
          .equals(uuid)
          .toArray();
        if (this.inSearchMode) {
          const byName = this.isSearchByFileNameOn;
          const index = getSavedIndexes().find((saved) => saved.uuid === uuid);
          const locales = languages
            .filter(({ ocr }) => !byName && index?.ocrLanguages?.includes(ocr))
            .map(({ locale }) => locale);
          const matches = makeTextMatcher(
            this.search_text,
            locales.length
              ? locales
              : [byName ? this.$i18n.locale : DEFAULT_LOCALE]
          );
          rows = rows.filter(({ img_path, text_data }) =>
            matches(byName ? img_path : text_data)
          );
        }
        const start = this.currentPage * this.imagesPerPage;
        const page = rows.slice(start, start + this.imagesPerPage);
        const thumbnails = await Promise.all(
          page.map(({ img_path }) =>
            window.imgSearchAPI.getImageThumbnail(img_path).catch(() => null)
          )
        );
        if (request !== this.searchRequest) return;
        this.imagesPaths = page.map(({ img_path }) => img_path);
        this.textData = page.map(({ text_data }) => text_data);
        this.thumbnails = thumbnails;
        this.totalResults = rows.length;
        this.totalPages = Math.max(
          1,
          Math.ceil(rows.length / this.imagesPerPage)
        );
        this.showingImagesInPage = page.length;
      } catch (error) {
        console.error(error);
        if (request === this.searchRequest) {
          Notify.create({
            type: "negative",
            message: this.$t("search.failed"),
          });
        }
      }
    },
  },
  watch: {
    "$i18n.locale"() {
      if (this.inSearchMode) this.getImagesData();
    },
  },
  async mounted() {
    await this.getImagesData();
  },
};
</script>
