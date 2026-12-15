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
;

-- ---------------------------------------------------------------------------
-- Real marketplace data (licenses, ads, files, payouts, escrow, notifications)
-- ---------------------------------------------------------------------------
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS notify_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS circle_wallet_id TEXT;
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS circle_wallet_address TEXT;
ALTER TABLE creator_reference_photos ADD COLUMN IF NOT EXISTS sha256 TEXT;
ALTER TABLE creator_reference_photos ADD COLUMN IF NOT EXISTS data BYTEA;

CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY,
  creator_sub TEXT NOT NULL REFERENCES creator_profiles(google_sub) ON DELETE CASCADE,
  brand_sub TEXT NOT NULL REFERENCES brand_profiles(google_sub) ON DELETE CASCADE,
  agent_id UUID REFERENCES brand_agents(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  purpose TEXT NOT NULL,
  category TEXT NOT NULL,
  channels TEXT[] NOT NULL,
  renders INTEGER NOT NULL CHECK (renders > 0),
  used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
  price NUMERIC(20, 6) NOT NULL CHECK (price > 0),
  days INTEGER NOT NULL CHECK (days > 0),
  terms_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected', 'revoked', 'expired')),
  reason TEXT,
  chain_state TEXT NOT NULL DEFAULT 'none' CHECK (chain_state IN ('none', 'locking', 'locked', 'closing', 'closed', 'error')),
  chain_error TEXT,
  lock_tx TEXT,
  close_tx TEXT,
  refunded NUMERIC(20, 6) NOT NULL DEFAULT 0,
  proposed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS licenses_creator_idx ON licenses (creator_sub, proposed_at DESC);
CREATE INDEX IF NOT EXISTS licenses_brand_idx ON licenses (brand_sub, proposed_at DESC);

CREATE TABLE IF NOT EXISTS ads (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES brand_agents(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  caption TEXT NOT NULL,
  script TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT '4:5',
  file_hash TEXT NOT NULL UNIQUE,
  file_mime TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rendering', 'done', 'rejected', 'cancelled')),
  reason TEXT,
  chain_error TEXT,
  settle_tx TEXT,
  gross NUMERIC(20, 6),
  fee NUMERIC(20, 6),
  net NUMERIC(20, 6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  settled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ads_license_idx ON ads (license_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ad_files (
  ad_id TEXT PRIMARY KEY REFERENCES ads(id) ON DELETE CASCADE,
  data BYTEA NOT NULL
);

CREATE TABLE IF NOT EXISTS creator_withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_sub TEXT NOT NULL REFERENCES creator_profiles(google_sub) ON DELETE CASCADE,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  destination TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'complete', 'failed')),
  circle_challenge_id TEXT UNIQUE,
  tx_hash TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS creator_withdrawals_owner_idx ON creator_withdrawals (creator_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS escrow_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_sub TEXT NOT NULL REFERENCES brand_profiles(google_sub) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('deposit', 'withdraw')),
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  tx_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS escrow_transactions_owner_idx ON escrow_transactions (brand_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  google_sub TEXT NOT NULL REFERENCES app_users(google_sub) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('creator', 'brand')),
  template TEXT NOT NULL,
  vars JSONB NOT NULL DEFAULT '{}'::jsonb,
  href TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notifications_owner_idx ON notifications (google_sub, created_at DESC);

CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  reporter_kind TEXT NOT NULL DEFAULT 'viewer',
  description TEXT NOT NULL DEFAULT '',
  file_hash TEXT NOT NULL DEFAULT '',
  reporter_sub TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS abuse_reports_hash_idx ON abuse_reports (file_hash);

-- Xác minh danh tính creator qua Didit: chỉ lưu trạng thái, không lưu giấy tờ.
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS kyc_ref TEXT;
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS kyc_session_id TEXT;
ALTER TABLE creator_profiles ADD COLUMN IF NOT EXISTS kyc_checked_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS creator_profiles_kyc_session_idx ON creator_profiles (kyc_session_id);
