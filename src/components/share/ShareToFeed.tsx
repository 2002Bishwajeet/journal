import { useState, type RefObject } from 'react';
import { ExternalLink, Loader2, MoreHorizontal, Newspaper, ShieldAlert, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ActionSheet } from '@/components/ui/action-sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AuthorImage } from '@/components/author/AuthorImage';
import { useDotYouClientContext } from '@/components/auth';
import ConfirmDialog from '@/components/modals/ConfirmDialog';
import { CopyButton, Notice } from '@/components/share/SharePublicLink';
import { FEED_PERMISSION_MESSAGE, type usePublishToFeed } from '@/hooks/usePublishToFeed';
import { cn, formatDate } from '@/lib/utils';

type Feed = ReturnType<typeof usePublishToFeed>;
const SUMMARY_MAX = 300;

/**
 * Publish to feed, or Update on feed once posted: in the feed area, or the footer of the phone
 * sheet. Why it is off shows under it, or beside it with a `flex-row` className (#1603).
 */
export function FeedPublishButton({ feed, summaryRef, className }: { feed: Feed; summaryRef: RefObject<HTMLTextAreaElement | null>; className?: string }) {
    return (
        <div className={cn('flex flex-col items-center gap-1', className)}>
            <Button
                variant={feed.isPublished ? 'outline' : 'default'}
                className="w-full max-md:h-11"
                aria-describedby="share-feed-help"
                disabled={!feed.canPublish}
                onClick={() => void feed.publish(summaryRef.current?.value ?? '')}
            >
                {feed.isPublishing ? <Loader2 className="animate-spin" /> : <Newspaper />}
                {feed.isPublishing ? 'Publishing…' : feed.isPublished ? 'Update on feed' : 'Publish to feed'}
            </Button>
            {feed.disabledReason && <span className="min-w-0 text-xs text-muted-foreground">{feed.disabledReason}</span>}
        </div>
    );
}

interface ShareToFeedProps {
    feed: Feed;
    summaryRef: RefObject<HTMLTextAreaElement | null>;
    noteTitle: string;
    /** The note's card image (an object URL), shown as the post's picture. */
    image: string | undefined;
    /** The phone sheet: Publish and Update are in its footer. */
    inSheet: boolean;
}

/**
 * "Your feed" (#1074, #1593): the note as a post on the owner's Homebase feed, apart from who can
 * open the note. A preview of the post with its Summary (#1360); posted, Update on feed, the post's
 * link and Remove from feed.
 */
