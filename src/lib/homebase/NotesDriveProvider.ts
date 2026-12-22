import {
    uploadFile,
    patchFile,
    queryBatch,
    deleteFile,
    getFileHeader,
    getFileHeaderByUniqueId,
    getPayloadBytes,
    getThumbBytes,
    getContentFromHeaderOrPayload,
    decryptKeyHeaderOverPeer,
    getDrivePublicKey,
    getShares,
    getUnsealedCircleMembers,
    sealCircleKeyToMembers,
    shareFiles,
    withdrawShare,
    DrivePermissionType,
    SecurityGroupType,
    type AccessControlList,
    type DotYouClient,
    type DeletedHomebaseFile,
    type HomebaseFile,
    type UploadFileMetadata,
    type UploadInstructionSet,
    type UpdateInstructionSet,
    type PayloadFile,
    type ThumbnailFile,
    type EncryptedKeyHeader,
    type KeyHeader,
    type ImageSize,
    type TargetDrive,
} from '@homebase-id/js-lib/core';
import * as Y from 'yjs';
import {
    getContentFromHeaderOrPayloadOverPeer,
    getFileHeaderBytesOverPeerByUniqueId,
    getFileHeaderOverPeerByUniqueId,
    getPayloadBytesOverPeer,
} from '@homebase-id/js-lib/peer';
import { drivesEqual, getRandom16ByteArray, stringGuidsEqual, tryJsonParse } from '@homebase-id/js-lib/helpers';
import { GetProfileCard } from '@homebase-id/js-lib/public';
import {
    JOURNAL_DRIVE,
    JOURNAL_PRIVATE_DRIVE,
    JOURNAL_CONNECTOR_DRIVE,
    JOURNAL_PRIVATE_DRIVE_SLUG,
    JOURNAL_APP_SLUG,
    MAIN_FOLDER_ID,
    JOURNAL_FILE_TYPE,
    JOURNAL_DATA_TYPE,
    PUBLIC_COPY_DATA_TYPE,
    MOVING_COPY_DATA_TYPE,
    PAYLOAD_KEY_CONTENT,
    PAYLOAD_KEY_IMAGE_PREFIX,
    PAYLOAD_KEY_CARD_IMAGE,
    JOURNAL_APP_ID,
    JOURNAL_PUSH_TYPE_EDIT,
} from './config';
import type { NoteFileContent, DocumentMetadata } from '@/types';

// js-lib's PushNotificationOptions lacks the server's collapse option
type AppNotificationOptions = NonNullable<UpdateInstructionSet['appNotificationOptions']> & { collapseId?: string };
import { buildPublicCard, sameCardImageFrom, type CardImageFrom, type PublicCard } from '@/lib/share/publicCard';
import { parseAttachmentSrc } from '@/lib/utils/attachmentSrc';
import { sameBytes } from '@/lib/utils';
import { noteAcl, noteAppData, noteFileContent } from './noteUploadMetadata';
import { buildContentPayloads, buildImagePayload } from './noteImagePayloads';
import { retargetAttachments } from '@/lib/yjs/imageRefs';
import { InvitationDriveProvider } from './InvitationDriveProvider';
import { ShareCircleProvider } from './ShareCircleProvider';

export interface ImageUploadData {
    file: Blob;
    filename?: string;
    /** Set where thumbnails can't be drawn (no canvas); see buildImagePayload. */
    naturalSize?: ImageSize;
}

/** A card with no keys is left out of the public header content entirely. */
const nonEmptyCard = (card: PublicCard): PublicCard | undefined =>
    Object.keys(card).length > 0 ? card : undefined;

/** What the file's card image payload was drawn from, per the card in its header; undefined without one. */
function drawnCardImageFrom(header: HomebaseFile<NoteFileContent>): CardImageFrom | undefined {
    if (!header.fileMetadata.payloads?.some((p) => p.key === PAYLOAD_KEY_CARD_IMAGE)) return undefined;
    // Content may come back as a string or an already-parsed object (see makeNotePublic).
    const raw: unknown = header.fileMetadata.appData.content;
    const content = typeof raw === 'string' ? tryJsonParse<{ card?: PublicCard }>(raw) : (raw as { card?: PublicCard } | undefined);
    return content?.card?.cardImageFrom;
}

/** Whether the file's card image payload was drawn from `from`, per the card in its header. */
function isCardImageCurrent(header: HomebaseFile<NoteFileContent>, from: CardImageFrom): boolean {
    const drawn = drawnCardImageFrom(header);
    return !!drawn && sameCardImageFrom(drawn, from);
}

/**
 * NotesDriveProvider handles all note operations with Homebase.
 * Notes are stored as files with JOURNAL_FILE_TYPE (605) and JOURNAL_DATA_TYPE (706).
 * Yjs content is stored as a payload with key PAYLOAD_KEY_CONTENT ('jrnl_txt').
 * Images are stored as payloads with keys like 'jrnl_img0', 'jrnl_img1', etc.
 *
 * On the zero-knowledge drive (#1540) a note is always encrypted and Owner-only, its tags stay
 * in the encrypted content only, and a public note gets a public copy on the journal drive. It is
 * shared with people through Private Share (#1542): each person's own circle, with its own key.
 * On the connector drive (#1543) a note is an agent's copy: always encrypted and Owner-only.
 */
export class NotesDriveProvider {
    #dotYouClient: DotYouClient;
    #invitations: InvitationDriveProvider;
    #drive: TargetDrive;
    #zk: boolean;
    #connector: boolean;
    #dataType: number;

    /** `publicCopy`: writes the public copies of notes on the zero-knowledge drive (#1540). */
    constructor(dotYouClient: DotYouClient, drive: TargetDrive = JOURNAL_DRIVE, publicCopy = false) {
        this.#dotYouClient = dotYouClient;
        this.#invitations = new InvitationDriveProvider(dotYouClient);
        this.#drive = drive;
        this.#zk = drivesEqual(drive, JOURNAL_PRIVATE_DRIVE);
        this.#connector = drivesEqual(drive, JOURNAL_CONNECTOR_DRIVE);
        this.#dataType = publicCopy ? PUBLIC_COPY_DATA_TYPE : JOURNAL_DATA_TYPE;
    }

