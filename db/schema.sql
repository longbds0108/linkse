CREATE TABLE IF NOT EXISTS app_users (
  google_sub TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  google_avatar_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  sid TEXT PRIMARY KEY,
  sess JSONB NOT NULL,
  expire TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_sessions_expire_idx ON auth_sessions (expire);

CREATE TABLE IF NOT EXISTS account_roles (
  google_sub TEXT PRIMARY KEY REFERENCES app_users(google_sub) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('creator', 'brand')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creator_profiles (
  google_sub TEXT PRIMARY KEY REFERENCES app_users(google_sub) ON DELETE CASCADE,
  handle TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  country CHAR(2) NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  avatar_blob_path TEXT,
  avatar_data_url TEXT,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  kyc_status TEXT NOT NULL DEFAULT 'not_started',
  terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creator_reference_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT NOT NULL REFERENCES creator_profiles(google_sub) ON DELETE CASCADE,
  blob_path TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brand_profiles (
  google_sub TEXT PRIMARY KEY REFERENCES app_users(google_sub) ON DELETE CASCADE,
  name TEXT NOT NULL,
  industry TEXT NOT NULL,
  website TEXT NOT NULL DEFAULT '',
  circle_wallet_id TEXT,
  circle_wallet_address TEXT,
  circle_blockchain TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brand_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_google_sub TEXT NOT NULL REFERENCES brand_profiles(google_sub) ON DELETE CASCADE,
  name TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  spending_limit NUMERIC(20, 6) NOT NULL CHECK (spending_limit >= 0),
  used_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (used_amount >= 0),
  reserved_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (reserved_amount >= 0),
  categories TEXT[] NOT NULL DEFAULT '{}',
  channels TEXT[] NOT NULL DEFAULT '{}',
  api_key_hash TEXT NOT NULL,
  api_key_tail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE brand_agents ADD COLUMN IF NOT EXISTS reserved_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (reserved_amount >= 0);
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS avatar_data_url TEXT;
CREATE INDEX IF NOT EXISTS brand_agents_owner_idx ON brand_agents (brand_google_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS transaction_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_google_sub TEXT NOT NULL REFERENCES brand_profiles(google_sub) ON DELETE CASCADE,
  agent_id UUID REFERENCES brand_agents(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  purpose TEXT NOT NULL,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  token_symbol TEXT NOT NULL DEFAULT 'USDC',
  blockchain TEXT NOT NULL DEFAULT 'ARC-TESTNET',
  destination_address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'authorizing', 'submitted', 'complete', 'failed', 'rejected')),
  circle_challenge_id TEXT,
  circle_transaction_id TEXT,
  transaction_hash TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS transaction_proposals_owner_idx ON transaction_proposals (brand_google_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  google_sub TEXT REFERENCES app_users(google_sub) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
