<script setup lang="ts">
import { useL10n } from '@send-frontend/l10n';
import { computed, ref } from 'vue';
import RegisterForm from '../send/RegisterForm.vue';
import LoginForm from './LoginForm.vue';

const { onSuccess } = defineProps<{
  onSuccess: () => Promise<void>;
}>();

const { t, tAround } = useL10n();
const registerParts = computed(() =>
  tAround('send-login-or-register', 'button')
);
const isLoggingIn = ref(true);

function toggleForm() {
  isLoggingIn.value = !isLoggingIn.value;
}
</script>

<template>
  <div>
    <div v-if="isLoggingIn">
      <LoginForm :on-success="onSuccess" />
      <p class="mt-2 text-blue-500">
        {{ registerParts[0]
        }}<button data-testid="register-button" @click.prevent="toggleForm">
          {{ t('send-login-register-link') }}</button
        >{{ registerParts[1] }}
      </p>
    </div>
    <div v-else>
      <RegisterForm />
    </div>
  </div>
</template>
