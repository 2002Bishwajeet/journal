/**
 * TipTap Editor Component
 *
 * Main rich text editor with Y.js collaboration support.
 * Uses modular plugin system and performance optimizations.
 * Refactored to consume EditorContext.
 */

import { useState, useRef, useEffect } from "react";
import { EditorContent } from "@tiptap/react";
import type { DocumentMetadata } from "@/types";
import { TitleSaver } from "@/lib/yjs/titleSaver";
import { readingTimeMinutes } from "@/lib/editor/extractHeadings";
import { closeKeyboard, takeNewNote } from "@/lib/newNoteFocus";
import { useEditorContext } from "./EditorContext";

import EditorToolbar from "./EditorToolbar";
import MobileToolbar from "./MobileToolbar";
import BubbleMenuToolbar from "./BubbleMenuToolbar";
import { TableColumnMenu } from "./table/TableColumnMenu";
import { TableRowMenu } from "./table/TableRowMenu";
import { TagInput } from "./TagInput";
import { NoteCover } from "./NoteCover";

/** "Untitled" is a new note's stored title, not one the user typed: the field shows it as its placeholder (#1700). */
const fieldTitle = (title: string) => (title === "Untitled" ? "" : title);

/** The text waits 300 ms, so a note that opens at once does not flash it (#1700). */
function LoadingNote() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return (
    // `data-note-loading`: resumeRestore.ts waits for the note itself
    <div data-note-loading className="flex items-center justify-center h-full text-muted-foreground">
      {slow && "Loading document…"}
    </div>
  );
}

interface TipTapEditorProps {
  noteId: string;
  metadata: DocumentMetadata;
  onMetadataChange?: (metadata: DocumentMetadata) => void;
  hideToolbar?: boolean;
  className?: string;
  /** Touch layouts: a note that "New" just created opens with its title focused and selected (#825). */
  focusNewTitle?: boolean;
  /** Touch layouts: the header shows the small title while this one is scrolled out of view (#825). */
  onTitleInView?: (inView: boolean) => void;
}

