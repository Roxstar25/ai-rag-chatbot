"use client";

import { useEffect, useMemo, useRef } from "react";
import { useChat } from "@ai-sdk/react";
import type { Message } from "ai";
import { Bot, Loader2, SendHorizonal, Square, User } from "lucide-react";
import type { Source, SourcesAnnotation } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SourceList } from "@/components/SourceCard";

interface ChatWindowProps {
  /** Document ids to scope retrieval to. Empty = search all documents. */
  selectedIds: string[];
  /** Whether the user has at least one ready document. */
  hasDocuments: boolean;
}

/** Pull the sources annotation (if any) off a message. */
function extractSources(message: Message): Source[] {
  const annotations = message.annotations;
  if (!Array.isArray(annotations)) return [];
  for (const annotation of annotations) {
    if (
      annotation &&
      typeof annotation === "object" &&
      !Array.isArray(annotation) &&
      (annotation as { type?: unknown }).type === "sources"
    ) {
      return (annotation as unknown as SourcesAnnotation).sources ?? [];
    }
  }
  return [];
}

export function ChatWindow({ selectedIds, hasDocuments }: ChatWindowProps) {
  const { toast } = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);

  const {
    messages,
    input,
    handleInputChange,
    handleSubmit,
    status,
    stop,
    error,
  } = useChat({
    api: "/api/chat",
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Chat error",
        description: err.message || "Failed to get a response.",
      });
    },
  });

  const isStreaming = status === "streaming" || status === "submitted";

  // Auto-scroll to the newest content.
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const lastMessageId = useMemo(
    () => messages[messages.length - 1]?.id,
    [messages]
  );

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!input.trim() || isStreaming) return;
    // Pass selected documents per-request so retrieval can be scoped.
    handleSubmit(e, { body: { documentIds: selectedIds } });
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          {messages.length === 0 && (
            <EmptyState hasDocuments={hasDocuments} />
          )}

          {messages.map((message) => {
            const sources =
              message.role === "assistant" ? extractSources(message) : [];
            const streamingThis =
              isStreaming &&
              message.id === lastMessageId &&
              message.role === "assistant";

            return (
              <MessageBubble
                key={message.id}
                role={message.role}
                content={message.content}
                sources={sources}
                streaming={streamingThis}
              />
            );
          })}

          {status === "submitted" && (
            <MessageBubble role="assistant" content="" sources={[]} streaming />
          )}
        </div>
      </div>

      <div className="border-t bg-background/80 p-4 backdrop-blur">
        <form onSubmit={onSubmit} className="mx-auto flex max-w-2xl gap-2">
          <Input
            value={input}
            onChange={handleInputChange}
            placeholder={
              hasDocuments
                ? "Ask a question about your documents…"
                : "Upload a document first to start asking questions"
            }
            disabled={!hasDocuments}
            aria-label="Message"
          />
          {isStreaming ? (
            <Button type="button" variant="secondary" onClick={stop}>
              <Square className="h-4 w-4" />
              <span className="hidden sm:inline">Stop</span>
            </Button>
          ) : (
            <Button type="submit" disabled={!input.trim() || !hasDocuments}>
              <SendHorizonal className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          )}
        </form>
        {error && (
          <p className="mx-auto mt-2 max-w-2xl text-center text-xs text-destructive">
            Something went wrong. Please try again.
          </p>
        )}
      </div>
    </div>
  );
}

function MessageBubble({
  role,
  content,
  sources,
  streaming,
}: {
  role: Message["role"];
  content: string;
  sources: Source[];
  streaming: boolean;
}) {
  const isUser = role === "user";
  return (
    <div className={cn("flex gap-3", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-primary text-primary-foreground" : "bg-muted"
        )}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>
      <div className={cn("min-w-0 max-w-[85%]", isUser && "items-end")}>
        <div
          className={cn(
            "rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
            isUser
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-foreground"
          )}
        >
          {content ? (
            <p className="whitespace-pre-wrap break-words">
              {content}
              {streaming && (
                <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-blink bg-current align-middle" />
              )}
            </p>
          ) : (
            <span className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Thinking…
            </span>
          )}
        </div>
        {!isUser && <SourceList sources={sources} />}
      </div>
    </div>
  );
}

function EmptyState({ hasDocuments }: { hasDocuments: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <Bot className="h-6 w-6 text-muted-foreground" />
      </div>
      <div>
        <h2 className="font-semibold">Chat with your documents</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          {hasDocuments
            ? "Ask anything. Answers cite the document and page they came from."
            : "Upload a PDF or DOCX to get started. Your files stay private to your account."}
        </p>
      </div>
    </div>
  );
}
