-- =============================================================================
-- Migration 002  ·  Encrypted Tenant Credentials Table
-- Run AFTER migration 001 (supabase_schema.sql).
-- =============================================================================

-- Remove the plaintext credential columns that were on the datasets table.
-- Credentials now live exclusively in tenant_credentials (encrypted).
ALTER TABLE public.datasets
    DROP COLUMN IF EXISTS tenant_db_name,
    DROP COLUMN IF EXISTS tenant_username,
    DROP COLUMN IF EXISTS tenant_password,
    DROP COLUMN IF EXISTS tenant_dsn;

-- ---------------------------------------------------------------------------
-- tenant_credentials
--   Stores AES-256 (Fernet) encrypted connection details per dataset.
--   The ciphertext blob is produced by the application layer using a key
--   stored in the ENCRYPTION_KEY environment variable — never in the DB.
--
--   Schema of the plaintext JSON before encryption:
--   {
--     "engine":   "postgres" | "mongo" | "duckdb",
--     "host":     "...",          -- "" for DuckDB (local file)
--     "port":     5432,           -- 0 for DuckDB / Mongo SRV
--     "db_name":  "...",
--     "username": "...",          -- "" for DuckDB (no auth)
--     "password": "...",          -- "" for DuckDB
--     "dsn":      "postgresql://..." | "mongodb+srv://..." | "/path/to/file.duckdb"
--   }
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_credentials (
    dataset_id      UUID PRIMARY KEY
                        REFERENCES public.datasets (dataset_id) ON DELETE CASCADE,
    -- Fernet token (base64url, URL-safe) produced by application-layer encryption.
    -- Never queried client-side — only readable via the service-role key.
    ciphertext      TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_tenant_credentials_updated_at ON public.tenant_credentials;
CREATE TRIGGER trg_tenant_credentials_updated_at
    BEFORE UPDATE ON public.tenant_credentials
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- RLS: never expose via anon/user JWT — only the service-role key may read this.
ALTER TABLE public.tenant_credentials ENABLE ROW LEVEL SECURITY;

-- No policy for 'authenticated' role means authenticated users CANNOT read
-- this table at all, even via the client SDK.  Only the service-role key
-- (used exclusively by the backend) bypasses RLS.
-- (Intentionally no CREATE POLICY here for authenticated role.)
