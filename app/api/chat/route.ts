import { google } from "@ai-sdk/google";
import {
  streamText,
  createDataStreamResponse,
  convertToCoreMessages,
  type JSONValue,
  type Message,
} from "ai";
import { createClient } from "@/lib/supabase/server";
import { embedQuery } from "@/lib/embeddings";
import { queryChunks } from "@/lib/pinecone";
import { truncate } from "@/lib/utils";
import type { RetrievedChunk, Source } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const CHAT_MODEL = "gemini-2.0-flash";
const TOP_K = 5;
// Drop weakly-related matches so we don't cite irrelevant pages.
const MIN_SCORE = 0.2;

interface ChatRequestBody {
  messages: Message[];
  documentIds?: string[];
}

function buildSystemPrompt(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return [
      "You are a helpful assistant that answers questions about the user's uploaded documents.",
      "No relevant context was found for this question.",
      "Tell the user you couldn't find anything relevant in their documents and ask them to rephrase or upload a related file.",
      "Do not invent an answer.",
    ].join("\n");
  }

  const context = chunks
    .map(
      (c, i) =>
        `[Source ${i + 1}] (file: "${c.fileName}", page: ${c.page})\n${c.text}`
    )
    .join("\n\n---\n\n");

  return [
    "You are a helpful assistant that answers questions strictly using the provided context from the user's documents.",
    "",
    "Rules:",
    "- Base your answer only on the context below. If the context does not contain the answer, say so plainly.",
    "- Be concise and accurate.",
    "- When you use information from a source, reference it inline like [Source 1].",
    "- Never fabricate file names, page numbers, or facts.",
    "",
    "Context:",
    context,
  ].join("\n");
}

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages, documentIds } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return new Response(JSON.stringify({ error: "No messages provided" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const query = lastUser?.content?.trim();
  if (!query) {
    return new Response(JSON.stringify({ error: "No user message" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // --- Retrieve relevant chunks for this user ---
  let retrieved: RetrievedChunk[] = [];
  try {
    const queryEmbedding = await embedQuery(query);
    const matches = await queryChunks(
      user.id,
      queryEmbedding,
      TOP_K,
      documentIds
    );
    retrieved = matches.filter((m) => m.score >= MIN_SCORE);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Retrieval failed";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const sources: Source[] = retrieved.map((c) => ({
    documentId: c.documentId,
    fileName: c.fileName,
    page: c.page,
    snippet: truncate(c.text, 220),
    score: Number(c.score.toFixed(4)),
  }));

  const systemPrompt = buildSystemPrompt(retrieved);

  // Stream the answer and attach citations as a message annotation so the
  // client can render SourceCards under the completed answer.
  return createDataStreamResponse({
    execute: (dataStream) => {
      const annotation: JSONValue = {
        type: "sources",
        sources: sources as unknown as JSONValue,
      };
      dataStream.writeMessageAnnotation(annotation);

      const result = streamText({
        model: google(CHAT_MODEL),
        system: systemPrompt,
        messages: convertToCoreMessages(messages),
        temperature: 0.2,
      });

      result.mergeIntoDataStream(dataStream);
    },
    onError: (error) =>
      error instanceof Error ? error.message : "Streaming error",
  });
}
