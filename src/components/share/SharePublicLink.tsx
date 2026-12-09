import { useState, useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink, Check, Loader2, Globe, Lock, Link2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useNotes } from '@/hooks/useNotes';
import { useSyncService } from '@/hooks/useSyncService';
import type { useMakeNotesPublic } from '@/hooks/useMakeNotesPublic';
import type { useShareCardPreview } from '@/hooks/useShareCardPreview';
import { getSyncRecord } from '@/lib/db';
import { onZkDrive } from '@/lib/homebase/noteDrive';
import type { ShareCardPatch } from '@/lib/share/publicCard';
import { publicOrigin } from '@/lib/native';
import type { DocumentMetadata } from '@/types';
import { toast } from 'sonner';

type Publishing = ReturnType<typeof useMakeNotesPublic>;

/** A calm line saying what the current state means: information, not a warning. */
export function Notice({ id, icon: Icon, children }: { id?: string; icon: LucideIcon; children: ReactNode }) {
    return (
        <p id={id} className="flex gap-3 rounded-lg border bg-muted/40 px-4 py-3 text-sm leading-relaxed text-pretty">
            <Icon className="mt-1 size-4 shrink-0 text-muted-foreground" />
            <span>{children}</span>
        </p>
    );
}

/** Copies `text`, and says Copied for two seconds. `iconOnly` keeps `label` as its name. */
export function CopyButton({ text, label, iconOnly = false, ...props }: { text: string; label: string; iconOnly?: boolean } & ComponentProps<typeof Button>) {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timeout = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timeout);
    }, [copied]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
        } catch (err) {
            console.error('Failed to copy link:', err);
        }
    };

    return (
        <>
            <Button {...props} aria-label={iconOnly ? label : undefined} onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {!iconOnly && (copied ? 'Copied' : label)}
            </Button>
            <span aria-live="polite" className="sr-only">{copied ? 'Link copied' : ''}</span>
        </>
    );
}

interface SharePublicLinkProps {
    noteId: string;
    noteTitle: string;
    metadata: DocumentMetadata | undefined;
    shareUrl: string;
    publishing: Publishing;
    card: ReturnType<typeof useShareCardPreview>;
    /** The link card's image (an object URL), if it has one. */
    cardImage: string | undefined;
    /** Turn the public link on, and publish `extraIds` (private notes it links to) too. */
    onMakePublic: (extraIds: string[]) => void;
    /** The "links to private notes" step is open. Held by the dialog, so it survives the dialog/sheet switch. */
    askingAboutLinks: boolean;
    setAskingAboutLinks: (asking: boolean) => void;
    /** Goes back to who can open the note now; set while "Anyone with the link" is only picked. */
    onCancel?: () => void;
}

/**
 * "Anyone with the link" (#1593), under its row in the Share dialog. Not public yet, it says
 * what that means and asks for Make Note Public; public, it shows the link with copy and open,
 * the link card, and its settings.
 */
