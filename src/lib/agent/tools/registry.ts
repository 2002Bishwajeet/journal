/**
 * Every Journal agent tool, defined once (#694): the MCP server registers them by looping
 * over TOOLS, and the in-app agent and WebMCP (#674) read the same list. A tool maps
 * one-to-one to a WebMCP tool: `name`, `description`, a JSON Schema (`toJsonSchema`),
 * `readOnly` (annotations.readOnlyHint) and `execute`.
 */
import { z } from 'zod';
import { CALLOUT_VARIANTS } from '@/components/editor/nodes/calloutVariants';
import { GUIDE_INDEX, GUIDE_SECTION_IDS, guideSection } from './authoringGuide';
import * as readTools from './read';
import * as writeTools from './write';
import * as shareTools from './share';
import { liveBlockLayoutWarnings, type WriteDeps } from './write';

/** Where set_note_cover's image can come from; the hosted MCP server swaps in its own (mcp/createServer.ts). */
export const COVER_IMAGE_SOURCES =
    '`image` is an absolute path to a file on this computer (preferred: it costs no tokens) or a base64 `data:` URI. ';

/** Shared by the tools that take markdown, in place of the full guide. */
const RICH_BLOCKS = ' Supports rich blocks; call get_authoring_guide before writing a live block or an image.';

/** What a tool returns: `data` (sent as JSON, or as is with `text`) plus advisory `notes` shown after it. */
export interface ToolOutput {
    data: unknown;
    text?: boolean;
    notes?: string[];
}

export interface JournalTool<Shape extends z.ZodRawShape = z.ZodRawShape> {
    name: string;
    title: string;
    description: string;
    input: z.ZodObject<Shape>;
    /** `annotations.readOnlyHint`, in WebMCP and MCP. */
    readOnly: boolean;
    /** MCP `annotations.destructiveHint`: the tool can overwrite or remove content, not only add to it. */
    destructive?: boolean;
    execute(deps: WriteDeps, args: z.infer<z.ZodObject<Shape>>): Promise<ToolOutput>;
}

// `any` so tools with different input shapes share one list; each is checked where it is defined.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyJournalTool = JournalTool<any>;

function defineTool<Shape extends z.ZodRawShape>(tool: JournalTool<Shape>): AnyJournalTool {
    return tool;
}

/** The JSON Schema of a tool's input, for WebMCP's `inputSchema`. */
export function toJsonSchema(tool: Pick<AnyJournalTool, 'input'>): z.core.JSONSchema.BaseSchema {
    return z.toJSONSchema(tool.input);
}

const index = z.number().int().min(0);
const isoDate = z.string().refine((date) => !Number.isNaN(Date.parse(date)), 'Not an ISO date').optional();

