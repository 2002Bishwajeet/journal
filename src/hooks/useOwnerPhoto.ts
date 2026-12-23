import { useEffect, useState } from 'react';
import { ApiType, DotYouClient } from '@homebase-id/js-lib/core';
import { retrieveIdentity } from '@homebase-id/js-lib/auth';
import { blobToDataUri } from '@/lib/utils';
import { OWNER_NAME_KEY, OWNER_PHOTO_KEY, readJson, removeKey, writeJson } from '@/lib/storage';

type Saved<F extends string> = { identity: string } & Record<F, string>;

/**
 * A public file of the identity, saved on the device so the next launch shows it at once,
 * offline too. Downloaded again on mount, and when the connection or the app comes back.
 * A 404, or a file `read` finds nothing in, drops the copy.
 */
function useSavedPublicFile<F extends string>(
  identity: string,
  path: string,
  key: string,
  field: F,
  read: (response: Response) => Promise<string | undefined>,
) {
  const [value, setValue] = useState<string | undefined>(() => {
    const saved = readJson<Saved<F>>(key);
    return saved?.identity === identity ? saved[field] : undefined;
  });

  useEffect(() => {
    let cancelled = false;
    const url = `${new DotYouClient({ hostIdentity: identity, api: ApiType.Guest }).getRoot()}${path}`;

    const refresh = async () => {
      try {
        // no-cache: revalidate, so a changed or removed file is seen
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok && response.status !== 404) return;
        const next = response.ok ? await read(response) : undefined;
        // Signed out meanwhile, here or in another tab: the copy stays deleted
        if (cancelled || retrieveIdentity() !== identity) return;
        // Remove first: a copy over the storage quota must not leave the old one behind
        removeKey(key);
        if (next) writeJson(key, { identity, [field]: next });
        setValue(next);
      } catch {
        // Offline: the next `online` or foreground tries again
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };

    void refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [identity, path, key, field, read]);

  return [value, () => setValue(undefined)] as const;
}

const readPhoto = async (response: Response) => blobToDataUri(await response.blob());

const readName = async (response: Response) => {
  const { name } = (await response.json()) as { name?: unknown };
  return typeof name === 'string' && name.trim() ? name.trim() : undefined;
};

/**
 * The identity's public photo as a data: URL (the CSP's img-src blocks a direct load). Also
 * returns a way to drop a photo that does not decode.
 */
export function useOwnerPhoto(identity: string) {
  return useSavedPublicFile(identity, '/pub/image', OWNER_PHOTO_KEY, 'photo', readPhoto);
}

/** The identity's public name, undefined when it has none. */
export function useOwnerName(identity: string) {
  return useSavedPublicFile(identity, '/pub/profile', OWNER_NAME_KEY, 'name', readName)[0];
}
