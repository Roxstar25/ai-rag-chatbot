import { Pinecone } from "@pinecone-database/pinecone";
import { EMBEDDING_DIMENSIONS } from "@/lib/embeddings";
import type {
  DocumentChunk,
  RetrievedChunk,
  VectorMetadata,
} from "@/lib/types";

let client: Pinecone | null = null;

function getClient(): Pinecone {
  if (!client) {
    const apiKey = process.env.PINECONE_API_KEY;
    if (!apiKey) {
      throw new Error("PINECONE_API_KEY is not set");
    }
    client = new Pinecone({ apiKey });
  }
  return client;
}

function getIndexName(): string {
  const name = process.env.PINECONE_INDEX;
  if (!name) {
    throw new Error("PINECONE_INDEX is not set");
  }
  return name;
}

/** Index handle. Vectors are isolated per user via namespaces. */
function getIndex() {
  return getClient().index<VectorMetadata>(getIndexName());
}

/**
 * Upsert chunk vectors for a user's document.
 * Pinecone caps batch sizes, so we upsert in batches of 100.
 */
export async function upsertChunks(
  userId: string,
  documentId: string,
  fileName: string,
  chunks: DocumentChunk[],
  embeddings: number[][]
): Promise<void> {
  if (chunks.length !== embeddings.length) {
    throw new Error("Chunk/embedding count mismatch");
  }

  const ns = getIndex().namespace(userId);
  const records = chunks.map((chunk, i) => ({
    id: chunk.id,
    values: embeddings[i],
    metadata: {
      userId,
      documentId,
      fileName,
      page: chunk.page,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
    } satisfies VectorMetadata,
  }));

  const BATCH = 100;
  for (let i = 0; i < records.length; i += BATCH) {
    await ns.upsert(records.slice(i, i + BATCH));
  }
}

/**
 * Query the top-k most relevant chunks for a user.
 * Optionally restrict to a subset of documents.
 */
export async function queryChunks(
  userId: string,
  queryEmbedding: number[],
  topK = 5,
  documentIds?: string[]
): Promise<RetrievedChunk[]> {
  const ns = getIndex().namespace(userId);

  const filter =
    documentIds && documentIds.length > 0
      ? { documentId: { $in: documentIds } }
      : undefined;

  const result = await ns.query({
    vector: queryEmbedding,
    topK,
    includeMetadata: true,
    filter,
  });

  return (result.matches ?? [])
    .filter((m) => m.metadata)
    .map((m) => {
      const meta = m.metadata as VectorMetadata;
      return {
        text: meta.text,
        score: m.score ?? 0,
        documentId: meta.documentId,
        fileName: meta.fileName,
        page: meta.page,
        chunkIndex: meta.chunkIndex,
      } satisfies RetrievedChunk;
    });
}

/** Delete every vector belonging to a document for a user. */
export async function deleteDocumentVectors(
  userId: string,
  documentId: string
): Promise<void> {
  const ns = getIndex().namespace(userId);
  await ns.deleteMany({ documentId: { $eq: documentId } });
}

export { EMBEDDING_DIMENSIONS };
