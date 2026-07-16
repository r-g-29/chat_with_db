-- =============================================================================
-- Chat-with-DB  ·  Supabase Control-Plane Schema
-- Run this once against the main Supabase Postgres instance.
-- All tenant data lives in separate Neon / Mongo / DuckDB databases;
-- this schema only tracks metadata and orchestration state.
-- =============================================================================

-- Enable pgcrypto so we can store passwords with pgp_sym_encrypt if desired.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- datasets
--   One row per tenant dataset. status transitions:
--     processing → ready
--     processing → failed
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.datasets (
    dataset_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL,               -- FK to Supabase auth.users
    dataset_name    TEXT NOT NULL,
    db_type         TEXT NOT NULL                -- 'sql' | 'nosql' | 'csv'
                        CHECK (db_type IN ('sql', 'nosql', 'csv')),
    engine          TEXT                         -- 'postgres' | 'mongo' | 'duckdb'
                        CHECK (engine IN ('postgres', 'mongo', 'duckdb')),
    status          TEXT NOT NULL DEFAULT 'processing'
                        CHECK (status IN ('processing', 'ready', 'failed')),
    error_message   TEXT,                        -- populated on failure

    -- Scoped tenant credentials (store securely; rotate after POC phase)
    -- In production: replace these columns with a reference to a secrets manager.
    tenant_db_name  TEXT,                        -- e.g. Neon DB name / Mongo DB name
    tenant_username TEXT,                        -- scoped role / Atlas user
    tenant_password TEXT,                        -- plaintext for now; encrypt in prod
    tenant_dsn      TEXT,                        -- full connection string

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for the common query pattern: list datasets for a user
CREATE INDEX IF NOT EXISTS idx_datasets_user_id ON public.datasets (user_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_datasets_updated_at ON public.datasets;
CREATE TRIGGER trg_datasets_updated_at
    BEFORE UPDATE ON public.datasets
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- schema_metadata
--   One row per dataset. The `schema` column holds the full introspected
--   schema in the shape defined by the API contract:
--   {
--     "dataset_id": "...",
--     "engine": "postgres",
--     "tables": [ { "name": "...", "columns": [...], "foreign_keys": [...] } ]
--   }
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.schema_metadata (
    dataset_id  UUID PRIMARY KEY REFERENCES public.datasets (dataset_id) ON DELETE CASCADE,
    schema      JSONB NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_schema_metadata_updated_at ON public.schema_metadata;
CREATE TRIGGER trg_schema_metadata_updated_at
    BEFORE UPDATE ON public.schema_metadata
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Enable RLS so that the service role key bypasses it (for backend use),
-- while an anon/user JWT only sees their own rows.
-- ---------------------------------------------------------------------------
ALTER TABLE public.datasets       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schema_metadata ENABLE ROW LEVEL SECURITY;

-- Policy: authenticated users can only see their own datasets
CREATE POLICY "users_own_datasets" ON public.datasets
    FOR ALL TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY "users_own_schema_metadata" ON public.schema_metadata
    FOR ALL TO authenticated
    USING (
        dataset_id IN (
            SELECT dataset_id FROM public.datasets WHERE user_id = auth.uid()
        )
    );
