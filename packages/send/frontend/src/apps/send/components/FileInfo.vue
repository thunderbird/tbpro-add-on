<script setup lang="ts">
import useFolderStore from '@send-frontend/apps/send/stores/folder-store';
import useSharingStore from '@send-frontend/apps/send/stores/sharing-store';
import { useL10n } from '@send-frontend/l10n';
import { computed, ref, watch } from 'vue';

import DeleteModal from '@send-frontend/apps/common/modals/DeleteModal.vue';
import DeleteConfirmation from '@send-frontend/apps/send/components/DeleteConfirmation.vue';
import FileAccessLinksList from '@send-frontend/apps/send/components/FileAccessLinksList.vue';
import NewAccessLink from '@send-frontend/apps/send/components/NewAccessLink.vue';
import Btn from '@send-frontend/apps/send/elements/BtnComponent.vue';
import FileNameForm from '@send-frontend/apps/send/elements/FileNameForm.vue';
import {
  ExpirationOption,
  formatBytes,
  getExpirationDate,
} from '@send-frontend/lib/utils';
import {
  IconDownload,
  IconEye,
  IconEyeOff,
  IconLink,
  IconTrash,
  IconX,
} from '@tabler/icons-vue';
import { useClipboard, useDebounceFn } from '@vueuse/core';
import { useModal, useModalSlot } from 'vue-final-modal';
import { trpc } from '@send-frontend/lib/trpc';
import { useMutation } from '@tanstack/vue-query';

const { t } = useL10n();
const folderStore = useFolderStore();
const sharingStore = useSharingStore();

function closePanel() {
  folderStore.clearSelection();
}

async function onDeleteConfirm() {
  await folderStore.deleteItem(
    folderStore.selectedFile.id,
    folderStore.rootFolder.id
  );
}

const { open: openDeleteModal, close: closeDeleteModal } = useModal({
  component: DeleteModal,
  attrs: {
    get title() {
      return t('send-files-delete-file-title');
    },
  },
  slots: {
    default: useModalSlot({
      component: DeleteConfirmation,
      attrs: {
        closefn: () => closeDeleteModal(),
        confirm: onDeleteConfirm,
        get itemName() {
          return folderStore.selectedFile?.name || '';
        },
        itemType: 'file',
      },
    }),
  },
});

const showRenameForm = ref(false);

const password = ref('');
const selectedExpiration = ref<ExpirationOption>('14days');
const customDateTime = ref('');
const accessUrl = ref('');
const showPassword = ref(false);
const clipboard = useClipboard();
const isLoading = ref(false);

const canDisplay = computed(() => {
  return folderStore?.selectedFile?.upload?.reported !== true;
});

// A newly created link belongs to the file it was created for; do not keep
// showing it once the user selects a different file.
watch(
  () => folderStore.selectedFile?.id,
  () => {
    accessUrl.value = '';
  }
);

const { mutate } = useMutation({
  mutationKey: ['markAccessLinkAsPasswordless'],
  mutationFn: async ({ linkId }: { linkId: string }) => {
    await trpc.markAccessLinkAsPasswordless.mutate({
      linkId,
    });
  },
  onError: (error) => {
    // Display-only failure: the link itself works, it just stays listed as
    // password-protected until the flag is corrected.
    console.error('Could not mark access link as passwordless', error);
  },
});

const refreshAccessLinks = useDebounceFn(async () => {
  await sharingStore.fetchFileAccessLinks(folderStore.selectedFile.uploadId);
}, 1000);

async function shareIndividualFile() {
  isLoading.value = true;
  const url = await sharingStore.shareItems(
    [folderStore.selectedFile],
    password.value,
    getExpirationDate(selectedExpiration.value, customDateTime.value)
  );

  if (!url) {
    console.error('Could not create access link');
    return;
  }

  if (!password.value.length) {
    // Tell the backend this link is passwordless. `url` is the full shareable
    // URL (…/share/<id>#<secret>); the server only ever needs the bare id.
    const linkId = url.split('/').pop()?.split('#')[0] || '';
    mutate({ linkId });
  }

  // The full URL is shown once (see NewAccessLink) and copied to the
  // clipboard. It is never sent to the server: for a link created without
  // a password the secret exists only in the fragment of this URL.
  accessUrl.value = url;
  clipboard.copy(url);

  await refreshAccessLinks();
  isLoading.value = false;
}

/*
Note about shareOnly containers.
- if this file is in a shareOnly Container, show the sharing controls here (because the Container was only created for the purpose of sharing this Item)
- TODO: decide what to do if there were multiple Items shared via the same shareOnly Container.
*/
</script>

