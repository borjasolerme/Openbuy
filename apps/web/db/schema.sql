-- The platform's tables and the app's database role. Better Auth's tables
-- (user, session, account, verification, rateLimit) are created by its own
-- migration first, in scripts/migrate.mjs. Run as the database owner. Every
-- statement can run again safely.

-- One Openbuy account per user: the API key its stores use, the guardrails
-- they download and the settings from the dashboard.
create table if not exists openbuy_account (
  id text primary key check (id ~ '^acct_[0-9a-f]{16}$'),
  user_id text not null unique references "user" (id) on delete cascade,
  -- SHA-256 of the API key. The key itself is shown once, when it is created.
  api_key_hash text unique check (api_key_hash ~ '^[0-9a-f]{64}$'),
  -- The key's last 4 characters, so the dashboard can say which key is active.
  api_key_hint text check (char_length(api_key_hint) = 4),
  store_name text check (char_length(store_name) between 1 and 60),
  city text check (char_length(city) between 1 and 60),
  review_mode text not null default 'off' check (review_mode in ('off', 'advise', 'decide')),
  review_policy text check (char_length(review_policy) between 1 and 500),
  -- As `policyToInput` returns it. Empty: the SDK's defaults.
  policy jsonb not null default '{}' check (jsonb_typeof(policy) = 'object' and octet_length(policy::text) <= 16384),
  policy_read_at timestamptz,
  event_at timestamptz,
  created_at timestamptz not null default now()
);

-- Decisions and approvals the stores' SDK reported, as sent. The latest
-- 10,000 per account are kept.
create table if not exists openbuy_event (
  id bigserial primary key,
  account_id text not null references openbuy_account (id) on delete cascade,
  type text not null check (type in ('decision', 'approval')),
  attempt_id text not null check (char_length(attempt_id) between 1 and 200),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 65536),
  created_at timestamptz not null default now()
);

create index if not exists openbuy_event_latest on openbuy_event (account_id, id desc);
create index if not exists openbuy_event_attempt on openbuy_event (account_id, attempt_id);

-- Fixed-window counters for the platform API, e.g. "events reported by
-- acct_… this minute". One row per key and limit.
create table if not exists openbuy_rate_limit (
  key text primary key check (char_length(key) <= 200),
  window_start timestamptz not null,
  count integer not null check (count >= 0)
);

-- The role the app runs as: it reads and writes rows, nothing else. It
-- cannot create, alter or drop tables, cannot bypass row-level security, and
-- its statements are cut off after 10 seconds. The owner role runs the
-- migrations. Created without a password: set one and put its connection
-- string in DATABASE_URL_APP (see the app README). Until then the app uses
-- DATABASE_URL.
do $$
begin
  if not exists (select from pg_roles where rolname = 'openbuy_app') then
    create role openbuy_app nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
end $$;

alter role openbuy_app set statement_timeout = '10s';
alter role openbuy_app set lock_timeout = '5s';
alter role openbuy_app set idle_in_transaction_session_timeout = '30s';

revoke create on schema public from public;
grant usage on schema public to openbuy_app;
grant select, insert, update, delete on all tables in schema public to openbuy_app;
grant usage, select on all sequences in schema public to openbuy_app;
-- Tables Better Auth adds in a later version get the same rights.
do $$
begin
  execute format('alter default privileges for role %I in schema public grant select, insert, update, delete on tables to openbuy_app', current_user);
  execute format('alter default privileges for role %I in schema public grant usage, select on sequences to openbuy_app', current_user);
end $$;

-- Row-level security on every table: only the app role has a policy, so any
-- other role that can log in (a future HTTP data API, a read-only analyst)
-- sees nothing until it is given one. The owner is exempt, for migrations.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select from pg_policies where schemaname = 'public' and tablename = t and policyname = 'openbuy_app_all') then
      execute format('create policy openbuy_app_all on public.%I to openbuy_app using (true) with check (true)', t);
    end if;
  end loop;
end $$;
