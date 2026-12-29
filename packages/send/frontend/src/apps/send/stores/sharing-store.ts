import {
  FolderResponse,
  Item,
} from '@send-frontend/apps/send/stores/folder-store.types';
import {
  ChallengeRefusal,
  getContainerKeyFromChallenge,
} from '@send-frontend/lib/challenge';
import { Keychain, Util } from '@send-frontend/lib/keychain';
import Sharer from '@send-frontend/lib/share';
import useApiStore from '@send-frontend/stores/api-store';
import useKeychainStore from '@send-frontend/stores/keychain-store';
import useUserStore from '@send-frontend/stores/user-store';
import { UserType } from '@send-frontend/types';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

// Metadata only: the server never returns anything that could rebuild a
// shareable URL. The full URL is shown to the owner once, at creation time.
type AccessLinks = {
  id: string;
  expiryDate: Date | null;
  locked: boolean;
  hasPassword: boolean;
}[];

const useSharingStore = defineStore('sharingManager', () => {
  const { api } = useApiStore();
  const { user } = useUserStore();
  const { keychain } = useKeychainStore();

  const sharer = new Sharer(user as UserType, keychain as Keychain, api);

  // A keypair made for a visitor who has no keys on this device. It's kept in
  // memory for this page only, never stored.
  let visitorPublicKey: CryptoKey | undefined;

  const _links = ref<AccessLinks>([]);

  const links = computed(() => {
    return [..._links.value];
  });

  async function createAccessLink(
    folderId: string,
    password: string,
    expiration: string
  ): Promise<string | null> {
    let shouldAddPasswordAsHash = false;

    if (password.length === 0) {
      password = Util.generateRandomPassword();
      shouldAddPasswordAsHash = true;
    }

    let url = await sharer.requestAccessLink(folderId, password, expiration);

    if (!url) {
      return null;
    }

    if (shouldAddPasswordAsHash) {
      url = `${url}#${password}`;
    }

    return url;
  }

  async function acceptAccessLink(
    linkId: string,
    password: string
  ): Promise<{ status: 'accepted' } | ChallengeRefusal> {
    const result = await getContainerKeyFromChallenge(
      linkId,
      password,
      api,
      keychain as Keychain
    );

    // Refused: the challenge endpoint has already counted the attempt.
    if (result.status !== 'accepted') {
      return result;
    }

    const { unwrappedKey, containerId } = result;
    // keychain.add() needs an RSA keypair to wrap the container key. Reuse the
    // keys already on this device (loaded by init(), or else from storage);
    // storing a new keypair would replace a signed-in user's own keys.
    if (!keychain.rsa.publicKey && !(await keychain.load())) {
      await keychain.rsa.generateKeyPair();
      visitorPublicKey = keychain.rsa.publicKey;
    }

    await keychain.add(containerId, unwrappedKey);
    if (keychain.rsa.publicKey !== visitorPublicKey) {
      await keychain.store();
    }
    return { status: 'accepted' };
  }

  async function isAccessLinkValid(linkId: string): Promise<{ id: string }> {
    return await api.call<{ id: string }>(`sharing/exists/${linkId}`);
  }

  async function fetchFolderAccessLinks(folderId: string): Promise<void> {
    _links.value = await api.call(`containers/${folderId}/links`);
  }

  async function fetchFileAccessLinks(uploadId: string): Promise<void> {
    _links.value = await api.call(`sharing/${uploadId}/links?type=file`);
  }

  async function shareItems(
    itemsArray: Item[],
    password: string,
    expiration?: string
  ): Promise<string | null> {
    let shouldAddPasswordAsHash = false;

    if (password.length === 0) {
      password = Util.generateRandomPassword();
      shouldAddPasswordAsHash = true;
    }

    let url = await sharer.shareItemsWithPassword(
      itemsArray,
      password,
      expiration
    );

    if (!url) {
      return null;
    }

    if (shouldAddPasswordAsHash) {
      url = `${url}#${password}`;
    }

    return url;
  }

  async function getSharedFolder(hash: string) {
    return await api.call<FolderResponse>(`sharing/${hash}/`);
  }

  return {
    // Getters ==================================
    links,

    // Actions ==================================
    createAccessLink,
    isAccessLinkValid,
    acceptAccessLink,
    fetchFolderAccessLinks,
    fetchFileAccessLinks,
    shareItems,
    getSharedFolder,
  };
});

export default useSharingStore;