export default function TipTapEditor({
  noteId,
  metadata,
  onMetadataChange,
  hideToolbar = false,
  className = "",
  focusNewTitle = false,
  onTitleInView,
}: TipTapEditorProps) {
  const { editor, isLoading, readOnly } = useEditorContext();
  const [title, setTitle] = useState(fieldTitle(metadata.title));
  const titleInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const field = titleInputRef.current;
    if (!field || !onTitleInView) return;
    // On touch layouts the note scrolls under the translucent header (#833), which pads the
    // scroller's top: the title counts as gone once it is under the header.
    const root = field.closest<HTMLElement>("[data-note-scroller]");
    const top = root ? parseFloat(getComputedStyle(root).paddingTop) || 0 : 0;
    const observer = new IntersectionObserver(([entry]) => onTitleInView(entry.isIntersecting), {
      root,
      rootMargin: `-${top}px 0px 0px 0px`,
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [isLoading, onTitleInView]);
  // Re-sync the field when the title changes elsewhere (MCP, another tab),
  // unless the user is typing in it.
  const [titleFocused, setTitleFocused] = useState(false);
  const [prevMetadataTitle, setPrevMetadataTitle] = useState(metadata.title);
  if (metadata.title !== prevMetadataTitle) {
    setPrevMetadataTitle(metadata.title);
    if (!titleFocused) setTitle(fieldTitle(metadata.title));
  }

  const [wordCount, setWordCount] = useState({ words: 0, characters: 0 });
  const wordCountTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const text = editor.getText();
      setWordCount({ words: text.split(/\s+/).filter(Boolean).length, characters: text.length });
    };
    const handleUpdate = () => {
      if (wordCountTimeoutRef.current) clearTimeout(wordCountTimeoutRef.current);
      wordCountTimeoutRef.current = setTimeout(() => {
        update();
        wordCountTimeoutRef.current = null;
      }, 500);
    };
    update();
    editor.on("update", handleUpdate);
    return () => {
      editor.off("update", handleUpdate);
      if (wordCountTimeoutRef.current) {
        clearTimeout(wordCountTimeoutRef.current);
        wordCountTimeoutRef.current = null;
      }
    };
  }, [editor]);

  const titleSaverRef = useRef<TitleSaver | null>(null);
  useEffect(() => {
    const saver = new TitleSaver(noteId);
    titleSaverRef.current = saver;
    return () => saver.destroy();
  }, [noteId]);

  // Handle title changes. The payload is built here, from this render's `metadata`, so a flag
  // set since the note opened (e.g. isPublic, from ShareDialog) is not written back as missing.
  // ponytail: a flip landing inside the 500ms window after the last keystroke
  // still writes the pre-flip snapshot. Read it from a store if that matters.
  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    titleSaverRef.current?.change(newTitle, metadata, () =>
      onMetadataChange?.({
        ...metadata,
        title: newTitle,
        timestamps: {
          ...metadata.timestamps,
          modified: new Date().toISOString(),
        },
      })
    );
  };

  // The field exists once the note has loaded. Take the mark on every layout, so a note made
  // on desktop does not take the focus later on a touch layout. Runs after the TitleSaver
  // effect: text typed before the title was ready (#1730) is saved as if typed here.
  useEffect(() => {
    const field = titleInputRef.current;
    if (!field || !takeNewNote(noteId)) return;
    if (focusNewTitle) field.focus();
    const typed = closeKeyboard();
    if (typed) {
      // The prototype's setter: React ignores the input event of a value set through the element's own.
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, typed);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (focusNewTitle) field.select();
  }, [isLoading, focusNewTitle, noteId]);

  if (isLoading) return <LoadingNote />;

  return (
    // `data-print-note`: what Export to PDF prints (lib/importexport/printNote)
    <div data-print-note={noteId} className={`flex flex-col ${className}`}>
      {/* Header: "Add cover" shows on hover anywhere in it */}
      <div className="group/header">
        <NoteCover metadata={metadata} />

        {/* Title input */}
        <div className="px-4 pt-4 pb-2">
          {/* Wraps up to three lines, then scrolls. A title is one line: Enter and pasted newlines don't break it.
              ponytail: field-sizing grows it; a browser without it shows one scrolling row, add JS autosize if that matters. */}
          <textarea
            ref={titleInputRef}
            rows={1}
            value={title}
            onChange={(e) => handleTitleChange(e.target.value.replace(/\s*\n\s*/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            onFocus={() => setTitleFocused(true)}
            onBlur={() => setTitleFocused(false)}
            readOnly={readOnly}
            placeholder="Untitled"
            aria-label="Note title"
            className="block w-full max-h-[3lh] resize-none overflow-y-auto [field-sizing:content] text-3xl font-bold bg-transparent border-none outline-none placeholder:text-muted-foreground dark:text-white print:hidden"
          />
          {/* A textarea would print cut to its rows */}
          <h1 className="hidden text-3xl font-bold print:block">{title || "Untitled"}</h1>
        </div>
      </div>

      {/* Tag Input: a read-only note shows its tags (#1211) */}
      <div className="print:hidden">
        <TagInput docId={noteId} metadata={metadata} readOnly={readOnly} />
      </div>

      {/* Toolbar */}
      {editor && !hideToolbar && !readOnly && <EditorToolbar editor={editor} />}

      {/* Editor content */}
      <div>
        <EditorContent editor={editor} />
      </div>

      {/* A view-only note gets none of the editing toolbars (#897) */}
      {editor && !readOnly && (
        <div className="contents print:hidden">
          {/* Mobile Toolbar - appears above keyboard on touch devices */}
          <MobileToolbar editor={editor} />
          {/* Bubble Menu - appears when text is selected on any screen */}
          <BubbleMenuToolbar editor={editor} />
          {/* Table Handles */}
          <TableColumnMenu editor={editor} />
          <TableRowMenu editor={editor} />
        </div>
      )}

      {/* Word Count Status Bar */}
      {editor && (
        <div className="flex items-center justify-end px-4 py-1.5 border-t border-gray-200 dark:border-gray-700 text-xs text-muted-foreground select-none print:hidden">
          <span>{wordCount.words} words</span>
          <span className="mx-2">·</span>
          <span>{wordCount.characters} characters</span>
          {wordCount.words > 0 && (
            <>
              <span className="mx-2">·</span>
              <span>{readingTimeMinutes(wordCount.words)} min read</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
