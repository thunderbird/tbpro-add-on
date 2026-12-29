<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';

import useSharingStore from '@send-frontend/apps/send/stores/sharing-store';
import AcceptAccessLink from '@send-frontend/apps/send/views/AcceptAccessLink.vue';
import ViewShare from '@send-frontend/apps/send/views/ViewShare.vue';

const sharingStore = useSharingStore();
const isViewShareReady = ref(false);

onBeforeUnmount(() => sharingStore.forgetUnstoredKeys());

function acceptAccessLinkComplete() {
  isViewShareReady.value = true;
}
</script>

<template>
  <template v-if="isViewShareReady">
    <ViewShare />
  </template>
  <template v-else>
    <AcceptAccessLink @accept-access-link-complete="acceptAccessLinkComplete" />
  </template>
</template>
