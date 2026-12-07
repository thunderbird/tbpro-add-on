<script setup lang="ts">
import L10nHtml from '@send-frontend/l10n/L10nHtml';
import { ref } from 'vue';
import RegisterForm from '../send/RegisterForm.vue';
import LoginForm from './LoginForm.vue';

const { onSuccess } = defineProps<{
  onSuccess: () => Promise<void>;
}>();

const isLoggingIn = ref(true);

function toggleForm() {
  isLoggingIn.value = !isLoggingIn.value;
}

const links = {
  register: {
    href: '#',
    'data-testid': 'register-button',
    onClick: (event: Event) => {
      event.preventDefault();
      toggleForm();
    },
  },
};
</script>

<template>
  <div>
    <div v-if="isLoggingIn">
      <LoginForm :on-success="onSuccess" />
      <L10nHtml
        id="send-login-or-register"
        tag="p"
        class="mt-2 text-blue-500"
        :links="links"
      />
    </div>
    <div v-else>
      <RegisterForm />
    </div>
  </div>
</template>
