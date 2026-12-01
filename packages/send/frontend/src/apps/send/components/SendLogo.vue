<script setup lang="ts">
import { useL10n } from '@send-frontend/l10n';
import { computed, useId } from 'vue';

export interface SendLogoProps {
  forceDark?: boolean;
}
const { t } = useL10n();
const props = withDefaults(defineProps<SendLogoProps>(), { forceDark: false });
const dark = computed(() => props.forceDark);

// Colours come from services-ui tokens (forced light/dark variants), so the logo
// follows the design system without hard-coded values.
const accent = computed(() =>
  dark.value
    ? 'var(--colour-primary-default-dark)'
    : 'var(--colour-primary-default-light)'
);
const wordmark = computed(() =>
  dark.value
    ? 'var(--colour-ti-base-dark)'
    : 'var(--colour-primary-default-light)'
);

const maskId = `send-logo-mask-${useId()}`;
const clipId = `send-logo-clip-${useId()}`;
</script>

<script lang="ts">
export default {
  name: 'SendLogo',
};
</script>

<template>
  <svg
    width="87"
    height="48"
    viewBox="0 0 87 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    :aria-label="t('send-logo-label')"
  >
    <g :clip-path="`url(#${clipId})`">
      <mask
        :id="maskId"
        style="mask-type: luminance"
        maskUnits="userSpaceOnUse"
        x="0"
        y="12"
        width="24"
        height="24"
      >
        <path d="M23.5 12.5V35.5H0.5V12.5H23.5Z" fill="white" stroke="white" />
      </mask>
      <g :mask="`url(#${maskId})`">
        <g class="logo-bg" opacity="0.2">
          <path d="M0 25.5H24H0Z" :fill="accent" />
          <path d="M0 25.5H24" :stroke="accent" stroke-width="2.25" />
        </g>
        <path
          class="logo-icon"
          :fill="accent"
          d="M12 12.375C17.2066 12.375 21.3748 16.7049 21.375 21.9805V30.3506C21.375 33.234 19.0934 35.6248 16.2139 35.625C13.3966 35.625 10.875 33.2964 10.875 30.3506V22.7734H8.30957C7.91024 22.7734 7.70993 22.2902 7.99219 22.0078L11.5244 18.4756C11.787 18.213 12.213 18.213 12.4756 18.4756L16.0078 22.0078C16.2901 22.2902 16.0898 22.7734 15.6904 22.7734H13.125V30.3506C13.125 31.9881 14.5725 33.375 16.2139 33.375C17.7926 33.3748 19.125 32.0502 19.125 30.3506V21.9805C19.1248 17.8887 15.9059 14.625 12 14.625C8.09412 14.625 4.87516 17.8887 4.875 21.9805V24.375H2.625V21.9805C2.62516 16.7049 6.79338 12.375 12 12.375Z"
        />
      </g>
    </g>
    <path
      class="logo-word"
      :fill="wordmark"
      d="M35.644 31.2587C32.8686 31.2587 30.5166 30.3179 28.7291 28.648L30.4226 26.5547C31.9043 27.8954 33.6213 28.7421 35.7381 28.7421C37.7373 28.7421 38.7722 27.7542 38.7722 26.6018C38.7722 25.2611 37.6197 24.8142 35.0325 24.2027C31.6926 23.4266 29.3642 22.4622 29.3642 19.4282C29.3642 16.6058 31.7632 14.536 35.1736 14.536C37.7373 14.536 39.6659 15.4062 41.2888 16.7939L39.6894 18.9578C38.2782 17.7347 36.6554 17.0526 35.056 17.0526C33.4331 17.0526 32.3277 18.0405 32.3277 19.1694C32.3277 20.4866 33.5272 20.957 36.0909 21.545C39.4542 22.2976 41.7122 23.3795 41.7122 26.3195C41.7122 29.2125 39.5013 31.2587 35.644 31.2587ZM49.9671 28.7421C51.0961 28.7421 52.4367 28.2246 53.1188 27.519L54.9299 29.4006C53.8715 30.5296 51.7546 31.2822 49.9906 31.2822C46.5097 31.2822 43.6402 28.6245 43.6402 24.8848C43.6402 21.2392 46.3686 18.5579 49.826 18.5579C53.5892 18.5579 55.7766 21.4038 55.7766 25.8962H46.6038C46.9566 27.5661 48.2266 28.7421 49.9671 28.7421ZM49.9436 21.0981C48.3442 21.0981 47.0506 22.1094 46.6273 23.7088H53.0247C52.6954 22.18 51.6606 21.0981 49.9436 21.0981ZM64.8964 18.5579C67.5542 18.5579 69.4123 20.5101 69.4123 23.2619V31H66.6369V23.8264C66.6369 22.18 65.5785 21.004 64.0732 21.004C62.568 21.004 61.3214 22.0154 61.1332 23.309V31H58.2638V18.8402H61.1332V20.463C61.8859 19.3341 63.2971 18.5579 64.8964 18.5579ZM81.7708 14.5595H84.6402V31H81.7708V29.1184C80.8064 30.4826 79.3482 31.2822 77.5607 31.2822C74.3384 31.2822 71.9864 28.648 71.9864 24.9083C71.9864 21.1922 74.3384 18.5579 77.5607 18.5579C79.3482 18.5579 80.8064 19.3576 81.7708 20.7218V14.5595ZM78.3368 28.8362C80.3596 28.8362 81.7708 27.1898 81.7708 24.9083C81.7708 22.6269 80.3596 21.004 78.3368 21.004C76.2906 21.004 74.8324 22.6269 74.8324 24.9083C74.8324 27.1898 76.2906 28.8362 78.3368 28.8362Z"
    />
    <defs>
      <clipPath :id="clipId">
        <rect width="24" height="24" fill="white" transform="translate(0 12)" />
      </clipPath>
    </defs>
  </svg>
</template>
