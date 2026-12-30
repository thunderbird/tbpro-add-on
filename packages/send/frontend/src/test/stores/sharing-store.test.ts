import useSharingStore from '@send-frontend/apps/send/stores/sharing-store';
import { createPinia, setActivePinia } from 'pinia';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  MockInstance,
  vi,
} from 'vitest';
import { ref } from 'vue';

import {
  ChallengeResult,
  getContainerKeyFromChallenge,
} from '@send-frontend/lib/challenge';
import {
  backupKeys,
  Keychain,
  restoreKeys,
  Util,
} from '@send-frontend/lib/keychain';
import Sharer from '@send-frontend/lib/share';
import { trpc } from '@send-frontend/lib/trpc';
import useKeychainStore from '@send-frontend/stores/keychain-store';

const URL = 'http://just.kidding';

vi.mock('@send-frontend/lib/share', () => {
  const Sharer = vi.fn();

  // Must use .prototype, otherwise `sharing-store` can
  // not access `shareItemsWithPassword` on the instance of Sharer.
  Sharer.prototype.shareItemsWithPassword = vi
    .fn()
    .mockImplementation(() => URL);

  return {
    default: Sharer,
  };
});

vi.mock('@send-frontend/lib/challenge', () => ({
  getContainerKeyFromChallenge: vi.fn(),
}));

vi.mock('@send-frontend/lib/trpc', () => ({
  trpc: { incrementPasswordRetryCount: { mutate: vi.fn() } },
}));

