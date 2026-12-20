-- Bothas Gesin fundraiser. Apply only to a dedicated fundraiser Supabase project.
-- Public clients can read one aggregate progress row. Payment records are server-only.

create table if not exists public.fundraising_progress (
  id boolean primary key default true check (id is true),
  total_zar numeric(14,2) not null default 0 check (total_zar >= 0),
  target_zar numeric(14,2) not null default 100000 check (target_zar > 0),
  updated_at timestamptz not null default now()
);

insert into public.fundraising_progress (id, total_zar, target_zar)
values (true, 0, 100000)
on conflict (id) do nothing;

alter table public.fundraising_progress enable row level security;
revoke all on table public.fundraising_progress from public, anon, authenticated;
grant select on table public.fundraising_progress to anon, authenticated;
grant select, update on table public.fundraising_progress to service_role;

drop policy if exists "Public can read shared fundraising total" on public.fundraising_progress;
create policy "Public can read shared fundraising total"
  on public.fundraising_progress
  for select
  to anon, authenticated
  using (true);

create table if not exists public.fundraising_donations (
  id uuid primary key default gen_random_uuid(),
  paypal_event_id text not null unique,
  capture_id text not null unique,
  gross_amount numeric(14,2) not null check (gross_amount >= 0),
  gross_currency text not null check (char_length(gross_currency) = 3),
  net_amount numeric(14,2) not null check (net_amount >= 0),
  net_currency text not null check (char_length(net_currency) = 3),
  amount_zar numeric(14,2),
  status text not null check (status in ('completed', 'needs_conversion')),
  created_at timestamptz not null default now(),
  constraint amount_zar_nonnegative check (amount_zar is null or amount_zar >= 0)
);

alter table public.fundraising_donations enable row level security;
revoke all on table public.fundraising_donations from public, anon, authenticated;
grant all on table public.fundraising_donations to service_role;

create table if not exists public.paypal_webhook_events (
  paypal_event_id text primary key,
  event_type text not null,
  processing_result text not null,
  received_at timestamptz not null default now()
);

alter table public.paypal_webhook_events enable row level security;
revoke all on table public.paypal_webhook_events from public, anon, authenticated;
grant all on table public.paypal_webhook_events to service_role;

create or replace function public.add_verified_donation_to_progress()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.amount_zar is not null and new.amount_zar > 0 then
    update public.fundraising_progress
       set total_zar = total_zar + new.amount_zar,
           updated_at = pg_catalog.now()
     where id = true;
  end if;
  return new;
end;
$$;

revoke all on function public.add_verified_donation_to_progress() from public, anon, authenticated;
grant execute on function public.add_verified_donation_to_progress() to service_role;

drop trigger if exists after_verified_fundraiser_donation on public.fundraising_donations;
create trigger after_verified_fundraiser_donation
after insert on public.fundraising_donations
for each row execute function public.add_verified_donation_to_progress();

-- No browser role can insert donations, edit the aggregate, or read payment records.
-- Only the server-side PayPal Edge Function uses the Supabase secret key.
