import type { DotYouClient, TargetDrive } from '@homebase-id/js-lib/core';
import { hashGuidId, stringGuidsEqual } from '@homebase-id/js-lib/helpers';
import { JOURNAL_APP_ID, JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from './config';

/** The circle Journal owns for the people its notes are shared with: Read, Write, React, Comment. */
export const SHARE_CIRCLE_SLUG = 'journal-shares';
/** Its Read-only stand-in while the Journal drive belongs to another app (installed before odin-core #1901). */
export const READ_CIRCLE_SLUG = 'journal-read';
/** The circle Journal owns for the people named on a note as viewers (#897): Read only. */
export const VIEWER_CIRCLE_SLUG = 'journal-viewer';
/**
 * Private Share (#1542): a share row only narrows what its circle's members hold on the drive, so the
 * people a private note is shared with get the private drive through these: editors Read and Write,
 * viewers Read. Without a row for them they read nothing on it.
 */
export const PRIVATE_EDITOR_CIRCLE_SLUG = 'jrnl-zk-edit';
export const PRIVATE_VIEWER_CIRCLE_SLUG = 'jrnl-zk-view';

// DrivePermission flags: Read 1, Write 2, React 4, Comment 8
const ALL_PERMISSIONS = 15;
const READ_PERMISSION = 1;
const READ_WRITE_PERMISSION = 3;

export interface ShareCircle {
    circleId: string;
    /** False while the circle can only grant Read (the drive isn't Journal's). */
    canEdit: boolean;
}

export type EnrollStatus = 'added' | 'contactNotReviewed' | 'notAConnectedIdentity' | 'failed';

export interface EnrollResult {
    odinId: string;
    status: EnrollStatus;
}

interface CircleWithMembers {
    circle: { id: string; slug?: string; appId?: string | null };
    members?: string[];
    pendingMembers?: { odinId: string }[];
}

interface ProblemLike {
    response?: { status?: number; data?: { title?: string; errorCode?: string } };
}

const problem = (err: unknown) => (err as ProblemLike | null | undefined)?.response;

const membersOf = (entry: CircleWithMembers | undefined): string[] => [
    ...new Set([...(entry?.members ?? []), ...(entry?.pendingMembers ?? []).map((p) => p.odinId)]),
];

/**
 * Journal's own circle on the owner's identity (#730): its members get drive access to the
 * Journal drive, so recipients of a shared note need no step in the owner console. Uses the
 * V2 connections API, which takes the app token as a Bearer header.
 */
export class ShareCircleProvider {
    readonly #client: DotYouClient;
    #circle: Promise<ShareCircle> | undefined;
    #viewerCircle: Promise<string> | undefined;
    readonly #privateCircles = new Map<'editors' | 'viewers', Promise<string>>();

    constructor(dotYouClient: DotYouClient) {
        this.#client = dotYouClient;
    }

    #http() {
        return this.#client.createAxiosClient({
            headers: { Authorization: `Bearer ${this.#client.getHeaders().bx0900 ?? ''}` },
        });
    }

    #url(path: string) {
        return `${this.#client.getRoot()}/api/v2/connections/circles/${path}`;
    }

    async #create(
        slug: string,
        name: string,
        permission: number,
        description = 'People you share Journal notes with',
        drive: TargetDrive = JOURNAL_DRIVE,
        designation?: 'individual',
    ): Promise<string> {
        const { data } = await this.#http().post<string>(this.#url('create'), {
            name,
            slug,
            description,
            // An individual circle grants nothing of its own
            driveGrants: designation ? [] : [{ permissionedDrive: { drive, permission } }],
            permissions: { keys: [] },
            designation,
        });
        return data;
    }

    /** The private drive's circle for editors or viewers (#1542); found by slug once it exists. Once per provider. */
    #privateCircle(role: 'editors' | 'viewers'): Promise<string> {
        const circle = this.#privateCircles.get(role) ?? (role === 'editors'
            ? this.#create(PRIVATE_EDITOR_CIRCLE_SLUG, 'Journal private editors', READ_WRITE_PERMISSION,
                'People who can edit private Journal notes you share with them', JOURNAL_PRIVATE_DRIVE)
            : this.#create(PRIVATE_VIEWER_CIRCLE_SLUG, 'Journal private viewers', READ_PERMISSION,
                'People who can read private Journal notes you share with them', JOURNAL_PRIVATE_DRIVE));
        this.#privateCircles.set(role, circle);
        return circle;
    }

    /** Adds editors and viewers of private notes to the private drive's circles, as {@link enroll} does (#1542). */
    async enrollPrivate(editors: string[], viewers: string[]): Promise<EnrollResult[]> {
        return [
            ...(editors.length > 0 ? await this.#add(await this.#privateCircle('editors'), editors) : []),
            ...(viewers.length > 0 ? await this.#add(await this.#privateCircle('viewers'), viewers) : []),
        ];
    }

    /** Removes each person from the private drive's editors' or viewers' circle, as {@link unenroll} does. */
    async unenrollPrivate(odinIds: string[], role: 'editors' | 'viewers'): Promise<void> {
        await this.#remove(await this.#privateCircle(role), odinIds);
    }

    /**
     * The person's own circle, which a private note is shared with them through (#1542): an individual
     * circle (one member, no grant of its own), found again by a slug made from their odinId.
     */
    async personalCircle(odinId: string): Promise<string> {
        const hex = (await hashGuidId(odinId.toLowerCase())).replace(/-/g, '');
        // A slug is at most 14 characters
        const circleId = await this.#create(`i${hex.slice(0, 13)}`, odinId, 0, 'Private Journal notes shared with one person', undefined, 'individual');
        await this.#http().post(this.#url('add'), { circleId, odinId });
        return circleId;
    }

    async #circles(): Promise<CircleWithMembers[]> {
        const { data } = await this.#http().get<CircleWithMembers[]>(this.#url('with-members'));
        return data ?? [];
    }

    async #add(circleId: string, odinIds: string[]): Promise<EnrollResult[]> {
        const results: EnrollResult[] = [];
        for (const odinId of odinIds) {
            try {
                await this.#http().post(this.#url('add'), { circleId, odinId });
                results.push({ odinId, status: 'added' });
            } catch (err) {
                const code = problem(err)?.data?.errorCode;
                if (code === 'contactNotReviewed' || code === 'notAConnectedIdentity') {
                    results.push({ odinId, status: code });
                } else {
                    console.error(`[ShareCircle] Could not add ${odinId}:`, err);
                    results.push({ odinId, status: 'failed' });
                }
            }
        }
        return results;
    }

    /** Moves everyone from the Read-only circle into the full one, then deletes it. */
    async #adoptReadCircle(circleId: string): Promise<void> {
        const readCircle = (await this.#circles()).find(
            (c) => c.circle.slug === READ_CIRCLE_SLUG && stringGuidsEqual(c.circle.appId ?? '', JOURNAL_APP_ID),
        );
        if (!readCircle) return;
        const results = await this.#add(circleId, membersOf(readCircle));
        // Keep it while anyone is left in it, so they don't lose Read; the next share retries
        if (results.some((r) => r.status !== 'added')) return;
        // The body is the bare id; the client's encryption serializes it as JSON
        await this.#http().post(this.#url('delete?removeMembers=true'), readCircle.circle.id);
    }

    async #ensure(): Promise<ShareCircle> {
        let circleId: string;
        try {
            circleId = await this.#create(SHARE_CIRCLE_SLUG, 'Journal shares', ALL_PERMISSIONS);
        } catch (err) {
            const response = problem(err);
            if (response?.status !== 403 || !response.data?.title?.includes('does not own')) throw err;
            return { circleId: await this.#create(READ_CIRCLE_SLUG, 'Journal shares (read only)', READ_PERMISSION), canEdit: false };
        }
        await this.#adoptReadCircle(circleId);
        return { circleId, canEdit: true };
    }

    /** Creates the circle, or finds it by slug; once per provider. */
    ensureShareCircle(): Promise<ShareCircle> {
        this.#circle ??= this.#ensure();
        return this.#circle;
    }

    /** Adds each person on their own, so one refusal doesn't hide the others. */
    async enroll(odinIds: string[]): Promise<EnrollResult[]> {
        const { circleId } = await this.ensureShareCircle();
        return this.#add(circleId, odinIds);
    }

    /** Removes each person; a failure is logged and the rest still go. */
    async unenroll(odinIds: string[]): Promise<void> {
        const { circleId } = await this.ensureShareCircle();
        await this.#remove(circleId, odinIds);
    }

    /** The viewers' circle: Read only, so it never needs the drive to be Journal's. Once per provider. */
    #viewers(): Promise<string> {
        this.#viewerCircle ??= this.#create(
            VIEWER_CIRCLE_SLUG,
            'Journal viewers',
            READ_PERMISSION,
            'People who can read Journal notes you share with them',
        );
        return this.#viewerCircle;
    }

    /** Adds each named viewer to the viewers' circle, as {@link enroll} does. */
    async enrollViewers(odinIds: string[]): Promise<EnrollResult[]> {
        return this.#add(await this.#viewers(), odinIds);
    }

    /** Removes each person from the viewers' circle, as {@link unenroll} does. */
    async unenrollViewers(odinIds: string[]): Promise<void> {
        await this.#remove(await this.#viewers(), odinIds);
    }

    async #remove(circleId: string, odinIds: string[]): Promise<void> {
        for (const odinId of odinIds) {
            try {
                await this.#http().post(this.#url('revoke'), { circleId, odinId });
            } catch (err) {
                console.error(`[ShareCircle] Could not remove ${odinId}:`, err);
            }
        }
    }
}
