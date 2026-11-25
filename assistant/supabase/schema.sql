-- הרץ ב-Supabase SQL Editor. משתמש יחיד: RLS פעיל בלי policies = חסום ל-anon, גישה רק דרך service role בשרת.
create extension if not exists "pgcrypto";

create table settings (
  id int primary key default 1 check (id = 1),
  evening_time text not null default '21:00',
  morning_time text not null default '07:30',
  weekly_report_dow int not null default 5,          -- 0=ראשון
  stale_quote_days int not null default 3,
  workload_rules jsonb not null default
    '{"mode":"hours","green_max":3,"yellow_max":6}'::jsonb, -- mode: hours|count
  theme text not null default 'auto'
);
insert into settings default values;

create table statuses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null,
  sort int not null default 0,
  is_terminal boolean not null default false,
  stale_alert boolean not null default false         -- לבקרה: מחכה להצעה / נשלחה הצעה
);
insert into statuses (name,color,sort,is_terminal,stale_alert) values
 ('עבודה חדשה','#1F6FFF',1,false,false),
 ('מחכה להצעה','#FF8A00',2,false,true),
 ('נשלחה הצעה','#A63CFF',3,false,true),
 ('אושר','#22E06B',4,false,false),
 ('נסגר / הושלם','#00D9C0',5,true,false),
 ('לא רלוונטי','#FF2D4B',6,true,false);

create table clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text, address text, notes text,
  created_at timestamptz not null default now()
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients(id) on delete set null,
  title text not null,
  status_id uuid references statuses(id),
  status_changed_at timestamptz not null default now(),
  highlights text,
  location text,
  created_at timestamptz not null default now()
);

create table gear_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  name text not null,
  packed boolean not null default false
);

create table job_incomes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  amount numeric(12,2) not null, note text,
  received_at date not null default current_date
);
create table job_expenses (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs(id) on delete cascade,
  amount numeric(12,2) not null,
  category text,
  note text, spent_at date not null default current_date
);
create view job_finance as
select j.id as job_id,
  coalesce((select sum(amount) from job_incomes i where i.job_id=j.id),0) as total_income,
  coalesce((select sum(amount) from job_expenses e where e.job_id=j.id),0) as total_expense,
  coalesce((select sum(amount) from job_incomes i where i.job_id=j.id),0)
  - coalesce((select sum(amount) from job_expenses e where e.job_id=j.id),0) as net_profit
from jobs j;

create table recurring_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'routine' check (kind in ('workout','routine','task')),
  days_of_week int[] not null,                       -- 0=ראשון..6=שבת
  start_time time not null, duration_min int not null default 60,
  remind_before_min int default 30,
  active boolean not null default true
);

create table events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('task','workout','routine','job','reminder')),
  title text not null, notes text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  done boolean not null default false,
  done_at timestamptz,
  overlap_ok boolean not null default false,
  job_id uuid references jobs(id) on delete cascade,
  template_id uuid references recurring_templates(id) on delete set null,
  remind_before_min int,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);
create unique index events_template_slot on events(template_id, start_at);
create index events_range on events(start_at, end_at);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text unique not null,
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);

create table secretary_messages (
  id bigint generated always as identity primary key,
  secretary text not null,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create table ops_log (
  id bigint generated always as identity primary key,
  kind text not null,
  dedupe_key text unique,
  payload jsonb, created_at timestamptz not null default now()
);

alter table settings enable row level security;
alter table statuses enable row level security;
alter table clients enable row level security;
alter table jobs enable row level security;
alter table gear_items enable row level security;
alter table job_incomes enable row level security;
alter table job_expenses enable row level security;
alter table recurring_templates enable row level security;
alter table events enable row level security;
alter table push_subscriptions enable row level security;
alter table secretary_messages enable row level security;
alter table ops_log enable row level security;
