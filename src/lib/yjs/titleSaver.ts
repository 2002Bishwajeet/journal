import type { DocumentMetadata } from '@/types';
import { saveUnsavedTitle, type UnsavedTitle } from './unsavedEdits';

const DEBOUNCE_MS = 500;

/**
 * Saves an open note's title once typing pauses, and at once when the page is hidden or
 * unloaded, together with a copy that survives the page (#1691, see unsavedEdits.ts).
 */
export class TitleSaver {
    private static live = new Set<TitleSaver>();
    private timer: ReturnType<typeof setTimeout> | undefined;
    private pending: (() => void) | null = null;
    /** What the database can still hold when the last title's write was lost. */
    private replaced = new Set<string>();
    /** The last title saved since the note opened. */
    private saved: UnsavedTitle | null = null;
    private docId: string;

    constructor(docId: string) {
        this.docId = docId;
        TitleSaver.live.add(this);
        window.addEventListener('pagehide', this.handleLeave);
        document.addEventListener('visibilitychange', this.handleLeave);
    }

    /** `metadata` is the note's as last read: the title is typed over the one in it. */
    change(title: string, metadata: DocumentMetadata, save: () => void): void {
        this.replaced.add(metadata.title);
        this.pending = () => {
            // Never before the row's own time, which comes from the server's clock after a sync
            const at = Math.max(Date.now(), Date.parse(metadata.timestamps.modified) || 0);
            this.saved = { title, from: [...this.replaced], at: new Date(at).toISOString() };
            this.replaced.add(title);
            save();
        };
        clearTimeout(this.timer);
        this.timer = setTimeout(this.flush, DEBOUNCE_MS);
    }

    private flush = (): void => {
        clearTimeout(this.timer);
        const save = this.pending;
        this.pending = null;
        save?.();
    };

    private saveNow(): Promise<void> {
        this.flush();
        return this.saved ? saveUnsavedTitle(this.docId, this.saved) : Promise.resolve();
    }

    private handleLeave = (event: Event): void => {
        if (event.type === 'pagehide' || document.visibilityState === 'hidden') void this.saveNow();
    };

    /** A closing desktop window waits for the copies (see PGliteProvider.saveAllBeforeClose). */
    static async saveAll(): Promise<void> {
        await Promise.all([...TitleSaver.live].map((saver) => saver.saveNow()));
    }

    destroy(): void {
        void this.saveNow();
        TitleSaver.live.delete(this);
        window.removeEventListener('pagehide', this.handleLeave);
        document.removeEventListener('visibilitychange', this.handleLeave);
    }
}
