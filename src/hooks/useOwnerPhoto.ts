import { useEffect, useState } from 'react';
import { ApiType, DotYouClient } from '@homebase-id/js-lib/core';
import { retrieveIdentity } from '@homebase-id/js-lib/auth';
import { blobToDataUri } from '@/lib/utils';
import { OWNER_PHOTO_KEY, readJson, removeKey, writeJson } from '@/lib/storage';

interface SavedPhoto {
  identity: string;
  photo: string;
}

/**
 * The identity's public photo as a data: URL (the CSP's img-src blocks a direct load), saved
 * on the device so the next launch shows it at once, offline too. Downloaded again on mount,
 * and when the connection or the app comes back. Also returns a way to drop a photo that
 * does not decode.
 */
export function useOwnerPhoto(identity: string) {
  const [photo, setPhoto] = useState(() => {
    const saved = readJson<SavedPhoto>(OWNER_PHOTO_KEY);
    return saved?.identity === identity ? saved.photo : undefined;
  });

  useEffect(() => {
    let cancelled = false;
    const url = `${new DotYouClient({ hostIdentity: identity, api: ApiType.Guest }).getRoot()}/pub/image`;

    const refresh = async () => {
      try {
        // no-cache: revalidate, so a changed or removed photo is seen
        const response = await fetch(url, { cache: 'no-cache' });
        const next = response.ok ? await blobToDataUri(await response.blob()) : undefined;
        if (cancelled || (!next && response.status !== 404)) return;
        // Signed out meanwhile, here or in another tab: the copy stays deleted
        if (retrieveIdentity() !== identity) return;
        // Remove first: a photo over the storage quota must not leave the old one behind
        removeKey(OWNER_PHOTO_KEY);
        if (next) writeJson(OWNER_PHOTO_KEY, { identity, photo: next });
        setPhoto(next);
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
  }, [identity]);

  return [photo, () => setPhoto(undefined)] as const;
}
