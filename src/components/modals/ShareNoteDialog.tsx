import { useRef, useState } from 'react';
import { ExternalLink, Eye, Globe, Info, Loader2, Lock, Newspaper, Share2, Users, X } from 'lucide-react';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import ConfirmDialog from '@/components/modals/ConfirmDialog';
import { SharePeopleSection } from '@/components/share/SharePeopleSection';
import { CopyButton, Notice, SharePublicLink } from '@/components/share/SharePublicLink';
import { ShareAccessOption, type AccessLane } from '@/components/share/ShareAccessOption';
import { FeedPublishButton, ShareToFeed } from '@/components/share/ShareToFeed';
import { useAuth } from '@/hooks/auth';
import { useSheetMode } from '@/hooks/useSheetMode';
import { useShareAccess } from '@/hooks/useShareAccess';
import { useMakeNotesPublic } from '@/hooks/useMakeNotesPublic';
import { usePublishToFeed } from '@/hooks/usePublishToFeed';
import { useShareCardPreview } from '@/hooks/useShareCardPreview';
import { useShareCardImage } from '@/hooks/useShareCardImage';
import { useClearShareRequest } from '@/hooks/useShareRequest';
import { describeRequest } from '@/lib/share/shareRequest';
import { useMissingPermissions } from '@/hooks/auth/useMissingPermissions';
import { journalDriveRequest } from '@/hooks/auth/useYouAuthAuthorization';
import {
    COLLABORATION_PERMISSIONS,
    CONTACT_TARGET_DRIVE_REQUEST,
    JOURNAL_APP_ID,
    JOURNAL_APP_NAME,
} from '@/lib/homebase/config';
import { accessFromMetadata, collaborateReturnUrl, type AccessEntry } from '@/lib/share/shareAccess';
import { noteShareUrl } from '@/lib/share/sharedFolder';
import { publicOrigin } from '@/lib/native';

// Focus returns to the note row on close. The dialog opens from the row's context menu,
// which hands focus back to the row only as it finishes closing, sometimes after the
// dialog has opened. So track the element last focused outside menus and dialogs.
const isOutsideOverlays = (el: EventTarget | null): el is HTMLElement =>
    el instanceof HTMLElement && el !== document.body && !el.closest('[role="menu"], [role="dialog"]');
let lastFocusOutside = isOutsideOverlays(document.activeElement) ? document.activeElement : null;
document.addEventListener('focusin', (e) => {
    if (isOutsideOverlays(e.target)) lastFocusOutside = e.target;
});
document.addEventListener('focusout', (e) => {
    // Focus left for nowhere, so there is nothing to go back to.
    if (isOutsideOverlays(e.target) && !e.relatedTarget) lastFocusOutside = null;
});

const EXCLUSIVE = "A note can't be public and shared with people at the same time.";
const CONFIRMS = {
    public: {
        title: 'Make the note public?',
        description: `Anyone with the link will be able to view it, and the people and circles you shared it with lose access. ${EXCLUSIVE}`,
        confirmText: 'Make public',
    },
    people: {
        title: 'Share with people?',
        description: `The public link stops working, and only the people and circles you chose can open the note. ${EXCLUSIVE}`,
        confirmText: 'Share',
    },
    stop: {
        title: 'Stop sharing?',
        description: 'Everyone you shared the note with loses access. The note stays in its folder.',
        confirmText: 'Stop sharing',
    },
    discard: {
        title: 'Discard changes?',
        description: 'You changed who can open this note, but did not save. If you close now, the changes are lost.',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
    },
} as const;

// What each row of "Who can open the note" means, and the shorter line under the row that is on
const ABOUT: Record<AccessLane, string> = {
    private: 'Private. Nobody else can open it.',
    people: 'Invite people or circles as viewers or editors. They open it in their own Journal.',
    public: 'Public. Anyone with the link can view it, along with what its html and react blocks have saved.',
};
const NOW: Record<AccessLane, string> = {
    private: ABOUT.private,
    people: 'They open it in their own Journal.',
    public: 'Anyone with the link can view it.',
};

/** "Maya, Sam and Family", as a sentence says them. */
const joinNames = (names: string[]) =>
    names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

