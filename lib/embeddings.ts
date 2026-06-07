import { google } from "@ai-sdk/google";
import { embed, embedMany } from "ai";

/**
 * Embedding model + dimensions.
 *
 * Uses Google's `gemini-embedding-001` pinned to 768 output dimensions via the
 * Vercel AI SDK. The Pinecone index must be created with a matching dimension
 * of 768 and cosine metric.
 *
 * Requires GOOGLE_GENERATIVE_AI_API_KEY in the environment (free key from
 * https://aistudio.google.com/apikey).
 */
export const EMBEDDING_MODEL = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;

// embedMany batches internally, but very large uploads should still be chunked
// to stay within provider request limits.
const MAX_BATCH = 96;

/** Embed a single query string (used at retrieval time). */
export async function embedQuery(query: string): Promise<number[]> {
  const { embedding } = await embed({
    model: google.textEmbeddingModel(EMBEDDING_MODEL, {
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
    value: query,
  });
  return embedding;
}

/**
 * Embed many texts, batching to respect provider limits.
 * Returns embeddings in the same order as the input.
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const all: number[][] = [];
  for (let i = 0; i < texts.length; i += MAX_BATCH) {
    const batch = texts.slice(i, i + MAX_BATCH);
    const { embeddings } = await embedMany({
      model: google.textEmbeddingModel(EMBEDDING_MODEL, {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      }),
      values: batch,
    });
    all.push(...embeddings);
  }
  return all;
}
