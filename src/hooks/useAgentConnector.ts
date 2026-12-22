import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getCircles } from '@homebase-id/js-lib/network';
import { useDotYouClientContext } from '@/components/auth';
import { useAgentGrants } from '@/hooks/useAgentGrants';
import { useSyncService } from '@/hooks/useSyncService';
import { useNoteCollaboration } from '@/hooks/useNoteCollaboration';
import { useMoveNote } from '@/hooks/useMoveNote';
import { useNotes } from '@/hooks/useNotes';
import { setNoteShared } from '@/hooks/useFolderSharing';
import { openSettings } from '@/hooks/useSettingsOpener';
import { useHasConnectorDrive } from '@/hooks/securityContext/useHasConnectorDrive';
import { getNotesByIds, getSyncRecord } from '@/lib/db';
import { getFileHeaderByUniqueId } from '@homebase-id/js-lib/core';
import { BlogConfig, getPostByGlobalTransitId } from '@homebase-id/js-lib/public';
import { sourceNoteMarker, type SourcedArticle } from '@/lib/share/feedArticle';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';
import { isZkEnabled } from '@/lib/homebase/zk';
import { onZkDrive, personEditorRefusal } from '@/lib/homebase/noteDrive';
import { ConnectorDriveProvider, type StoredRequest } from '@/lib/homebase/ConnectorDriveProvider';
import {
    coalesced,
    createConnectorStore,
    MAX_ACCESS_REQUESTS,
    onConnectorPassRequest,
    runConnectorPass,
    type ConnectorActions,
} from '@/lib/agent/connectorMirror';
import { agentDisplayName } from '@/lib/agent/attribution';
import { needsFirstTerm } from '@/lib/agent/grants';
import { requestedFolder } from '@/lib/agent/connector';
import { findOrCreateFolderByName } from '@/hooks/useFolders';
import type { Folder } from '@/types';
import { requestDraft } from '@/lib/share/shareRequest';
import { targetsFromAccess } from '@/lib/share/shareAccess';

export const AGENT_REQUESTS_QUERY_KEY = ['agent-requests'] as const;
export const AGENT_READ_LOG_QUERY_KEY = ['agent-read-log'] as const;

/** The pass with the latest grants and actions (useAgentConnector mounts once, in JournalLayout). */
let latestPass = async () => {};
/** One pass at a time; a request during one runs another right after it. */
const runPass = coalesced(() => latestPass());

/** Access requests already shown in a notice this session. */
const noticed = new Set<string>();

export const describeAccessRequest = (request: Extract<StoredRequest['request'], { kind: 'access' }>) =>
    `${agentDisplayName(request.by) ?? 'An agent'} asks for ${request.access === 'write' ? 'Read + write' : 'Read'} access to “${request.folder}”.`;

/**
 * Keeps the connector drive (#1543) in step, once the app may use it: a pass after every full sync,
 * when the grants change, and as soon as an agent writes there (useJournalWebsocket). A pass
 * that changed a note syncs again, so the merge and an agent's images reach the server. A new
 * access request shows a notice.
 */
