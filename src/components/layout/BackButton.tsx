import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The phone's Back (#1702): the same arrow and size on every screen, labelled with the screen it
 * goes to. `className` takes up the header's own padding: the button starts 4 px from the edge.
 */
export function BackButton({ label, onClick, className }: { label: string; onClick?: () => void; className: string }) {
  return (
    <Button
      variant="ghost"
      aria-label={`Back to ${label}`}
      className={cn("h-11 min-w-11 gap-0 pl-1 pr-2 text-base", className)}
      onClick={onClick}
    >
      <ChevronLeft className="size-6" aria-hidden />
      <span className="max-w-28 truncate">{label}</span>
    </Button>
  );
}
