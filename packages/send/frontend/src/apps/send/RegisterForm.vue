<script setup lang="ts">
import { useL10n } from '@send-frontend/l10n';
import { trpc } from '@send-frontend/lib/trpc';
import {
  validateEmail,
  validatePassword,
} from '@send-frontend/lib/validations';
import useApiStore from '@send-frontend/stores/api-store';
import { useMutation } from '@tanstack/vue-query';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

const { t } = useL10n();
const email = ref('');
const password = ref('');
const emailError = ref('');
const passwordError = ref('');
const passwordConfirm = ref('');
const passwordConfirmError = ref('');

const { api } = useApiStore();
const router = useRouter();

const {
  mutate: registerMutation,
  error: registerError,
  data: registerData,
} = useMutation({
  mutationKey: ['registerUser'],
  mutationFn: async () => {
    const { state } = await trpc.registerUser.mutate({
      email: email.value,
      password: password.value,
    });
    await api.call(`auth/register?state=${state}`);
  },
  onSuccess: async () => {
    router.push('/send/profile');
  },
});

const validatePasswords = (): boolean => {
  return (
    validatePassword(password.value) && password.value === passwordConfirm.value
  );
};

const isValid = computed(() => {
  const isValidEmail = validateEmail(email.value);
  const isValidPassword = validatePasswords();

  return isValidEmail && isValidPassword;
});

const showErrors = () => {
  emailError.value = '';
  passwordError.value = '';
  passwordConfirmError.value = '';

  emailError.value = !validateEmail(email.value)
    ? t('send-login-error-email')
    : '';

  passwordError.value = !validatePassword(password.value)
    ? t('send-login-error-password')
    : '';

  passwordConfirmError.value =
    password.value !== passwordConfirm.value
      ? t('send-register-error-mismatch')
      : '';
};

const handleSubmit = async () => {
  if (isValid.value) {
    registerMutation();
  } else {
    showErrors();
  }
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
    </div>

    <div class="form-group">
      <label for="passwordConfirm">{{
        t('send-register-confirm-label')
      }}</label>
      <input
        id="passwordConfirm"
        v-model="passwordConfirm"
        data-testid="confirm-password"
        type="password"
        required
        class="form-control"
      />
      <span v-if="passwordConfirmError" class="error">{{
        passwordConfirmError
      }}</span>

      <span v-if="registerError" class="error">{{
        registerError.message
      }}</span>

      <div>{{ registerData }}</div>
    </div>

    <button type="submit" data-testid="submit-button">
      {{ t('send-register-button') }}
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
