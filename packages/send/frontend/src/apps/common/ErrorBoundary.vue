<script setup>
import { useL10n } from '@send-frontend/l10n';
import { onErrorCaptured, ref } from 'vue';
import FeedbackBox from './FeedbackBox.vue';
import Modal from './ModalComponent.vue';

const { t } = useL10n();
const hasError = ref(false);
const error = ref(null);

onErrorCaptured((err) => {
  // We explicitly check for DEBUG mode to decide whether to display the error or log it to the console.
  const shouldDisplayError = import.meta.env.DEBUG;
  hasError.value = true;
  error.value = err;
  return shouldDisplayError;
});

const reload = () => {
  hasError.value = false;
  error.value = null;
};
</script>

<template>
  <div>
    <Modal v-if="hasError" @close="reload">
      <p>{{ t('send-error-boundary', { message: error.message }) }}</p>
      <FeedbackBox />
    </Modal>
    <div v-else>
      <slot></slot>
    </div>
  </div>
</template>
