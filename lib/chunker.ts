import { getEncoding, type Tiktoken } from "js-tiktoken";
import type { DocumentChunk } from "@/lib/types";

export const CHUNK_SIZE_TOKENS = 512;
export const CHUNK_OVERLAP_TOKENS = 50;

/** A page of extracted text. `page` is 1-based. */
export interface PageText {
  page: number;
  text: string;
}

// cl100k_base matches the tokenizer used by OpenAI embedding models, so token
// counts here line up closely with what the embedding endpoint actually sees.
let encoder: Tiktoken | null = null;
function getEncoder(): Tiktoken {
  if (!encoder) {
    encoder = getEncoding("cl100k_base");
  }
  return encoder;
}

/** Count tokens for a string using the embedding tokenizer. */
export function countTokens(text: string): number {
  return getEncoder().encode(text).length;
}

/**
 * Split a single string into overlapping token windows.
 * Each window is `size` tokens, advancing by `size - overlap` tokens.
 */
function splitTokens(text: string, size: number, overlap: number): string[] {
  const enc = getEncoder();
  const tokens = enc.encode(text);
  if (tokens.length === 0) return [];
  if (tokens.length <= size) return [text];

  const step = Math.max(1, size - overlap);
  const windows: string[] = [];
  for (let start = 0; start < tokens.length; start += step) {
    const slice = tokens.slice(start, start + size);
    windows.push(enc.decode(slice));
    if (start + size >= tokens.length) break;
  }
  return windows;
}

/** Collapse runs of whitespace so chunks stay compact and clean. */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Chunk extracted page text into 512-token windows with 50-token overlap.
 * Page boundaries are respected so every chunk maps to a real page number.
 */
export function chunkPages(
  pages: PageText[],
  documentId: string,
  size: number = CHUNK_SIZE_TOKENS,
  overlap: number = CHUNK_OVERLAP_TOKENS
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let chunkIndex = 0;

  for (const { page, text } of pages) {
    const clean = normalize(text);
    if (!clean) continue;

    for (const window of splitTokens(clean, size, overlap)) {
      const trimmed = window.trim();
      if (!trimmed) continue;
      chunks.push({
        id: `${documentId}-${chunkIndex}`,
        text: trimmed,
        tokenCount: countTokens(trimmed),
        page,
        chunkIndex,
      });
      chunkIndex += 1;
    }
  }

  return chunks;
}
