<script setup lang="ts">
import { ref } from 'vue';
import KeysTemplate from './KeysTemplate.vue';
import ProButton from '@send-frontend/apps/common/ProButton.vue';
import { parsePassphrase } from '@send-frontend/lib/passphraseUtils';
import { useL10n } from '@send-frontend/l10n';

type Props = {
  restoreFromBackup: () => void;
  setPassphrase: (newPassphrase: string) => void;
  message?: string;
  onReset?: () => void;
};

const { restoreFromBackup, setPassphrase, message } = defineProps<Props>();

const { t } = useL10n();
// Shows the key format (six words); not localized, so the dashes stay as typed.
const KEY_FORMAT_PLACEHOLDER = 'text - text - text - text - text - text';
const encryptionKey = ref('');
const validationError = ref('');
const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'continue'): void;
}>();

const onCancel = () => {
  emit('cancel');
  //close modal
};

const onContinue = async () => {
  if (!encryptionKey.value.trim()) {
    return;
  }

  try {
    const parsedPassphrase = parsePassphrase(encryptionKey.value);
    validationError.value = '';
    setPassphrase(parsedPassphrase);
    restoreFromBackup();
    emit('continue');
  } catch (error) {
    validationError.value =
      error instanceof Error ? error.message : t('send-keys-restore-invalid');
  }
};
</script>

<template>
  <KeysTemplate>
    <div class="">
      <div class="" style="margin-bottom: 32px">
        <h2 class="title">{{ t('send-keys-restore-title') }}</h2>

        <div class="description">
          <p>{{ t('send-keys-restore-description') }}</p>
        </div>

        <div class="input-group">
          <label class="input-label">
            {{ t('send-keys-restore-label') }} <span class="required">*</span>
          </label>
          <div class="input-container">
            <input
              v-model="encryptionKey"
              type="text"
              class="passphrase-input"
              :placeholder="KEY_FORMAT_PLACEHOLDER"
              data-testid="restore-key-input"
            />
          </div>
        </div>
        <div class="error-field">{{ validationError || message }}</div>
        <div class="button-group">
          <ProButton
            class="continue-button"
            data-testid="restore-keys-button"
            :disabled="!encryptionKey.trim()"
            @click="onContinue"
          >
            {{ t('send-keys-restore-continue') }}
          </ProButton>
          <ProButton
            :type="'secondary'"
            class="cancel-button"
            data-testid="cancel-restore-button"
            @click="onCancel"
          >
            {{ t('send-keys-restore-cancel') }}
          </ProButton>
        </div>
      </div>
      <button
        v-if="onReset"
        data-testid="reset-access"
        class="reset-access"
        @click="onReset"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        {{ t('send-keys-restore-reset') }}
      </button>
    </div>
  </KeysTemplate>
</template>

<style scoped>
@import '@send-frontend/apps/common/tbpro-styles.css';

.description {
  font-family: Inter;
  font-size: 14px;
  color: var(--colour-ti-secondary);
}

.input-group {
  margin-bottom: 2rem;
}

.input-label {
  display: block;
  font-weight: 500;
  margin-bottom: 0.5rem;
  color: var(--colour-ti-base);
  font-size: 0.875rem;
}

.required {
  color: var(--colour-ti-critical);
}

.error-field {
  color: var(--colour-critical-default);
  margin-bottom: 1rem;
}

.input-container {
  position: relative;
  display: flex;
  align-items: center;
  border: 1px solid var(--colour-surface-border);
  border-radius: 8px;
  background: var(--colour-surface-raised);
  overflow: hidden;
}

.input-container:focus-within {
  border-color: var(--colour-primary-default);
  outline: 2px solid
    color-mix(in srgb, var(--colour-primary-default) 8%, transparent);
}

.passphrase-input {
  flex: 1;
  padding: 0.75rem 1rem;
  border: none;
  background: transparent;
  font-size: 1rem;
  color: var(--colour-ti-base);
  outline: none;
}

.passphrase-input::placeholder {
  color: var(--colour-ti-muted);
}

.button-group {
  display: flex;
  gap: 1rem;
  justify-content: space-between;
}

.continue-button {
  padding: 0.75rem 2rem;
  background: var(--colour-primary-default);
  color: var(--colour-ti-base-inverted);
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.continue-button:hover:not(:disabled) {
  background: var(--colour-primary-default);
  transform: translateY(-1px);
  box-shadow: 0 4px 6px -1px
    color-mix(in srgb, var(--colour-primary-default) 30%, transparent);
}

.continue-button:active:not(:disabled) {
  transform: translateY(0);
}

.continue-button:disabled {
  background: var(--colour-surface-border-intense);
  cursor: not-allowed;
  opacity: 0.5;
}

.cancel-button {
  padding: 0.75rem 2rem;
  background: var(--colour-surface-raised);
  color: var(--colour-ti-highlight);
  border: 1px solid var(--colour-primary-default);
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.cancel-button:hover {
  background: var(--colour-primary-soft);
}

.cancel-button:active {
  transform: translateY(0);
}

.reset-access {
  bottom: 0.75rem;
  right: 0.75rem;
  display: flex;
  align-items: end;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  font-size: 0.875rem;
  color: var(--colour-ti-warning);
  background-color: transparent;
  border: 1px solid var(--colour-warning-default);
  border-radius: 0.25rem;
  cursor: pointer;
  transition: background-color 0.2s;
}

.reset-access:hover {
  background-color: var(--colour-warning-soft);
}

.reset-access svg {
  width: 16px;
  height: 16px;
}

@media (max-width: 768px) {
  .button-group {
    flex-direction: column-reverse;
  }

  .continue-button,
  .cancel-button {
    width: 100%;
  }
}
</style>
