/**
 * Custom Image Node View
 *
 * Renders images with different strategies based on source:
 * - Pending uploads: Show the locally queued bytes with an upload-state overlay
 * - Remote images: the bytes kept on this device if uploaded here, else OdinImage with thumbnail loading
 * - Regular URLs/base64: Standard img tag
 */

import { useContext, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { yUndoPluginKey } from "y-prosemirror";
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, ArrowRight, Captions, Crop, Download, ImageUp, Loader2, Maximize2, MoreHorizontal } from "lucide-react";
import { useFileDrive } from "@/hooks/image/useFileDrive";
import { useDotYouClientContext } from "@/components/auth";
import { OdinImage } from "@/components/OdinImage/OdinImage";
import { cn } from "@/lib/utils";
import { deletePendingImageUpload, retryPendingImageUploadNow } from "@/lib/db";
import { usePendingImage } from "@/hooks/usePendingImage";
import { useLocalImage } from "@/hooks/image/useLocalImage";
import { useNoteImagePreviews } from "@/hooks/image/useNoteImagePreviews";
import { useBackfillImageSize } from "@/hooks/image/useBackfillImageSize";
import { useSyncService } from "@/hooks/useSyncService";
import { useImageDownload } from "@/hooks/image/useImageDownload";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { ActionSheet } from "@/components/ui/action-sheet";
import type { ContextMenuItemConfig } from "@/components/ui/context-menu-wrapper";
import { EditedImage } from "@/components/EditedImage";
import { editAttrs, editDataAttrs, editedSize, hasEdits, readEdits, type ImageEdits, type Size } from "@/lib/images/imageEdits";
import { naturalSizeAttrs, readNaturalSize, type PayloadPreview } from "@/lib/images/imageSize";
import { ImagePlaceholder } from "@/components/ImagePlaceholder";
import type { LightboxGallery } from "@/lib/images/lightboxGallery";
import {
  ALIGN_STYLE,
  MIN_IMAGE_WIDTH,
  canZoom,
  imageBoxWidth,
  imageRenderMode,
  resizeWidth,
  type ImageAlign,
} from "./imageLayout";
import { ImageOwnerContext } from "./imageOwnerContext";
import { ImageLightbox } from "./ImageLightbox";
import { GALLERY } from "./GalleryNode";
import { galleryLightbox } from "./galleryLightbox";
import { dispatchUndoStep, moveGalleryImage } from "./galleryDrag";
import { ImageEditDialog } from "./ImageEditDialog";
import { useEditorContext } from "../EditorContext";

// Corner, the edge it drags, and the diagonal cursor for it.
const CORNERS = [
  { name: "top left", pos: "top-0 left-0", side: "left", cursor: "cursor-nwse-resize" },
  { name: "top right", pos: "top-0 right-0", side: "right", cursor: "cursor-nesw-resize" },
  { name: "bottom left", pos: "bottom-0 left-0", side: "left", cursor: "cursor-nesw-resize" },
  { name: "bottom right", pos: "bottom-0 right-0", side: "right", cursor: "cursor-nwse-resize" },
] as const;

const ALIGN_BUTTONS = [
  { align: "left", icon: AlignLeft, label: "Float left" },
  { align: "center", icon: AlignCenter, label: "Center" },
  { align: "right", icon: AlignRight, label: "Float right" },
] as const;

// Keyboard alternative to dragging within a gallery (#603)
const MOVE_BUTTONS = [
  { dir: -1, icon: ArrowLeft, label: "Move left" },
  { dir: 1, icon: ArrowRight, label: "Move right" },
] as const;

const PENDING_LABEL = {
  offline: "Waiting for connection",
  uploading: "Uploading…",
  failed: "Upload failed",
  discarded: "Not synced",
} as const;

/** An uploaded image: from the bytes kept on this device if any (works offline), else the server. */
function AttachmentImage({
  fileId,
  payloadKey,
  imgClass,
  alt,
  size,
  thumb,
  children,
}: {
  fileId: string;
  payloadKey: string;
  imgClass: string;
  alt: string;
  size?: Size;
  thumb?: PayloadPreview["thumb"];
  children: ReactNode;
}) {
  const url = useLocalImage(fileId, payloadKey);
  // Still looking: mounting the server image now would start a fetch the local copy may make useless
  if (url === undefined) return size ? <ImagePlaceholder size={size} thumb={thumb} className={imgClass} /> : null;
  return url ? <img src={url} alt={alt} width={size?.width} height={size?.height} className={imgClass} /> : children;
}

