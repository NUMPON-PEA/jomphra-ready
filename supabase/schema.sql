-- รายงานความพร้อม กฟส.จอมพระ (Supabase NUMPON-PEA Project)
create table public.ready_exports (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  report_date text not null,
  filename text not null,
  drive_url text,
  changed text,
  size_kb integer
);
create table public.ready_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.ready_exports enable row level security;
alter table public.ready_state enable row level security;
create policy ready_exports_read on public.ready_exports for select to anon using (true);
create policy ready_exports_add on public.ready_exports for insert to anon with check (length(filename) < 300 and length(report_date) < 100);
create policy ready_state_read on public.ready_state for select to anon using (true);
create policy ready_state_add on public.ready_state for insert to anon with check (key in ('gas_url','captions','pos'));
create policy ready_state_edit on public.ready_state for update to anon using (key in ('gas_url','captions','pos')) with check (key in ('gas_url','captions','pos'));
grant select, insert on public.ready_exports to anon;
grant usage on sequence public.ready_exports_id_seq to anon;
grant select, insert, update on public.ready_state to anon;