describe(`Sharing Store`, () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  describe(`shareItems`, () => {
    it(`appends a generated password hash if a blank one is provided`, async () => {
      const sharingStore = useSharingStore();

      const itemsArray = [
        {
          id: 123,
          name: 'fake file',
          uploadId: 'abc123',
        },
      ];
      const password = '';

      // Set up mocks/spies prior before they are called by sharingStore.shareItems()
      const mockUtil = vi.spyOn(Util, 'generateRandomPassword');
      const mockShareItemsWithPassword =
        vi.mocked(Sharer).mock.instances[0].shareItemsWithPassword;

      const result = await sharingStore.shareItems(itemsArray, password);

      // Retrieve value after sharingStore.shareItems() is called
      const expectedPasswordHash = mockUtil.mock.results[0].value;

      expect(mockShareItemsWithPassword).toHaveBeenCalledWith(
        itemsArray,
        expectedPasswordHash,
        undefined
      );
      expect(result).toBe(`${URL}#${expectedPasswordHash}`);
    });

    it(`does not append a password hash if one is provided`, async () => {
      const sharingStore = useSharingStore();
      const itemsArray = [
        {
          id: 123,
          name: 'fake file',
          uploadId: 'abc123',
        },
      ];
      const password = 'abcdefg1234567';

      const mockShareItemsWithPassword =
        vi.mocked(Sharer).mock.instances[0].shareItemsWithPassword;
      const result = await sharingStore.shareItems(itemsArray, password);

      expect(mockShareItemsWithPassword).toHaveBeenCalledWith(
        itemsArray,
        password,
        undefined
      );
      expect(result).toBe(`${URL}`);
    });

    it(`returns null when shareItemsWithPassword fails`, async () => {
      const sharingStore = useSharingStore();
      const itemsArray = [
        {
          id: 123,
          name: 'fake file',
          uploadId: 'abc123',
        },
      ];
      const password = 'abcdefg1234567';

      const mockShareItemsWithPassword =
        vi.mocked(Sharer).mock.instances[0].shareItemsWithPassword;
      vi.mocked(mockShareItemsWithPassword).mockResolvedValue(null);
      const result = await sharingStore.shareItems(itemsArray, password);

      expect(mockShareItemsWithPassword).toHaveBeenCalledWith(
        itemsArray,
        password,
        undefined
      );
      expect(result).toBeNull();
    });
  });

  describe(`acceptAccessLink`, () => {
    it(`passes a refusal through without calling the legacy retry mutation`, async () => {
      vi.mocked(getContainerKeyFromChallenge).mockResolvedValueOnce({
        status: 'incorrect',
        attemptsRemaining: 2,
      });
      const sharingStore = useSharingStore();

      const result = await sharingStore.acceptAccessLink('link-1', 'wrong');

      expect(result).toEqual({ status: 'incorrect', attemptsRemaining: 2 });
      expect(getContainerKeyFromChallenge).toHaveBeenCalledTimes(1);
      expect(trpc.incrementPasswordRetryCount.mutate).not.toHaveBeenCalled();
      expect(localStorage).toHaveLength(0);
    });

    async function accepted(containerId: string): Promise<ChallengeResult> {
      return {
        status: 'accepted',
        unwrappedKey: await new Keychain().container.generateContainerKey(),
        containerId,
      };
    }

    // A signed-in user's keychain as init() leaves it: loaded and stored.
    async function signedInKeychain() {
      const { keychain } = useKeychainStore();
      await keychain.rsa.generateKeyPair();
      await keychain.newKeyForContainer('own-folder');
      await keychain.store();
      return keychain;
    }

    describe(`when the share page closes before accepting finishes`, () => {
      let finishChallenge: (result: ChallengeResult) => void;

      beforeEach(() => {
        vi.mocked(getContainerKeyFromChallenge).mockReturnValueOnce(
          new Promise((resolve) => {
            finishChallenge = resolve;
          })
        );
      });

      it(`leaves the keychain alone`, async () => {
        const { keychain } = useKeychainStore();
        let pageOpen = true;

        const accepting = useSharingStore().acceptAccessLink(
          'link-1',
          'secret',
          () => pageOpen
        );
        pageOpen = false;
        finishChallenge(await accepted('shared-folder'));
        await accepting;

        expect(keychain.rsa.publicKey).toBeUndefined();
        expect(keychain.keys).toEqual({});
        expect(localStorage).toHaveLength(0);
      });

      it(`doesn't reload the stored keys another page may be adding to`, async () => {
        const keychain = await signedInKeychain();
        const load = vi.spyOn(keychain, 'load');
        let pageOpen = true;

        const accepting = useSharingStore().acceptAccessLink(
          'link-1',
          'secret',
          () => pageOpen
        );
        pageOpen = false;
        finishChallenge(await accepted('shared-folder'));
        await accepting;

        expect(load).not.toHaveBeenCalled();
      });

      it(`keeps the keys of a share page opened since`, async () => {
        const { keychain } = useKeychainStore();
        const sharingStore = useSharingStore();
        let firstPageOpen = true;
        const first = sharingStore.acceptAccessLink(
          'link-1',
          'secret',
          () => firstPageOpen
        );
        firstPageOpen = false;
        sharingStore.forgetUnstoredKeys();

        vi.mocked(getContainerKeyFromChallenge).mockResolvedValueOnce(
          await accepted('second-shared-folder')
        );
        await sharingStore.acceptAccessLink('link-2', 'secret', () => true);
        finishChallenge(await accepted('shared-folder'));
        await first;

        await expect(
          keychain.get('second-shared-folder')
        ).resolves.toBeDefined();
      });
    });

    describe(`when the share page closes while a visitor keypair is being made`, () => {
      let startGenerating: (() => void) | undefined;
      let generateKeyPair: MockInstance;

      beforeEach(async () => {
        startGenerating = undefined;
        vi.mocked(getContainerKeyFromChallenge).mockResolvedValueOnce(
          await accepted('shared-folder')
        );
        const rsa = Object.getPrototypeOf(new Keychain().rsa);
        const generate = rsa.generateKeyPair;
        generateKeyPair = vi
          .spyOn(rsa, 'generateKeyPair')
          .mockImplementationOnce(async function (this: unknown) {
            await new Promise<void>((resolve) => {
              startGenerating = resolve;
            });
            return generate.call(this);
          });
      });

      afterEach(() => {
        generateKeyPair.mockRestore();
      });

      async function generating() {
        await vi.waitFor(() => expect(startGenerating).toBeDefined());
      }

      it(`doesn't keep the keypair`, async () => {
        const { keychain } = useKeychainStore();
        let pageOpen = true;
        const accepting = useSharingStore().acceptAccessLink(
          'link-1',
          'secret',
          () => pageOpen
        );
        await generating();

        pageOpen = false;
        startGenerating();
        await accepting;

        expect(keychain.rsa.publicKey).toBeUndefined();
        expect(keychain.keys).toEqual({});
        expect(localStorage).toHaveLength(0);
      });

      it(`keeps the keypair of a share page opened meanwhile`, async () => {
        const { keychain } = useKeychainStore();
        const sharingStore = useSharingStore();
        let firstPageOpen = true;
        const first = sharingStore.acceptAccessLink(
          'link-1',
          'secret',
          () => firstPageOpen
        );
        await generating();
        firstPageOpen = false;
        sharingStore.forgetUnstoredKeys();

        vi.mocked(getContainerKeyFromChallenge).mockResolvedValueOnce(
          await accepted('second-shared-folder')
        );
        await sharingStore.acceptAccessLink('link-2', 'secret', () => true);
        startGenerating();
        await first;

        await expect(
          keychain.get('second-shared-folder')
        ).resolves.toBeDefined();
      });
    });

    describe(`when the link is accepted`, () => {
      beforeEach(async () => {
        vi.mocked(getContainerKeyFromChallenge).mockResolvedValueOnce({
          status: 'accepted',
          unwrappedKey: await new Keychain().container.generateContainerKey(),
          containerId: 'shared-folder',
        });
      });

      async function storedKeychain() {
        const stored = new Keychain();
        await stored.load();
        return stored;
      }

      it(`keeps the stored keys when init() hasn't loaded them yet`, async () => {
        const own = new Keychain();
        await own.rsa.generateKeyPair();
        await own.newKeyForContainer('own-folder');
        await own.store();
        const { publicKey } = await own.exportKeypair();

        await useSharingStore().acceptAccessLink('link-1', 'secret');

        const stored = await storedKeychain();
        expect((await stored.exportKeypair()).publicKey).toEqual(publicKey);
        await expect(stored.get('own-folder')).resolves.toBeDefined();
        await expect(stored.get('shared-folder')).resolves.toBeDefined();
      });

      async function mockSecondLink() {
        vi.mocked(getContainerKeyFromChallenge).mockResolvedValueOnce({
          status: 'accepted',
          unwrappedKey: await new Keychain().container.generateContainerKey(),
          containerId: 'second-shared-folder',
        });
      }

      it(`keeps the keypair already loaded on this page`, async () => {
        const keychain = await signedInKeychain();
        const { publicKey } = await keychain.exportKeypair();

        await useSharingStore().acceptAccessLink('link-1', 'secret');

        expect((await keychain.exportKeypair()).publicKey).toEqual(publicKey);
        await expect(keychain.get('own-folder')).resolves.toBeDefined();
        await expect(keychain.get('shared-folder')).resolves.toBeDefined();
        const stored = await storedKeychain();
        expect((await stored.exportKeypair()).publicKey).toEqual(publicKey);
        await expect(stored.get('shared-folder')).resolves.toBeDefined();
      });

      it(`adds the shared key to keys another tab stored since`, async () => {
        await signedInKeychain();
        const otherTab = new Keychain();
        await otherTab.load();
        await otherTab.newKeyForContainer('new-folder');
        await otherTab.store();

        await useSharingStore().acceptAccessLink('link-1', 'secret');

        const stored = await storedKeychain();
        expect(Object.keys(stored.keys).sort()).toEqual([
          'new-folder',
          'own-folder',
          'shared-folder',
        ]);
      });

      it(`stores nothing when the keys in memory are no longer stored`, async () => {
        const keychain = await signedInKeychain();
        localStorage.clear(); // signed out in another tab

        await useSharingStore().acceptAccessLink('link-1', 'secret');

        expect(localStorage).toHaveLength(0);
        await expect(keychain.get('shared-folder')).resolves.toBeDefined();
      });

      it(`keeps the stored keypair when no folder keys are stored`, async () => {
        const own = new Keychain();
        await own.rsa.generateKeyPair();
        await own.store();
        localStorage.removeItem('lb/keys');
        const { publicKey } = await own.exportKeypair();

        await useSharingStore().acceptAccessLink('link-1', 'secret');

        const stored = await storedKeychain();
        expect((await stored.exportKeypair()).publicKey).toEqual(publicKey);
        await expect(stored.get('shared-folder')).resolves.toBeDefined();
      });

      it(`gives a visitor without keys a keypair for this page only`, async () => {
        const { keychain } = useKeychainStore();
        const sharingStore = useSharingStore();

        await sharingStore.acceptAccessLink('link-1', 'secret');
        await mockSecondLink();
        await sharingStore.acceptAccessLink('link-2', 'secret');

        await expect(keychain.get('shared-folder')).resolves.toBeDefined();
        await expect(
          keychain.get('second-shared-folder')
        ).resolves.toBeDefined();
        expect(localStorage.getItem('lb/rsa')).toBeNull();
        expect(localStorage.getItem('lb/keys')).toBeNull();
      });

      it(`stores the keys once the device has its own`, async () => {
        const sharingStore = useSharingStore();
        await sharingStore.acceptAccessLink('link-1', 'secret');
        const own = new Keychain(); // e.g. a restore on this page
        await own.rsa.generateKeyPair();
        await own.store();
        const { publicKey } = await own.exportKeypair();

        await mockSecondLink();
        await sharingStore.acceptAccessLink('link-2', 'secret');

        const stored = await storedKeychain();
        expect((await stored.exportKeypair()).publicKey).toEqual(publicKey);
        await expect(stored.get('second-shared-folder')).resolves.toBeDefined();
      });

      it(`forgets keys that are only in memory`, async () => {
        const { keychain } = useKeychainStore();
        const sharingStore = useSharingStore();
        await sharingStore.acceptAccessLink('link-1', 'secret');

        sharingStore.forgetUnstoredKeys();

        expect(keychain.rsa.publicKey).toBeUndefined();
        expect(keychain.keys).toEqual({});
      });

      it(`keeps keys a restore loaded since, when forgetting unstored ones`, async () => {
        const { keychain } = useKeychainStore();
        const sharingStore = useSharingStore();
        await sharingStore.acceptAccessLink('link-1', 'secret'); // as a visitor
        const own = new Keychain();
        await own.rsa.generateKeyPair();
        await own.newKeyForContainer('own-folder');
        await keychain.load(await own.exportKeypair(), own.keys); // e.g. a restore

        sharingStore.forgetUnstoredKeys();

        await expect(keychain.get('own-folder')).resolves.toBeDefined();
      });

      it(`waits for a running key restore before loading the stored keys`, async () => {
        const keychain = await signedInKeychain();
        await keychain.newKeyForContainer('backup-only-folder');
        await keychain.storePassPhrase('passphrase');
        let backup: Record<string, string>;
        let releaseBackup!: () => void;
        const backupReleased = new Promise<void>((resolve) => {
          releaseBackup = resolve;
        });
        const api = {
          call: vi.fn(
            async (
              _: string,
              body?: Record<string, string>,
              method?: string
            ) => {
              if (method === 'POST') {
                backup = body;
                return {};
              }
              await backupReleased;
              return {
                backupContainerKeys: backup.keys,
                backupKeypair: backup.keypair,
                backupKeystring: backup.keystring,
                backupSalt: backup.salt,
              };
            }
          ),
        } as never;
        await backupKeys(keychain, api, ref(''));
        keychain.remove('backup-only-folder');
        await keychain.store(); // only the server backup has that key now

        const restoring = restoreKeys(keychain, api);
        const accepting = useSharingStore().acceptAccessLink(
          'link-1',
          'secret'
        );
        releaseBackup();
        await Promise.all([restoring, accepting]);

        const expected = ['backup-only-folder', 'own-folder', 'shared-folder'];
        expect(Object.keys(keychain.keys).sort()).toEqual(expected);
        expect(Object.keys((await storedKeychain()).keys).sort()).toEqual(
          expected
        );
      });

      it(`keeps stored keys when forgetting unstored ones`, async () => {
        const keychain = await signedInKeychain();
        const sharingStore = useSharingStore();
        await sharingStore.acceptAccessLink('link-1', 'secret');

        sharingStore.forgetUnstoredKeys();

        await expect(keychain.get('own-folder')).resolves.toBeDefined();
        await expect(keychain.get('shared-folder')).resolves.toBeDefined();
      });
    });
  });
});
