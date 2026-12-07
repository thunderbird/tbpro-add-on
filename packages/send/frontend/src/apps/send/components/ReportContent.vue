<script setup lang="ts">
import { ANALYTICS_EVENTS } from '@send-frontend/lib/analytics/events';
import { useL10n } from '@send-frontend/l10n';
import L10nHtml from '@send-frontend/l10n/L10nHtml';
import useApiStore from '@send-frontend/stores/api-store';
import useMetricsStore from '@send-frontend/stores/metrics';
import { ref } from 'vue';
import { FolderResponse } from '../stores/folder-store.types';

type ReportProps = {
  uploadId: string;
  containerId: FolderResponse['id'];
};

const { t } = useL10n();
const { api } = useApiStore();
const { metrics } = useMetricsStore();

const hasClicked = ref(false);
const hasReported = ref(false);

async function reportContent({ uploadId, containerId }: ReportProps) {
  console.log('reporting content', { uploadId, containerId });
  await api.call(`containers/${containerId}/report`, { uploadId }, 'POST');
  metrics.capture(ANALYTICS_EVENTS.CONTENT_REPORT_COMPLETED, {
    upload_id: uploadId,
    container_id: containerId,
  });

  hasReported.value = true;
  setTimeout(() => {
    location.reload();
  }, 2000);
}

function handleClickReport({ uploadId, containerId }: ReportProps) {
  metrics.capture(ANALYTICS_EVENTS.CONTENT_REPORT_STARTED, {
    upload_id: uploadId,
    container_id: containerId,
  });
  hasClicked.value = true;
}

async function markAsSuspicious({ uploadId }: ReportProps) {
  metrics.capture(ANALYTICS_EVENTS.CONTENT_REPORT_FLAGGED);
  await api.call('uploads/report', { uploadId }, 'POST');
  hasReported.value = true;
  setTimeout(() => {
    location.reload();
  }, 2000);
}
defineProps<ReportProps>();
</script>

<template>
  <div class="report-section">
    <div v-if="hasReported" class="report-message">
      <p>{{ t('send-report-thanks') }}</p>
    </div>
    <div v-else>
      <div v-if="!hasClicked" class="report-content">
        <p class="report-text">
          {{ t('send-report-question') }}
          <a
            class="link"
            @click.prevent="handleClickReport({ uploadId, containerId })"
          >
            {{ t('send-report-link') }}</a
          ><span class="transparent">transparent text</span>
        </p>
      </div>
      <div v-else class="report-content">
        <p class="report-text">
          <L10nHtml
            id="send-report-confirm"
            :links="{
              report: {
                class: 'link',
                href: '#',
                onClick: (event: Event) => {
                  event.preventDefault();
                  reportContent({ uploadId, containerId });
                },
              },
            }"
          />
          <!--This is a temporary pre-MVP way for us to test suspicious files  -->
          <span
            class="link transparent"
            @click.prevent="markAsSuspicious({ uploadId, containerId })"
          >
            transparent text</span
          >
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.report-section {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--colour-surface-border);
}

.report-message {
  color: var(--colour-ti-base);
  font-size: 0.9375rem;
}

.report-message p {
  margin: 0;
}

.report-content {
  display: flex;
}

.report-text {
  color: var(--colour-ti-secondary);
  font-size: 0.9375rem;
  margin: 0;
}

/* L10nHtml renders the confirm link outside this component's scope. */
.link,
.report-text :deep(a) {
  color: var(--colour-ti-highlight);
  text-decoration: none;
  cursor: pointer;
}

.link:hover,
.report-text :deep(a:hover) {
  text-decoration: underline;
}

.transparent {
  color: transparent;
}
</style>
