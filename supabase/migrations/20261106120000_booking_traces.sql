-- Telemetry and intake traces for /book, /book/confirmed (post-booking redirect from Cal.com / Calendly),
-- and /api/book/webhook. Only the server's secret key reads or writes this table.

create table public.booking_traces (
  id uuid primary key default gen_random_uuid(),
  session_id text,
  fingerprint text,
  stage text not null check (stage in ('view', 'intake', 'confirmed', 'confirmed_extra', 'webhook')),
  provider text,
  booking_uid text,
  name text,
  email text,
  company text,
  role text,
  linkedin text,
  phone text,
  topic text,
  notes text,
  honeypot text,
  ip text,
  country text,
  region text,
  city text,
  latitude text,
  longitude text,
  ip_timezone text,
  asn text,
  user_agent text,
  referrer text,
  browser_timezone text,
  languages text[] not null default '{}',
  platform text,
  gpu text,
  screen text,
  cores integer,
  memory numeric,
  webdriver boolean,
  duration_ms integer,
  keystrokes integer,
  pastes integer,
  pointer_moves integer,
  flags text[] not null default '{}',
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index booking_traces_created_at_idx on public.booking_traces (created_at desc);
create index booking_traces_fingerprint_idx on public.booking_traces (fingerprint);
create index booking_traces_ip_idx on public.booking_traces (ip);
create index booking_traces_email_idx on public.booking_traces (email);

alter table public.booking_traces enable row level security;
revoke all on public.booking_traces from anon, authenticated;