<template>
  <section v-if="!canDisplay">
    {{ t('send-files-reported') }}
  </section>

  <div
    v-if="folderStore.selectedFile && canDisplay"
    class="flex flex-col gap-6 h-full"
  >
    <!-- info -->
    <header class="flex flex-col items-center w-full min-w-0">
      <button
        class="self-end -mt-1 -mr-1 p-1 text-gray-500 hover:text-gray-800"
        data-testid="close-file-info"
        :aria-label="t('send-files-close-file-info')"
        @click="closePanel"
      >
        <IconX class="w-5 h-5" />
      </button>
      <img src="@send-frontend/apps/send/assets/file.svg" class="w-20 h-20" />
      <div class="font-semibold pt-4 w-full text-center break-words">
        <span
          v-if="!showRenameForm"
          class="cursor-pointer"
          @click="showRenameForm = true"
        >
          {{ folderStore.selectedFile.name }}
        </span>
        <FileNameForm
          v-if="showRenameForm"
          @rename-complete="showRenameForm = false"
        />
      </div>
      <div class="text-xs">
        {{ formatBytes(folderStore.selectedFile.upload.size) }}
      </div>
    </header>
    <section class="form-section">
      <label class="form-label">
        <span class="label-text">{{ t('send-share-expiration-label') }}</span>
        <select
          :value="selectedExpiration"
          @change="
            selectedExpiration = ($event.target as HTMLSelectElement)
              .value as ExpirationOption
          "
        >
          <option value="never">
            {{ t('send-upload-expiration-never') }}
          </option>
          <option value="24hours">
            {{ t('send-upload-expiration-hours', { count: 24 }) }}
          </option>
          <option value="14days">
            {{ t('send-upload-expiration-days-default', { count: 14 }) }}
          </option>
          <option value="30days">
            {{ t('send-upload-expiration-days', { count: 30 }) }}
          </option>
          <option value="custom">
            {{ t('send-share-expiration-custom') }}
          </option>
        </select>
        <input
          v-if="selectedExpiration === 'custom'"
          v-model="customDateTime"
          type="datetime-local"
        />
      </label>
      <label class="form-label password-field">
        <span class="label-text">{{ t('send-share-password-label') }}</span>
        <input
          v-model="password"
          data-testid="password-input"
          :type="showPassword ? 'text' : 'password'"
        />
        <button
          class="toggle-password"
          @click.prevent="showPassword = !showPassword"
        >
          <IconEye v-if="showPassword" class="icon" />
          <IconEyeOff v-else class="icon" />
        </button>
      </label>
    </section>
    <Btn
      class="create-button"
      data-testid="create-share-link"
      @click="shareIndividualFile"
    >
      <div v-if="isLoading">
        <p>{{ t('send-share-creating') }}</p>
      </div>
      <div v-else class="flex justify-center items-center gap-2">
        <span>{{ t('send-share-button-create-link') }}</span>
        <IconLink class="icon" />
      </div>
    </Btn>

    <NewAccessLink
      v-if="accessUrl"
      :url="accessUrl"
      :has-password="!!password"
    />

    <FileAccessLinksList
      v-if="folderStore?.selectedFile?.id"
      :upload-id="folderStore.selectedFile.uploadId"
    />

    <footer class="mt-auto flex flex-col gap-3">
      <label
        v-if="folderStore.selectedFile.createdAt"
        class="flex flex-col gap-1"
      >
        <span class="text-xs font-semibold text-gray-600">{{
          t('send-files-file-created')
        }}</span>
        <div class="text-xs">{{ folderStore.selectedFile.createdAt }}</div>
      </label>
      <label
        v-if="folderStore.selectedFile.updatedAt"
        class="flex flex-col gap-1"
      >
        <span class="text-xs font-semibold text-gray-600">{{
          t('send-files-file-modified')
        }}</span>
        <div class="text-xs">{{ folderStore.selectedFile.updatedAt }}</div>
      </label>
      <label
        v-if="folderStore.selectedFile.upload.expired"
        class="flex flex-col gap-1"
      >
        <span class="text-xs font-semibold text-red-600">{{
          t('send-files-expired')
        }}</span>
      </label>
      <div class="flex justify-end gap-2">
        <Btn v-if="!folderStore.selectedFile.upload.expired"
          ><IconDownload
            class="w-4 h-4"
            @click="
              folderStore.downloadContent(
                folderStore.selectedFile.uploadId,
                folderStore.selectedFile.containerId,
                folderStore.selectedFile.wrappedKey,
                folderStore.selectedFile.name
              )
            "
        /></Btn>
        <Btn danger data-testid="delete-file-info" @click="openDeleteModal">
          <IconTrash class="w-4 h-4" />
        </Btn>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.form-section {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.form-label {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.label-text {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--colour-ti-secondary);
}

.password-field {
  position: relative;
}

.toggle-password {
  position: absolute;
  right: 0.75rem;
  bottom: 0.5rem;
  user-select: none;
}

.icon {
  width: 1rem;
  height: 1rem;
}

.create-button {
  margin-bottom: 2rem;
}
</style>
