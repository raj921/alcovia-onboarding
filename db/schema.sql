create table if not exists settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  clock_offset_ms bigint not null default 0,
  last_tick_at timestamptz
);
create table if not exists staff (
  id int generated always as identity primary key,
  name text not null,
  email text unique not null,
  phone text not null,
  role text not null check (role in ('admin', 'cro')),
  password_hash text -- null: this person receives messages but cannot log in
);
create table if not exists question_sets (version int generated always as identity primary key, data jsonb not null, created_at timestamptz not null default now());

-- A student has timestamps, never a stored stage. The stage is worked out from them (see the view below).
create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_key text not null,
  student_phone text,
  parent_name text not null,
  parent_phone text not null,
  parent_email text not null,
  source text not null check (source in ('payment', 'trial')),
  cro_id int not null references staff,
  grade text,
  login_code text unique,
  enrolled_at timestamptz not null,
  consent_at timestamptz,
  form_submitted_at timestamptz,
  first_login_at timestamptz,
  onboarded_at timestamptz,
  question_version int references question_sets,
  paused_at timestamptz,
  unique (parent_phone, name_key) -- a payment and a trial for the same child are one onboarding
);
create table if not exists events (
  id text primary key, -- a second webhook or click for the same event is rejected here
  kind text not null,
  student_id uuid references students on delete cascade,
  payload jsonb not null,
  error text,
  resolved_at timestamptz,
  received_at timestamptz not null
);
create table if not exists messages (
  id bigint generated always as identity primary key,
  key text unique not null, -- e.g. <student>:form:3:parent:phone. The database rejects a second copy.
  student_id uuid not null references students on delete cascade,
  template text not null,
  stage text, -- only send while the student is still in this stage
  log_day date, -- only send if there is no study log for this day
  round int not null default 0,
  role text not null check (role in ('parent', 'student', 'cro')),
  channels text[] not null, -- tried left to right
  channel_ix int not null default 0,
  tries int not null default 0, -- on the current channel
  manual boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'delivered', 'failed', 'unknown', 'cancelled')),
  base_at timestamptz, -- reminders: the moment the interval is counted from
  wanted_at timestamptz not null, -- before quiet hours
  due_at timestamptz not null, -- after quiet hours
  locked_until timestamptz,
  subject text,
  body text,
  sent_at timestamptz,
  delivered_at timestamptz,
  last_error text,
  resolved_at timestamptz
);
create index if not exists messages_due on messages (due_at) where status = 'pending';
create index if not exists messages_student on messages (student_id, stage);
create table if not exists attempts (
  id uuid primary key default gen_random_uuid(), -- the reference we give the provider
  message_id bigint not null references messages on delete cascade,
  channel text not null,
  address text,
  status text not null check (status in ('started', 'accepted', 'delivered', 'failed', 'unknown')),
  error text,
  at timestamptz not null
);
create index if not exists attempts_message on attempts (message_id);
create index if not exists messages_attention on messages (id) where status in ('failed', 'unknown') and resolved_at is null;
create index if not exists students_cro on students (cro_id);
create index if not exists events_student on events (student_id);
create table if not exists answers (
  student_id uuid not null references students on delete cascade,
  question_id text not null,
  value text not null,
  primary key (student_id, question_id)
);
create table if not exists study_logs (
  student_id uuid not null references students on delete cascade,
  day date not null,
  note text not null,
  primary key (student_id, day)
);
create table if not exists audit_log (id bigint generated always as identity primary key, student_id uuid references students on delete cascade, actor text not null, action text not null, detail text not null, at timestamptz not null default now());
create table if not exists rate_limits (key text not null, slot bigint not null, hits int not null, primary key (key, slot));

create or replace view student_stage with (security_invoker = true) as
select s.*,
  case when onboarded_at is not null then 'active'
       when first_login_at is not null then 'questions'
       when form_submitted_at is not null then 'install'
       else 'form' end as stage,
  coalesce(onboarded_at, first_login_at, form_submitted_at, enrolled_at) as since
from students s;

-- Supabase publishes the public schema through its own API. With row security on and no policies,
-- that API returns nothing. The app connects as the table owner, so it is not affected.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