interface ShareNoteDialogProps {
    isOpen: boolean;
    onClose: () => void;
    noteId: string;
    noteTitle: string;
    /** The note is in a shared folder (#618), so it is public and can't be shared with people. */
    inSharedFolder?: boolean;
}

/**
 * One Share dialog per note, in two areas (#1593). "Who can open the note" is one choice: only
 * the owner, people and circles they pick with a role (#682), or anyone with the link. The two
 * kinds of sharing can't be on together, so a row says what switching to it removes, and asks
 * once. "Your feed" posts a copy on the owner's Homebase feed, whoever can open the note.
 * A bottom sheet on phones, the two areas one under the other.
 */
export default function ShareNoteDialog({ isOpen, onClose, noteId, noteTitle, inSharedFolder = false }: ShareNoteDialogProps) {
    const asSheet = useSheetMode();
    const { getIdentity } = useAuth();
    // After a permission grant the app reopens the dialog from this URL
    const returnUrl = collaborateReturnUrl(noteId);
    const grantPermissionsUrl = useMissingPermissions({
        appId: JOURNAL_APP_ID,
        drives: [journalDriveRequest, CONTACT_TARGET_DRIVE_REQUEST],
        permissions: COLLABORATION_PERMISSIONS,
        circleDrives: [journalDriveRequest, CONTACT_TARGET_DRIVE_REQUEST],
        returnUrl,
    })?.url;
    const access = useShareAccess(noteId, !grantPermissionsUrl && !inSharedFolder);
    const publishing = useMakeNotesPublic(noteId);
    const feed = usePublishToFeed(noteId);
    // The Summary field, read by Publish to feed wherever the button is (a phone has it in the footer)
    const summaryRef = useRef<HTMLTextAreaElement>(null);
    const card = useShareCardPreview(noteId);
    const cardImage = useShareCardImage(noteId, card.cardImageFrom, true);
    const metadata = access.note?.metadata;
    const isPublic = !!metadata?.isPublic;
    // One link per note (#1002): public, it opens for anyone; otherwise for the people with access
    const shareUrl = noteShareUrl(publicOrigin(), getIdentity() || 'unknown', noteId);
    // An agent's share_note request (#325): loaded into the controls below, and dropped once
    // the owner shares from here or declines it.
    const request = metadata?.shareRequest;
    const clearRequest = useClearShareRequest();
    const resolveRequest = () => {
        if (request) void clearRequest(noteId);
    };

    const [confirm, setConfirm] = useState<keyof typeof CONFIRMS | null>(null);
    const [pendingPublic, setPendingPublic] = useState<string[]>([]);
    const [askingAboutLinks, setAskingAboutLinks] = useState(false);
    // Set after a share whose recipients got Read only: the dialog stays open to say so
    const [readOnlyDriveUrl, setReadOnlyDriveUrl] = useState<string>();
    const busy = access.isSaving || publishing.isMakingPublic || publishing.isMakingPrivate;

    // Who can open the note now, and the row picked: a row other than that one says what
    // switching costs, and switches only on its button.
    const actual: AccessLane = isPublic ? 'public' : access.isShared ? 'people' : 'private';
    const [picked, setPicked] = useState<AccessLane>();
    const selected = picked ?? request?.access ?? actual;
    const pick = (lane: AccessLane) => {
        setPicked(lane);
        // People added but not saved go with a switch to another row
        if (lane !== 'people') access.discard();
    };
    const cancelPick = selected === actual ? undefined : () => setPicked(actual);

    const saved = accessFromMetadata(metadata);
    const nameOf = (e: AccessEntry, inSentence = false) =>
        e.kind === 'person' ? e.id : inSentence ? `the ${access.circleName(e.id)} circle` : access.circleName(e.id);
    const cost = actual === 'people'
        ? `Switching here removes ${joinNames(saved.map((e) => nameOf(e)))}.`
        : actual === 'public' ? 'Switching here turns off the public link.' : undefined;
    // The line under a row: what it means while the note is private, what switching to it costs once shared
    const describe = (lane: AccessLane) => {
        if (lane === selected) return lane === actual ? NOW[lane] : [ABOUT[lane], cost].filter(Boolean).join(' ');
        if (actual === 'private') return ABOUT[lane];
        return lane === actual || actual === 'public' ? undefined : cost;
    };

    const saveAndClose = async () => {
        const result = await access.save();
        if (!result.shared) return;
        // Done answers a request for people; a request to go public waits for Make public
        if (request?.access !== 'public') resolveRequest();
        if (result.readOnlyDriveUrl) setReadOnlyDriveUrl(result.readOnlyDriveUrl);
        else onClose();
    };

    const handleDone = () => {
        if (access.isDirty && isPublic && access.entries.length > 0) setConfirm('people');
        else void saveAndClose();
    };

    const handleMakePublic = (extraIds: string[]) => {
        if (!access.isShared) {
            void publishing.makePublic(extraIds).then((ok) => ok && resolveRequest());
            return;
        }
        setPendingPublic(extraIds);
        setConfirm('public');
    };

    const onConfirm = async () => {
        if (confirm === 'people') await saveAndClose();
        else if (confirm === 'discard') onClose();
        else if (confirm === 'stop') {
            if (await access.stopSharing()) resolveRequest();
        } else if (confirm === 'public' && (await access.stopSharing()) && (await publishing.makePublic(pendingPublic))) resolveRequest();
    };

    const handleOpenChange = (open: boolean) => {
        // A close request mid-save is ignored, so nothing is left half done
        if (open || busy) return;
        if (access.isDirty && !readOnlyDriveUrl) setConfirm('discard');
        else onClose();
    };

    const title = readOnlyDriveUrl ? 'Note shared' : 'Share Note';
    const quoted = `“${noteTitle || 'Untitled'}”`;
    const description = readOnlyDriveUrl ? (
        "People you share with can read this note but can't edit it yet."
    ) : (
        <>
            {isPublic
                ? `Anyone with the link can view ${quoted}.`
                : saved.length > 0
                    ? `${joinNames(['You', ...saved.map((e) => nameOf(e, true))])} can open ${quoted}.`
                    : `Only you can open ${quoted}.`}{' '}
            <span className="text-sm text-muted-foreground">
                {feed.isPublished ? 'A copy is on your feed.' : "It isn't on your feed."}
            </span>
        </>
    );
    const pill = 'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium [&_svg]:size-3';
    const badges = !readOnlyDriveUrl && (
        <>
            {isPublic ? (
                <span className={`${pill} bg-primary text-primary-foreground`}><Globe />Public</span>
            ) : access.isShared ? (
                <span className={`${pill} bg-collaborative/10 text-collaborative`}><Users />Shared</span>
            ) : (
                <span className={`${pill} border text-muted-foreground`}><Lock />Private</span>
            )}
            {feed.isPublished && <span className={`${pill} bg-muted`}><Newspaper />On your feed</span>}
        </>
    );

    const readOnlyNotice = (
        <div className="flex flex-col gap-4">
            <Alert>
                <Info className="h-4 w-4" />
                <AlertDescription>
                    To let them edit, open the Journal drive in Homebase and make {JOURNAL_APP_NAME} the app that owns it.
                </AlertDescription>
            </Alert>
            <div className="flex gap-2">
                <Button variant="outline" className="flex-1 max-sm:h-11" onClick={onClose}>
                    Done
                </Button>
                <Button asChild className="flex-1 max-sm:h-11">
                    <a
                        href={readOnlyDriveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open drive settings (opens Homebase)"
                        className="flex items-center gap-2"
                    >
                        Open drive settings <ExternalLink className="h-4 w-4" />
                    </a>
                </Button>
            </div>
        </div>
    );

    const peopleBlocked = grantPermissionsUrl
        ? `${JOURNAL_APP_NAME} needs additional permissions to share notes with people.`
        : inSharedFolder
            ? 'This note is in a shared folder, so it is public. Move it to a private folder to share it with people.'
            : undefined;

    const whoCanOpen = (
        <section aria-labelledby="share-who-heading" className="flex min-w-0 flex-col gap-3.5">
            <div>
                <h3 id="share-who-heading" className="font-serif text-lg leading-6 font-medium tracking-tight">Who can open the note</h3>
                <p className="mt-1 text-sm text-muted-foreground">Pick one. You can change it any time.</p>
            </div>
            {request && (
                <div className="flex min-w-0 flex-col gap-2" role="group" aria-label="Share request">
                    <Notice icon={Share2}>
                        {describeRequest(request)}{' '}
                        {request.access === 'public'
                            ? 'To agree, press Make Note Public.'
                            : 'Its changes are filled in below: check them, then press Save.'}
                    </Notice>
                    {access.requestRefused.length > 0 && (
                        <ul className="flex flex-col gap-1 pl-11 text-sm text-muted-foreground">
                            {access.requestRefused.map((reason) => <li key={reason}>{reason}</li>)}
                        </ul>
                    )}
                    <Button variant="outline" size="sm" className="self-start max-sm:h-11" disabled={busy} onClick={resolveRequest}>
                        Decline request
                    </Button>
                </div>
            )}
            <div role="radiogroup" aria-labelledby="share-who-heading" className="flex min-w-0 flex-col divide-y rounded-[10px] border bg-card">
                <ShareAccessOption lane="private" icon={Lock} name="Only you" description={describe('private')} checked={selected === 'private'} disabled={busy} onPick={pick}>
                    {selected === 'private' && actual !== 'private' && (
                        <div className="flex gap-2">
                            <Button
                                className="max-sm:h-11 max-sm:flex-1"
                                disabled={busy}
                                onClick={() => (actual === 'people' ? setConfirm('stop') : void publishing.makePrivate())}
                            >
                                {publishing.isMakingPrivate ? <Loader2 className="animate-spin" /> : <Lock />}
                                {publishing.isMakingPrivate ? 'Stopping…' : 'Stop sharing'}
                            </Button>
                            <Button variant="ghost" className="max-sm:h-11" disabled={busy} onClick={cancelPick}>
                                Cancel
                            </Button>
                        </div>
                    )}
                </ShareAccessOption>
                <ShareAccessOption
                    lane="people"
                    icon={Users}
                    name="People you choose"
                    description={peopleBlocked ?? describe('people')}
                    checked={selected === 'people'}
                    disabled={busy || !!peopleBlocked}
                    onPick={pick}
                >
                    {grantPermissionsUrl ? (
                        <Button asChild variant="outline" size="sm" className="self-start max-sm:h-11">
                            <a href={grantPermissionsUrl} aria-label="Grant Permissions in Homebase (opens Homebase)">
                                Grant Permissions <ExternalLink />
                            </a>
                        </Button>
                    ) : selected === 'people' && !peopleBlocked && (
                        <>
                            <SharePeopleSection access={access} />
                            {/* The same link as the public one (#1002): it opens the note for the people with access */}
                            {access.entries.length > 0 && (
                                <CopyButton text={shareUrl} label="Copy link for them" variant="outline" size="sm" className="self-start max-sm:h-11" />
                            )}
                        </>
                    )}
                </ShareAccessOption>
                <ShareAccessOption lane="public" icon={Globe} name="Anyone with the link" description={describe('public')} checked={selected === 'public'} disabled={busy} onPick={pick}>
                    {selected === 'public' && (
                        // Saving people disables the link controls too: one change at a time
                        <fieldset disabled={access.isSaving} className="m-0 min-w-0 border-0 p-0">
                            <SharePublicLink
                                noteId={noteId}
                                noteTitle={noteTitle}
                                metadata={metadata}
                                shareUrl={shareUrl}
                                publishing={publishing}
                                card={card}
                                cardImage={cardImage}
                                onMakePublic={handleMakePublic}
                                askingAboutLinks={askingAboutLinks}
                                setAskingAboutLinks={setAskingAboutLinks}
                                onCancel={cancelPick}
                            />
                        </fieldset>
                    )}
                </ShareAccessOption>
            </div>
            {actual === 'private' && selected === 'private' && (
                <p className="flex gap-1.5 text-xs leading-relaxed text-muted-foreground max-md:hidden">
                    <Eye aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                    A note is shared with people or by public link, one at a time. Posting to your feed works with any of them.
                </p>
            )}
        </section>
    );

    const lanes = (
        <>
            <div className="min-w-0 px-6 pt-5.5 pb-6 max-md:px-5 max-md:py-4.5">{whoCanOpen}</div>
            <div className="min-w-0 bg-muted px-6 pt-5.5 pb-6 max-md:px-5 max-md:py-4.5 dark:bg-card/50">
                <ShareToFeed feed={feed} summaryRef={summaryRef} noteTitle={noteTitle} image={cardImage} inSheet={asSheet} />
            </div>
        </>
    );

    const footer = readOnlyDriveUrl ? null : (
        <>
            {/* Wide enough for "Saving…", so the button keeps its width while it saves */}
            <Button variant={access.isDirty ? 'default' : 'outline'} className="max-md:h-11 max-md:flex-1 md:min-w-28" disabled={busy} onClick={handleDone}>
                {access.isSaving ? (
                    <>
                        <Loader2 className="animate-spin" />
                        Saving…
                    </>
                ) : access.isDirty ? (
                    'Save'
                ) : (
                    'Done'
                )}
            </Button>
            {asSheet && <FeedPublishButton feed={feed} summaryRef={summaryRef} className="h-11 flex-1" />}
        </>
    );

    // Escape in a filled search clears it, as in a combobox; the next Escape closes the dialog
    const onEscapeKeyDown = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLElement && e.target.id === 'share-search' && access.query) {
            e.preventDefault();
            access.setQuery('');
        }
    };

    const onCloseAutoFocus = (e: Event) => {
        e.preventDefault();
        lastFocusOutside?.focus();
    };

    const confirmDialog = confirm && (
        <ConfirmDialog
            isOpen
            onClose={() => setConfirm(null)}
            onConfirm={() => void onConfirm()}
            {...CONFIRMS[confirm]}
        />
    );

    if (asSheet) {
        return (
            <Sheet open={isOpen} onOpenChange={handleOpenChange}>
                <SheetContent className="share-ui" onEscapeKeyDown={onEscapeKeyDown} onCloseAutoFocus={onCloseAutoFocus}>
                    <SheetHeader className="border-b pr-14 pb-3.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                            <SheetTitle className="font-serif text-xl leading-7 font-normal tracking-tight">{title}</SheetTitle>
                            {badges}
                        </div>
                        <SheetDescription className="text-base leading-snug">{description}</SheetDescription>
                    </SheetHeader>
                    {/* A bottom sheet has no close button of its own */}
                    <DialogClose className="absolute top-5 right-2 flex size-11 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5">
                        <X aria-hidden />
                        <span className="sr-only">Close</span>
                    </DialogClose>
                    <SheetBody className="px-0">
                        {readOnlyDriveUrl ? <div className="p-5">{readOnlyNotice}</div> : lanes}
                    </SheetBody>
                    {footer && <SheetFooter className="flex-row border-t">{footer}</SheetFooter>}
                </SheetContent>
                {confirmDialog}
            </Sheet>
        );
    }

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            {/* The cap lives on the inner wrapper: DialogContent is a grid, so a child sized to
                its content would never scroll. */}
            <DialogContent
                className="share-dialog share-ui top-1/2 gap-0 overflow-hidden p-0 sm:max-w-[min(880px,calc(100vw-2rem))] sm:[&>[data-slot=dialog-close]]:top-5.5"
                onEscapeKeyDown={onEscapeKeyDown}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <div className="flex max-h-[calc(var(--dialog-max-h,100dvh)-2rem)] min-w-0 flex-col">
                    <DialogHeader className="shrink-0 gap-1.5 border-b px-6 pt-5 pr-16 pb-4.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                            <DialogTitle className="font-serif text-xl leading-7 font-normal tracking-tight">{title}</DialogTitle>
                            {badges}
                        </div>
                        <DialogDescription className="text-[15px] leading-snug text-foreground">{description}</DialogDescription>
                    </DialogHeader>

                    {readOnlyDriveUrl ? (
                        <div className="p-6">{readOnlyNotice}</div>
                    ) : (
                        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_340px] overflow-x-hidden overflow-y-auto overscroll-contain">
                            {lanes}
                        </div>
                    )}

                    {footer && (
                        <div className="flex shrink-0 items-center justify-end gap-2 border-t px-6 py-3">{footer}</div>
                    )}
                </div>
            </DialogContent>
            {confirmDialog}
        </Dialog>
    );
}
