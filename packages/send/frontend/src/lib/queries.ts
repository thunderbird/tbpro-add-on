import { useApiStore } from '@send-frontend/stores';
import { ERROR_MESSAGES } from './errorMessages';

export const canUploadQuery = async () => {
  const { api } = useApiStore();
  const canUpload = await api.call('uploads/can-upload');

  if (!canUpload) {
    throw new Error(ERROR_MESSAGES.STORAGE_LIMIT_EXCEEDED);
  }

  return canUpload;
};
