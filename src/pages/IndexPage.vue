<template>
  <q-page style="overflow: hidden">
    <div class="row q-ma-sm justify-center" id="container">
      <q-btn
        class="q-ma-sm q-px-sm"
        :label="$t('home.start')"
        dense
        flat
        icon="folder_open"
        id="button_main"
        @click="$router.push('/filesIndexing')"
      />
    </div>

    <div class="row justify-center q-pt-md">
      <SearchHistory />
    </div>
  </q-page>
</template>

<script>
import { defineComponent } from "vue";
import SearchHistory from "components/SearchHistory.vue";

export default defineComponent({
  name: "IndexPage",
  components: {
    SearchHistory,
  },
});
</script>
