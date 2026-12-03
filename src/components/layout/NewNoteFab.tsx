import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Mic, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { haptic } from "@/lib/haptics";

const LONG_PRESS_MS = 450;
const MENU_ITEM = "flex h-11 w-full items-center gap-3 rounded-sm px-3 text-left text-base active:bg-accent";

/**
 * Phone only (#878): a round New note button at the bottom right. While it is on
 * screen, html[data-fab] sets --fab-clearance so lists and toasts keep clear of it.
 * With `onVoice` (#1258) a long press opens a small menu: New note / Voice note.
 */
export function NewNoteFab({ onClick, onVoice }: { onClick: () => void; onVoice?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const longPressed = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.fab = "";
    return () => {
      delete document.documentElement.dataset.fab;
    };
  }, []);

  const startPress = () => {
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      haptic("medium");
      setMenuOpen(true);
    }, LONG_PRESS_MS);
  };
  const endPress = () => clearTimeout(pressTimer.current);

  const tap = (e: MouseEvent) => {
    // The popover trigger would toggle the menu on a click; only a long press opens it.
    e.preventDefault();
    // The release that ends a long press is not a tap; the menu stays up.
    if (!longPressed.current) onClick();
  };

  const button = (
    <button
      type="button"
      aria-label="New note"
      onClick={tap}
      onPointerDown={onVoice ? startPress : undefined}
      onPointerUp={endPress}
      onPointerLeave={endPress}
      onPointerCancel={endPress}
      onContextMenu={onVoice ? (e) => e.preventDefault() : undefined}
      className="new-note-fab fixed z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <Plus className="size-6" aria-hidden />
    </button>
  );
  if (!onVoice) return button;

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-48 p-1">
        <button
          type="button"
          className={MENU_ITEM}
          onClick={() => {
            setMenuOpen(false);
            onClick();
          }}
        >
          <Plus className="size-5" aria-hidden />
          New note
        </button>
        <button
          type="button"
          className={MENU_ITEM}
          onClick={() => {
            setMenuOpen(false);
            onVoice();
          }}
        >
          <Mic className="size-5" aria-hidden />
          Voice note
        </button>
      </PopoverContent>
    </Popover>
  );
}
