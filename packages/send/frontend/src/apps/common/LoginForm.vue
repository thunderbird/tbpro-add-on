<script setup lang="ts">
import { useL10n } from '@send-frontend/l10n';
import { trpc } from '@send-frontend/lib/trpc';
import { validatePassword } from '@send-frontend/lib/validations';
import useApiStore from '@send-frontend/stores/api-store';
import { useMutation } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useExtensionStore } from '../send/stores/extension-store';
import { useStatusStore } from '../send/stores/status-store';

const { onSuccess } = defineProps<{
  onSuccess: () => Promise<void>;
}>();

const { t } = useL10n();
const email = ref('');
const password = ref('');
const emailError = ref('');
const passwordError = ref('');
const router = useRouter();
const { api } = useApiStore();
const { validators } = useStatusStore();
const { configureExtension } = useExtensionStore();

const {
  mutate: loginMutation,
  error: loginError,
  data: loginData,
} = useMutation({
  mutationKey: ['loginUser'],
  mutationFn: async () => {
    const { state } = await trpc.userLogin.mutate({
      email: email.value,
      password: password.value,
    });
    await api.call(`auth/login?state=${state}`);
  },
  onSuccess: async () => {
    await onSuccess();
    const { isTokenValid, hasBackedUpKeys } = await validators();
    if (isTokenValid && hasBackedUpKeys) {
      try {
        await configureExtension();
      } catch (error) {
        console.warn('You are running this outside TB', error);
      }
    }
    router.push('/send/profile');
  },
});

console.info('using shared package');

const validateEmail = (email: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const isValid = computed(() => {
  const isValidEmail = validateEmail(email.value);
  const isValidPassword = validatePassword(password.value);
  return isValidEmail && isValidPassword;
});

const handleSubmit = async () => {
  emailError.value = '';
  passwordError.value = '';

  if (!validateEmail(email.value)) {
    emailError.value = t('send-login-error-email');
    return;
  }

  if (!validatePassword(password.value)) {
    passwordError.value = t('send-login-error-password');
    return;
  }

  loginMutation();
};
</script>

<template>
  <form @submit.prevent="handleSubmit">
    <div class="form-group">
      <label for="email">{{ t('send-login-email-label') }}</label>
      <input
        id="email"
        v-model="email"
        data-testid="email"
        type="email"
        required
        class="form-control"
      />
      <span v-if="emailError" class="error">{{ emailError }}</span>
    </div>

    <div class="form-group">
      <label for="password">{{ t('send-login-password-label') }}</label>
      <input
        id="password"
        v-model="password"
        data-testid="password"
        type="password"
        required
        class="form-control"
      />
      <span v-if="passwordError" class="error">{{ passwordError }}</span>

      <span v-if="loginError" class="error">{{ loginError.message }}</span>
      <div>{{ loginData }}</div>
    </div>

    <button
      data-testid="login-submit-button"
      type="submit"
      :disabled="!isValid"
    >
      {{ t('send-login-button') }}
    </button>
  </form>
</template>

<style scoped>
.form-group {
  margin-bottom: 15px;
}

.form-control {
  width: 100%;
  padding: 8px;
  margin-top: 4px;
}

.error {
  color: red;
  font-size: 0.8em;
  margin-top: 4px;
  display: block;
}

button {
  width: 100%;
  padding: 10px;
  background-color: var(--colour-success-default);
  color: var(--colour-ti-base-inverted);
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

button:disabled {
  background-color: var(--colour-surface-border);
  cursor: not-allowed;
}
</style>
