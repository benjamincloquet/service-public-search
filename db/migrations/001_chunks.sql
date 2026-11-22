CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunks (
    chunk_id        text PRIMARY KEY,
    doc_id          text NOT NULL,
    chunk_index     integer NOT NULL,
    chunk_xxh64     text NOT NULL,
    title           text NOT NULL,
    surtitle        text NOT NULL,
    theme           text[] NOT NULL DEFAULT '{}',
    audience        text[] NOT NULL DEFAULT '{}',
    context         text[] NOT NULL DEFAULT '{}',
    url             text NOT NULL,
    introduction    text NOT NULL,
    text            text NOT NULL,
    chunk_text      text NOT NULL,
    embedding       vector(1024) NOT NULL,
    -- vectors from different models are not comparable
    embedding_model text NOT NULL
);

CREATE INDEX chunks_doc_id_idx ON chunks (doc_id);
CREATE INDEX chunks_theme_idx ON chunks USING gin (theme);
CREATE INDEX chunks_audience_idx ON chunks USING gin (audience);
