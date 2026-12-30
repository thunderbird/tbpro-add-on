import {
  FolderResponse,
  Item,
} from '@send-frontend/apps/send/stores/folder-store.types';
import {
  ChallengeRefusal,
  getContainerKeyFromChallenge,
} from '@send-frontend/lib/challenge';
import {
  Keychain,
  Util,
  whenRestoreSettled,
} from '@send-frontend/lib/keychain';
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
  const { keychain, resetKeychain } = useKeychainStore();

  const sharer = new Sharer(user as UserType, keychain as Keychain, api);

  // Public key of the keys the last accept left unstored: a visitor's keypair,
  // or keys left in memory after signing out in another tab. Dropped when the
  // share page closes, unless a load (e.g. a restore) has replaced them since.
  let unstoredPublicKey: CryptoKey | undefined;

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
    password: string,
    isPageOpen: () => boolean = () => true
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
    // keychain.add() needs an RSA keypair to wrap the container key. Use the
    // keys stored on this device, so a signed-in user's own keys are never
    // replaced. Without stored keys, the keypair stays in memory only. Wait for
    // a running restore first, or loading could put older keys back.
    await whenRestoreSettled(keychain as Keychain);
    // Nothing will read this key once the page has closed, so leave the
    // keychain alone: loading would replace keys another page is adding.
    if (!isPageOpen()) {
      return { status: 'accepted' };
    }
    const hasStoredKeys = await keychain.load();
    let visitorKeys: Record<string, CryptoKey> | undefined;
    if (!hasStoredKeys && !keychain.rsa.publicKey) {
      // Made aside, so a keypair that's ready after the page closed is never
      // installed over another page's.
      visitorKeys = await new Keychain().rsa.generateKeyPair();
    }
    // The page may have closed while loading or generating.
    if (!isPageOpen()) {
      return { status: 'accepted' };
    }
    if (visitorKeys && !keychain.rsa.publicKey) {
      keychain.rsa.publicKey = visitorKeys.publicKey;
      keychain.rsa.privateKey = visitorKeys.privateKey;
    }
    unstoredPublicKey = hasStoredKeys ? undefined : keychain.rsa.publicKey;

    await keychain.add(containerId, unwrappedKey);
    if (hasStoredKeys) {
      await keychain.store();
    }
    return { status: 'accepted' };
  }

  function forgetUnstoredKeys(): void {
    if (unstoredPublicKey && keychain.rsa.publicKey === unstoredPublicKey) {
      resetKeychain();
    }
    unstoredPublicKey = undefined;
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
    forgetUnstoredKeys,
    fetchFolderAccessLinks,
    fetchFileAccessLinks,
    shareItems,
    getSharedFolder,
  };
});

export default useSharingStore;
