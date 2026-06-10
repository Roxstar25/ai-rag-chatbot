# AI RAG Chatbot

Chat with your PDF and DOCX documents. Upload a file, it gets chunked and
embedded into Pinecone, and Claude answers your questions with streaming
responses and source citations (document + page).

## Stack

- **Next.js 14** (App Router) + **TypeScript**
- **Tailwind CSS** + **shadcn/ui**
- **Vercel AI SDK** (`streamText`, `useChat`, `embed`/`embedMany`)
- **Claude `claude-sonnet-4-20250514`** for generation
- **OpenAI `text-embedding-3-small`** for embeddings (Claude has no embeddings API)
- **Pinecone** for vector storage (per-user namespaces)
- **Supabase** for auth (email + Google OAuth) and document metadata

## How it works

```
Upload (PDF/DOCX)
  → extract text per page (pdf-parse / mammoth)
  → chunk at 512 tokens / 50 token overlap (js-tiktoken, page-aware)
  → embed (OpenAI text-embedding-3-small, 1536 dims)
  → upsert to Pinecone (namespace = userId, metadata = file/page/text)

Chat
  → embed the question
  → query Pinecone top-k (optionally scoped to selected documents)
  → build context + stream Claude's answer
  → citations stream as a message annotation → SourceCard list
```

## Project structure

```
app/
  api/upload/route.ts        # ingestion + embedding
  api/chat/route.ts          # RAG retrieval + Claude streaming
  api/documents/route.ts     # list documents
  api/documents/[id]/route.ts# delete document (+ Pinecone vectors)
  auth/callback/route.ts     # OAuth / email confirmation callback
  login/page.tsx             # email + Google auth
  chat/page.tsx              # main app (server) → ChatWorkspace
components/
  ChatWindow.tsx, FileUploader.tsx, SourceCard.tsx
  DocumentList.tsx, ChatWorkspace.tsx
  ui/                        # shadcn primitives
lib/
  pinecone.ts, embeddings.ts, chunker.ts
  extract.ts, types.ts, utils.ts
  supabase/{client,server,middleware}.ts
middleware.ts                # session refresh + route gating
supabase/schema.sql          # documents table + RLS
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in:

| Variable | Where to get it |
| --- | --- |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `OPENAI_API_KEY` | platform.openai.com (embeddings only) |
| `PINECONE_API_KEY` | app.pinecone.io |
| `PINECONE_INDEX` | name of your index (see below) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase project settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase project settings → API |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` in dev |

### 3. Pinecone index

Create a **serverless** index with:

- **Dimensions:** `1536` (matches `text-embedding-3-small`)
- **Metric:** `cosine`

### 4. Supabase

1. Run `supabase/schema.sql` in the Supabase SQL editor (creates the
   `documents` table with row-level security).
2. **Auth → Providers → Google:** enable it and add your Google OAuth client
   ID/secret.
3. **Auth → URL Configuration:** add `http://localhost:3000/auth/callback`
   (and your production URL) to the redirect allow-list.

### 5. Run

```bash
npm run dev
```

Open http://localhost:8082/chat

## Deploy (Vercel)

1. Push to a Git repo and import it into Vercel.
2. Add every variable from `.env.example` to the Vercel project.
3. Set `NEXT_PUBLIC_SITE_URL` to your production URL and add
   `https://<your-domain>/auth/callback` to Supabase's redirect allow-list.
4. Deploy.

## Notes & limits

- Max upload size is 15 MB; route `maxDuration` is 60s. Very large documents
  may need background processing (e.g. a queue) for production scale.
- Embeddings use OpenAI because Anthropic has no embeddings endpoint. To stay
  fully on Anthropic's recommended stack, swap `lib/embeddings.ts` for Voyage
  AI and update the Pinecone index dimension accordingly.
```
