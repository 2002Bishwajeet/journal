import { useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useQuickCaptureShortcut } from "@/hooks/useQuickCaptureShortcut";
import { useVoiceAvailable } from "@/hooks/useVoiceEntry";
import { nativePlatform } from "@/lib/native";
import {
  DEFAULT_CAPTURE_SHORTCUT,
  acceleratorFromEvent,
  displayShortcut,
} from "@/lib/quickCapture";
import { SectionHeader } from "./SectionHeader";

/** A titled hotkey: a button that records the next key combination, and one that resets or clears it. */
function ShortcutSection({
  title,
  subtitle,
  error,
  value,
  resetLabel,
  onReset,
  onPick,
}: {
  title: string;
  subtitle: string;
  /** Why the shortcut isn't registered, if it isn't. */
  error: string | null;
  /** The accelerator now, or null while none is set. */
  value: string | null;
  resetLabel: string;
  /** Null hides the reset button. */
  onReset: (() => void) | null;
  onPick: (accelerator: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const mac = nativePlatform() === "macos";

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return;
    e.preventDefault();
    if (e.key === "Escape") {
      setRecording(false);
      return;
    }
    const accelerator = acceleratorFromEvent(e.nativeEvent, mac);
    if (!accelerator) return;
    setRecording(false);
    onPick(accelerator);
  };

  return (
    <div className="space-y-4">
      <SectionHeader subtitle={subtitle}>{title}</SectionHeader>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="h-11 min-w-48 md:h-9"
          onClick={() => setRecording(true)}
          onKeyDown={onKeyDown}
          onBlur={() => setRecording(false)}
        >
          {recording
            ? "Press the new shortcut"
            : value
              ? displayShortcut(value, mac)
              : "Not set"}
        </Button>
        {onReset && (
          <Button variant="outline" className="h-11 md:h-9" onClick={onReset}>
            {resetLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Desktop app: the global hotkeys that open the quick-capture window (#1014) and a voice note (#1258). */
export function QuickCaptureShortcutRow() {
  const { state, pickable, setShortcut, setVoiceShortcut } =
    useQuickCaptureShortcut();
  const voiceAvailable = useVoiceAvailable();
  if (!state || !pickable) return null;

  const report = (err: unknown) => {
    console.error("[QuickCaptureShortcutRow]", err);
    toast.error(typeof err === "string" ? err : "Couldn't use that shortcut");
  };
  const apply = (accelerator: string) => void setShortcut(accelerator).catch(report);
  const applyVoice = (accelerator: string | null) => void setVoiceShortcut(accelerator).catch(report);

  return (
    <div className="space-y-8">
      <ShortcutSection
        title="Quick capture"
        subtitle="Press it anywhere, even when Journal is hidden, to jot a note down. The first line is the title."
        error={state.error}
        value={state.shortcut}
        resetLabel="Reset"
        onReset={state.shortcut === DEFAULT_CAPTURE_SHORTCUT ? null : () => apply(DEFAULT_CAPTURE_SHORTCUT)}
        onPick={apply}
      />
      {voiceAvailable && (
        <ShortcutSection
          title="Voice note"
          subtitle="Press it anywhere, even when Journal is hidden, to start a voice note. Not set until you pick one."
          error={state.voiceError}
          value={state.voiceShortcut}
          resetLabel="Clear"
          onReset={state.voiceShortcut ? () => applyVoice(null) : null}
          onPick={applyVoice}
        />
      )}
    </div>
  );
}
