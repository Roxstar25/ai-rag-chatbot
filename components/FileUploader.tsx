"use client";

import { useCallback, useRef, useState } from "react";
import { Loader2, UploadCloud } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn, formatBytes } from "@/lib/utils";

const ACCEPTED =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_BYTES = 15 * 1024 * 1024;

interface FileUploaderProps {
  /** Called after a file has been successfully ingested. */
  onUploaded: () => void;
}

interface UploadResponse {
  id: string;
  fileName: string;
  chunkCount: number;
  pageCount: number;
  error?: string;
}

export function FileUploader({ onUploaded }: FileUploaderProps) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(
    async (file: File) => {
      if (file.size > MAX_BYTES) {
        toast({
          variant: "destructive",
          title: "File too large",
          description: `${file.name} is ${formatBytes(
            file.size
          )}. The limit is 15 MB.`,
        });
        return;
      }

      setUploading(true);
      try {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as UploadResponse;

        if (!res.ok) {
          throw new Error(data.error ?? "Upload failed");
        }

        toast({
          title: "Document ready",
          description: `${data.fileName} · ${data.chunkCount} chunks across ${data.pageCount} page(s).`,
        });
        onUploaded();
      } catch (err) {
        toast({
          variant: "destructive",
          title: "Upload failed",
          description:
            err instanceof Error ? err.message : "Something went wrong.",
        });
      } finally {
        setUploading(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [onUploaded, toast]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void upload(file);
    },
    [upload]
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => !uploading && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !uploading) {
          inputRef.current?.click();
        }
      }}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors",
        dragging
          ? "border-primary bg-primary/5"
          : "border-muted-foreground/25 hover:border-primary/50",
        uploading && "pointer-events-none opacity-70"
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      {uploading ? (
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      ) : (
        <UploadCloud className="h-6 w-6 text-muted-foreground" />
      )}
      <div className="text-sm">
        <span className="font-medium text-foreground">
          {uploading ? "Processing…" : "Upload a document"}
        </span>
        <p className="text-xs text-muted-foreground">
          PDF or DOCX, up to 15 MB
        </p>
      </div>
    </div>
  );
}