function PendingImage({
  pendingId,
  imgClass,
  alt,
  size,
  onRemove,
}: {
  pendingId: string;
  imgClass: string;
  alt: string;
  size?: Size;
  /** Left out in a read-only editor: no Retry or Remove, as Remove deletes the node (#1211). */
  onRemove?: () => void;
}) {
  const { url, state } = usePendingImage(pendingId);
  const { sync } = useSyncService();

  if (state === "remote") {
    return (
      <div className="flex h-32 w-64 max-w-full items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
        Uploading from another device…
      </div>
    );
  }

  const retry = async () => {
    await retryPendingImageUploadNow(pendingId);
    sync().catch((err) => console.error("[ImageNode] Retry sync failed:", err));
  };
  const remove = () => {
    onRemove?.();
    void deletePendingImageUpload(pendingId);
  };
  const actionClass = "rounded bg-white/20 px-1.5 hover:bg-white/30";

  return (
    <>
      {url ? (
        <img src={url} alt={alt} width={size?.width} height={size?.height} className={cn(imgClass, "opacity-70")} />
      ) : (
        size && <ImagePlaceholder size={size} className={cn(imgClass, "opacity-70")} />
      )}
      <div
        contentEditable={false}
        // Clicking Retry/Remove must not move the selection onto the image.
        onMouseDown={(e) => e.preventDefault()}
        className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/20 p-1"
      >
        {/* max-w-full + truncate: a narrow gallery image keeps the pill inside it */}
        <span
          data-testid="pending-image-label"
          className="text-xs bg-black/60 text-white px-2 py-1 rounded flex flex-wrap items-center justify-center gap-1 max-w-full"
        >
          <span className="flex min-w-0 items-center gap-1">
            {state === "uploading" && <Loader2 className="h-3 w-3 shrink-0 animate-spin" />}
            <span className="truncate">{PENDING_LABEL[state]}</span>
          </span>
          {onRemove && (state === "failed" || state === "discarded") && (
            <>
              <button type="button" className={actionClass} onClick={retry}>
                Retry
              </button>
              <button type="button" className={actionClass} onClick={remove}>
                Remove
              </button>
            </>
          )}
        </span>
      </div>
    </>
  );
}