export function useAgentConnector(): void {
    const client = useDotYouClientContext();
    const queryClient = useQueryClient();
    const hasDrive = useHasConnectorDrive();
    // Not loaded until the app may use the connector drive: nothing to keep in step before then
    const { grants, isLoaded, renewRead } = useAgentGrants({ enabled: hasDrive });
    const { lastSyncedAt, sync, syncNote } = useSyncService();
    const { share, revoke } = useNoteCollaboration();
    const moveNote = useMoveNote();
    const trashNote = useNotes().trashNote.mutateAsync;

    const actions: ConnectorActions = {
        moveNote,
        trashNote,
        share: async (id, request) => {
            const [note] = await getNotesByIds([id]);
            if (!note) return 'Note not found.';
            const { isPublic, isCollaborative } = note.metadata;
            if (request.access === 'public') {
                if (isCollaborative) return 'The note is shared with people. Ask to stop sharing it with them first.';
                await setNoteShared(client, syncNote, id, true);
                return undefined;
            }
            if (request.access === 'private') {
                if (isPublic) await setNoteShared(client, syncNote, id, false);
                else if (isCollaborative && !(await revoke(note))) return "Journal couldn't stop sharing the note.";
                return undefined;
            }
            if (isPublic) return 'The note is public. Ask to make it private first.';
            const circles = (await getCircles(client, true)).flatMap((c) => (c.id ? [{ id: c.id, name: c.name, disabled: c.disabled }] : []));
            const { entries, refused } = requestDraft(request, circles, personEditorRefusal(onZkDrive(await getSyncRecord(id), note.metadata)));
            if (refused.length > 0) return refused.join('; ');
            const result = await share(id, targetsFromAccess(entries, (circleId) => circles.find((c) => c.id === circleId)?.name ?? circleId));
            return result.shared ? undefined : "Journal couldn't share the note.";
        },
        noteOnServer: async (id) => {
            const drives = isZkEnabled() ? [JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE] : [JOURNAL_DRIVE];
            const found = await Promise.all(drives.map((drive) => getFileHeaderByUniqueId(client, drive, id, { decrypt: false })));
            return found.some((header) => header !== null);
        },
        // Stricter than saveFeedPost: a post from before posts named their note is never one an agent may point a note at
        isNotesFeedPost: async (id, postId) =>
            (await getPostByGlobalTransitId<SourcedArticle>(client, BlogConfig.PublicChannelId, postId))?.fileMetadata.appData.content
                .sourceNote === (await sourceNoteMarker(id)),
    };
    const pass = async () => {
        // Grants from before read terms existed get their first 30 days now, not forever
        if (needsFirstTerm(grants)) renewRead();
        try {
            const { accessRequests, changed } = await runConnectorPass(createConnectorStore(client), actions, grants, client.getHostIdentity());
            queryClient.setQueryData(AGENT_REQUESTS_QUERY_KEY, accessRequests);
            for (const { fileId, request } of accessRequests) {
                if (request.kind !== 'access' || noticed.has(fileId)) continue;
                noticed.add(fileId);
                toast(describeAccessRequest(request), { action: { label: 'Review', onClick: () => openSettings('agent-access') } });
            }
            if (changed) void sync();
            void queryClient.invalidateQueries({ queryKey: AGENT_READ_LOG_QUERY_KEY });
        } catch (err) {
            console.error('[useAgentConnector] Pass failed:', err);
        }
    };
    useEffect(() => {
        latestPass = pass;
    });

    // Not before a sync that worked: the local notes decide what the drive keeps
    const ready = hasDrive && isLoaded && !!lastSyncedAt;
    useEffect(() => {
        if (!ready) return;
        const timer = setTimeout(runPass, 1000);
        return () => clearTimeout(timer);
    }, [ready, grants, lastSyncedAt]);
    useEffect(() => (ready ? onConnectorPassRequest(() => void runPass()) : undefined), [ready]);
}

/**
 * The access requests agents left, for Settings → Agent access. Nothing is granted until the owner
 * approves one: that sets the folder's grant (creating a folder of that name if there is none),
 * and never for a locked folder.
 */
export function useAgentAccessRequests(folders: readonly Folder[]) {
    const client = useDotYouClientContext();
    const queryClient = useQueryClient();
    const hasDrive = useHasConnectorDrive();
    const { setFolder } = useAgentGrants();
    const { syncFolder } = useSyncService();
    const { data } = useQuery({
        queryKey: AGENT_REQUESTS_QUERY_KEY,
        queryFn: async () => (await new ConnectorDriveProvider(client).listRequests('access')).requests.slice(0, MAX_ACCESS_REQUESTS),
        enabled: hasDrive,
    });
    const decline = async (fileId: string) => {
        await new ConnectorDriveProvider(client).deleteRequest(fileId);
        queryClient.setQueryData<StoredRequest[]>(AGENT_REQUESTS_QUERY_KEY, (current) => current?.filter((r) => r.fileId !== fileId));
    };
    const approve = async ({ fileId, request }: StoredRequest) => {
        if (request.kind !== 'access') return;
        const folder = requestedFolder(folders, request.folder);
        if (folder?.locked) return;
        const folderId = folder?.id ?? (await findOrCreateFolderByName(request.folder));
        if (!folder) void syncFolder(folderId);
        setFolder(folderId, request.access);
        await decline(fileId);
    };
    return {
        requests: (data ?? []).flatMap((r) => (r.request.kind === 'access' ? [{ ...r, request: r.request, folder: requestedFolder(folders, r.request.folder) }] : [])),
        approve,
        decline,
    };
}

const MAX_READS_SHOWN = 20;

/** The latest notes the MCP read, newest first (#1559): id, time and the note's title when it is on this device. */
export function useAgentReadLog() {
    const client = useDotYouClientContext();
    const hasDrive = useHasConnectorDrive();
    const { data } = useQuery({
        queryKey: AGENT_READ_LOG_QUERY_KEY,
        queryFn: async () => {
            const reads = (await new ConnectorDriveProvider(client).loadReadLog()).reads.slice(-MAX_READS_SHOWN).reverse();
            const titles = new Map((await getNotesByIds([...new Set(reads.map((r) => r.noteId))])).map((n) => [n.docId, n.title]));
            return reads.map((r) => ({ ...r, title: titles.get(r.noteId) }));
        },
        enabled: hasDrive,
    });
    return data ?? [];
}
