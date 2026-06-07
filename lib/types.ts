/**
 * Shared application types.
 */

/** A single chunk produced by the chunker before embedding. */
export interface DocumentChunk {
  /** Stable id, unique within a document. */
  id: string;
  /** Raw chunk text. */
  text: string;
  /** Approximate token count for the chunk. */
  tokenCount: number;
  /** 1-based page number the chunk originated from, when known. */
  page: number;
  /** 0-based index of the chunk within the document. */
  chunkIndex: number;
}

/** Metadata stored alongside each vector in Pinecone. */
export interface VectorMetadata {
  userId: string;
  documentId: string;
  fileName: string;
  page: number;
  chunkIndex: number;
  text: string;
  [key: string]: string | number | boolean;
}

/** A retrieved match used to build context and citations. */
export interface RetrievedChunk {
  text: string;
  score: number;
  documentId: string;
  fileName: string;
  page: number;
  chunkIndex: number;
}

/** Citation surfaced to the client UI under an answer. */
export interface Source {
  documentId: string;
  fileName: string;
  page: number;
  snippet: string;
  score: number;
}

/** A user document row stored in Supabase. */
export interface UserDocument {
  id: string;
  user_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  chunk_count: number;
  status: "processing" | "ready" | "error";
  error_message: string | null;
  created_at: string;
}

/** Message annotation payload carrying citations for a turn. */
export interface SourcesAnnotation {
  type: "sources";
  sources: Source[];
}
