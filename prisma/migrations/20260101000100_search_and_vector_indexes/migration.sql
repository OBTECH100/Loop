-- Indexes Prisma cannot model. Full-text search for the inbox, ANN search for Ask LOOP.
CREATE INDEX "Feedback_content_fts_idx" ON "Feedback" USING GIN (to_tsvector('english', "content"));
CREATE INDEX "Embedding_vector_hnsw_idx" ON "Embedding" USING hnsw ("vector" vector_cosine_ops);
