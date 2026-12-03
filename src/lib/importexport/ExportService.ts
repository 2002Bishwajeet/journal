import JSZip from 'jszip';
import { getPayloadBytes, type DotYouClient } from '@homebase-id/js-lib/core';
import { getAllDocuments, getAllFolders } from '@/lib/db/queries';
import { MAIN_FOLDER_ID } from '@/lib/homebase';
import { fileDrive } from '@/lib/homebase/noteDrive';
import { extractMarkdownFromYjs } from '@/lib/yjs-utils';
import type { SearchIndexEntry } from '@/types';
import { EXPORT_MARKER } from './markdownImport';
import { sanitizeFilename, uniqueName } from './fileNames';

export { uniqueName };

/**
 * Result of the export operation
 */
export interface ExportResult {
    success: boolean;
    count: number;
    size: number; // in bytes
    filename: string;
    /** The ZIP; the caller saves it (useImportExport). */
    blob: Blob;
    missingImages: number;
    /** Locked notes (#1427), left out of the export. */
    skippedLocked: number;
}

// ![alt](attachment://fileId/payloadKey), or <img src="attachment://fileId/payloadKey" ...>
// for a sized or aligned image (#581) — matches what extractMarkdownFromYjs emits for a
// synced image. Group 1 is everything before the src.
const ATTACHMENT_IMAGE_REGEX = /(!\[[^\]]*\]\(|<img\s[^>]*?\bsrc=")attachment:\/\/([^/)"\s]+)\/([^)"\s]+)(?=[)"\s])/g;
// ![alt](blob:...) or <img src="blob:..."> — a pending (not-yet-uploaded) image. Its bytes
// are local only; exporting them is out of scope for #183, so they're just counted as missing.
const BLOB_IMAGE_REGEX = /(!\[[^\]]*\]\(|<img\s[^>]*?\bsrc=")blob:/g;

/**
 * Service to handle exporting notes and folders
 */
export const ExportService = {
    /**
     * Export all notes and folders as a ZIP file
     * Structure:
     * - Root/
     *   - Note2.md
     *   - assets/
     *     - Note2-jrnl_img0.jpg
     *   - Folder A/
     *     - Note1.md
     *     - assets/
     *       - Note1-jrnl_img0.jpg
     */
    async exportAllAsZip(dotYouClient: DotYouClient): Promise<ExportResult> {
        try {
            const zip = new JSZip();
            const notes = await getAllDocuments();
            const folders = await getAllFolders();

            // Create a map of folder IDs to names for quick lookup
            const folderMap = new Map<string, string>();
            folders.forEach(f => folderMap.set(f.id, f.name));
            const lockedFolders = new Set(folders.filter(f => f.locked).map(f => f.id));

            let count = 0;
            let missingImages = 0;
            let skippedLocked = 0;
            const takenNames = new Map<string, Set<string>>(); // folder name -> lowercased base names used

            for (const note of notes) {
                // A locked note (#1427) never leaves the app unencrypted.
                if (note.metadata.locked || lockedFolders.has(note.metadata.folderId)) {
                    skippedLocked++;
                    continue;
                }
                // Determine path based on folder
                let folderName = '';
                if (note.metadata.folderId && note.metadata.folderId !== MAIN_FOLDER_ID) {
                    const name = folderMap.get(note.metadata.folderId);
                    if (name) {
                        folderName = sanitizeFilename(name);
                    }
                }

                let taken = takenNames.get(folderName.toLowerCase());
                if (!taken) takenNames.set(folderName.toLowerCase(), taken = new Set());
                const sanitizedTitle = uniqueName(taken, sanitizeFilename(note.title) || 'Untitled');
                const body = await extractMarkdownFromYjs(note.docId);
                const images = await resolveNoteImages(body, { dotYouClient, zip, sanitizedTitle, folderName });
                missingImages += images.missingImages;

                // Generate Markdown content
                const markdownContent = generateMarkdown(note, images.markdown);
                const filename = `${sanitizedTitle}.md`;

                // Add to zip
                if (folderName) {
                    zip.folder(folderName)?.file(filename, markdownContent);
                } else {
                    zip.file(filename, markdownContent);
                }

                count++;
            }

            // Marker: the zip always has a root-level entry, so import never reads one folder as a vault root
            zip.file(EXPORT_MARKER, JSON.stringify({ format: 'journal-export', version: 1, exportedAt: new Date().toISOString() }));

            // Generate zip blob
            const blob = await zip.generateAsync({ type: 'blob' });

            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

            return {
                success: true,
                count,
                size: blob.size,
                filename: `journal-export-${timestamp}.zip`,
                blob,
                missingImages,
                skippedLocked,
            };
        } catch (error) {
            console.error('Export failed:', error);
            throw error;
        }
    }
};

/**
 * Fetches every attachment:// image referenced in a note's markdown, writes it to
 * <folder>/assets/<title>-<payloadKey>.<ext> in the zip, and rewrites the link to
 * that relative path. A fetch failure (offline, 404) leaves the original link and
 * counts the image as missing. Repeated refs to the same fileId/payloadKey within
 * the note are only fetched once. blob: (pending upload) links are left as-is and
 * also counted as missing — exporting local pending images is out of scope for #183.
 */
async function resolveNoteImages(
    markdown: string,
    { dotYouClient, zip, sanitizedTitle, folderName }: {
        dotYouClient: DotYouClient;
        zip: JSZip;
        sanitizedTitle: string;
        folderName: string;
    }
): Promise<{ markdown: string; missingImages: number }> {
    const resolved = new Map<string, string | null>(); // "fileId/payloadKey" -> asset filename, or null if it failed
    let missingImages = 0;

    for (const match of markdown.matchAll(ATTACHMENT_IMAGE_REGEX)) {
        const fileId = match[2];
        const payloadKey = match[3];
        const cacheKey = `${fileId}/${payloadKey}`;
        if (resolved.has(cacheKey)) continue;

        try {
            const payload = await getPayloadBytes(dotYouClient, await fileDrive(fileId), fileId, payloadKey, { decrypt: true });
            if (!payload) throw new Error('No payload returned');

            const assetFilename = `${sanitizedTitle}-${payloadKey}.${extensionForContentType(payload.contentType)}`;
            const assetPath = folderName ? `${folderName}/assets/${assetFilename}` : `assets/${assetFilename}`;
            zip.file(assetPath, payload.bytes);
            resolved.set(cacheKey, assetFilename);
        } catch (error) {
            console.error(`Failed to export image ${cacheKey}:`, error);
            resolved.set(cacheKey, null);
            missingImages++;
        }
    }

    const rewritten = markdown.replace(ATTACHMENT_IMAGE_REGEX, (full, before: string, fileId, payloadKey) => {
        const assetFilename = resolved.get(`${fileId}/${payloadKey}`);
        if (!assetFilename) return full;
        // Inside an <img> attribute, & must be escaped as the serializer does
        if (before.startsWith('<')) return `${before}assets/${assetFilename.replace(/&/g, '&amp;')}`;
        // A ")" in the name (e.g. "Same (2)") would end the link early; <...> keeps it whole
        return /[()]/.test(assetFilename) ? `${before}<assets/${assetFilename}>` : `${before}assets/${assetFilename}`;
    });

    missingImages += rewritten.match(BLOB_IMAGE_REGEX)?.length ?? 0;

    return { markdown: rewritten, missingImages };
}

/** jpeg -> jpg; png/gif/webp pass through; anything else falls back to a generic extension. */
function extensionForContentType(contentType: string): string {
    const subtype = contentType.split('/')[1]?.toLowerCase();
    if (subtype === 'jpeg') return 'jpg';
    if (subtype === 'png' || subtype === 'gif' || subtype === 'webp') return subtype;
    return 'bin';
}

/** A double-quoted front-matter value; \ and " are escaped so the importer can read it back. */
function quote(value: string): string {
    return `"${value.replace(/[\\"]/g, '\\$&')}"`;
}

/**
 * Generate Markdown content with Frontmatter. `id` adds the note id as the first key, so a
 * file traces back to its note (the notes mirror uses it).
 */
export function generateMarkdown(note: SearchIndexEntry, body: string, id?: string): string {
    const frontmatter = [
        '---',
        ...(id ? [`id: ${quote(id)}`] : []),
        `title: ${quote(note.title)}`,
        `created: "${note.metadata.timestamps.created}"`,
        `modified: "${note.metadata.timestamps.modified}"`,
    ];

    if (note.metadata.tags && note.metadata.tags.length > 0) {
        frontmatter.push(`tags: [${note.metadata.tags.map(quote).join(', ')}]`);
    }

    if (note.metadata.excludeFromAI) {
        frontmatter.push('excludeFromAI: true');
    }

    frontmatter.push('---');
    frontmatter.push('');

    return `${frontmatter.join('\n')}\n${body || ''}`;
}

/**
 * Trigger browser download for a Blob
 */
export function downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
