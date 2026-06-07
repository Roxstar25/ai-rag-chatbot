import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractPages, MAX_FILE_BYTES, SUPPORTED_TYPES } from "@/lib/extract";
import { chunkPages } from "@/lib/chunker";
import { embedTexts } from "@/lib/embeddings";
import { upsertChunks, deleteDocumentVectors } from "@/lib/pinecone";

// pdf-parse / mammoth need the Node.js runtime (not edge).
export const runtime = "nodejs";
export const maxDuration = 60;

type SupportedType = (typeof SUPPORTED_TYPES)[number];

function isSupported(type: string): type is SupportedType {
  return (SUPPORTED_TYPES as readonly string[]).includes(type);
}

export async function POST(request: NextRequest) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // --- Parse + validate the uploaded file ---
  let file: File | null = null;
  try {
    const form = await request.formData();
    const value = form.get("file");
    if (value instanceof File) file = value;
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart form data" },
      { status: 400 }
    );
  }

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (!isSupported(file.type)) {
    return NextResponse.json(
      { error: "Only PDF and DOCX files are supported" },
      { status: 415 }
    );
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 15 MB limit" },
      { status: 413 }
    );
  }

  // --- Create the document row up front so the UI can show progress ---
  const { data: doc, error: insertError } = await supabase
    .from("documents")
    .insert({
      user_id: user.id,
      file_name: file.name,
      file_type: file.type,
      file_size: file.size,
      status: "processing",
      chunk_count: 0,
    })
    .select()
    .single();

  if (insertError || !doc) {
    return NextResponse.json(
      { error: "Could not create document record" },
      { status: 500 }
    );
  }

  const documentId: string = doc.id;

  try {
    const buffer = Buffer.from(await file.arrayBuffer());

    const pages = await extractPages(buffer, file.type);
    if (pages.length === 0) {
      throw new Error("No extractable text found in this document");
    }

    const chunks = chunkPages(pages, documentId);
    if (chunks.length === 0) {
      throw new Error("Document produced no chunks");
    }

    const embeddings = await embedTexts(chunks.map((c) => c.text));
    await upsertChunks(user.id, documentId, file.name, chunks, embeddings);

    const { error: updateError } = await supabase
      .from("documents")
      .update({ status: "ready", chunk_count: chunks.length })
      .eq("id", documentId)
      .eq("user_id", user.id);

    if (updateError) throw updateError;

    return NextResponse.json({
      id: documentId,
      fileName: file.name,
      chunkCount: chunks.length,
      pageCount: pages.length,
      status: "ready",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process document";

    // Best-effort cleanup so a failed upload leaves no partial state.
    await deleteDocumentVectors(user.id, documentId).catch(() => undefined);
    await supabase
      .from("documents")
      .update({ status: "error", error_message: message })
      .eq("id", documentId)
      .eq("user_id", user.id);

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