export function SharePublicLink({ noteId, noteTitle, metadata, shareUrl, publishing, card, cardImage, onMakePublic, askingAboutLinks, setAskingAboutLinks, onCancel }: SharePublicLinkProps) {
    const { setShareCard } = useNotes();
    const { syncNote } = useSyncService();
    const { privateLinks, isMakingPublic, isMakingPrivate } = publishing;
    const [editingCard, setEditingCard] = useState(false);

    const isPublic = !!metadata?.isPublic;
    const shareDescription = metadata?.shareDescription ?? '';
    const unlisted = metadata?.shareUnlisted === true;
    // A private note (#1540) is encrypted with a key only its devices hold: say that public means a readable copy
    const onPrivateDrive = useQuery({
        queryKey: ['noteOnZkDrive', noteId],
        queryFn: async () => onZkDrive(await getSyncRecord(noteId), metadata),
        enabled: !isPublic,
    }).data;

    // Making public or private replaces the button that was pressed, and a busy button
    // is disabled: either way focus falls back to the page or the dialog itself. Hand it
    // to the first control of the state the section is now in, so it stays visible.
    // Not on open: the dialog's first control takes focus then.
    const controlsRef = useRef<HTMLDivElement>(null);
    const hasOpened = useRef(false);
    useEffect(() => {
        if (!hasOpened.current) {
            hasOpened.current = true;
            return;
        }
        if (isMakingPublic || isMakingPrivate) return;
        const active = document.activeElement;
        if (active !== document.body && active?.getAttribute('role') !== 'dialog') return;
        controlsRef.current?.querySelector<HTMLElement>('input, button:enabled')?.focus();
    }, [isPublic, isMakingPublic, isMakingPrivate]);

    // Clicking Make Note Public with private linked notes asks about them first.
    const showLinksStep = askingAboutLinks && privateLinks.length > 0;
    const makePublic = (withLinks = false) => {
        setAskingAboutLinks(false);
        onMakePublic(withLinks ? privateLinks.map((n) => n.docId) : []);
    };

    // The card fields ride on the note's metadata, so a normal push publishes them.
    // Push this note directly: a full sync() is debounced and skipped while another runs.
    const saveShareCard = async (patch: ShareCardPatch) => {
        try {
            await setShareCard.mutateAsync({ docId: noteId, ...patch });
            void syncNote(noteId);
        } catch (err) {
            console.error('Failed to save link preview:', err);
            toast.error('Failed to save link preview');
        }
    };

    if (!isPublic) {
        return (
            <div ref={controlsRef} className="flex min-w-0 flex-col gap-3">
                {onPrivateDrive && (
                    <p className="text-sm leading-relaxed text-pretty">
                        This is a private note, encrypted on your Homebase. Making it public saves a readable copy where anyone with the link can open it.
                    </p>
                )}
                {showLinksStep ? (
                    <div className="flex flex-col gap-3" role="group" aria-labelledby="share-links-heading">
                        <Notice id="share-links-heading" icon={Link2}>
                            This note links to {privateLinks.length} private {privateLinks.length === 1 ? 'note' : 'notes'}. Readers won't be able to open {privateLinks.length === 1 ? 'it' : 'them'}.
                        </Notice>
                        <ul className="flex flex-col gap-1 text-sm">
                            {privateLinks.map((n) => (
                                <li key={n.docId} className="flex items-center gap-2">
                                    <Lock className="size-3.5 shrink-0 text-muted-foreground" />
                                    <span className="truncate">{n.title || 'Untitled'}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-2">
                            <Button className="max-sm:h-11 max-sm:flex-1" onClick={() => makePublic(true)} disabled={isMakingPublic}>
                                <Globe />
                                Make these public too
                            </Button>
                            <Button variant="outline" className="max-sm:h-11 max-sm:flex-1" onClick={() => makePublic()} disabled={isMakingPublic}>
                                Continue anyway
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="flex gap-2">
                        <Button
                            className="max-sm:h-11 max-sm:flex-1"
                            onClick={() => (privateLinks.length > 0 ? setAskingAboutLinks(true) : makePublic())}
                            disabled={isMakingPublic}
                        >
                            {isMakingPublic ? <Loader2 className="animate-spin" /> : <Globe />}
                            {isMakingPublic ? 'Making public…' : 'Make Note Public'}
                        </Button>
                        {onCancel && (
                            <Button variant="ghost" className="max-sm:h-11" onClick={onCancel} disabled={isMakingPublic}>
                                Cancel
                            </Button>
                        )}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div ref={controlsRef} className="flex min-w-0 flex-col gap-3">
            <div className="flex min-w-0 gap-2">
                <Input
                    readOnly
                    value={shareUrl}
                    aria-label="Public link"
                    className="min-w-0 flex-1 bg-muted/60 text-sm max-sm:h-11 dark:bg-muted/40"
                />
                <CopyButton text={shareUrl} label="Copy link" className="shrink-0 max-sm:h-11" disabled={isMakingPrivate} />
                <Button variant="outline" size="icon" className="shrink-0 max-sm:size-11" asChild>
                    <a href={shareUrl} target="_blank" rel="noopener noreferrer" aria-label="Open in New Tab">
                        <ExternalLink />
                    </a>
                </Button>
            </div>

            {/* How the link unfurls in a chat (og:image, title, description). Left out on a phone, where room is short. */}
            <section aria-label="Link preview" className="grid grid-cols-[104px_minmax(0,1fr)] overflow-hidden rounded-lg border bg-background max-md:hidden">
                <div className="flex min-h-[70px] items-center justify-center bg-muted">
                    <img src={cardImage ?? '/logo.webp'} alt="" className={cardImage ? 'size-full object-cover' : 'size-10 rounded-lg'} />
                </div>
                <div className="min-w-0 px-3 py-2">
                    <p className="truncate text-xs text-muted-foreground">{new URL(publicOrigin()).host}</p>
                    <p className="truncate text-sm font-semibold">{noteTitle || 'Untitled'}</p>
                    <p className="truncate text-xs text-muted-foreground">{card.description}</p>
                </div>
            </section>

            <div className="flex items-center justify-between gap-4">
                <Label htmlFor="share-listed" className="text-sm font-normal">Show on my public page</Label>
                <Switch
                    id="share-listed"
                    aria-describedby="share-listed-help"
                    checked={!unlisted}
                    disabled={isMakingPrivate}
                    onCheckedChange={(listed) => saveShareCard({ shareUnlisted: !listed })}
                />
                <span id="share-listed-help" className="sr-only">
                    Off keeps the note public by link only, off your author page and folder page.
                </span>
            </div>
            <div className="flex items-center justify-between gap-4">
                <Label htmlFor="share-indexable" className="text-sm font-normal">Hide from search engines</Label>
                <Switch
                    id="share-indexable"
                    aria-describedby="share-indexable-help"
                    checked={unlisted || !metadata?.shareIndexable}
                    disabled={isMakingPrivate || unlisted}
                    onCheckedChange={(hide) => saveShareCard({ shareIndexable: !hide })}
                />
                <span id="share-indexable-help" className="sr-only">
                    Link previews work either way. An unlisted note is always hidden from search engines.
                </span>
            </div>

            {editingCard ? (
                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="share-description" className="leading-5">Description</Label>
                        <Button
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-muted-foreground hover:text-foreground"
                            disabled={!shareDescription || isMakingPrivate}
                            onClick={() => saveShareCard({ shareDescription: '' })}
                        >
                            Use first paragraph
                        </Button>
                    </div>
                    {/* Uncontrolled and keyed on the saved value: typing doesn't
                        re-render the dialog, and a reset/remote change reloads it. */}
                    <Textarea
                        key={shareDescription}
                        id="share-description"
                        autoFocus
                        defaultValue={shareDescription}
                        placeholder={card.defaultDescription}
                        maxLength={300}
                        disabled={isMakingPrivate}
                        className="min-h-20 leading-relaxed"
                        onBlur={(e) => {
                            if (e.target.value.trim() !== shareDescription) {
                                void saveShareCard({ shareDescription: e.target.value });
                            }
                        }}
                    />
                </div>
            ) : (
                <Button
                    variant="link"
                    className="h-auto self-start p-0 text-sm font-medium text-foreground underline decoration-border underline-offset-4 max-sm:min-h-11"
                    onClick={() => setEditingCard(true)}
                >
                    Edit link preview
                </Button>
            )}
        </div>
    );
}
