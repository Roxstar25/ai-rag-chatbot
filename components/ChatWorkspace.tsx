"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, MessageSquare, X } from "lucide-react";
import type { UserDocument } from "@/lib/types";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FileUploader } from "@/components/FileUploader";
import { DocumentList } from "@/components/DocumentList";
import { ChatWindow } from "@/components/ChatWindow";

interface ChatWorkspaceProps {
  userEmail: string;
}

export function ChatWorkspace({ userEmail }: ChatWorkspaceProps) {
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();

  const [documents, setDocuments] = useState<UserDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      const res = await fetch("/api/documents");
      if (!res.ok) return;
      const data = (await res.json()) as { documents: UserDocument[] };
      setDocuments(data.documents);
    } catch {
      // Silent: polling will retry. A hard failure surfaces elsewhere.
    }
  }, []);

  // Initial load.
  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  // Poll while any document is still processing.
  useEffect(() => {
    const processing = documents.some((d) => d.status === "processing");
    if (processing && !pollRef.current) {
      pollRef.current = setInterval(() => void fetchDocuments(), 2500);
    } else if (!processing && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [documents, fetchDocuments]);

  // Drop deleted documents from the selection.
  useEffect(() => {
    setSelectedIds((ids) =>
      ids.filter((id) => documents.some((d) => d.id === id))
    );
  }, [documents]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    toast({ title: "Signed out" });
    router.push("/login");
    router.refresh();
  }

  const readyDocs = documents.filter((d) => d.status === "ready");
  const hasDocuments = readyDocs.length > 0;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r bg-background transition-transform md:static md:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between border-b p-4">
          <div className="flex items-center gap-2 font-semibold">
            <MessageSquare className="h-5 w-5" />
            RAG Chatbot
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 p-4">
          <FileUploader onUploaded={fetchDocuments} />
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4">
          <p className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Documents
            {selectedIds.length > 0 && (
              <span className="ml-1 normal-case text-primary">
                ({selectedIds.length} selected)
              </span>
            )}
          </p>
          <DocumentList
            documents={documents}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onDeleted={fetchDocuments}
          />
        </div>

        <div className="border-t p-4">
          <div className="mb-2 truncate text-xs text-muted-foreground">
            {userEmail}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={signOut}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Backdrop for mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b p-3 md:hidden">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <span className="font-semibold">RAG Chatbot</span>
        </header>

        <main className="min-h-0 flex-1">
          <ChatWindow selectedIds={selectedIds} hasDocuments={hasDocuments} />
        </main>
      </div>
    </div>
  );
}
