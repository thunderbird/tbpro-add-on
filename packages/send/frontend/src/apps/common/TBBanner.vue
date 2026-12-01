<script lang="ts" setup>
import { useL10n } from '@send-frontend/l10n';
import { useConfigStore } from '../send/stores/config-store';

const { t } = useL10n();
const { isProd } = useConfigStore();
</script>

<template>
  <!-- We invert the icon on non production environments -->
  <img
    src="./banner.svg"
    :alt="t('send-banner-image')"
    :class="{ inverted: !isProd }"
  />
</template>

<style scoped>
.inverted {
  filter: invert(1);
}
</style>
