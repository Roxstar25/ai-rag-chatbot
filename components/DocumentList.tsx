"use client";

import { useState } from "react";
import { FileText, Loader2, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import type { UserDocument } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface DocumentListProps {
  documents: UserDocument[];
  /** Currently selected document ids used to scope retrieval. */
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onDeleted: () => void;
}

export function DocumentList({
  documents,
  selectedIds,
  onToggleSelect,
  onDeleted,
}: DocumentListProps) {
  const { toast } = useToast();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleDelete(doc: UserDocument) {
    setDeletingId(doc.id);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Delete failed");
      }
      toast({ title: "Deleted", description: `${doc.file_name} removed.` });
      onDeleted();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Delete failed",
        description:
          err instanceof Error ? err.message : "Something went wrong.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  if (documents.length === 0) {
    return (
      <p className="px-1 py-4 text-center text-xs text-muted-foreground">
        No documents yet. Upload one to start chatting.
      </p>
    );
  }

  return (
    <ul className="space-y-1">
      {documents.map((doc) => {
        const selected = selectedIds.includes(doc.id);
        const selectable = doc.status === "ready";
        return (
          <li
            key={doc.id}
            className={cn(
              "group flex items-center gap-2 rounded-md border p-2 text-sm transition-colors",
              selected ? "border-primary bg-primary/5" : "border-transparent",
              selectable && "cursor-pointer hover:bg-muted"
            )}
            onClick={() => selectable && onToggleSelect(doc.id)}
          >
            <StatusIcon status={doc.status} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{doc.file_name}</p>
              <p className="text-xs text-muted-foreground">
                {doc.status === "ready"
                  ? `${doc.chunk_count} chunks · ${formatBytes(doc.file_size)}`
                  : doc.status === "processing"
                    ? "Processing…"
                    : doc.error_message ?? "Failed"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100"
              disabled={deletingId === doc.id}
              onClick={(e) => {
                e.stopPropagation();
                void handleDelete(doc);
              }}
              aria-label={`Delete ${doc.file_name}`}
            >
              {deletingId === doc.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function StatusIcon({ status }: { status: UserDocument["status"] }) {
  if (status === "ready") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />;
  }
  if (status === "processing") {
    return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />;
  }
  if (status === "error") {
    return <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />;
  }
  return <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />;
}
