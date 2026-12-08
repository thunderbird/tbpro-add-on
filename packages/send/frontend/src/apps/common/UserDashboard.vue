<script setup lang="ts">
import { useL10n } from '@send-frontend/l10n';
import { useAuth } from '@send-frontend/lib/auth';
import { useAuthStore } from '@send-frontend/stores';
import useUserStore from '@send-frontend/stores/user-store';
import { computed, onMounted, ref } from 'vue';
import { useBackupAndRestore } from '../send/composables/useBackupAndRestore';
import AccessLocked from '../send/views/AccessLocked.vue';
import BackupKeys from '../send/views/BackupKeys.vue';
import ManageFiles from '../send/views/ManageFiles.vue';
import ManageEncryptionKeys from '../send/views/ManageEncryptionKeys.vue';
import SecurityAndPrivacyV2 from '../send/views/SecurityAndPrivacyV2.vue';
import StorageBar from '../send/views/StorageBar.vue';
import SupportBox from '../send/views/SupportBox.vue';
import DownloadTB from './DownloadTB.vue';
import RenderOnEnvironment from './RenderOnEnvironment.vue';

type OIDCUser = typeof getOIDCUser extends () => Promise<infer U> ? U : never;

const { t } = useL10n();
const { logOutAuth } = useAuth();
const { getOIDCUser } = useAuthStore();
const { user } = useUserStore();
const userfromauth = ref<OIDCUser | null>(null);

// One message so translators control the order; its first line gets the
// small label style and the rest the large one.
const greeting = computed(() => {
  const [label, ...rest] = t('send-dashboard-greeting', {
    name: user.name ?? '',
  }).split('\n');
  return { label, rest: rest.join('\n') };
});

onMounted(async () => {
  userfromauth.value = await getOIDCUser();
});

const {
  backupData,
  errorMessage,
  regeneratePassphrase,
  canRegenerate,
  makeBackup,
  shouldUnlock,
  justReset,
  routeToKeyRestore,
  words,
} = useBackupAndRestore();
</script>
<template>
  <section class="content-layout">
    <div class="row">
      <div class="left-column">
        <div class="welcome light">{{ greeting.label }}</div>
        <div class="name">{{ greeting.rest }}</div>
        <h2 class="email">{{ user.thundermailEmail }}</h2>
      </div>

      <div class="right-column center">
        <StorageBar />
      </div>
    </div>
    <!-- USERS RESTORING SESSION (renders only when access is locked) -->
    <AccessLocked
      v-if="
        backupData === 'SHOULD_RESTORE_FROM_BACKUP' &&
        !shouldUnlock &&
        !justReset
      "
      :on-recover="routeToKeyRestore"
    />
    <!-- FIRST TIME USERS + a reset whose new key could not be saved (#1116) -->
    <BackupKeys
      v-if="backupData === 'SHOULD_ENCRYPT_AND_BACKUP' || justReset"
      :make-backup="makeBackup"
      :words="words"
      :regenerate-passphrase="regeneratePassphrase"
      :log-out-auth="logOutAuth"
      :error-message="errorMessage"
      :can-regenerate="canRegenerate"
    />

    <div class="row">
      <div class="left-column column-gap">
        <ManageFiles />
        <!-- GOOD TO GO (user has restored keys from backup) -->
        <SecurityAndPrivacyV2
          v-if="backupData === 'SHOULD_RESTORE_FROM_BACKUP' && !shouldUnlock"
          :on-recover="routeToKeyRestore"
        />
        <ManageEncryptionKeys v-if="backupData === 'KEYS_IN_LOCAL_STORAGE'" />
      </div>
      <div class="right-column alignleft">
        <SupportBox />
        <RenderOnEnvironment :environment-type="'WEB APP OUTSIDE THUNDERBIRD'">
          <DownloadTB />
        </RenderOnEnvironment>
      </div>
    </div>
  </section>
</template>

<style lang="css" scoped>
@import '@send-frontend/apps/common/tbpro-styles.css';

.alignleft {
  display: flex;
  align-items: flex-end;
}

.column-gap {
  gap: 2rem;
}
.name {
  height: 43px;
  font-family: Metropolis;
  font-size: 36px;
  font-weight: 300;
  line-height: 1.2;
  letter-spacing: -0.36px;
  color: var(--colour-ti-base);
}

.welcome {
  font-family: Metropolis;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.42px;
  color: var(--colour-ti-muted);
  margin-bottom: 4px;
  text-transform: uppercase;
}

.email {
  font-family: Inter;
  font-size: 16px;
  line-height: 1.32;
  margin: 4px 0 0;
  color: var(--colour-ti-secondary);
}

.row {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: 2rem;
}

.center {
  margin: auto 0;
}

@media (max-width: 1024px) {
  .row {
    grid-template-columns: 1fr;
  }

  /* On mobile, flatten the section so children can be reordered
     across rows, then push the Support + Download block to the bottom. */
  .content-layout {
    display: flex;
    flex-direction: column;
  }

  .content-layout > .row {
    display: contents;
  }

  .right-column.alignleft {
    order: 1;
    display: flex;
    flex-direction: column;
  }
}
</style>
