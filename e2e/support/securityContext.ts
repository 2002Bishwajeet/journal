import type { Page } from '@playwright/test';
import { ContactConfig } from '@homebase-id/js-lib/network';

const IDENTITY = 'e2e-owner.homebase.test';
export const JOURNAL_DRIVE = { alias: 'd5f411fa83fd4854a3bd7e974cc9bca9', type: '30743710039d4b97bbd352f343d1c9df' };
/** Journal's base keys and the collaboration keys for sharing with people. */
export const PEOPLE_KEYS = [10, 50, 210, 305, 405];

/** Serves the app's security context: the journal and contacts drives plus `drives`, and permission `keys`. */
export async function serveSecurityContext(page: Page, keys: number[], drives: { alias: string; type: string }[] = []) {
  await page.route(`https://${IDENTITY}/api/v2/auth/context**`, (route) =>
    route.fulfill({
      json: {
        caller: { odinId: IDENTITY, securityLevel: 'owner' },
        permissionContext: {
          permissionGroups: [{
            driveGrants: [
              { permissionedDrive: { drive: JOURNAL_DRIVE, permission: 'readwrite' } },
              { permissionedDrive: { drive: ContactConfig.ContactTargetDrive, permission: 'read' } },
              ...drives.map((drive) => ({ permissionedDrive: { drive, permission: 'readwrite' } })),
            ],
            permissionSet: { keys },
          }],
        },
      },
    }),
  );
}
