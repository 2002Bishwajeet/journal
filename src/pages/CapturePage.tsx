import { Mic } from "lucide-react";
import { useQuickCapture } from "@/hooks/useQuickCapture";
import { useVoiceAvailable } from "@/hooks/useVoiceEntry";
import { nativePlatform } from "@/lib/native";

/** The desktop app's quick-capture window (#1014). Also works in a browser tab. */
export default function CapturePage() {
  const { text, setText, saving, canEdit, input, onKeyDown, openVoice } = useQuickCapture();
  const voiceAvailable = useVoiceAvailable();
  const saveKey = nativePlatform() === "macos" ? "Cmd" : "Ctrl";

  return (
    <div className="relative h-dvh bg-background p-3">
      <textarea
        ref={input}
        autoFocus
        aria-label="Quick note"
        value={text}
        disabled={saving}
        // Read-only (#1176): the field says why, and Esc still hides the window.
        readOnly={!canEdit}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={
          canEdit
            ? `Jot something down. The first line is the title. ${saveKey}+Enter saves, Esc hides.`
            : "Your notes are read-only on this device. Esc hides."
        }
        className="h-full w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-muted-foreground"
      />
      {voiceAvailable && (
        <button
          type="button"
          aria-label="Voice note"
          onClick={openVoice}
          className="absolute right-3 bottom-3 flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Mic className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
