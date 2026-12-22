import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface CreateFolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
  /** Rename mode: pre-fills the name. Pass a `key` so it resets per folder. */
  initialName?: string;
  /** What rename mode names; a saved search uses the same dialog (#1646). */
  kind?: "Folder" | "Saved Search";
}

export default function CreateFolderModal({
  isOpen,
  onClose,
  onCreate,
  initialName,
  kind = "Folder",
}: CreateFolderModalProps) {
  const isRename = initialName !== undefined;
  const [name, setName] = useState(initialName ?? "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onCreate(name.trim());
      setName(initialName ?? "");
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-106.25">
        <DialogHeader>
          <DialogTitle>{isRename ? `Rename ${kind}` : "Create New Folder"}</DialogTitle>
          <DialogDescription>
            {isRename ? `Enter a new name for this ${kind.toLowerCase()}.` : "Enter a name for your new folder."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 pb-5">
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`${kind} Name`}
              aria-label={`${kind} name`}
              autoFocus
              className="col-span-3"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              {isRename ? "Rename" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