export function ShareToFeed({ feed, summaryRef, noteTitle, image, inSheet }: ShareToFeedProps) {
    const identity = useDotYouClientContext().getHostIdentity();
    // The Summary is uncontrolled: only its length is followed, for the counter
    const [length, setLength] = useState<number>();
    const [menuOpen, setMenuOpen] = useState(false);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const count = length ?? feed.summary.length;
    const posted = feed.isPublished;
    const busy = feed.isPublishing || feed.isRemoving;

    const menuItems = [
        ...(feed.postUrl ? [{ label: 'Open post', icon: ExternalLink, action: () => window.open(feed.postUrl, '_blank', 'noopener') }] : []),
        { label: 'Remove from feed', icon: Trash2, variant: 'destructive' as const, action: () => setConfirmRemove(true) },
    ];

    return (
        <section aria-labelledby="share-feed-heading" className="flex min-w-0 flex-col gap-3.5">
            <div>
                <div className="flex items-center gap-2">
                    {posted && <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />}
                    <h3 id="share-feed-heading" className="font-serif text-lg leading-6 font-medium tracking-tight">
                        {posted ? 'On your feed' : 'Your feed'}
                    </h3>
                </div>
                <p id="share-feed-help" className="mt-1 text-sm leading-snug text-pretty text-muted-foreground">
                    {posted
                        ? `${feed.postedAt ? `Posted ${formatDate(new Date(feed.postedAt))}. ` : ''}The post is a copy: update it to publish your latest changes.`
                        : "Post a copy for your followers on Homebase. Who can open the note doesn't change."}
                </p>
            </div>

            <div className="overflow-hidden rounded-[10px] border bg-card">
                <div className="flex min-w-0 items-center gap-2 px-3 py-2.5 text-sm">
                    <AuthorImage odinId={identity} excludeLink className="size-6 shrink-0 rounded-full text-xs [&>span]:size-full" />
                    <span className="min-w-0 truncate">{identity}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                        {posted ? (feed.postedAt ? formatDate(new Date(feed.postedAt)) : '') : 'Preview'}
                    </span>
                </div>
                {image && <img src={image} alt="" className="aspect-[16/7] max-h-35 w-full object-cover max-md:hidden" />}
                <div className="flex flex-col gap-1.5 px-3 pt-2.5 pb-3">
                    <p className="font-serif text-[17px] leading-snug font-medium wrap-anywhere">{noteTitle || 'Untitled'}</p>
                    <Label htmlFor="share-feed-summary" className="sr-only">Summary</Label>
                    {/* Uncontrolled and keyed on the saved value, as the link card's Description */}
                    <Textarea
                        ref={summaryRef}
                        key={feed.summary}
                        id="share-feed-summary"
                        defaultValue={feed.summary}
                        placeholder="Add a summary (optional)"
                        aria-describedby="share-feed-summary-help"
                        maxLength={SUMMARY_MAX}
                        disabled={busy}
                        className="min-h-13 text-sm leading-relaxed"
                        onInput={(e) => {
                            setLength(e.currentTarget.value.length);
                            feed.onSummaryInput(e.currentTarget.value);
                        }}
                        onBlur={(e) => void feed.saveSummary(e.target.value)}
                    />
                    <p id="share-feed-summary-help" className="sr-only">
                        Optional. One to three sentences, about 300 characters, shown with the post on your feed.
                    </p>
                    {count > 0 && (
                        <p aria-hidden className="text-right text-xs text-muted-foreground max-md:hidden">{count} / {SUMMARY_MAX}</p>
                    )}
                </div>
            </div>

            {feed.permissionDeclined && <Notice icon={ShieldAlert}>{FEED_PERMISSION_MESSAGE}</Notice>}
            {!posted && feed.needsPermission && !feed.permissionDeclined && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                    The first post asks Homebase for permission to write to your public posts.
                </p>
            )}

            {(posted || !inSheet) && (
                <div className="flex gap-2">
                    {!inSheet && <FeedPublishButton feed={feed} summaryRef={summaryRef} className="flex-1 flex-row gap-2" />}
                    {posted && feed.postUrl && (
                        <CopyButton text={feed.postUrl} label="Copy post link" iconOnly variant="outline" size="icon" className="max-sm:size-11 max-md:ml-auto" />
                    )}
                    {posted && inSheet && (
                        <>
                            <Button variant="outline" size="icon" className="size-11" aria-label="More feed actions" disabled={busy} onClick={() => setMenuOpen(true)}>
                                <MoreHorizontal />
                            </Button>
                            <ActionSheet open={menuOpen} onOpenChange={setMenuOpen} title="Feed post" items={menuItems} />
                        </>
                    )}
                    {posted && !inSheet && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="icon" aria-label="More feed actions" disabled={busy}>
                                    {feed.isRemoving ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {menuItems.map(({ label, icon: Icon, variant, action }) => (
                                    <DropdownMenuItem key={label} variant={variant} onSelect={action}>
                                        <Icon />
                                        {label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            )}

            <ConfirmDialog
                isOpen={confirmRemove}
                onClose={() => setConfirmRemove(false)}
                onConfirm={() => void feed.remove()}
                title="Remove from your feed?"
                description="The post and its comments are deleted from your feed. The note stays as it is, and you can publish it again."
                confirmText="Remove"
            />
        </section>
    );
}
