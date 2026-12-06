-- The platform's tables. Better Auth's tables (user, session, account,
-- verification, rateLimit) are created by its own migration first, in
-- scripts/migrate.mjs. Every statement can run again safely.

-- One Openbuy account per user: the API key its stores use, the guardrails
-- they download and the settings from the dashboard.
create table if not exists openbuy_account (
  id text primary key,
  user_id text not null unique references "user" (id) on delete cascade,
  -- SHA-256 of the API key. The key itself is shown once, when it is created.
  api_key_hash text unique,
  -- The key's last 4 characters, so the dashboard can say which key is active.
  api_key_hint text,
  store_name text,
  city text,
  review_mode text not null default 'off',
  review_policy text,
  -- As `policyToInput` returns it. Empty: the SDK's defaults.
  policy jsonb not null default '{}',
  policy_read_at timestamptz,
  event_at timestamptz,
  created_at timestamptz not null default now()
);

-- Decisions and approvals the stores' SDK reported, as sent.
create table if not exists openbuy_event (
  id bigserial primary key,
  account_id text not null references openbuy_account (id) on delete cascade,
  type text not null,
  attempt_id text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists openbuy_event_latest on openbuy_event (account_id, id desc);
create index if not exists openbuy_event_attempt on openbuy_event (account_id, attempt_id);