export const TOOLS: AnyJournalTool[] = [
    defineTool({
        name: 'list_folders',
        title: 'List folders',
        description: 'List the folders you have granted this agent access to, in Journal.',
        input: z.object({}),
        readOnly: true,
        execute: async (deps) => ({ data: await readTools.listFolders(deps) }),
    }),
    defineTool({
        name: 'list_notes',
        title: 'List notes',
        description:
            'List granted Journal notes, newest first. Optionally scoped to one folder. ' +
            'Each note has id, title, folderId and modified, or the `fields` you name, plus access "read" when it is read-only.',
        input: z.object({
            folderId: z.string().optional(),
            limit: z.number().int().min(1).max(200).optional(),
            fields: z.array(z.enum(readTools.NOTE_LIST_FIELDS)).optional(),
        }),
        readOnly: true,
        execute: async (deps, { folderId, limit, fields }) => ({ data: await readTools.listNotes(deps, { folderId, limit, fields }) }),
    }),
    defineTool({
        name: 'get_note',
        title: 'Get note',
        description:
            'Fetch one granted Journal note by id, with its body as markdown. ' +
            'With format "outline", the body is a list of top-level blocks { id, type, preview }: headings in full, other blocks cut to ~80 characters. ' +
            'With format "blocks", it is the blocks { id, type, markdown, attrs? }; give blockIds, or section (a heading\'s text: that heading and everything up to the next heading of its level or higher), to get only those, ' +
            'and includeRows for a table\'s cells as rows. The ids are the ones edit_block takes and stay the same while the block exists. ' +
            'To edit part of a long note, read its outline, then the section or blocks you change. ' +
            'With includeState (format markdown or blocks), blockStates has what the user saved in its html and react blocks, by the id in each fence.',
        input: z.object({
            id: z.string(),
            format: z.enum(['markdown', 'outline', 'blocks']).optional(),
            blockIds: z.array(z.string()).optional(),
            section: z.string().optional(),
            includeRows: z.boolean().optional(),
            includeState: z.boolean().optional(),
        }),
        readOnly: true,
        execute: async (deps, { id, format, blockIds, section, includeRows, includeState }) => ({
            data:
                format === 'blocks'
                    ? await writeTools.getNoteBlocks(deps, { id, blockIds, section, includeRows, includeState })
                    : format === 'outline'
                      ? await writeTools.getNoteOutline(deps, { id })
                      : await readTools.getNote(deps, { id, includeState }),
        }),
    }),
    defineTool({
        name: 'search_notes',
        title: 'Search notes',
        description:
            'Search granted notes. query is split into words (double quotes keep a phrase together); a note matches when every word is in its title, tags or body, ignoring case and accents. ' +
            'Results are title matches first, then tag matches, then body matches, each newest first; a body match has a snippet around the first word found. ' +
            'folderId, tag (exact), modifiedAfter (inclusive) and modifiedBefore (exclusive), ISO dates, narrow the notes first; with a filter, query may be "" to list the filtered notes newest first. limit defaults to 20, at most 100.',
        input: z.object({
            query: z.string(),
            limit: z.number().int().min(1).max(readTools.MAX_SEARCH_LIMIT).optional(),
            folderId: z.string().optional(),
            tag: z.string().optional(),
            modifiedAfter: isoDate,
            modifiedBefore: isoDate,
        }),
        readOnly: true,
        execute: async (deps, params) => ({ data: await readTools.searchNotes(deps, params) }),
    }),
    defineTool({
        name: 'get_authoring_guide',
        title: 'Get authoring guide',
        description:
            'The reference for writing Journal notes, in sections: every block a note can hold, with its markdown syntax and examples, ' +
            'how live blocks (mermaid, svg, html, react) run, and how to design them to match the note. ' +
            'With no section, an index of the sections; with a section, only that one.',
        input: z.object({ section: z.enum(GUIDE_SECTION_IDS).optional() }),
        readOnly: true,
        execute: async (_deps, { section }) => ({ data: section ? guideSection(section) : GUIDE_INDEX, text: true }),
    }),
    defineTool({
        name: 'create_note',
        title: 'Create note',
        description: 'Create a Journal note from markdown in a folder you have granted Read+write access to.' + RICH_BLOCKS,
        input: z.object({
            title: z.string(),
            markdown: z.string(),
            folderId: z.string(),
            tags: z.array(z.string()).optional(),
        }),
        readOnly: false,
        execute: async (deps, { title, markdown, folderId, tags }) => ({
            data: await writeTools.createNote(deps, { title, markdown, folderId, tags }),
            notes: liveBlockLayoutWarnings(markdown),
        }),
    }),
    defineTool({
        name: 'request_access',
        title: 'Request access',
        description:
            'Ask the owner for Read or Read+write access to a Journal folder, by name: one list_folders does not show, or a new one Journal creates when the owner approves. ' +
            '`reason` (optional) tells the owner why. Nothing is granted until the owner approves it in Journal → Settings → Agent access; ' +
            'returns status "pending". Locked folders are never shared with agents.',
        input: z.object({ folder: z.string().min(1).max(100), access: z.enum(['read', 'write']), reason: z.string().max(300).optional() }),
        readOnly: false,
        execute: async (deps, params) => ({ data: await writeTools.requestAccess(deps, params) }),
    }),
    defineTool({
        name: 'append_to_note',
        title: 'Append to note',
        description:
            'Append markdown to the end of a Journal note with Read+write access. Merges with concurrent edits.' + RICH_BLOCKS,
        input: z.object({ id: z.string(), markdown: z.string() }),
        readOnly: false,
        execute: async (deps, { id, markdown }) => ({
            data: await writeTools.appendToNote(deps, { id, markdown }),
            notes: liveBlockLayoutWarnings(markdown),
        }),
    }),
    defineTool({
        name: 'replace_in_note',
        title: 'Replace in note',
        description:
            "Replace one unique span of a Journal note's markdown (as returned by get_note) with new markdown. " +
            'old_text must match exactly once; include surrounding text if it is ambiguous.' +
            RICH_BLOCKS,
        input: z.object({ id: z.string(), old_text: z.string(), new_text: z.string() }),
        readOnly: false,
        destructive: true,
        execute: async (deps, { id, old_text, new_text }) => ({
            data: await writeTools.replaceInNote(deps, { id, old_text, new_text }),
            notes: liveBlockLayoutWarnings(new_text),
        }),
    }),
    defineTool({
        name: 'update_note',
        title: 'Update note',
        description:
            "Rewrite a Journal note with Read+write access: its whole body as markdown, its title and/or its tags (tags replace the note's tags). " +
            'Use it instead of creating a second note. Blocks you keep exactly as get_note returned them stay untouched, note links and images included. ' +
            'folderId moves the note to that folder, keeping its id, links and history; the folder may be read-only for you. ' +
            'Moving into a shared folder makes the note public, and out of one into a private folder makes it private. ' +
            "Pass `modified` from get_note or your last write as expectedModified to refuse the edit if the note changed since. Merges with concurrent edits." +
            RICH_BLOCKS,
        input: z.object({
            id: z.string(),
            markdown: z.string().optional(),
            title: z.string().optional(),
            tags: z.array(z.string()).optional(),
            folderId: z.string().optional(),
            expectedModified: z.string().optional(),
        }),
        readOnly: false,
        destructive: true,
        execute: async (deps, { id, markdown, title, tags, folderId, expectedModified }) => ({
            data: await writeTools.updateNote(deps, { id, markdown, title, tags, folderId, expectedModified }),
            notes: liveBlockLayoutWarnings(markdown ?? ''),
        }),
    }),
    defineTool({
        name: 'edit_block',
        title: 'Edit block',
        description:
            'Edit one block of a Journal note with Read+write access, by its id from get_note with format "blocks". Every other block is left as it is, and the edit merges with concurrent edits. ' +
            'op.type: replace, insert_before or insert_after (markdown); delete; set_text (a callout\'s or toggle\'s body, keeping its variant or summary); ' +
            'set_attrs (attrs: callout variant, toggle summary, heading level, code block language, id and wide, task list checked); ' +
            'and for a table, set_cell (row, col, markdown), insert_row (at, cells?), delete_row, insert_column and delete_column (at), which keep column widths and the other cells. ' +
            'Returns the ids of the blocks the op leaves and the note\'s new `modified`. Pass `modified` from get_note or your last write as expectedModified to refuse the edit if the note changed since.' +
            RICH_BLOCKS,
        input: z.object({
            note_id: z.string(),
            block_id: z.string(),
            op: z.discriminatedUnion('type', [
                z.object({ type: z.enum(['replace', 'insert_before', 'insert_after', 'set_text']), markdown: z.string() }),
                z.object({ type: z.literal('delete') }),
                z.object({
                    type: z.literal('set_attrs'),
                    attrs: z.object({
                        variant: z.enum(CALLOUT_VARIANTS).optional(),
                        summary: z.string().optional(),
                        level: z.number().int().min(1).max(6).optional(),
                        language: z.string().nullable().optional(),
                        id: z.string().nullable().optional(),
                        wide: z.boolean().optional(),
                        checked: z.array(z.boolean()).optional(),
                    }),
                }),
                z.object({ type: z.literal('set_cell'), row: index, col: index, markdown: z.string() }),
                z.object({ type: z.literal('insert_row'), at: index, cells: z.array(z.string()).optional() }),
                z.object({ type: z.enum(['delete_row', 'insert_column', 'delete_column']), at: index }),
            ]),
            expectedModified: z.string().optional(),
        }),
        readOnly: false,
        destructive: true,
        execute: async (deps, { note_id, block_id, op, expectedModified }) => ({
            data: await writeTools.editBlock(deps, { note_id, block_id, op, expectedModified }),
            notes: liveBlockLayoutWarnings('markdown' in op ? op.markdown : op.type === 'insert_row' ? (op.cells ?? []).join('\n\n') : ''),
        }),
    }),
    defineTool({
        name: 'delete_note',
        title: 'Delete note',
        description: "Move a Journal note with Read+write access to Journal's Trash, where the owner can restore it. Never deletes permanently.",
        input: z.object({ id: z.string() }),
        readOnly: false,
        destructive: true,
        execute: async (deps, { id }) => ({ data: await writeTools.deleteNote(deps, { id }) }),
    }),
    defineTool({
        name: 'get_sharing',
        title: 'Get sharing',
        description:
            'Who can see a granted Journal note: access "private", "public" (anyone with the link) or "people" (the circles and people in `with`, each with a role), ' +
            'its link unless private, whether it is public because it sits in a shared folder, and a share_note request Journal has not carried out yet (`pending`, with `refused` when Journal turned it down). ' +
            'Circles are listed by id.',
        input: z.object({ id: z.string() }),
        readOnly: true,
        execute: async (deps, { id }) => ({ data: await shareTools.getSharing(deps, { id }) }),
    }),
    defineTool({
        name: 'share_note',
        title: 'Share note',
        description:
            'Set who can see a Journal note with Read+write access, one call for every kind: access "private", "public" (anyone with the link can read it) or "people". ' +
            'For "people", `with` is the full set (not a change): { kind: "person", id: their Homebase identity } or { kind: "circle", id: the circle\'s id or name }, role "viewer" (default) or "editor" (a person can edit only a private note; Journal refuses it on any other). ' +
            'Leave someone out of `with` to remove them. A note is public or shared with people, never both. ' +
            'Every change is a request (status "pending") that Journal carries out as soon as it is open on one of the owner\'s devices; get_sharing shows it until then, or why Journal refused it. ' +
            'Anything but making a public note private needs the owner to turn on "Let agents ask to share notes" in Settings → Agent access; ' +
            'a newer request replaces an older one, and asking for what is already so (status "unchanged") drops it. ' +
            'Returns the note\'s link unless private. A note in a shared folder is public through the folder: move it with update_note folderId instead.',
        input: z.object({
            id: z.string(),
            access: z.enum(['private', 'public', 'people']),
            with: z
                .array(z.object({ kind: z.enum(['person', 'circle']), id: z.string(), role: z.enum(['viewer', 'editor']).optional() }))
                .optional(),
        }),
        readOnly: false,
        destructive: true,
        execute: async (deps, args) => ({ data: await shareTools.shareNote(deps, args) }),
    }),
    defineTool({
        name: 'set_note_cover',
        title: 'Set note cover',
        description:
            'Set the cover image of a Journal note with Read+write access, replacing its cover. ' +
            COVER_IMAGE_SOURCES +
            'PNG, JPEG or WebP, at most 5 MB; metadata such as EXIF and GPS is removed before upload. Recommended size 2400×1260, at least 1200×630. ' +
            'The image is uploaded as is (not resized): crop it to about 1.9:1 and resize it to 2400×1260 first; the result has a `note` when it is too small or the wrong shape. ' +
            '`positionY` is the vertical focal point, 0 (top) to 100 (bottom), default 50. ' +
            "`dark: true` sets the cover shown in dark mode instead; the note must already have a cover. " +
            'Use this rather than an image in an html block: the cover also feeds the link preview of a public note.',
        input: z.object({
            id: z.string(),
            image: z.string(),
            positionY: z.number().min(0).max(100).optional(),
            dark: z.boolean().optional(),
        }),
        readOnly: false,
        destructive: true,
        execute: async (deps, { id, image, positionY, dark }) => ({ data: await writeTools.setNoteCover(deps, { id, image, positionY, dark }) }),
    }),
    defineTool({
        name: 'clear_note_cover',
        title: 'Clear note cover',
        description:
            'Remove the cover image of a Journal note with Read+write access. This removes the dark-mode cover too; ' +
            'with `dark: true` only the dark-mode cover is removed.',
        input: z.object({ id: z.string(), dark: z.boolean().optional() }),
        readOnly: false,
        destructive: true,
        execute: async (deps, { id, dark }) => ({ data: await writeTools.clearNoteCover(deps, { id, dark }) }),
    }),
];