export function ImageNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
  editor,
  getPos,
}: NodeViewProps) {
  const dotYouClient = useDotYouClientContext();
  const owner = useContext(ImageOwnerContext);
  const src = node.attrs.src as string;
  const pendingId = node.attrs["data-pending-id"] as string | undefined;
  const width = node.attrs.width as number | null;
  const align = node.attrs.align as ImageAlign | null;
  const alt = (node.attrs.alt as string | null) ?? "";
  // null = show the alt text, "" = hidden, else the caption replaces it (#583)
  const captionAttr = (node.attrs.caption as string | null | undefined) ?? null;
  const caption = captionAttr ?? alt;
  const mode = imageRenderMode(src, pendingId);
  const edits = readEdits(node.attrs);
  const edited = hasEdits(edits);
  // The image's own size (#1387): stored on the node, else what the note file's header lists for
  // its payload (a note from before), so its box is held before the bytes arrive.
  const stored = readNaturalSize(node.attrs);
  const [attachmentFileId, attachmentKey] = mode === "attachment" ? src.replace("attachment://", "").split("/") : [];
  // A note shared with you is on the author's drive: no header read for it
  const drive = useFileDrive(attachmentFileId);
  const preview = useNoteImagePreviews(owner ? undefined : attachmentFileId, drive)?.[attachmentKey];
  const size = stored ?? preview?.size;
  const [lightboxOpen, setLightboxOpen] = useState(false);
  // The gallery the viewer steps through, read when it opens: this view doesn't re-render when a neighbour moves.
  const [lightboxGallery, setLightboxGallery] = useState<LightboxGallery>();
  const openLightbox = () => {
    const pos = getPos();
    setLightboxGallery(pos === undefined ? undefined : galleryLightbox(editor.state, pos));
    setLightboxOpen(true);
  };
  const [editOpen, setEditOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // The viewer owns a history entry: open it once the sheet has closed and popped its own.
  const afterMoreClose = useRef<(() => void) | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Where a touch landed on the image while it was already selected (#829)
  const tapOnSelected = useRef<{ x: number; y: number } | null>(null);
  const download = useImageDownload(src, alt, pendingId);
  // A view-only note (#897) or an ended native trial (#1176): no resize handles and no toolbar; double-click still opens the viewer.
  const editable = !useEditorContext().readOnly;
  // In a gallery (#601) the row sets the size: no resize handles or float.
  const pos = getPos();
  const inGallery =
    pos !== undefined && pos <= editor.state.doc.content.size && editor.state.doc.resolve(pos).parent.type.name === GALLERY;

  const pickReplacement = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => {
      const file = input.files?.[0];
      const pos = getPos();
      // chain(), not commands: the compiler memoizes on editor.commands, which throws once the editor is destroyed (#247)
      if (file && pos !== undefined) editor.chain().replaceImageFile(pos, file).run();
    };
    input.click();
  };
  // Read at click time: this view doesn't re-render when a neighbour moves.
  const move = (dir: -1 | 1) => {
    const pos = getPos();
    const tr = pos === undefined ? null : moveGalleryImage(editor.state, pos, dir);
    if (tr) dispatchUndoStep(editor.view, tr);
  };
  // Its own undo step, so each Apply undoes on its own (#584).
  const applyEdits = (next: ImageEdits) => {
    const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager;
    undoManager?.stopCapturing();
    updateAttributes(editAttrs(next));
    undoManager?.stopCapturing();
  };
  // One quiet write, not an undo step: Ctrl+Z must not take back a size nobody typed
  const writeSize = (next: Size) => {
    const at = getPos();
    const current = at === undefined ? null : editor.state.doc.nodeAt(at);
    if (editor.isDestroyed || !current || current.type.name !== "image") return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(at!, undefined, { ...current.attrs, ...naturalSizeAttrs(next) }).setMeta("addToHistory", false));
  };
  useBackfillImageSize(boxRef, { enabled: editable, stored, fromHeader: preview?.size, write: writeSize });
  const saveAlt = (value: string) => updateAttributes({ alt: value.trim() || null });
  // Skips unchanged text so a blur after "Hide caption" can't turn "" back into null.
  const saveCaption = (value: string) => {
    if (value.trim() === (captionAttr ?? "")) return;
    updateAttributes({ caption: value.trim() || null });
  };

  // The column the image sits in — the widest it may become.
  const maxWidth = () => boxRef.current?.parentElement?.offsetWidth ?? Infinity;

  const startDrag = (side: "left" | "right") => (e: React.PointerEvent) => {
    // Also stops ProseMirror from starting a node drag from the wrapper.
    e.preventDefault();
    const box = boxRef.current;
    if (!box) return;

    const startX = e.clientX;
    const startWidth = box.offsetWidth;
    const max = maxWidth();

    // Write the live width straight to the DOM: no re-render per frame, and the
    // single commit on release keeps the whole resize as one undo step.
    const onMove = (ev: PointerEvent) => {
      box.style.width = `${resizeWidth(side, startWidth, startX, ev.clientX, max)}px`;
    };
    const onUp = () => {
      document.removeEventListener("pointermove", onMove);
      updateAttributes({ width: box.offsetWidth });
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp, { once: true });
  };

  // Keyboard equivalent of the drag, so resizing isn't pointer-only.
  const onHandleKeyDown = (e: React.KeyboardEvent) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const box = boxRef.current;
    if (!box) return;
    const next = box.offsetWidth + dir * (e.shiftKey ? 64 : 16);
    updateAttributes({
      width: Math.round(
        Math.min(Math.max(next, MIN_IMAGE_WIDTH), maxWidth()),
      ),
    });
  };

  const corner = ({ name, pos, side, cursor }: (typeof CORNERS)[number]) => (
    <button
      key={name}
      type="button"
      draggable={false}
      contentEditable={false}
      aria-label={`Resize image (${name})`}
      onPointerDown={startDrag(side)}
      onKeyDown={onHandleKeyDown}
      // touch-action:none so dragging on a touch screen resizes instead of scrolling.
      style={{ touchAction: "none" }}
      className={cn(
        // 20px hit target around a 10px square — big enough for a finger,
        // small enough not to cover the corner of the image.
        "absolute flex h-5 w-5 items-center justify-center pointer-coarse:size-11",
        "opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100",
        // No hover on touch: only a selected image shows its handles, and a hidden one takes no taps (#927).
        "[@media(hover:none)]:pointer-events-none [@media(hover:none)]:group-hover:opacity-0 [@media(hover:none)]:focus-visible:opacity-0",
        selected && "opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:group-hover:opacity-100 [@media(hover:none)]:focus-visible:opacity-100",
        pos,
        cursor,
      )}
    >
      <span className="h-2.5 w-2.5 rounded-[2px] bg-primary ring-1 ring-background" />
    </button>
  );

  const alignBar = (
    <div
      contentEditable={false}
      // Clicking a control must not move the selection off the image — but
      // only a control: the ALT popover below has a real text input, which
      // needs mousedown's default focus behaviour to work.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) e.preventDefault();
      }}
      className={cn(
        "absolute -top-9 left-1/2 z-10 flex -translate-x-1/2 gap-0.5",
        "rounded-md border bg-popover p-0.5 shadow-md",
        // On a phone it sits below the image in the text flow, so it covers neither the image nor the text around it (#917, #937).
        "pointer-coarse:static pointer-coarse:mt-2 pointer-coarse:hidden pointer-coarse:w-max pointer-coarse:shrink-0 pointer-coarse:translate-x-0",
        "opacity-0 transition-opacity group-hover:opacity-100",
        // No hover on touch: only a selected image shows its toolbar, and a hidden one takes no taps.
        "[@media(hover:none)]:pointer-events-none [@media(hover:none)]:group-hover:opacity-0",
        selected && "opacity-100 pointer-coarse:flex [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:group-hover:opacity-100",
      )}
    >
      {!inGallery && ALIGN_BUTTONS.map(({ align: value, icon: Icon, label }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={align === value}
          // Clicking the active one clears it, back to normal text flow.
          onClick={() =>
            updateAttributes({ align: align === value ? null : value })
          }
          className={cn(
            "rounded p-1 pointer-coarse:hidden hover:bg-accent hover:text-accent-foreground",
            align === value && "bg-accent text-accent-foreground",
          )}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
      {inGallery && MOVE_BUTTONS.map(({ dir, icon: Icon, label }) => (
        <button
          key={dir}
          type="button"
          aria-label={label}
          onClick={() => move(dir)}
          className="rounded p-1 pointer-coarse:hidden hover:bg-accent hover:text-accent-foreground"
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Alt text"
            aria-pressed={!!alt}
            className={cn(
              "rounded p-1 pointer-coarse:inline-flex pointer-coarse:size-11 pointer-coarse:items-center pointer-coarse:justify-center text-xs font-semibold hover:bg-accent hover:text-accent-foreground",
              alt && "bg-accent text-accent-foreground",
            )}
          >
            ALT
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56 p-2">
          <Input
            defaultValue={alt}
            placeholder="Describe this image"
            aria-label="Alt text"
            // Keystrokes must not leak into ProseMirror's own shortcuts.
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                saveAlt(e.currentTarget.value);
              }
            }}
            onBlur={(e) => saveAlt(e.currentTarget.value)}
          />
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Caption"
            aria-pressed={!!caption}
            className={cn(
              "rounded p-1 pointer-coarse:inline-flex pointer-coarse:size-11 pointer-coarse:items-center pointer-coarse:justify-center hover:bg-accent hover:text-accent-foreground",
              caption && "bg-accent text-accent-foreground",
            )}
          >
            <Captions className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-56 space-y-2 p-2">
          <Input
            key={captionAttr ?? "alt"}
            defaultValue={captionAttr ?? ""}
            placeholder={alt || "Add a caption"}
            aria-label="Caption text"
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                saveCaption(e.currentTarget.value);
              }
            }}
            onBlur={(e) => saveCaption(e.currentTarget.value)}
          />
          <button
            type="button"
            // Keeps the input from blurring and writing its old text over the toggle.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => updateAttributes({ caption: captionAttr === "" ? null : "" })}
            className="w-full rounded px-2 py-1 text-left text-xs hover:bg-accent hover:text-accent-foreground"
          >
            {captionAttr === "" ? "Show caption" : "Hide caption"}
          </button>
        </PopoverContent>
      </Popover>
      {canZoom(mode) && (
        <>
          <button
            type="button"
            aria-label="View full size"
            onClick={openLightbox}
            className="rounded p-1 pointer-coarse:hidden hover:bg-accent hover:text-accent-foreground"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
          {/* A pending image's queue row would be orphaned by a swap; wait for the upload */}
          <button
            type="button"
            aria-label="Replace image"
            onClick={pickReplacement}
            className="rounded p-1 pointer-coarse:hidden hover:bg-accent hover:text-accent-foreground"
          >
            <ImageUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Edit image"
            aria-pressed={edited}
            onClick={() => setEditOpen(true)}
            className={cn(
              "rounded p-1 pointer-coarse:inline-flex pointer-coarse:size-11 pointer-coarse:items-center pointer-coarse:justify-center hover:bg-accent hover:text-accent-foreground",
              edited && "bg-accent text-accent-foreground",
            )}
          >
            <Crop className="h-4 w-4" />
          </button>
        </>
      )}
      <button
        type="button"
        aria-label="Download image"
        onClick={download}
        className="rounded p-1 pointer-coarse:hidden hover:bg-accent hover:text-accent-foreground"
      >
        <Download className="h-4 w-4" />
      </button>
      {/* On a phone the rest of the actions are in a sheet, so the bar is one row (#937) */}
      <button
        type="button"
        aria-label="Image actions"
        onClick={() => setMoreOpen(true)}
        className="hidden rounded p-1 pointer-coarse:inline-flex pointer-coarse:size-11 pointer-coarse:items-center pointer-coarse:justify-center"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
    </div>
  );

  // The bar's actions that do not fit in one row on a phone (#937).
  const moreItems: ContextMenuItemConfig[] = [
    ...(inGallery
      ? MOVE_BUTTONS.map(({ dir, icon, label }) => ({ label, icon, action: () => move(dir) }))
      : ALIGN_BUTTONS.map(({ align: value, icon, label }) => ({
          label,
          icon,
          checked: align === value,
          action: () => updateAttributes({ align: align === value ? null : value }),
        }))),
    ...(canZoom(mode)
      ? [
          { label: "View full size", icon: Maximize2, action: () => { afterMoreClose.current = openLightbox; } },
          { label: "Replace image", icon: ImageUp, action: pickReplacement },
        ]
      : []),
    { label: "Download image", icon: Download, action: download },
  ];

  // Until a width is set the box shrink-wraps the image, so the image keeps its
  // natural size (previous behaviour); once sized, it fills the box.
  const imgClass = width || inGallery ? "w-full h-auto" : "max-w-full";
  // Inside an edit frame the image fills the layer EditedImage sizes for it.
  const fillClass = "block h-full w-full";

  const renderImage = (cls: string, framed: boolean) => {
    // Mode "pending": not uploaded yet. The blob: src dies with the tab, so the
    // bytes come from the local upload queue instead.
    if (mode === "pending" && pendingId) {
      return <PendingImage pendingId={pendingId} imgClass={cls} alt={alt} size={size} onRemove={editable ? deleteNode : undefined} />;
    }
    // Mode "attachment": remote image (attachment://fileId/payloadKey)
    if (mode === "attachment") {
      const [fileId, payloadKey] = src.replace("attachment://", "").split("/");
      return (
        <AttachmentImage fileId={fileId} payloadKey={payloadKey} imgClass={cls} alt={alt} size={size} thumb={preview?.thumb}>
          {drive && <OdinImage
            dotYouClient={dotYouClient}
            odinId={owner}
            targetDrive={drive}
            fileId={fileId}
            fileKey={payloadKey}
            alt={alt}
            className={cls}
            // In a frame the image is scaled past its own size to fill the crop
            maxWidth={framed ? "none" : undefined}
            // The size and tiny thumbnail are held from the first paint (#1387); the thumbnail only with the size, as its own is rounded to a few pixels
            initialSize={size && { pixelWidth: size.width, pixelHeight: size.height }}
            previewThumbnail={size ? preview?.thumb : undefined}
            thumbSizes={preview?.sizes}
          />}
        </AttachmentImage>
      );
    }
    // Mode "plain": regular URL or base64
    return <img src={src} alt={alt} width={size?.width} height={size?.height} className={cls} />;
  };

  const resizable = (children: ReactNode) => (
    <div
      ref={boxRef}
      // width last: centering sets `display: block`, which would otherwise
      // stretch the box to the full column instead of hugging the image.
      style={inGallery ? { width: "100%" } : { ...(align ? ALIGN_STYLE[align] : {}), width: imageBoxWidth(mode, width, edited) }}
      className={cn(
        "group relative inline-block max-w-full",
        selected && "outline outline-2 outline-primary/60 rounded-sm",
      )}
      // A resize handle or an alignBar control (both buttons) already has its
      // own click behaviour; don't also pop the lightbox open under it.
      onDoubleClick={(e) => {
        if (!canZoom(mode)) return;
        if ((e.target as HTMLElement).closest("button")) return;
        // React bubbles events out of the dialogs' portals too
        if (!e.currentTarget.contains(e.target as Node)) return;
        openLightbox();
      }}
      // On a phone the first tap selects (for resize, align and Edit); a tap on the selected image opens the viewer, like iOS Notes (#829).
      // On touchend, not click: iOS Safari fires no click for a tap on a selected image in the editor.
      onTouchStart={(e) => {
        const t = e.touches[0];
        tapOnSelected.current = selected && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = tapOnSelected.current;
        tapOnSelected.current = null;
        const t = e.changedTouches[0];
        if (!start || !canZoom(mode) || Math.hypot(t.clientX - start.x, t.clientY - start.y) > 10) return;
        if ((e.target as HTMLElement).closest("button")) return;
        if (!e.currentTarget.contains(e.target as Node)) return;
        // No click after it, so it cannot land on the viewer that opens under the finger
        e.preventDefault();
        openLightbox();
      }}
    >
      {/* The handles sit on the image's corners, not below the caption */}
      <div className="relative">
        {children}
        {editable && !inGallery && CORNERS.map(corner)}
      </div>
      {caption && (
        // w-0 min-w-full: wraps to the image's width instead of widening the box
        <span
          contentEditable={false}
          data-testid="image-caption"
          aria-hidden="true"
          className="mt-1.5 block w-0 min-w-full text-center text-sm text-muted-foreground"
        >
          {caption}
        </span>
      )}
      {/* w-0 min-w-full: the bar may be wider than a small image without widening the box */}
      {editable && (
        <div className="pointer-coarse:flex pointer-coarse:w-0 pointer-coarse:min-w-full pointer-coarse:justify-center">{alignBar}</div>
      )}
      <ActionSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        title="Image actions"
        items={moreItems}
        // The sheet took focus and the selection from the editor: select the image again, so its bar stays.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          const pos = getPos();
          if (pos !== undefined) editor.chain().focus().setNodeSelection(pos).run();
          afterMoreClose.current?.();
          afterMoreClose.current = null;
        }}
      />
      <ImageLightbox open={lightboxOpen} onOpenChange={setLightboxOpen} src={src} alt={alt} edits={edits} gallery={lightboxGallery} />
      {canZoom(mode) && (
        <ImageEditDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          edits={edits}
          onApply={applyEdits}
          image={renderImage(fillClass, true)}
        />
      )}
    </div>
  );

  const shown = size && editedSize(size, edits);
  return (
    <NodeViewWrapper
      className="image-node"
      data-drag-handle
      {...Object.fromEntries(editDataAttrs(edits))}
      // A row gallery shares a height by each item's aspect ratio: known now, not once it loads (#1387)
      style={inGallery && shown ? ({ "--ar": String(shown.width / shown.height) } as CSSProperties) : undefined}
    >
      {resizable(
        edited ? (
          // Keyed by src: a replaced image is measured afresh
          <EditedImage key={src} edits={edits} natural={size}>
            {renderImage(fillClass, true)}
          </EditedImage>
        ) : (
          renderImage(imgClass, false)
        ),
      )}
    </NodeViewWrapper>
  );
}
