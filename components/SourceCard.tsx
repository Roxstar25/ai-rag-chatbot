"use client";

import { FileText } from "lucide-react";
import type { Source } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SourceCardProps {
  source: Source;
  index: number;
}

/** A single citation shown under an answer. */
export function SourceCard({ source, index }: SourceCardProps) {
  return (
    <div
      className={cn(
        "flex gap-2 rounded-md border bg-muted/40 p-2 text-xs",
        "transition-colors hover:bg-muted"
      )}
    >
      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 text-[10px] font-semibold text-primary">
        {index + 1}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 font-medium text-foreground">
          <FileText className="h-3 w-3 shrink-0" />
          <span className="truncate">{source.fileName}</span>
          <span className="shrink-0 text-muted-foreground">
            · p.{source.page}
          </span>
        </div>
        <p className="mt-1 line-clamp-2 text-muted-foreground">
          {source.snippet}
        </p>
      </div>
    </div>
  );
}

/** A labelled list of sources for one answer. */
export function SourceList({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-3 space-y-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Sources
      </p>
      <div className="grid gap-1.5">
        {sources.map((source, i) => (
          <SourceCard
            key={`${source.documentId}-${source.page}-${i}`}
            source={source}
            index={i}
          />
        ))}
      </div>
    </div>
  );
}
