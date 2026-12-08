<script setup lang="ts">
import { useClientGate } from '@send-frontend/composables/useClientGate';
import { useL10n } from '@send-frontend/l10n';
import { CLIENT_GATE_WAIT_MS } from '@send-frontend/lib/const';
import * as Sentry from '@sentry/vue';
import { PrimaryButton } from '@thunderbirdops/services-ui';
import { usePreferredDark } from '@vueuse/core';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useConfigStore } from '../send/stores/config-store';
import FeedbackBox from './FeedbackBox.vue';
import LoadingComponent from './LoadingComponent.vue';

const emit = defineEmits<{ blocked: []; unblocked: [] }>();

// Inside Thunderbird (popup, management page or a tab) the fix is updating
// Thunderbird and its add-ons; in a browser it is reloading the page.
const { t } = useL10n();
const { isThunderbirdHost, isDev } = useConfigStore();
const prefersDark = usePreferredDark();
const { gate, clientVersion, error, isPending } = useClientGate();
const showInstructions = ref(false);

// The app waits for the first settings response so a `block` never flashes the
// UI before replacing it, but at most CLIENT_GATE_WAIT_MS. After that, only a
// resolved `block` replaces the app; a failed request renders it (and is
// reported below).
const waitedTooLong = ref(false);
const waitTimer = setTimeout(() => {
  waitedTooLong.value = true;
}, CLIENT_GATE_WAIT_MS);
onBeforeUnmount(() => clearTimeout(waitTimer));
const isWaiting = computed(() => isPending.value && !waitedTooLong.value);
const isBlocked = computed(() => gate.value.action === 'block');
watch(
  isBlocked,
  (blocked, wasBlocked) => {
    if (blocked) emit('blocked');
    else if (wasBlocked) emit('unblocked');
  },
  { immediate: true }
);
const isLocalCertError = computed(
  () => isDev && Boolean(error.value?.message?.includes('Failed to fetch'))
);
// A failed gate check is not shown to the user (the app still works without
// it) but it must not be silent either: report it so a broken settings
// endpoint shows up in Sentry.
watch(
  error,
  (failure) => {
    if (failure && !isLocalCertError.value) {
      Sentry.captureException(failure, { tags: { feature: 'client-gate' } });
    }
  },
  { immediate: true }
);

const defaultTitle = computed(() =>
  t(
    isThunderbirdHost
      ? 'send-gate-block-title-thunderbird'
      : 'send-gate-block-title-reload'
  )
);
const defaultMessage = computed(() =>
  t(
    isThunderbirdHost
      ? 'send-gate-block-message-addon'
      : 'send-gate-block-message-web'
  )
);
const versionsText = computed(() =>
  gate.value.minVersion
    ? t('send-gate-version-required', {
        version: clientVersion,
        minVersion: gate.value.minVersion,
      })
    : t('send-gate-version-current', { version: clientVersion })
);

const reload = () => {
  window.location.reload();
};
const toggleInstructions = () => {
  showInstructions.value = !showInstructions.value;
};
</script>

<template>
  <LoadingComponent v-if="isWaiting" data-testid="client-gate-loading" />

  <section
    v-else-if="isBlocked"
    class="client-gate-block"
    :class="{ dark: prefersDark }"
    role="alert"
    data-testid="force-update-banner"
  >
    <h2 class="title" data-testid="client-gate-title">
      {{ gate.title ?? defaultTitle }}
    </h2>
    <p class="description emphasis" data-testid="client-gate-message">
      {{ gate.message ?? defaultMessage }}
    </p>

    <template v-if="isThunderbirdHost">
      <PrimaryButton
        data-testid="client-gate-how-to-update"
        :aria-expanded="showInstructions"
        @click="toggleInstructions"
      >
        {{ t('send-gate-how-to-update') }}
      </PrimaryButton>
      <ol
        v-if="showInstructions"
        class="instructions"
        data-testid="client-gate-instructions"
      >
        <li>{{ t('send-gate-step-about') }}</li>
        <li>{{ t('send-gate-step-addons') }}</li>
        <li>{{ t('send-gate-step-restart') }}</li>
      </ol>
    </template>
    <template v-else>
      <p class="versions" data-testid="client-gate-versions">
        {{ versionsText }}
      </p>
      <PrimaryButton data-testid="refresh-button" @click="reload">
        {{ t('send-gate-reload') }}
      </PrimaryButton>
    </template>

    <FeedbackBox />
  </section>

  <template v-else>
    <p v-if="isLocalCertError" class="dev-hint" data-testid="error">
      Make sure you accept the self signed cert to use this app locally. You can
      <a href="https://localhost:8088/">do it here</a>.
    </p>
    <slot></slot>
  </template>
</template>

<style scoped>
.client-gate-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  box-sizing: border-box;
  width: 100%;
  max-width: 40rem;
  margin: 1rem auto;
  padding: 1.5rem;
  border: 1px solid var(--colour-danger-default);
  border-left-width: 4px;
  border-radius: 8px;
  background: var(--colour-danger-soft);
  color: var(--colour-neutral-900);
  font-family: Inter, sans-serif;
}

/* Same approach as NavBar: services-ui dark tokens only apply under html.dark. */
.client-gate-block.dark {
  --colour-danger-soft: #7f1d1d;
  --colour-danger-default: #fee2e2;
  --colour-neutral-900: #eeeef0;
}

.title {
  margin: 0;
  font-family: Metropolis, sans-serif;
  font-size: 20px;
  font-weight: 500;
  line-height: 1.2;
  color: var(--colour-danger-default);
}

.description,
.versions,
.instructions {
  margin: 0;
  font-size: 14px;
  line-height: 1.4;
}

.emphasis,
.versions {
  font-weight: 600;
}

.instructions {
  padding-left: 1.25rem;
  list-style: decimal;
}

.dev-hint {
  padding: 1rem;
  background: var(--colour-warning-soft);
  color: var(--colour-neutral-900);
}
</style>