    /**
     * The note's ACL; on the zero-knowledge drive always Owner: its public copy is what's public, and
     * its Private Share shares are who else reads it (#1542). A connector copy (#1543) is Owner-only too.
     */
    #acl(content: Parameters<typeof noteAcl>[0]): AccessControlList {
        return this.#zk || this.#connector ? { requiredSecurityGroup: SecurityGroupType.Owner } : noteAcl(content);
    }

    /**
     * The note's appData; on the zero-knowledge drive without the plaintext tag hashes (filtered
     * locally instead), and a public copy marked by its dataType so no pull takes it for a note.
     */
    #appData(uniqueId: string, metadata: DocumentMetadata, content: string) {
        const appData = { ...noteAppData(uniqueId, metadata, content), dataType: this.#dataType };
        return this.#zk ? { ...appData, tags: undefined } : appData;
    }

    /**
     * Query notes from Homebase with pagination.
     * Uses queryBatch with proper cursor params.
     */
    async queryNotes(cursor?: string, pageSize = 50): Promise<{
        notes: HomebaseFile<NoteFileContent>[];
        cursor: string;
    }> {
        const response = await queryBatch(this.#dotYouClient, {
            targetDrive: this.#drive,
            fileType: [JOURNAL_FILE_TYPE],
        }, {
            maxRecords: pageSize,
            cursorState: cursor,
            includeMetadataHeader: true,
            includeTransferHistory: false,
            ordering: 'newestFirst',
            sorting: 'anyChangeDate',
        });

        const notes = await Promise.all(
            response.searchResults.map(async (file) => {
                const content = await getContentFromHeaderOrPayload<NoteFileContent>(
                    this.#dotYouClient,
                    this.#drive,
                    file,
                    true
                );

                return {
                    ...file,
                    fileMetadata: {
                        ...file.fileMetadata,
                        appData: { ...file.fileMetadata.appData, content: content },
                    },
                } as HomebaseFile<NoteFileContent>;
            })
        );

        return { notes, cursor: response.cursorState || '' };
    }

    /**
     * Query notes by folder (using groupId).
     * The folderId is stored as groupId in Homebase for easy filtering.
     */
    async queryNotesByFolder(folderId: string): Promise<HomebaseFile<NoteFileContent>[]> {
        const response = await queryBatch(this.#dotYouClient, {
            targetDrive: this.#drive,
            fileType: [JOURNAL_FILE_TYPE],
            groupId: [folderId],
        }, {
            maxRecords: 100,
            includeMetadataHeader: true,
            ordering: 'newestFirst',
        });

        return Promise.all(
            response.searchResults.map(async (file) => {
                const content = await getContentFromHeaderOrPayload<NoteFileContent>(
                    this.#dotYouClient,
                    this.#drive,
                    file,
                    true
                );

                return {
                    ...file,
                    fileMetadata: {
                        ...file.fileMetadata,
                        appData: { ...file.fileMetadata.appData, content: content },
                    },
                } as HomebaseFile<NoteFileContent>;
            })
        );
    }

    /**
     * Get a single note by uniqueId (local docId).
     * If authorOdinId is provided and differs from the host identity,
     * the note is fetched over peer from the author's identity server.
     *
     * @param uniqueId - The unique ID of the note
     * @param authorOdinId - Optional owner identity; if different from host, fetches over peer
     * @param options - Optional settings (decrypt)
     */
    async getNote(uniqueId: string, authorOdinId?: string, options?: {
        decrypt?: boolean;
    }): Promise<HomebaseFile<NoteFileContent> | null> {
        const hostIdentity = this.#dotYouClient.getHostIdentity();
        const isPeer = authorOdinId && authorOdinId !== hostIdentity;

        if (isPeer) {
            try {
                // Undecrypted, the content stays the ciphertext dsrToContent opens: js-lib's
                // getFileHeaderOverPeerByUniqueId parses it anyway, which turns it into {} (#1554)
                const note = options?.decrypt === false
                    ? await getFileHeaderBytesOverPeerByUniqueId(
                        this.#dotYouClient, authorOdinId, this.#drive, uniqueId, { decrypt: false },
                    ) as unknown as HomebaseFile<NoteFileContent> | null
                    : await getFileHeaderOverPeerByUniqueId<NoteFileContent>(
                        this.#dotYouClient,
                        authorOdinId,
                        this.#drive,
                        uniqueId,
                    );
                // A Private Share that ended reads as an empty deleted file, not as a 404 (#1656)
                return (note as HomebaseFile | DeletedHomebaseFile | null)?.fileState === 'deleted' ? null : note;
            } catch (err) {
                console.error('[NotesDriveProvider.getNote] peer fetch failed:', err);
                throw err;
            }
        }

        const header = await getFileHeaderByUniqueId<NoteFileContent>(
            this.#dotYouClient,
            this.#drive,
            uniqueId,
            { decrypt: options?.decrypt }
        );
        if (!header) return null;

        return header;
    }

    /**
     * Get the Yjs payload for a note.
     * If authorOdinId is provided and differs from the host identity,
     * the payload is fetched over peer from the author's identity server.
     *
     * @param fileId - The remote file ID
     * @param authorOdinId - Optional owner identity; if different from host, fetches over peer
     * @param lastModified - Optional last modified timestamp for caching
     */
    async getNotePayload(fileId: string, authorOdinId?: string, lastModified?: number): Promise<Uint8Array | null> {
        const hostIdentity = this.#dotYouClient.getHostIdentity();
        const isPeer = authorOdinId && authorOdinId !== hostIdentity;

        if (isPeer) {
            try {
                const result = await getPayloadBytesOverPeer(
                    this.#dotYouClient,
                    authorOdinId,
                    this.#drive,
                    fileId,
                    PAYLOAD_KEY_CONTENT,
                    { decrypt: true, lastModified }
                );
                return result?.bytes || null;
            } catch (err) {
                console.error('[NotesDriveProvider.getNotePayload] peer fetch failed:', err);
                throw err;
            }
        }

        const result = await getPayloadBytes(
            this.#dotYouClient,
            this.#drive,
            fileId,
            PAYLOAD_KEY_CONTENT,
            { decrypt: true, lastModified }
        );
        return result?.bytes || null;
    }

    /**
     * Create a new note with optional Yjs blob and images.
     */
    async createNote(
        uniqueId: string,
        metadata: DocumentMetadata,
        yjsBlob?: Uint8Array,
        images?: ImageUploadData[],
        options?: {
            encrypt?: boolean;
            onversionConflict?: () => void;
        }
    ): Promise<{ fileId: string; versionTag: string; imagePayloadKeys: string[] }> {
        // A public note is stored unencrypted; the server rejects a payload IV
        // (invalidUpload) when the file header isn't encrypted. Drive isEncrypted, the
        // payload IV, and the ACL below off metadata.isPublic so they can't diverge
        // (mirrors updateNote). Honor the encrypt option for non-public notes.
        // On the zero-knowledge drive a public note stays private: its public copy is what's shared.
        const isEncrypted = this.#zk || this.#connector || (metadata.isPublic ? false : (options?.encrypt ?? true));
        const payloads: PayloadFile[] = buildContentPayloads(yjsBlob, isEncrypted);
        const thumbnails: ThumbnailFile[] = [];
        const imagePayloadKeys: string[] = [];

        // Process images
        if (images) {
            for (let i = 0; i < images.length; i++) {
                const payloadKey = `${PAYLOAD_KEY_IMAGE_PREFIX}${i}`;
                imagePayloadKeys.push(payloadKey);
                const image = await buildImagePayload(images[i].file, images[i].filename, payloadKey);
                payloads.push(image.payload);
                thumbnails.push(...image.thumbnails);
            }
        }

        const uploadMetadata: UploadFileMetadata = {
            allowDistribution: false,
            appData: this.#appData(uniqueId, metadata, JSON.stringify(noteFileContent(metadata))),
            isEncrypted,
            accessControlList: this.#acl(metadata),
        };

        const instructionSet: UploadInstructionSet = {
            transferIv: getRandom16ByteArray(),
            storageOptions: { drive: this.#drive },

        };

        const result = await uploadFile(
            this.#dotYouClient,
            instructionSet,
            uploadMetadata,
            payloads,
            thumbnails,
            isEncrypted,
            options?.onversionConflict
        );

        if (!result) {
            throw new Error('Failed to create note');
        }
        if (this.#zk && metadata.isPublic && yjsBlob) await this.#writePublicCopy(uniqueId, result.file.fileId, metadata, yjsBlob);

        return {
            fileId: result.file.fileId,
            versionTag: result.newVersionTag,
            imagePayloadKeys,
        };
    }

    /**
     * Update an existing note using patchFile.
     * Uses optimistic concurrency with onVersionConflict for lazy conflict resolution.
     * If authorOdinId differs from host identity, the update is sent over peer
     * using globalTransitId instead of fileId.
     *
     * @param uniqueId - The unique ID of the note
     * @param fileId - The remote file ID
     * @param versionTag - The cached version tag (may be stale)
     * @param metadata - Document metadata to update
     * @param authorOdinId - Owner identity; if different from host, updates over peer
     * @param globalTransitId - Required for peer updates to identify the file
     * @param yjsBlob - Optional Yjs blob to update
     * @param cachedKeyHeader - Optional cached encrypted key header (avoids network call)
     * @returns The new versionTag and the encryptedKeyHeader used (for caching)
     */
    async updateNote(
        uniqueId: string,
        fileId: string,
        versionTag: string,
        metadata: DocumentMetadata,
        authorOdinId?: string,
        globalTransitId?: string,
        yjsBlob?: Uint8Array,
        cachedKeyHeader?: EncryptedKeyHeader,
        options?: {
            onVersionConflict?: () => void;
            toDeletePayloads?: { key: string }[];
            /** Peer update only: also push the note owner (#746). */
            notifyOwner?: boolean;
            /** More payloads, and their thumbnails, for this same patch (a public copy's images). */
            payloads?: PayloadFile[];
            thumbnails?: ThumbnailFile[];
        }
    ): Promise<{ versionTag: string; encryptedKeyHeader?: EncryptedKeyHeader }> {
        const hostIdentity = this.#dotYouClient.getHostIdentity();
        const isPeer = authorOdinId && authorOdinId !== hostIdentity;
        // On the zero-knowledge drive the note itself stays private: its public copy is updated below.
        // An agent's copy (#1543) only says the note is public.
        const isPublic = metadata.isPublic && !this.#zk && !this.#connector;

        const noteContent: NoteFileContent = {
            ...noteFileContent(metadata),
            isCollaborative: metadata.isCollaborative,
            circleIds: metadata.circleIds,
            odinIds: metadata.odinIds,
            editorOdinIds: metadata.editorOdinIds,
            recipients: metadata.recipients,
            viewerCircleIds: metadata.viewerCircleIds,
            viewerRecipients: metadata.viewerRecipients,
            lastEditedBy: metadata.lastEditedBy,
            shareRequest: metadata.shareRequest,
        };
        // A public note's content is stored unencrypted (world-readable). Project
        // it to a minimal, non-sensitive subset so the owner's social graph
        // (circleIds/recipients) and lastEditedBy never leak into plaintext. The
        // private branch keeps the full object, so making a note private restores it.
        // The owner-authored share fields are meant to be public; undefined ones (and
        // an empty link card) are dropped by JSON.stringify.
        const card = isPublic ? buildPublicCard(yjsBlob, metadata) : undefined;
        // The card image rides on this same patch. Without the content we can't tell
        // whether the cover changed, so a content-less save leaves it alone.
        const cardChange = card && yjsBlob && !isPeer ? await this.#cardImageChange(fileId, card.cardImageFrom, options?.payloads) : undefined;
        // A card kept as it is (it couldn't be redrawn here) keeps saying what it was drawn from, so the app redraws it.
        if (card && cardChange?.kept) card.cardImageFrom = cardChange.keptFrom;
        const serializedContent = card
            ? JSON.stringify({
                title: metadata.title,
                tags: metadata?.tags || [],
                isPublic: true,
                shareDescription: metadata.shareDescription,
                shareIndexable: metadata.shareIndexable,
                shareUnlisted: metadata.shareUnlisted,
                feedPostId: metadata.feedPostId,
                feedSummary: metadata.feedSummary,
                card: nonEmptyCard(card),
            })
            : JSON.stringify(noteContent);
        // A public note is stored unencrypted; the server rejects a payload IV
        // (invalidUpload) when the file header isn't encrypted. Keep the IV and
        // isEncrypted below driven by this one flag so they can't diverge.
        const isEncrypted = !isPublic;
        const payloads = [...buildContentPayloads(yjsBlob, isEncrypted), ...(options?.payloads ?? [])];
        let toDeletePayloads = options?.toDeletePayloads;
        if (cardChange?.upload) payloads.push({ key: PAYLOAD_KEY_CARD_IMAGE, payload: cardChange.upload });
        if (cardChange?.remove) toDeletePayloads = [...(toDeletePayloads ?? []), { key: PAYLOAD_KEY_CARD_IMAGE }];

        const uploadMetadata: UploadFileMetadata = {
            versionTag,
            allowDistribution: isPeer ? true : false,
            appData: this.#appData(uniqueId, metadata, serializedContent),
            isEncrypted,
            // A public note is stored Anonymous + unencrypted (see makeNotePublic).
            // Editing one must NOT re-encrypt it or revert the ACL to Owner, or the
            // share breaks and the SDK tries to encrypt with a key the file lacks.
            accessControlList: this.#acl(metadata),
        };

        // A peer update is addressed by globalTransitId, not fileId; without it the
        // SDK would send `undefined` and patch the wrong (or no) file.
        if (isPeer && !globalTransitId) {
            throw new Error(`Peer update requires globalTransitId for ${uniqueId}`);
        }

        const updateInstructions: UpdateInstructionSet = isPeer && globalTransitId
            ? {
                locale: 'peer' as const,
                file: {
                    globalTransitId,
                    targetDrive: this.#drive,
                },
                recipients: [authorOdinId],
                versionTag,
                ...(options?.notifyOwner && {
                    useAppNotification: true,
                    // No note title: the push passes through the server in the clear.
                    // collapseId/timeToLiveSeconds are server options js-lib does not type yet.
                    appNotificationOptions: {
                        appId: JOURNAL_APP_ID,
                        typeId: JOURNAL_PUSH_TYPE_EDIT,
                        tagId: uniqueId,
                        silent: false,
                        unEncryptedMessage: 'Edited a shared note',
                        collapseId: uniqueId,
                    } as AppNotificationOptions,
                }),
            }
            : {
                locale: 'local' as const,
                file: { fileId, targetDrive: this.#drive },
                versionTag,
            };

        // A note shared with the host through Private Share (#1542): its key opens through the share, and the patch keeps it
        const shareKeyHeader = isPeer && this.#zk ? await this.#shareKeyHeader(authorOdinId, uniqueId) : undefined;

        // A conflict's own update writes the public copy, from the merged content
        let conflicted = false;
        const onVersionConflict = options?.onVersionConflict && (() => {
            conflicted = true;
            return options.onVersionConflict!();
        });
        const result = await patchFile(
            this.#dotYouClient,
            // No key header for a public note — it's stored unencrypted, so passing
            // a cached (or empty) header would make the SDK encrypt the payload.
            isPublic ? undefined : shareKeyHeader ?? cachedKeyHeader,
            updateInstructions,
            uploadMetadata,
            payloads,
            options?.thumbnails,
            toDeletePayloads,
            onVersionConflict,
            shareKeyHeader && { throughShare: true },
        );

        if (!result) {
            throw new Error('Failed to update note');
        }
        // The note itself is saved: a copy that fails is written again on its next save
        if (this.#zk && metadata.isPublic && yjsBlob && !conflicted) {
            await this.#writePublicCopy(uniqueId, fileId, metadata, yjsBlob)
                .catch((err: unknown) => console.error(`[NotesDriveProvider] Could not update the public copy of ${uniqueId}:`, err));
        }

        return {
            versionTag: result.newVersionTag,
            encryptedKeyHeader: cachedKeyHeader,
        };
    }

    /** The key of `owner`'s note on their zero-knowledge drive, opened with the circle key they sealed to the host. */
    async #shareKeyHeader(owner: string, uniqueId: string): Promise<KeyHeader> {
        const header = await getFileHeaderOverPeerByUniqueId(this.#dotYouClient, owner, this.#drive, uniqueId, { decrypt: false });
        if (!header) throw new Error(`Note ${uniqueId} not found on ${owner}`);
        return decryptKeyHeaderOverPeer(this.#dotYouClient, owner, this.#drive, header);
    }

    /**
     * What a save of a public note does to its card image: upload a new one when its
     * title, excerpt or cover (src or positionY) changed since the last one was drawn,
     * remove it when the new one can't be drawn, else nothing.
     * Where no card can be drawn at all (the MCP server, in Node), an existing card is
     * kept: deleting it would break link previews whose page metadata is still cached.
     */
    async #cardImageChange(
        fileId: string,
        from: CardImageFrom | undefined,
        /** Payloads the same patch uploads: the cover may be one of them. */
        uploading: PayloadFile[] = [],
    ): Promise<{ upload?: Blob; remove: boolean; kept?: boolean; keptFrom?: CardImageFrom }> {
        let header: HomebaseFile<NoteFileContent> | null = null;
        try {
            header = await getFileHeader<NoteFileContent>(this.#dotYouClient, this.#drive, fileId, { decrypt: true });
        } catch (e) {
            console.warn('[NotesDriveProvider] could not read the header for the card image', e);
        }
        if (from && header && isCardImageCurrent(header, from)) return { remove: false };
        const { canRenderCardImage } = await import('@/lib/share/cardImage');
        if (!canRenderCardImage()) {
            const hasCard = !!header?.fileMetadata.payloads?.some((p) => p.key === PAYLOAD_KEY_CARD_IMAGE);
            if (!hasCard || !header) return { remove: false };
            const keptFrom = drawnCardImageFrom(header);
            // A card drawn over a replaced cover shows the old photo: delete it so og:image falls back to the new cover until the app redraws.
            if (keptFrom?.cover && from?.cover?.src !== keptFrom.cover.src) return { remove: true };
            return { remove: false, kept: true, keptFrom };
        }
        const readCover = async (key: string) =>
            uploading.find((p) => p.key === key)?.payload ?? this.readPayloadBlob(fileId, key, header);
        const upload = from ? await this.#drawCardImage(fileId, from, readCover) : null;
        if (upload) return { upload, remove: false };
        return { remove: !!header?.fileMetadata.payloads?.some((p) => p.key === PAYLOAD_KEY_CARD_IMAGE) };
    }

    /**
     * Draw the 1200×630 card image of `from`. A cover on another file is left out (the
     * share page won't follow it either). Null when this file's cover can't be read, this
     * browser can't draw it, or drawing fails.
     */
    async #drawCardImage(
        fileId: string,
        from: CardImageFrom,
        readCover: (payloadKey: string) => Promise<Blob | null>,
    ): Promise<Blob | null> {
        const ref = from.cover ? parseAttachmentSrc(from.cover.src, fileId) : null;
        try {
            const { canRenderCardImage, renderCardImage } = await import('@/lib/share/cardImage');
            if (!canRenderCardImage()) return null;
            const image = ref ? await readCover(ref.payloadKey) : null;
            if (ref && !image) return null;
            const text = { title: from.title, excerpt: from.excerpt, author: await this.#authorName() };
            return await renderCardImage(text, image && from.cover ? { image, positionY: from.cover.positionY } : undefined);
        } catch (e) {
            console.warn('[NotesDriveProvider] could not draw the card image', e);
            return null;
        }
    }

    /** The owner's public profile name, as the share page's byline shows it; the identity when there is none. */
    async #authorName(): Promise<string> {
        const identity = this.#dotYouClient.getHostIdentity();
        const card = await GetProfileCard(identity).catch(() => undefined);
        return card?.name || identity;
    }

    /** A payload as a Blob, read with its lastModified so the browser can't hand back a stale copy (#451). */
    async readPayloadBlob(
        fileId: string,
        key: string,
        header: HomebaseFile<NoteFileContent> | null,
        lastModified = header?.fileMetadata.payloads?.find((p) => p.key === key)?.lastModified
    ): Promise<Blob | null> {
        const data = await getPayloadBytes(this.#dotYouClient, this.#drive, fileId, key, { decrypt: true, lastModified });
        return data ? new Blob([new Uint8Array(data.bytes)], { type: data.contentType }) : null;
    }

    /**
     * The card image the share dialog previews for a public note: its uploaded card
     * image when that was drawn from `from`, else the same image drawn here.
     */
    async getCardImage(fileId: string, from: CardImageFrom): Promise<Blob | null> {
        const header = await getFileHeader<NoteFileContent>(this.#dotYouClient, this.#drive, fileId, { decrypt: true });
        if (header && isCardImageCurrent(header, from)) {
            const uploaded = await this.readPayloadBlob(fileId, PAYLOAD_KEY_CARD_IMAGE, header);
            if (uploaded) return uploaded;
        }
        return this.#drawCardImage(fileId, from, (key) => this.readPayloadBlob(fileId, key, header));
    }

    /**
     * Add an image to an existing note using patchFile.
     * Uses uniqueId to look up the file, ensuring consistency with how notes are tracked.
     */
    // Payload keys are max-index-derived (never reused) and encryption/ACL/key
    // header mirror the existing file, so adding an image can't corrupt an image
    // or re-scope the note (was a corruption TODO).
    // `minIndex` is the note's own key counter: the max only sees live payloads, so
    // deleting the top image would hand its key (and its cached picture) out again (#373).
    async addImageToNote(
        uniqueId: string,
        versionTag: string,
        image: ImageUploadData,
        minIndex = 0,
        isRetry = false,
    ): Promise<{ versionTag: string; payloadKey: string }> {
        // Fetch existing file header by uniqueId to get encryption key and fileId
        const existingHeader = await this.getNote(
            uniqueId,
            undefined,
            { decrypt: true }
        );

        if (!existingHeader) {
            throw new Error(`Cannot add image: note with uniqueId ${uniqueId} not found`);
        }
        // Derive the next image key from the MAX existing index, not the count:
        // after a deletion (jrnl_img0, jrnl_img2) the count would collide with an
        // existing key and silently overwrite that image.
        const imgKeys = (existingHeader.fileMetadata.payloads ?? [])
            .map(p => p.key)
            .filter(k => k.startsWith(PAYLOAD_KEY_IMAGE_PREFIX));
        const nextIdx = 1 + imgKeys.reduce((max, k) => {
            const n = parseInt(k.slice(PAYLOAD_KEY_IMAGE_PREFIX.length), 10);
            return Number.isFinite(n) ? Math.max(max, n) : max;
        }, minIndex - 1);

        const fileId = existingHeader.fileId;
        const appData = existingHeader.fileMetadata.appData

        const payloadKey = `${PAYLOAD_KEY_IMAGE_PREFIX}${nextIdx}`;
        const { payload, thumbnails } = await buildImagePayload(
            image.file,
            // A payload descriptor is plaintext to the server: no filename on the zero-knowledge drive
            this.#zk ? undefined : image.filename,
            payloadKey,
            existingHeader.fileMetadata.isEncrypted ? getRandom16ByteArray() : undefined,
            image.naturalSize
        );

        // Mirror the existing file's visibility so adding an image never re-encrypts
        // a public note or strips a collaborative note's circle ACL. Content may come
        // back as a string or an already-parsed object (see makeNotePublic).
        const isEncrypted = existingHeader.fileMetadata.isEncrypted;
        const existingContent: NoteFileContent =
            (typeof appData.content === 'string'
                ? tryJsonParse<NoteFileContent>(appData.content)
                : appData.content) ?? ({} as NoteFileContent);
        const uploadMetadata: UploadFileMetadata = {
            versionTag: existingHeader.fileMetadata.versionTag,
            allowDistribution: false,
            appData: {
                ...appData,
                content: JSON.stringify(existingContent),
            },
            isEncrypted,
            accessControlList: this.#acl(existingContent),
        };

        // UpdateLocalInstructionSet for patchFile
        const updateInstructions: UpdateInstructionSet = {
            locale: 'local',
            file: { fileId, targetDrive: this.#drive },
            versionTag: existingHeader.fileMetadata.versionTag || versionTag,
        };

        let retried: { versionTag: string; payloadKey: string } | undefined;
        const result = await patchFile(
            this.#dotYouClient,
            // Only an encrypted file has a key header; passing one for a public
            // (unencrypted) note would make the SDK encrypt the payload.
            isEncrypted ? existingHeader.sharedSecretEncryptedKeyHeader : undefined,
            updateInstructions,
            uploadMetadata,
            [payload],
            thumbnails,
            undefined, // toDeletePayloads
            // A content save on this note can land between the header fetch and this
            // patch (#469). Refetch the header and retry once; the patch only adds a
            // new payload and writes back the fresh header's appData, so it can't
            // clobber anything newer.
            isRetry ? undefined : async () => {
                retried = await this.addImageToNote(uniqueId, versionTag, image, minIndex, true);
            }
        );
        if (retried) return retried;

        if (!result) {
            throw new Error('Failed to add image to note');
        }

        return {
            versionTag: result.newVersionTag,
            payloadKey,
        };
    }

    /**
     * Delete a note from Homebase
     */
    async deleteNote(fileId: string, uniqueId?: string): Promise<void> {
        // The public copy first: a retry after a failed copy delete finds the note still there
        if (this.#zk && uniqueId) await this.#deletePublicCopy(uniqueId);
        await deleteFile(this.#dotYouClient, this.#drive, fileId);
    }

    /** The journal drive's public copy of a note on the zero-knowledge drive (#1540): the file with its uniqueId. */
    #publicCopy(uniqueId: string) {
        return getFileHeaderByUniqueId<NoteFileContent>(this.#dotYouClient, JOURNAL_DRIVE, uniqueId, { decrypt: false });
    }

    async #deletePublicCopy(uniqueId: string): Promise<void> {
        const copy = await this.#publicCopy(uniqueId);
        if (copy) await deleteFile(this.#dotYouClient, JOURNAL_DRIVE, copy.fileId);
    }

    /**
     * Write the public copy of a note on the zero-knowledge drive (#1540): unencrypted and Anonymous
     * on the journal drive, under the same uniqueId, so share pages and their Pages Function read it
     * as before. The copy's attachment srcs point at the copy's own file.
     */
    async #writePublicCopy(uniqueId: string, fileId: string, metadata: DocumentMetadata, yjsBlob: Uint8Array | undefined): Promise<void> {
        const copies = new NotesDriveProvider(this.#dotYouClient, JOURNAL_DRIVE, true);
        await this.copyTo(copies, uniqueId, fileId, { ...metadata, isPublic: true }, yjsBlob, true);
    }

    /**
     * Copy this drive's note `uniqueId` (file `fileId`) to `target`'s drive under the same uniqueId,
     * with `metadata` and `yjsBlob`: a zero-knowledge note's public copy (#1540), or an agent's copy
     * on the connector drive (#1543). Images are copied by key (a key is never reused, #373), and
     * the copy's images the note no longer has are deleted. `retarget`: the copy's attachment srcs
     * point at the copy's own file. `expected`: the copy's versionTag as the caller last read it
     * (null: no copy), so a write made to the copy since is never overwritten (throws COPY_CHANGED).
     * `source`: the note's versionTag as this device has it, so a device that hasn't pulled the
     * note's latest version (it may since be locked or ungranted) never copies it (throws SOURCE_CHANGED).
     * Resolves to the copy's file and new versionTag.
     */
    async copyTo(
        target: NotesDriveProvider,
        uniqueId: string,
        fileId: string,
        metadata: DocumentMetadata,
        yjsBlob: Uint8Array | undefined,
        retarget: boolean,
        expected?: string | null,
        source?: string
    ): Promise<{ fileId: string; versionTag: string }> {
        const [existing, header] = await Promise.all([
            getFileHeaderByUniqueId<NoteFileContent>(this.#dotYouClient, target.#drive, uniqueId, { decrypt: false }),
            getFileHeader<NoteFileContent>(this.#dotYouClient, this.#drive, fileId, { decrypt: false }),
        ]);
        if (!header) throw new Error(`Note ${uniqueId} not found`);
        if (source !== undefined && header.fileMetadata.versionTag !== source) throw new Error('SOURCE_CHANGED');
        if (expected !== undefined && (existing?.fileMetadata.versionTag ?? null) !== expected) throw new Error('COPY_CHANGED');
        let copy: { fileId: string; versionTag: string; keys: string[]; keyHeader?: EncryptedKeyHeader };
        if (existing) {
            const keys = (existing.fileMetadata.payloads ?? []).map((p) => p.key);
            copy = { fileId: existing.fileId, versionTag: existing.fileMetadata.versionTag, keys, keyHeader: existing.sharedSecretEncryptedKeyHeader };
        } else {
            const created = await target.createNote(uniqueId, metadata);
            // An encrypted copy is written with its own key header, fetched by fileId: the uniqueId lookup can 404 right after a create (#293)
            const keyHeader = target.#connector
                ? (await getFileHeader(this.#dotYouClient, target.#drive, created.fileId, { decrypt: false }))?.sharedSecretEncryptedKeyHeader
                : undefined;
            copy = { fileId: created.fileId, versionTag: created.versionTag, keys: [], keyHeader };
        }
        const { keys } = copy;

        const isImage = (key: string) => key !== PAYLOAD_KEY_CONTENT && key !== PAYLOAD_KEY_CARD_IMAGE;
        const images = (header.fileMetadata.payloads ?? []).map((p) => p.key).filter(isImage);
        const { payloads, thumbnails } = await this.#readAllPayloads(header, images.filter((key) => !keys.includes(key)));
        const stale = keys.filter((key) => isImage(key) && !images.includes(key));

        const { versionTag } = await target.updateNote(
            uniqueId,
            copy.fileId,
            copy.versionTag,
            metadata,
            undefined,
            undefined,
            yjsBlob && retarget ? retargetAttachments(yjsBlob, fileId, copy.fileId) : yjsBlob,
            copy.keyHeader,
            { payloads, thumbnails, toDeletePayloads: stale.length > 0 ? stale.map((key) => ({ key })) : undefined },
        );
        return { fileId: copy.fileId, versionTag };
    }

    /**
     * Copy one of `source`'s notes here under its uniqueId, with a new key (#1541: a private note of
     * the journal drive to the zero-knowledge drive): its header content, folder, date, archival
     * status, images and Yjs content, whose image srcs then name the new file. The copy is written as
     * MOVING_COPY_DATA_TYPE, which pull ignores, then read back and compared, and only becomes a note
     * once it matches and the note is unchanged on `source`. A copy left by an earlier try is
     * finished rather than duplicated; one another device already finished may hold edits made
     * since, so it keeps its header and images and its Yjs content is merged, never overwritten.
     * Returns the copy's file id; throws when it doesn't match or the note changed meanwhile.
     */
    async copyNoteFrom(source: NotesDriveProvider, from: HomebaseFile<NoteFileContent>): Promise<string> {
        const uniqueId = from.fileMetadata.appData.uniqueId!;
        const keysOf = (file: HomebaseFile<NoteFileContent>) => (file.fileMetadata.payloads ?? []).map((p) => p.key);
        const imagesOf = (file: HomebaseFile<NoteFileContent>) => keysOf(file).filter((key) => key !== PAYLOAD_KEY_CONTENT);
        const hasContent = (file: HomebaseFile<NoteFileContent>) => keysOf(file).includes(PAYLOAD_KEY_CONTENT);
        const asString = (content: unknown) => (typeof content === 'string' ? content : JSON.stringify(content));
        const readContent = (drive: NotesDriveProvider, file: HomebaseFile<NoteFileContent>) =>
            hasContent(file) ? drive.getNotePayload(file.fileId, undefined, file.fileMetadata.updated) : Promise.resolve(null);

        const [blob, existing] = await Promise.all([readContent(source, from), this.getNote(uniqueId, undefined, { decrypt: true })]);
        // A read that failed must not pass for a note without content: its old file is deleted after this
        if (!blob && hasContent(from)) throw new Error(`Could not read note ${uniqueId}`);
        let target = existing;
        const finished = target?.fileMetadata.appData.dataType === this.#dataType;
        const { appData } = (finished ? target! : from).fileMetadata;
        const content = asString(appData.content);
        const metadata = (versionTag: string | undefined, dataType: number): UploadFileMetadata => ({
            versionTag,
            allowDistribution: false,
            appData: {
                fileType: JOURNAL_FILE_TYPE,
                dataType,
                uniqueId,
                groupId: appData.groupId,
                userDate: appData.userDate,
                archivalStatus: appData.archivalStatus,
                content,
            },
            isEncrypted: true,
            accessControlList: { requiredSecurityGroup: SecurityGroupType.Owner },
        });
        if (!target) {
            const created = await uploadFile(this.#dotYouClient, { transferIv: getRandom16ByteArray(), storageOptions: { drive: this.#drive } }, metadata(undefined, MOVING_COPY_DATA_TYPE), [], [], true);
            if (!created) throw new Error(`Failed to copy note ${uniqueId}`);
            target = await this.#fetchHeader(uniqueId, created.file.fileId);
        }
        const there = await readContent(this, target);
        if (hasContent(target) && !there) throw new Error(`Could not read the copy of note ${uniqueId}`);
        const merged = blob && there ? Y.mergeUpdates([there, blob]) : (blob ?? there);
        const yjsBlob = merged ? retargetAttachments(merged, from.fileId, target.fileId) : undefined;
        const have = imagesOf(target);
        const images = finished ? [...new Set([...have, ...imagesOf(from)])] : imagesOf(from);
        const stale = have.filter((key) => !images.includes(key));
        const { payloads, thumbnails } = await source.#readAllPayloads(from, images.filter((key) => !have.includes(key)));
        const dataType = finished ? this.#dataType : MOVING_COPY_DATA_TYPE;
        const result = await patchFile(
            this.#dotYouClient,
            target.sharedSecretEncryptedKeyHeader,
            { locale: 'local', file: { fileId: target.fileId, targetDrive: this.#drive }, versionTag: target.fileMetadata.versionTag },
            metadata(target.fileMetadata.versionTag, dataType),
            [...buildContentPayloads(yjsBlob, true), ...payloads],
            thumbnails,
            stale.length > 0 ? stale.map((key) => ({ key })) : undefined,
        );
        if (!result) throw new Error(`Failed to copy note ${uniqueId}`);

        // Read it back: the same header, the same images with their thumbnails, and the Yjs content just written
        const [copy, now] = await Promise.all([
            this.#fetchHeader(uniqueId, target.fileId),
            source.getNote(uniqueId, undefined, { decrypt: false }),
        ]);
        const thumbs = (file: HomebaseFile<NoteFileContent>, key: string) => file.fileMetadata.payloads?.find((p) => p.key === key)?.thumbnails?.length ?? 0;
        const copied = copy.fileMetadata.appData;
        const keys = imagesOf(copy);
        const copiedBlob = await readContent(this, copy);
        const matches =
            asString(copied.content) === content &&
            copied.groupId === appData.groupId && copied.userDate === appData.userDate && (copied.archivalStatus ?? 0) === (appData.archivalStatus ?? 0) &&
            keys.length === images.length && images.every((key) => keys.includes(key)) &&
            imagesOf(from).every((key) => thumbs(copy, key) >= thumbs(from, key)) &&
            (yjsBlob && copiedBlob ? sameBytes(yjsBlob, copiedBlob) : !yjsBlob && !copiedBlob);
        if (!matches) throw new Error(`The copy of note ${uniqueId} doesn't match it`);

        // Edited or deleted on `source` since it was read: the next run copies that
        if (now?.fileMetadata.versionTag !== from.fileMetadata.versionTag) throw new Error(`Note ${uniqueId} changed while it was being moved`);
        if (!finished) {
            const done = await patchFile(
                this.#dotYouClient,
                copy.sharedSecretEncryptedKeyHeader,
                { locale: 'local', file: { fileId: copy.fileId, targetDrive: this.#drive }, versionTag: copy.fileMetadata.versionTag },
                metadata(copy.fileMetadata.versionTag, this.#dataType),
                [],
            );
            if (!done) throw new Error(`Failed to copy note ${uniqueId}`);
        }
        return copy.fileId;
    }

    async #fetchHeader(uniqueId: string, fileId?: string) {
        const header =
            (fileId ? await getFileHeader<NoteFileContent>(this.#dotYouClient, this.#drive, fileId, { decrypt: true }) : null) ??
            (await getFileHeaderByUniqueId<NoteFileContent>(this.#dotYouClient, this.#drive, uniqueId, { decrypt: true }));
        if (!header) {
            throw new Error(`Note with uniqueId ${uniqueId} not found`);
        }
        return header;
    }

    /**
     * Fetch a note's header (decrypted), rebuild its UploadFileMetadata and write it
     * back. Shared by every sharing/archival transition so none of them can drop the
     * note's title, tags, date or public flag (#161).
     *
     * - `content` maps the existing (parsed) content to the new content.
     * - `acl`, `isEncrypted` and `groupId` default to the existing header's values.
     * - `ensureEncrypted`: a header-only patch can't encrypt a plaintext payload, so
     *   an unencrypted note is first re-uploaded encrypted via makeNotePrivate and its
     *   header re-fetched.
     * - `fileId`: the note's remote fileId, when known (sync record). The header is read
     *   by fileId first: the server's uniqueId lookup can 404 for a few seconds right
     *   after the note is created (#293). Falls back to the uniqueId lookup.
     * - A write that hits a version conflict (a save or a peer's edit landed after the
     *   header fetch, #689; the sync push of a just-edited note landed while publishing
     *   it, #760) is rebuilt once from the fresh header.
     */
    async #rewriteNoteHeader(uniqueId: string, spec: {
        fileId?: string;
        mode: 'reupload' | 'patch';
        content: (existing: NoteFileContent) => NoteFileContent | string;
        acl?: AccessControlList;
        isEncrypted?: boolean;
        groupId?: string;
        archivalStatus?: number;
        ensureEncrypted?: boolean;
        /** Reupload only: change the payloads written back. */
        payloads?: (payloads: PayloadFile[], fileId: string) => Promise<PayloadFile[]>;
        errorMessage: string;
    }, isRetry = false): Promise<{ versionTag: string; previousVersionTag: string; previousUpdated: number }> {
        const fetchHeader = () => this.#fetchHeader(uniqueId, spec.fileId);

        let existingHeader = await fetchHeader();
        if (spec.ensureEncrypted && existingHeader.fileMetadata.isEncrypted === false) {
            await this.makeNotePrivate(uniqueId, spec.fileId);
            existingHeader = await fetchHeader();
        }

        const existingAppData = existingHeader.fileMetadata.appData;
        const versionTag = existingHeader.fileMetadata.versionTag;
        const existingContent: NoteFileContent =
            (typeof existingAppData.content === 'string'
                ? tryJsonParse<NoteFileContent>(existingAppData.content)
                : existingAppData.content) ?? ({} as NoteFileContent);
        const newContent = spec.content(existingContent);
        const isEncrypted = spec.isEncrypted ?? existingHeader.fileMetadata.isEncrypted ?? true;

        const uploadMetadata: UploadFileMetadata = {
            versionTag,
            // Peer/feed distribution only — unrelated to the Anonymous ACL that makes
            // a note publicly readable. See FileSystemUpdateWriterBase ("AllowDistribution
            // must be true when UpdateLocale is Peer") and FeedDriveDistributionRouter.
            // A fetched header omits serverMetadata.allowDistribution, so there is
            // nothing to preserve — every local (non-peer) write sends false.
            allowDistribution: false,
            appData: {
                fileType: JOURNAL_FILE_TYPE,
                dataType: this.#dataType,
                uniqueId,
                groupId: spec.groupId ?? existingAppData.groupId,
                userDate: existingAppData.userDate,
                tags: existingAppData.tags,
                content: typeof newContent === 'string' ? newContent : JSON.stringify(newContent),
                archivalStatus: spec.archivalStatus ?? existingAppData.archivalStatus,
            },
            isEncrypted,
            accessControlList: spec.acl ?? existingHeader.serverMetadata?.accessControlList ?? {
                requiredSecurityGroup: SecurityGroupType.Owner,
            },
        };

        let result;
        let retried: { versionTag: string; previousVersionTag: string; previousUpdated: number } | undefined;
        if (spec.mode === 'reupload') {
            // Full re-upload: re-encrypts (or decrypts) the payloads to match isEncrypted.
            const instructions: UploadInstructionSet = {
                storageOptions: { drive: this.#drive, overwriteFileId: existingHeader.fileId },
                transferIv: getRandom16ByteArray(),
            };
            const { payloads: existingPayloads, thumbnails } = await this.#readAllPayloads(existingHeader);
            const payloads = spec.payloads ? await spec.payloads(existingPayloads, existingHeader.fileId) : existingPayloads;
            result = await uploadFile(
                this.#dotYouClient,
                instructions,
                uploadMetadata,
                payloads,
                thumbnails,
                isEncrypted,
                isRetry ? undefined : async () => {
                    retried = await this.#rewriteNoteHeader(uniqueId, spec, true);
                }
            );
        } else {
            // Header-only patch — never changes payload encryption.
            const instructions: UpdateInstructionSet = {
                locale: 'local',
                file: { fileId: existingHeader.fileId, targetDrive: this.#drive },
                versionTag,
            };
            result = await patchFile(
                this.#dotYouClient,
                // Only an encrypted file has a key header. A public (unencrypted) note's
                // header still carries an empty one, and passing it makes the SDK encrypt
                // the metadata, so the server refuses the patch: trashing a public note failed.
                isEncrypted ? existingHeader.sharedSecretEncryptedKeyHeader : undefined,
                instructions,
                uploadMetadata,
                [],
                undefined,
                undefined,
                isRetry ? undefined : async () => {
                    retried = await this.#rewriteNoteHeader(uniqueId, spec, true);
                }
            );
        }
        if (retried) return retried;

        if (!result) {
            throw new Error(spec.errorMessage);
        }

        return {
            versionTag: result.newVersionTag,
            previousVersionTag: versionTag,
            previousUpdated: existingHeader.fileMetadata.updated,
        };
    }

    /**
     * Read every payload and thumbnail of a note, for a full re-upload. Not the SDK's
     * reUploadFile: it reads them without lastModified, the only cache-buster on these
     * GETs, and Homebase serves them with a year-long max-age. The browser could then
     * hand back a stale jrnl_txt and the re-upload would overwrite newer edits (#451).
     */
    async #readAllPayloads(header: HomebaseFile<NoteFileContent>, keys?: string[]): Promise<{ payloads: PayloadFile[]; thumbnails: ThumbnailFile[] }> {
        const payloads: PayloadFile[] = [];
        const thumbnails: ThumbnailFile[] = [];
        for (const { key, contentType, lastModified, thumbnails: thumbs } of header.fileMetadata.payloads ?? []) {
            if (keys && !keys.includes(key)) continue;
            const data = await getPayloadBytes(this.#dotYouClient, this.#drive, header.fileId, key, { decrypt: true, lastModified });
            if (!data) continue;
            payloads.push({ key, payload: new Blob([new Uint8Array(data.bytes)], { type: contentType }) });
            for (const { pixelWidth, pixelHeight, contentType: thumbType } of thumbs ?? []) {
                const thumb = await getThumbBytes(this.#dotYouClient, this.#drive, header.fileId, key, pixelWidth, pixelHeight, { lastModified });
                if (thumb) thumbnails.push({ key, payload: new Blob([new Uint8Array(thumb.bytes)], { type: thumbType }), pixelWidth, pixelHeight });
            }
        }
        return { payloads, thumbnails };
    }

    /**
     * Update a note's access control to make it publicly accessible (Anonymous).
     * This is used for the Share feature.
     * @param uniqueId - The unique ID of the note
     * @param fileId - The note's remote fileId, when known (see #rewriteNoteHeader)
     * @param card - Link-card data to publish in the header (see buildPublicCard)
     * @returns The new version tag, and the one it replaced
     */
    async makeNotePublic(uniqueId: string, fileId?: string, card?: PublicCard): Promise<{ versionTag: string; previousVersionTag: string }> {
        if (this.#zk) return this.#makeZkNotePublic(uniqueId, fileId, card);
        return this.#rewriteNoteHeader(uniqueId, {
            fileId,
            mode: 'reupload',
            // A public note's content is world-readable plaintext; project to a minimal,
            // non-sensitive subset so circleIds/recipients/lastEditedBy never leak.
            content: (existing) => JSON.stringify({
                title: existing.title,
                tags: existing.tags,
                isPublic: true,
                shareDescription: existing.shareDescription,
                shareIndexable: existing.shareIndexable,
                shareUnlisted: existing.shareUnlisted,
                feedPostId: existing.feedPostId,
                feedSummary: existing.feedSummary,
                card: card && nonEmptyCard(card),
            }),
            // Draw the card image from the cover bytes this re-upload already read.
            payloads: async (payloads, fileId) => {
                const rest = payloads.filter((p) => p.key !== PAYLOAD_KEY_CARD_IMAGE);
                const from = card?.cardImageFrom;
                const image = from
                    ? await this.#drawCardImage(fileId, from, async (key) => rest.find((p) => p.key === key)?.payload ?? null)
                    : null;
                return image ? [...rest, { key: PAYLOAD_KEY_CARD_IMAGE, payload: image }] : rest;
            },
            isEncrypted: false, // Public notes should not be encrypted
            acl: { requiredSecurityGroup: SecurityGroupType.Anonymous },
            errorMessage: 'Failed to make note public',
        });
    }

    /**
     * Update a note's access control back to private (Owner only).
     * This revokes public sharing.
     *
     * @param uniqueId - The unique ID of the note
     * @param fileId - The note's remote fileId, when known (see #rewriteNoteHeader)
     * @returns The new version tag, and the one it replaced
     */
    async makeNotePrivate(uniqueId: string, fileId?: string): Promise<{ versionTag: string; previousVersionTag: string }> {
        if (this.#zk) {
            // The note was never anything but private: only its flag changes, and its public copy goes
            const result = await this.#rewriteNoteHeader(uniqueId, {
                fileId,
                mode: 'patch',
                content: (existing) => ({ ...existing, isPublic: false }),
                errorMessage: 'Failed to make note private',
            });
            await this.#deletePublicCopy(uniqueId);
            return result;
        }
        return this.#rewriteNoteHeader(uniqueId, {
            fileId,
            mode: 'reupload',
            // The link card is only meaningful while public; drop it before re-encrypting.
            content: (existing) => {
                const { card: _card, ...rest } = existing as NoteFileContent & { card?: unknown };
                return { ...rest, isPublic: false };
            },
            // ...and its card image with it.
            payloads: async (payloads) => payloads.filter((p) => p.key !== PAYLOAD_KEY_CARD_IMAGE),
            isEncrypted: true, // Private notes should be encrypted
            acl: { requiredSecurityGroup: SecurityGroupType.Owner },
            errorMessage: 'Failed to make note private',
        });
    }

    /**
     * Set a note's Homebase archivalStatus (0 = active, 2 = trashed/Removed).
     * Used for soft delete and restore. Preserves the note's content, encryption
     * and access control.
     *
     * @param uniqueId - The unique ID of the note
     * @param status - 0 to restore, 2 to move to trash
     * @param fileId - The note's remote fileId, when known (see #rewriteNoteHeader)
     * @returns The new version tag after update
     */
    async setNoteArchivalStatus(uniqueId: string, status: number, fileId?: string): Promise<{ versionTag: string }> {
        // Header-only patch — flips archivalStatus without re-uploading payloads
        // (unlike makeNotePublic/Private, this never changes payload encryption).
        const result = await this.#rewriteNoteHeader(uniqueId, {
            fileId,
            mode: 'patch',
            content: (existing) => existing,
            archivalStatus: status,
            errorMessage: 'Failed to update note archival status',
        });
        // A trashed note's share page is gone: its public copy follows it
        const copy = this.#zk && (await this.#publicCopy(uniqueId));
        if (copy) await new NotesDriveProvider(this.#dotYouClient, JOURNAL_DRIVE, true).setNoteArchivalStatus(uniqueId, status, copy.fileId);
        return result;
    }

    /**
     * Public on the zero-knowledge drive (#1540): the note stays private there, flagged public, and
     * is copied to the journal drive (see #writePublicCopy), from the server's copy of it.
     */
    async #makeZkNotePublic(uniqueId: string, fileId: string | undefined, card: PublicCard | undefined) {
        const result = await this.#rewriteNoteHeader(uniqueId, {
            fileId,
            mode: 'patch',
            content: (existing) => ({ ...existing, isPublic: true }),
            errorMessage: 'Failed to make note public',
        });
        const header = await this.#fetchHeader(uniqueId, fileId);
        const { appData } = header.fileMetadata;
        const raw: unknown = appData.content;
        const content = (typeof raw === 'string' ? tryJsonParse<NoteFileContent>(raw) : (raw as NoteFileContent)) ?? ({} as NoteFileContent);
        const created = new Date(appData.userDate ?? header.fileMetadata.created).toISOString();
        const blob = await this.getNotePayload(header.fileId, undefined, header.fileMetadata.updated);
        await this.#writePublicCopy(uniqueId, header.fileId, {
            ...content,
            shareIndexable: card?.indexable ?? content.shareIndexable,
            folderId: appData.groupId ?? MAIN_FOLDER_ID,
            timestamps: { created, modified: created },
            archivalStatus: appData.archivalStatus,
        }, blob ?? undefined);
        return result;
    }

    /** `authorOdinId`: the owner of a note shared with the host, whose zero-knowledge drive's file opens through its share (#1542). */
    async dsrToContent<T = NoteFileContent>(dsr: HomebaseFile<unknown>,
        includeMetadataHeader: boolean, authorOdinId?: string): Promise<T | null> {
        try {
            // The SDK types appData.content as string; it only forwards the header, so the content type is irrelevant here.
            const noteFileContent = this.#zk && authorOdinId && authorOdinId !== this.#dotYouClient.getHostIdentity()
                ? await getContentFromHeaderOrPayloadOverPeer<T>(this.#dotYouClient, authorOdinId, this.#drive, dsr as HomebaseFile, includeMetadataHeader)
                : await getContentFromHeaderOrPayload<T>(this.#dotYouClient, this.#drive, dsr as HomebaseFile, includeMetadataHeader);
            if (!noteFileContent) {
                return null;
            }
            return noteFileContent;
        } catch (error) {
            console.error('[NotesDriveProvider] failed to get the noteFileContent of a dsr', dsr, error);
            return null;

        }
    }
    /**
     * Share a note with circles and named people (viewers, #897, or on the zero-knowledge drive
     * editors, #1656, who are in `recipients` too), or change who an existing share names. Changes ACL to Connected with those lists; the
     * note stays in `folderId` (#682). On the zero-knowledge drive it is shared with the circles
     * through Private Share instead (#1542, see #shareWithPeople).
     *
     * @param uniqueId - The unique ID of the note
     * @param share - Circles and people to grant access, the circles' members, and the note's folder
     * @param editorOdinId - OdinId of the user making this change
     * @param fileId - The note's remote fileId, when known (see #rewriteNoteHeader)
     * @param beforeInvite - Runs after the ACL upload (gives recipients drive access, #730)
     * @returns The new version tag after update, and on the zero-knowledge drive the people who can't open it yet
     */
    async makeNoteCollaborative(
        uniqueId: string,
        { circleIds, odinIds, editorOdinIds, recipients, viewerCircleIds = [], viewerRecipients = [], folderId }: {
            circleIds: string[];
            odinIds: string[];
            editorOdinIds?: string[];
            recipients: string[];
            viewerCircleIds?: string[];
            viewerRecipients?: string[];
            folderId: string;
        },
        editorOdinId: string,
        fileId?: string,
        beforeInvite?: () => Promise<void>
    ): Promise<{ versionTag: string; unsealed?: string[]; failed?: string[] }> {
        let before = {} as NoteFileContent;
        const result = await this.#rewriteNoteHeader(uniqueId, {
            fileId,
            mode: 'patch',
            content: (existing) => {
                before = existing;
                return {
                    ...existing,
                    isPublic: false,
                    isCollaborative: true,
                    // An empty list is left out, so a circle-only share stores what it did before #897
                    circleIds: circleIds.length > 0 ? circleIds : undefined,
                    odinIds: odinIds.length > 0 ? odinIds : undefined,
                    editorOdinIds: editorOdinIds ?? (existing.editorOdinIds && []),
                    recipients,
                    viewerCircleIds: viewerCircleIds.length > 0 ? viewerCircleIds : undefined,
                    viewerRecipients: viewerRecipients.length > 0 ? viewerRecipients : undefined,
                    lastEditedBy: editorOdinId,
                };
            },
            groupId: folderId,
            isEncrypted: true,
            acl: this.#acl({ isCollaborative: true, circleIds, odinIds, viewerCircleIds }),
            // Collaborative notes must be encrypted; a public note is re-uploaded
            // encrypted first, since a header-only patch can't encrypt its payload.
            ensureEncrypted: true,
            errorMessage: 'Failed to make note collaborative',
        });
        // Shared with people, a note on the zero-knowledge drive is no longer public: its public copy goes
        if (this.#zk && before.isPublic) await this.#deletePublicCopy(uniqueId);

        // No invite file is sent any more (#747): recipients find the note by pull and push.
        await beforeInvite?.();
        if (!this.#zk) return result;

        const editors = recipients.filter((r) => r !== editorOdinId);
        const viewers = [...new Set([...odinIds, ...viewerRecipients])].filter((v) => v !== editorOdinId && !editors.includes(v));
        return { ...result, ...(await this.#shareWithPeople(uniqueId, fileId, editors, viewers)) };
    }

    /**
     * Private Share (#1542): the note is shared with each person through their own circle (the server
     * shares only with the app's circles, never the owner's), editors with Write and viewers Read only,
     * and that circle's key is sealed to them; everyone else's share is withdrawn. Returns the people
     * the key couldn't be sealed to (they haven't turned on private notes) and those it couldn't be
     * shared with at all.
     */
    async #shareWithPeople(uniqueId: string, fileId: string | undefined, editors: string[], viewers: string[]) {
        const header = await this.#fetchHeader(uniqueId, fileId);
        const circles = new ShareCircleProvider(this.#dotYouClient);
        // A share row only narrows what their other circles grant: the private drive's circles come first.
        // Someone who can't join one is among the failed below, as their share is refused.
        await circles.enrollPrivate(editors, viewers);
        const kept: string[] = [];
        const unsealed: string[] = [];
        const failed: string[] = [];
        const people = [
            ...editors.map((odinId) => [odinId, DrivePermissionType.Read | DrivePermissionType.Write] as const),
            ...viewers.map((odinId) => [odinId, DrivePermissionType.Read] as const),
        ];
        await Promise.all(people.map(async ([odinId, permissions]) => {
            try {
                const circleId = await circles.personalCircle(odinId);
                await shareFiles(this.#dotYouClient, this.#drive, [header], circleId, permissions);
                kept.push(circleId);
                await sealCircleKeyToMembers(this.#dotYouClient, circleId, JOURNAL_APP_SLUG, JOURNAL_PRIVATE_DRIVE_SLUG);
                if ((await getUnsealedCircleMembers(this.#dotYouClient, circleId)).length > 0) unsealed.push(odinId);
            } catch (err) {
                console.error(`[NotesDriveProvider] Could not share ${uniqueId} with ${odinId}:`, err);
                failed.push(odinId);
            }
        }));
        await this.#withdrawShares(header.fileId, kept);
        return { unsealed, failed };
    }

    /**
     * Whether each person has a private notes drive a circle key can be sealed to (#1542): a note
     * shared with them can then move to the zero-knowledge drive (#1541) without leaving them out.
     */
    async canSharePrivately(odinIds: string[]): Promise<boolean> {
        const drives = await Promise.all(odinIds.map((odinId) =>
            getDrivePublicKey(this.#dotYouClient, odinId, JOURNAL_APP_SLUG, JOURNAL_PRIVATE_DRIVE_SLUG)
                .catch((error: { response?: { status?: number } }) => (error?.response?.status === 404 ? undefined : Promise.reject(error)))));
        return drives.every((drive) => drive?.isZeroKnowledge && drive.sharingModel === 'selectiveShare');
    }

    /** Withdraws every share of the file but those with the circles in `keep` (#1542). */
    async #withdrawShares(fileId: string, keep: string[] = []): Promise<void> {
        const shares = await getShares(this.#dotYouClient, this.#drive, fileId);
        await Promise.all(shares
            .filter(({ circleId }) => !keep.some((id) => stringGuidsEqual(id, circleId)))
            .map(({ circleId }) => withdrawShare(this.#dotYouClient, this.#drive, fileId, circleId)));
    }

    /**
     * Writes back the ACL a shared note's content names (#897). A peer update replaces the
     * stored ACL with the sender's, whose server strips its odinIdList (odin-core#2002), so
     * the note would be open to every connection with access to the drive.
     */
    async restoreNoteAcl(uniqueId: string, fileId: string, content: NoteFileContent): Promise<{ versionTag: string }> {
        return this.#rewriteNoteHeader(uniqueId, {
            fileId,
            mode: 'patch',
            content: (existing) => existing,
            acl: noteAcl(content),
            errorMessage: 'Failed to restore the note ACL',
        });
    }

    /**
     * Revoke collaboration, returning note to private (Owner only). The note stays in
     * `folderId` (#682). On the zero-knowledge drive every share is withdrawn (#1542): the server
     * then refuses its people's reads, but what they already opened stays with them (no re-key).
     *
     * @param uniqueId - The unique ID of the note
     * @param editorOdinId - OdinId of the user making this change
     * @returns The new version tag after update, and when the header it replaced was last updated
     */
    async revokeNoteCollaboration(
        uniqueId: string,
        editorOdinId: string,
        recipients: string[] | undefined,
        folderId: string
    ): Promise<{ versionTag: string; previousUpdated: number }> {
        const result = await this.#rewriteNoteHeader(uniqueId, {
            mode: 'patch',
            content: (existing) => ({
                ...existing,
                isPublic: false,
                isCollaborative: false,
                circleIds: undefined,
                odinIds: undefined,
                // Not left out: a device with older names would push them back (#1664)
                editorOdinIds: existing.editorOdinIds && [],
                recipients: undefined,
                viewerCircleIds: undefined,
                viewerRecipients: undefined,
                lastEditedBy: editorOdinId,
            }),
            groupId: folderId,
            isEncrypted: true, // Private notes should be encrypted
            acl: { requiredSecurityGroup: SecurityGroupType.Owner },
            errorMessage: 'Failed to revoke note collaboration',
        });
        if (this.#zk) await this.#withdrawShares((await this.#fetchHeader(uniqueId)).fileId);

        await this.#invitations.deleteInvitation(uniqueId, recipients);

        return result;
    }
}
