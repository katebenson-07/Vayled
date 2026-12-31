-- Vayled database schema
-- Run this in the Supabase SQL editor (Project > SQL Editor > New query).
-- Safe to re-run: every statement is if-not-exists / idempotent where possible.

create extension if not exists "uuid-ossp";

-- ============================================================================
-- Core: clients, bookings, wedding party, payments
-- ============================================================================

create table if not exists clients (
  id uuid primary key default uuid_generate_v4(),
  stylist_id uuid not null references auth.users(id) on delete cascade,
  bride_name text not null,
  email text,
  phone text,
  wedding_date date,
  venue text,
  notes text,
  referral_source text,
  created_at timestamptz not null default now()
);

alter table clients add column if not exists referral_source text;
alter table clients add column if not exists partner_name text;

create table if not exists bookings (
  id uuid primary key default uuid_generate_v4(),
  stylist_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  status text not null default 'inquiry',
  contract_total numeric not null default 0,
  deposit_amount numeric not null default 0,
  deposit_paid boolean not null default false,
  ready_by_time time,
  buffer_minutes integer not null default 10,
  ceremony_time time,
  location text,
  travel_minutes integer not null default 0,
  contract_sent boolean not null default false,
  contract_signed boolean not null default false,
  contract_signed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

alter table bookings add column if not exists buffer_minutes integer not null default 10;
alter table bookings add column if not exists ceremony_time time;
-- When set, the timeline builder computes forward from this shared moment
-- (so every stylist's queue starts at the same time) instead of backward
-- from ready_by_time (which only guarantees everyone finishes by the same
-- time, regardless of when each stylist actually starts).
alter table bookings add column if not exists start_time time;
alter table bookings add column if not exists location text;
alter table bookings add column if not exists travel_minutes integer not null default 0;
alter table bookings add column if not exists contract_sent boolean not null default false;
alter table bookings add column if not exists contract_signed boolean not null default false;
alter table bookings add column if not exists contract_signed_at timestamptz;

-- Allow 'ghosted' as a status alongside the original four.
alter table bookings drop constraint if exists bookings_status_check;
alter table bookings add constraint bookings_status_check
  check (status in ('inquiry','booked','completed','cancelled','ghosted'));

create table if not exists party_members (
  id uuid primary key default uuid_generate_v4(),
  stylist_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  name text not null,
  role text not null default 'bridesmaid',
  hair boolean not null default true,
  makeup boolean not null default true,
  prep_minutes integer not null default 45,
  price numeric not null default 0,
  order_index integer not null default 0
);

alter table party_members add column if not exists price numeric not null default 0;

-- Per-person styling notes for the studio's own timeline view (e.g. "Classic
-- romantic wave style, needs hair completely dry prior to start") — separate
-- from the bride-portal payload for now, studio-side only.
alter table party_members add column if not exists styling_notes text;

create table if not exists payments (
  id uuid primary key default uuid_generate_v4(),
  stylist_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  amount numeric not null,
  type text not null default 'other' check (type in ('deposit','balance','trial','other')),
  method text,
  note text,
  paid_at timestamptz not null default now()
);

-- 'trial' added alongside the original deposit/balance/other so the invoice's
-- Trial/Preview "Mark Paid" button can log its own payment type. 'rehearsal'
-- added the same way for the Rehearsal hair & makeup schedule row.
alter table payments drop constraint if exists payments_type_check;
alter table payments add constraint payments_type_check
  check (type in ('deposit','balance','trial','rehearsal','other'));

-- invoice_line_items: [{ id, description, qty, rate }]
-- invoice_settings: { tip_type, tip_percent, tip_amount,
--   deposit_type, deposit_percent,
--   deposit_due_rule / trial_due_rule / balance_due_rule: { mode: 'date'|'before_wedding', date, days_before },
--   deposit_remind, trial_remind, balance_remind,
--   deposit_paid, trial_paid, balance_paid, notes }
-- Kept as jsonb (same pattern as contract_templates.sections) so the invoice
-- builder can evolve without another migration for every new field.
alter table bookings add column if not exists invoice_line_items jsonb not null default '[]'::jsonb;
alter table bookings add column if not exists invoice_settings jsonb not null default '{}'::jsonb;

-- ============================================================================
-- Team scheduling
-- ============================================================================

create table if not exists stylists (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Most team members added here are 1099 contractors rather than employees;
-- pay_percentage is their cut of a job's contract total, referenced when
-- figuring out what to pay them after a wedding.
alter table stylists add column if not exists is_1099 boolean not null default true;
alter table stylists add column if not exists pay_percentage numeric not null default 0;

-- Which team member is actually doing this person's hair/makeup. Nullable —
-- unassigned members still show up on the timeline under "Unassigned" until
-- someone claims them. Set null (not cascaded) if the stylist is removed, so
-- the party member itself is never deleted as a side effect. Lives here
-- (after stylists exists) rather than next to the rest of party_members'
-- columns above, since it references this table.
alter table party_members add column if not exists assigned_stylist_id uuid references stylists(id) on delete set null;

create table if not exists stylist_time_off (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  stylist_id uuid not null references stylists(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text
);

create table if not exists booking_stylists (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  stylist_id uuid not null references stylists(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (booking_id, stylist_id)
);

-- Payroll: whether this contractor's cut for this specific job has been paid
-- out yet. Lives on the assignment row (not a separate payouts table) since
-- there's exactly one payout per stylist per job.
alter table booking_stylists add column if not exists payout_paid boolean not null default false;
alter table booking_stylists add column if not exists payout_paid_at timestamptz;

-- Lead vs. assisting stylist on a job. Defaults every existing/new assignment
-- to 'lead' so nothing looks unset; the booking page lets you flip any
-- assignment to 'assist' once a second person is added.
alter table booking_stylists add column if not exists role text not null default 'lead';
alter table booking_stylists drop constraint if exists booking_stylists_role_check;
alter table booking_stylists add constraint booking_stylists_role_check check (role in ('lead', 'assist'));

-- ============================================================================
-- Client profile upgrade: notes, vendor team
-- ============================================================================

create table if not exists client_notes (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  tag text not null default 'General',
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists vendors (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  role text not null default 'Other',
  name text not null,
  contact text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Trial / bridal preview sessions
-- ============================================================================

create table if not exists trial_sessions (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  session_date date,
  duration_minutes integer not null default 60,
  location text,
  fee numeric not null default 0,
  fee_paid boolean not null default false,
  completed boolean not null default false,
  hair_notes text,
  makeup_notes text,
  day_of_notes text,
  products_text text,
  changes_text text,
  overall_rating integer,
  hair_rating integer,
  makeup_rating integer,
  quote text,
  created_at timestamptz not null default now(),
  unique (booking_id)
);

-- Time-of-day to go with session_date. Added separately since session_date
-- originally only tracked the day, not a time — kept as its own column
-- rather than widening session_date to a timestamp, so existing date-only
-- rows don't need backfilling.
alter table trial_sessions add column if not exists session_time time;

-- ============================================================================
-- Trial slot offers
-- Candidate date/time options a stylist proposes for a client's trial, sent
-- as a link the client opens (no login) to pick one from. Kept as its own
-- table rather than a jsonb column on trial_sessions, since trial_sessions
-- has a unique(booking_id) constraint built around exactly one confirmed
-- session, not a list of options. Selecting a slot writes the confirmed
-- date/time onto trial_sessions via the select_trial_slot() function below.
-- ============================================================================

create table if not exists trial_slot_offers (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  slot_date date not null,
  slot_time time,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

alter table trial_slot_offers drop constraint if exists trial_slot_offers_status_check;
alter table trial_slot_offers add constraint trial_slot_offers_status_check
  check (status in ('open', 'selected', 'withdrawn'));

-- ============================================================================
-- Rehearsal hair & makeup
-- A separate scheduled add-on from the trial — it's actual paid styling for
-- the rehearsal dinner, the evening before the wedding, not a preview
-- appointment. Kept as its own table (rather than another jsonb blob on
-- bookings) so it can carry its own RLS and feed its own invoice schedule
-- row, same pattern as trial_sessions right above.
-- ============================================================================

create table if not exists rehearsal_sessions (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  session_date date,
  session_time time,
  duration_minutes integer not null default 60,
  location text,
  fee numeric not null default 0,
  fee_paid boolean not null default false,
  completed boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  unique (booking_id)
);

alter table rehearsal_sessions enable row level security;

drop policy if exists "Studios manage their own rehearsal sessions" on rehearsal_sessions;
create policy "Studios manage their own rehearsal sessions" on rehearsal_sessions
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

-- The matching "assigned stylists" policy lives down in the stylist-logins
-- section below, alongside the other is_assigned_to_booking()-based policies
-- — that function isn't defined until that section, and CREATE POLICY
-- validates its USING/WITH CHECK expressions immediately, not lazily.

-- ============================================================================
-- Appointments
-- General scheduled meetings that aren't a trial fitting or rehearsal
-- session — venue walk-throughs, consultations, calls, etc. Optionally tied
-- to a client, but doesn't require one (a studio might schedule a call with
-- a prospective vendor, for instance). The Appointments page unions this
-- table with trial_sessions and rehearsal_sessions into one list; those two
-- keep their own tables/pages since they carry a lot of domain-specific
-- fields (fees, notes, ratings) that a generic appointment doesn't need.
-- ============================================================================

create table if not exists appointments (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  title text not null,
  appointment_date date not null,
  appointment_time time,
  location text,
  status text not null default 'confirmed',
  notes text,
  created_at timestamptz not null default now()
);

alter table appointments drop constraint if exists appointments_status_check;
alter table appointments add constraint appointments_status_check
  check (status in ('confirmed', 'pending', 'completed', 'cancelled'));

alter table appointments enable row level security;

drop policy if exists "Studios manage their own appointments" on appointments;
create policy "Studios manage their own appointments" on appointments
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

-- ============================================================================
-- Service catalog
-- The dropdown of services (and their default rates) each studio maintains
-- for itself, so invoice line items don't have to be typed freehand every
-- time. Seeded with common bridal services on a studio's first visit to the
-- Services page (app-side, not here, so it only happens once per studio).
-- ============================================================================

create table if not exists service_catalog (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  default_rate numeric not null default 0,
  order_index integer not null default 0,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Contracts
-- ============================================================================

create table if not exists contract_templates (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '',
  custom_clauses jsonb not null default '[]'::jsonb,
  sections jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (studio_id)
);

alter table contract_templates add column if not exists custom_clauses jsonb not null default '[]'::jsonb;
alter table contract_templates add column if not exists sections jsonb not null default '[]'::jsonb;

-- ============================================================================
-- Email templates + send log
-- ============================================================================

create table if not exists email_templates (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  subject text not null default '',
  body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists sent_emails (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  template_name text,
  subject text,
  sent_at timestamptz not null default now()
);

-- ============================================================================
-- Expenses
-- ============================================================================

create table if not exists expenses (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  expense_date date not null default current_date,
  category text not null default 'Other',
  amount numeric not null default 0,
  vendor text,
  note text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Mileage tracker
-- Logs business driving (client visits, product runs, etc.) so stylists can
-- claim the IRS standard mileage deduction at tax time.
-- ============================================================================

create table if not exists mileage_trips (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  trip_date date not null default current_date,
  client_name text,
  from_location text,
  to_location text,
  miles numeric not null default 0,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Inspiration / mood board photos
-- Photos follow the bride (client_id), not a single booking, so they show up
-- consistently across the client's history. booking_id is optional context
-- (e.g. "this was the trial result for this booking").
-- ============================================================================

create table if not exists client_photos (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  booking_id uuid references bookings(id) on delete set null,
  storage_path text not null,
  tag text not null default 'inspo' check (tag in ('inspo', 'trial_result')),
  caption text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Row Level Security: every studio only ever sees its own data.
-- ============================================================================

alter table clients enable row level security;
alter table bookings enable row level security;
alter table party_members enable row level security;
alter table payments enable row level security;
alter table stylists enable row level security;
alter table stylist_time_off enable row level security;
alter table booking_stylists enable row level security;
alter table client_notes enable row level security;
alter table vendors enable row level security;
alter table trial_sessions enable row level security;
alter table trial_slot_offers enable row level security;
alter table client_photos enable row level security;
alter table contract_templates enable row level security;
alter table email_templates enable row level security;
alter table sent_emails enable row level security;
alter table expenses enable row level security;
alter table mileage_trips enable row level security;
alter table service_catalog enable row level security;

drop policy if exists "Stylists manage their own clients" on clients;
create policy "Stylists manage their own clients" on clients
  for all using (auth.uid() = stylist_id) with check (auth.uid() = stylist_id);

drop policy if exists "Stylists manage their own bookings" on bookings;
create policy "Stylists manage their own bookings" on bookings
  for all using (auth.uid() = stylist_id) with check (auth.uid() = stylist_id);

drop policy if exists "Stylists manage their own party members" on party_members;
create policy "Stylists manage their own party members" on party_members
  for all using (auth.uid() = stylist_id) with check (auth.uid() = stylist_id);

drop policy if exists "Stylists manage their own payments" on payments;
create policy "Stylists manage their own payments" on payments
  for all using (auth.uid() = stylist_id) with check (auth.uid() = stylist_id);

drop policy if exists "Studios manage their own team" on stylists;
create policy "Studios manage their own team" on stylists
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own time off" on stylist_time_off;
create policy "Studios manage their own time off" on stylist_time_off
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own job assignments" on booking_stylists;
create policy "Studios manage their own job assignments" on booking_stylists
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own client notes" on client_notes;
create policy "Studios manage their own client notes" on client_notes
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own vendors" on vendors;
create policy "Studios manage their own vendors" on vendors
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own trial sessions" on trial_sessions;
create policy "Studios manage their own trial sessions" on trial_sessions
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own trial slot offers" on trial_slot_offers;
create policy "Studios manage their own trial slot offers" on trial_slot_offers
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own client photos" on client_photos;
create policy "Studios manage their own client photos" on client_photos
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own contract template" on contract_templates;
create policy "Studios manage their own contract template" on contract_templates
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own email templates" on email_templates;
create policy "Studios manage their own email templates" on email_templates
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own sent email log" on sent_emails;
create policy "Studios manage their own sent email log" on sent_emails
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own expenses" on expenses;
create policy "Studios manage their own expenses" on expenses
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own mileage trips" on mileage_trips;
create policy "Studios manage their own mileage trips" on mileage_trips
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Studios manage their own service catalog" on service_catalog;
create policy "Studios manage their own service catalog" on service_catalog
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

-- ============================================================================
-- Public inquiry form
-- Lets a stylist share a link (e.g. from their own website) where anyone can
-- submit a new inquiry without logging in. Insert-only — the public can never
-- read, update, or delete existing data.
-- ============================================================================

drop policy if exists "Public can submit inquiries (clients)" on clients;
create policy "Public can submit inquiries (clients)" on clients
  for insert to anon with check (true);

drop policy if exists "Public can submit inquiries (bookings)" on bookings;
create policy "Public can submit inquiries (bookings)" on bookings
  for insert to anon with check (status = 'inquiry');

-- ============================================================================
-- Customizable inquiry form settings
-- Each studio can toggle which optional questions show on their public
-- inquiry form, and edit the welcome heading/message.
-- ============================================================================

create table if not exists inquiry_form_settings (
  studio_id uuid primary key references auth.users(id) on delete cascade,
  welcome_heading text not null default 'Welcome, beautiful bride-to-be',
  welcome_message text not null default 'We''re so honored you''re considering us for your special day. Tell us a bit about your wedding and we''ll be in touch to check availability.',
  ask_wedding_date boolean not null default true,
  ask_venue boolean not null default true,
  ask_getting_ready_location boolean not null default true,
  ask_party_size boolean not null default true,
  ask_referral_source boolean not null default true,
  ask_message boolean not null default true,
  custom_questions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table inquiry_form_settings add column if not exists custom_questions jsonb not null default '[]'::jsonb;
alter table inquiry_form_settings add column if not exists ask_budget boolean not null default false;
alter table inquiry_form_settings add column if not exists ask_preferred_contact_method boolean not null default false;
alter table inquiry_form_settings add column if not exists require_phone boolean not null default false;

alter table inquiry_form_settings enable row level security;

drop policy if exists "Studios manage their own inquiry form settings" on inquiry_form_settings;
create policy "Studios manage their own inquiry form settings" on inquiry_form_settings
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Public can view inquiry form settings" on inquiry_form_settings;
create policy "Public can view inquiry form settings" on inquiry_form_settings
  for select to anon using (true);

-- ============================================================================
-- Studio settings: business profile + notification preferences
-- Private to the studio (no public policy) — separate from
-- inquiry_form_settings, which the public inquiry page needs to read.
-- ============================================================================

create table if not exists studio_settings (
  studio_id uuid primary key references auth.users(id) on delete cascade,
  studio_name text,
  contact_email text,
  contact_phone text,
  address text,
  notify_on_new_inquiry boolean not null default true,
  notification_email text,
  updated_at timestamptz not null default now()
);

alter table studio_settings add column if not exists mileage_rate numeric not null default 0.70;
alter table studio_settings add column if not exists expense_budgets jsonb not null default '{}'::jsonb;

-- Default deposit applied to every new invoice's Deposit/Retainer line
-- (Settings > Invoice tab). Still editable per-booking from the invoice
-- itself; this only sets what a brand-new invoice starts with.
alter table studio_settings add column if not exists default_deposit_type text not null default 'percent';
alter table studio_settings add column if not exists default_deposit_percent numeric not null default 25;
alter table studio_settings add column if not exists default_deposit_flat numeric not null default 0;
alter table studio_settings drop constraint if exists studio_settings_default_deposit_type_check;
alter table studio_settings add constraint studio_settings_default_deposit_type_check
  check (default_deposit_type in ('percent','flat'));

alter table studio_settings enable row level security;

drop policy if exists "Studios manage their own settings" on studio_settings;
create policy "Studios manage their own settings" on studio_settings
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

-- ============================================================================
-- Bride portal (public, read-only)
-- A single security-definer function returns just the fields a bride needs
-- to see for her own booking. It intentionally does NOT grant broad SELECT
-- on clients/bookings/payments to anon — only this narrow, booking-scoped
-- function is exposed, so a portal link only ever reveals the one booking
-- it points to, and only once that booking is past the inquiry stage.
-- ============================================================================

create or replace function public.get_bride_portal(p_booking_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'booking', jsonb_build_object(
      'id', b.id,
      'status', b.status,
      'contract_total', b.contract_total,
      'deposit_amount', b.deposit_amount,
      'deposit_paid', b.deposit_paid,
      'ready_by_time', b.ready_by_time,
      'start_time', b.start_time,
      'buffer_minutes', b.buffer_minutes,
      'ceremony_time', b.ceremony_time,
      'location', b.location
    ),
    'client', jsonb_build_object(
      'bride_name', c.bride_name,
      'partner_name', c.partner_name,
      'wedding_date', c.wedding_date,
      'venue', c.venue
    ),
    'studio', jsonb_build_object(
      'studio_name', s.studio_name,
      'contact_email', coalesce(s.contact_email, u.email),
      'contact_phone', s.contact_phone
    ),
    'party_members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', pm.name,
        'role', pm.role,
        'hair', pm.hair,
        'makeup', pm.makeup,
        'prep_minutes', pm.prep_minutes,
        'order_index', pm.order_index,
        'assigned_stylist_id', pm.assigned_stylist_id
      ) order by pm.order_index)
      from party_members pm
      where pm.booking_id = b.id
    ), '[]'::jsonb),
    'stylists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', st.id,
        'name', st.name,
        'role', bs.role
      ) order by bs.role, st.name)
      from booking_stylists bs
      join stylists st on st.id = bs.stylist_id
      where bs.booking_id = b.id
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'amount', p.amount,
        'type', p.type,
        'note', p.note,
        'paid_at', p.paid_at
      ) order by p.paid_at)
      from payments p
      where p.booking_id = b.id
    ), '[]'::jsonb),
    'trial', (
      select jsonb_build_object(
        'session_date', t.session_date,
        'location', t.location,
        'hair_notes', t.hair_notes,
        'makeup_notes', t.makeup_notes,
        'day_of_notes', t.day_of_notes,
        'products_text', t.products_text,
        'changes_text', t.changes_text
      )
      from trial_sessions t
      where t.booking_id = b.id
      limit 1
    )
  )
  from bookings b
  join clients c on c.id = b.client_id
  left join studio_settings s on s.studio_id = b.stylist_id
  left join auth.users u on u.id = b.stylist_id
  where b.id = p_booking_id
    and b.status in ('booked', 'completed');
$$;

grant execute on function public.get_bride_portal(uuid) to anon, authenticated;

-- ============================================================================
-- Trial slot picker (public, read + one narrow write)
-- Same shape as the bride portal above: no broad RLS grant to anon on
-- trial_slot_offers or trial_sessions, just two narrow security-definer
-- functions scoped to one booking_id at a time. get_trial_slot_offers is
-- read-only; select_trial_slot is the only write path anon ever gets, and it
-- re-validates the slot belongs to the booking and is still open before
-- touching anything.
-- ============================================================================

create or replace function public.get_trial_slot_offers(p_booking_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'bride_name', c.bride_name,
    'studio_name', coalesce(s.studio_name, 'Your studio'),
    'confirmed_date', t.session_date,
    'confirmed_time', t.session_time,
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'date', o.slot_date,
        'time', o.slot_time
      ) order by o.slot_date, o.slot_time)
      from trial_slot_offers o
      where o.booking_id = b.id and o.status = 'open'
    ), '[]'::jsonb)
  )
  from bookings b
  join clients c on c.id = b.client_id
  left join trial_sessions t on t.booking_id = b.id
  left join studio_settings s on s.studio_id = b.stylist_id
  where b.id = p_booking_id
    and b.status in ('booked', 'completed');
$$;

grant execute on function public.get_trial_slot_offers(uuid) to anon, authenticated;

create or replace function public.select_trial_slot(p_booking_id uuid, p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slot trial_slot_offers%rowtype;
  v_updated integer;
begin
  select * into v_slot
  from trial_slot_offers
  where id = p_slot_id and booking_id = p_booking_id and status = 'open'
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'That time is no longer available — pick another one below.');
  end if;

  update trial_slot_offers set status = 'withdrawn'
  where booking_id = p_booking_id and status = 'open';

  update trial_slot_offers set status = 'selected'
  where id = p_slot_id;

  update trial_sessions
  set session_date = v_slot.slot_date, session_time = v_slot.slot_time
  where booking_id = p_booking_id;
  get diagnostics v_updated = row_count;

  if v_updated = 0 then
    insert into trial_sessions (studio_id, booking_id, session_date, session_time)
    values (v_slot.studio_id, p_booking_id, v_slot.slot_date, v_slot.slot_time);
  end if;

  return jsonb_build_object('ok', true, 'date', v_slot.slot_date, 'time', v_slot.slot_time);
end;
$$;

grant execute on function public.select_trial_slot(uuid, uuid) to anon, authenticated;

-- ============================================================================
-- Stylist team logins
-- Up to now every screen in the app ran as a single "owner" login per studio.
-- studio_members lets a stylist get their own login, invited by email from
-- the Stylists page, scoped to a stripped-down "their own work only" view —
-- see current_stylist_id/is_assigned_to_booking/is_lead_on_booking below and
-- the added stylist-scoped policies further down.
--
-- The owner never gets a row here (auth.uid() = studio_id keeps working
-- everywhere it always has) — this table only ever holds invited stylists.
-- user_id stays null until the invite is accepted; invite_token is the only
-- thing the (not-yet-authenticated) invite email link carries.
-- ============================================================================

create table if not exists studio_members (
  id uuid primary key default uuid_generate_v4(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  stylist_id uuid not null references stylists(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'stylist' check (role in ('owner', 'stylist')),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  invite_token uuid not null default uuid_generate_v4(),
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (stylist_id)
);

alter table studio_members enable row level security;

drop policy if exists "Owners manage their studio members" on studio_members;
create policy "Owners manage their studio members" on studio_members
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

drop policy if exists "Members view their own membership" on studio_members;
create policy "Members view their own membership" on studio_members
  for select using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Helper functions used inside the stylist-scoped policies below.
-- All security invoker (not definer) on purpose: they only ever see what the
-- calling user's own RLS already lets them see — current_stylist_id relies on
-- the "Members view their own membership" policy above to find *their own*
-- row and nothing else, so there's no privilege escalation risk here.
-- ----------------------------------------------------------------------------

create or replace function public.current_stylist_id(p_studio_id uuid)
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select stylist_id from studio_members
  where studio_id = p_studio_id and user_id = auth.uid() and status = 'active'
  limit 1;
$$;

create or replace function public.is_assigned_to_booking(p_booking_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from booking_stylists bs
    where bs.booking_id = p_booking_id
      and bs.stylist_id = current_stylist_id(bs.studio_id)
  );
$$;

create or replace function public.is_lead_on_booking(p_booking_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from booking_stylists bs
    where bs.booking_id = p_booking_id
      and bs.role = 'lead'
      and bs.stylist_id = current_stylist_id(bs.studio_id)
  );
$$;

-- ----------------------------------------------------------------------------
-- Invite lookup + accept. Same narrow security-definer pattern as the bride
-- portal / trial picker above: get_studio_invite is public read-only (the
-- invite-acceptance page needs to show "join Kate Benson Beauty" before the
-- stylist has an account at all); accept_studio_invite is the only write, and
-- only usable by an authenticated user against their own freshly-created
-- account, and only once per token.
-- ----------------------------------------------------------------------------

create or replace function public.get_studio_invite(p_token uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'stylist_name', st.name,
    'stylist_email', st.email,
    'studio_name', coalesce(ss.studio_name, 'This studio'),
    'status', sm.status
  )
  from studio_members sm
  join stylists st on st.id = sm.stylist_id
  left join studio_settings ss on ss.studio_id = sm.studio_id
  where sm.invite_token = p_token;
$$;

grant execute on function public.get_studio_invite(uuid) to anon, authenticated;

create or replace function public.accept_studio_invite(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member studio_members%rowtype;
begin
  select * into v_member from studio_members
  where invite_token = p_token and status = 'pending'
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'This invite link is invalid or has already been used.');
  end if;

  update studio_members
  set user_id = auth.uid(), status = 'active', accepted_at = now()
  where id = v_member.id;

  return jsonb_build_object('ok', true, 'studio_id', v_member.studio_id, 'stylist_id', v_member.stylist_id);
end;
$$;

grant execute on function public.accept_studio_invite(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Stylist-scoped policies. Each is added *alongside* the existing owner-only
-- policy on that table (Postgres OR's multiple permissive policies together),
-- so nothing above this line changes for the owner. Tables not touched here
-- (payments, contracts, invoicing, email templates, expenses, mileage,
-- service catalog, studio/inquiry-form settings) stay owner-only on purpose —
-- see the scope doc for why.
-- ----------------------------------------------------------------------------

drop policy if exists "Assigned stylists view their bookings" on bookings;
create policy "Assigned stylists view their bookings" on bookings
  for select using (is_assigned_to_booking(id));

drop policy if exists "Assigned stylists view their clients" on clients;
create policy "Assigned stylists view their clients" on clients
  for select using (
    exists (select 1 from bookings b where b.client_id = clients.id and is_assigned_to_booking(b.id))
  );

drop policy if exists "Assigned stylists view party members" on party_members;
create policy "Assigned stylists view party members" on party_members
  for select using (is_assigned_to_booking(booking_id));

drop policy if exists "Stylists view their own roster record" on stylists;
create policy "Stylists view their own roster record" on stylists
  for select using (id = current_stylist_id(studio_id));

drop policy if exists "Stylists view their own assignments" on booking_stylists;
create policy "Stylists view their own assignments" on booking_stylists
  for select using (stylist_id = current_stylist_id(studio_id));

drop policy if exists "Assigned stylists manage trial notes" on trial_sessions;
create policy "Assigned stylists manage trial notes" on trial_sessions
  for all using (is_assigned_to_booking(booking_id)) with check (is_assigned_to_booking(booking_id));

drop policy if exists "Assigned stylists manage rehearsal sessions" on rehearsal_sessions;
create policy "Assigned stylists manage rehearsal sessions" on rehearsal_sessions
  for all using (is_assigned_to_booking(booking_id)) with check (is_assigned_to_booking(booking_id));

drop policy if exists "Assigned stylists view trial slot offers" on trial_slot_offers;
create policy "Assigned stylists view trial slot offers" on trial_slot_offers
  for select using (is_assigned_to_booking(booking_id));

drop policy if exists "Lead stylists create trial slot offers" on trial_slot_offers;
create policy "Lead stylists create trial slot offers" on trial_slot_offers
  for insert with check (is_lead_on_booking(booking_id));

drop policy if exists "Lead stylists update trial slot offers" on trial_slot_offers;
create policy "Lead stylists update trial slot offers" on trial_slot_offers
  for update using (is_lead_on_booking(booking_id)) with check (is_lead_on_booking(booking_id));

drop policy if exists "Lead stylists delete trial slot offers" on trial_slot_offers;
create policy "Lead stylists delete trial slot offers" on trial_slot_offers
  for delete using (is_lead_on_booking(booking_id));

drop policy if exists "Assigned stylists manage trial-result photos" on client_photos;
create policy "Assigned stylists manage trial-result photos" on client_photos
  for all
  using (booking_id is not null and is_assigned_to_booking(booking_id))
  with check (booking_id is not null and is_assigned_to_booking(booking_id));

drop policy if exists "Stylists manage their own block-out dates" on stylist_time_off;
create policy "Stylists manage their own block-out dates" on stylist_time_off
  for all
  using (stylist_id = current_stylist_id(studio_id))
  with check (stylist_id = current_stylist_id(studio_id));

-- ============================================================================
-- Storage: client photos (mood board / trial results)
-- Files are stored at {studio_id}/{client_id}/{filename} — the folder-prefix
-- policies below only let a stylist touch objects under their own studio_id.
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('client-photos', 'client-photos', false)
on conflict (id) do nothing;

drop policy if exists "Studios manage their own photo files" on storage.objects;
create policy "Studios manage their own photo files" on storage.objects
  for all
  using (bucket_id = 'client-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'client-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- Marketing waitlist
-- A single, platform-wide list (not scoped to any studio) for people who find
-- the marketing site but aren't ready to create a full account yet. Insert
-- only from the public site — nobody can read this back through the app, by
-- design; view signups directly in the Supabase table editor.
--
-- Allows both anon and authenticated: the waitlist form lives on the public
-- marketing homepage, but a studio owner or stylist who's already logged in
-- (in the same browser) shares that same login session for every Supabase
-- call the app makes — including this one. Restricting the policy to "anon"
-- only blocks anyone testing/using the waitlist while already signed in.
-- ============================================================================

create table if not exists waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text,
  created_at timestamptz not null default now()
);

-- Which plan the visitor said they're most interested in (optional; set from
-- the homepage popup). Query: select interested_tier, count(*) from
-- waitlist_signups group by 1 order by 2 desc;
alter table waitlist_signups add column if not exists interested_tier text
  check (interested_tier in ('Solo', 'Pro', 'Studio'));

alter table waitlist_signups enable row level security;

drop policy if exists "Public can join the waitlist" on waitlist_signups;
create policy "Public can join the waitlist" on waitlist_signups
  for insert to anon, authenticated with check (true);

-- ============================================================================
-- Phone app push notifications
-- One row per phone that has the Vayled app installed and notifications on.
-- The app saves its own token here after sign-in; a server job uses these
-- tokens to send pushes (new inquiry, balance due, preview reminders).
-- ============================================================================

create table if not exists device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

alter table device_tokens enable row level security;

drop policy if exists "Users manage their own device tokens" on device_tokens;
create policy "Users manage their own device tokens" on device_tokens
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- Appointment titles
-- The choices in the Title dropdown on the Appointments page. The app creates
-- Preview, Rehearsal, and Bridal Shower for each studio the first time they
-- open it; studios can add, rename, and remove their own in Settings.
-- ============================================================================

create table if not exists appointment_types (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

alter table appointment_types enable row level security;

drop policy if exists "Studios manage their own appointment types" on appointment_types;
create policy "Studios manage their own appointment types" on appointment_types
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

-- ============================================================================
-- Saved appointment locations
-- Places a studio meets clients (their studio, a coffee shop, a friend's
-- salon) so they can pick one from a dropdown instead of retyping an address.
-- ============================================================================

create table if not exists appointment_locations (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  address text,
  order_index int not null default 0,
  created_at timestamptz not null default now()
);

alter table appointment_locations enable row level security;

drop policy if exists "Studios manage their own appointment locations" on appointment_locations;
create policy "Studios manage their own appointment locations" on appointment_locations
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

-- ============================================================================
-- Appointment texts (confirmation + 24 hour reminder)
-- One row per studio. The studio edits the wording in Settings > Appointments.
-- ============================================================================

create table if not exists sms_settings (
  studio_id uuid primary key references auth.users(id) on delete cascade,
  confirm_enabled boolean not null default true,
  confirm_template text not null default 'Hi {bride_name}! Your {title} with {studio_name} is booked for {date} at {time}. Location: {location}. Reply with any questions.',
  reminder_enabled boolean not null default true,
  reminder_template text not null default 'Hi {bride_name}! A reminder that your {title} with {studio_name} is tomorrow, {date} at {time}. Location: {location}.',
  reminder_extra text not null default '',
  timezone text not null default 'America/Chicago',
  updated_at timestamptz not null default now()
);

alter table sms_settings enable row level security;

drop policy if exists "Studios manage their own sms settings" on sms_settings;
create policy "Studios manage their own sms settings" on sms_settings
  for all using (auth.uid() = studio_id) with check (auth.uid() = studio_id);

alter table appointments add column if not exists confirmation_sent_at timestamptz;
alter table appointments add column if not exists reminder_sent_at timestamptz;

-- Text-message opt-in captured on the public inquiry form.
alter table clients add column if not exists sms_consent boolean;
alter table clients add column if not exists sms_consent_at timestamptz;

-- ============================================================================
-- Client feedback form (sent after the preview)
-- Public link /feedback/[bookingId]. Answers land on the preview session:
-- the star ratings fill the existing ratings, the rest go in new columns.
-- ============================================================================

alter table trial_sessions add column if not exists feedback_loved text;
alter table trial_sessions add column if not exists feedback_change text;
alter table trial_sessions add column if not exists feedback_final_look text;
alter table trial_sessions add column if not exists feedback_submitted_at timestamptz;
alter table trial_sessions add column if not exists feedback_sent_at timestamptz;

alter table sms_settings add column if not exists feedback_enabled boolean not null default true;
alter table sms_settings add column if not exists feedback_template text not null default 'Hi {bride_name}! Thank you for coming in for your preview with {studio_name}. We would love your feedback on your look: {feedback_link}';

create or replace function public.get_preview_feedback(p_booking_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'bride_name', c.bride_name,
    'studio_name', coalesce(s.studio_name, 'Your studio'),
    'submitted', t.feedback_submitted_at is not null
  )
  from bookings b
  join clients c on c.id = b.client_id
  left join trial_sessions t on t.booking_id = b.id
  left join studio_settings s on s.studio_id = b.stylist_id
  where b.id = p_booking_id
    and b.status in ('booked', 'completed');
$$;

grant execute on function public.get_preview_feedback(uuid) to anon, authenticated;

create or replace function public.submit_preview_feedback(
  p_booking_id uuid,
  p_overall integer,
  p_hair integer,
  p_makeup integer,
  p_loved text,
  p_change text,
  p_final_look text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row trial_sessions%rowtype;
begin
  select t.* into v_row
  from trial_sessions t
  join bookings b on b.id = t.booking_id
  where t.booking_id = p_booking_id and b.status in ('booked', 'completed')
  for update of t;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'We could not find this preview.');
  end if;
  if v_row.feedback_submitted_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Thank you, your feedback was already received.');
  end if;

  update trial_sessions set
    overall_rating = case when p_overall between 1 and 5 then p_overall else overall_rating end,
    hair_rating = case when p_hair between 1 and 5 then p_hair else hair_rating end,
    makeup_rating = case when p_makeup between 1 and 5 then p_makeup else makeup_rating end,
    feedback_loved = left(nullif(trim(p_loved), ''), 2000),
    feedback_change = left(nullif(trim(p_change), ''), 2000),
    feedback_final_look = left(nullif(trim(p_final_look), ''), 2000),
    feedback_submitted_at = now()
  where id = v_row.id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.submit_preview_feedback(uuid, integer, integer, integer, text, text, text) to anon, authenticated;

-- Feedback form v2 (matches the Figma mockup): structured answers.
alter table trial_sessions add column if not exists feedback_answers jsonb;

create or replace function public.get_preview_feedback(p_booking_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'bride_name', c.bride_name,
    'wedding_date', c.wedding_date,
    'studio_name', coalesce(s.studio_name, 'Your studio'),
    'submitted', t.feedback_submitted_at is not null
  )
  from bookings b
  join clients c on c.id = b.client_id
  left join trial_sessions t on t.booking_id = b.id
  left join studio_settings s on s.studio_id = b.stylist_id
  where b.id = p_booking_id
    and b.status in ('booked', 'completed');
$$;

grant execute on function public.get_preview_feedback(uuid) to anon, authenticated;

create or replace function public.submit_preview_feedback_v2(p_booking_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row trial_sessions%rowtype;
  v_overall integer := nullif(p_answers->>'overall', '')::integer;
  v_hair integer := nullif(p_answers->>'hair_rating', '')::integer;
  v_makeup integer := nullif(p_answers->>'makeup_rating', '')::integer;
  v_conf text := p_answers->>'confidence';
  v_clean jsonb;
begin
  if v_overall is null or v_overall not between 1 and 5 then
    return jsonb_build_object('ok', false, 'error', 'Please tell us how you felt about the finished look.');
  end if;
  if v_conf is null or v_conf not in ('yes', 'refine', 'talk') then
    return jsonb_build_object('ok', false, 'error', 'Please choose how you are feeling about the wedding day.');
  end if;

  select t.* into v_row
  from trial_sessions t
  join bookings b on b.id = t.booking_id
  where t.booking_id = p_booking_id and b.status in ('booked', 'completed')
  for update of t;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'We could not find this preview.');
  end if;
  if v_row.feedback_submitted_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Thank you, your feedback was already received.');
  end if;

  v_clean := jsonb_build_object(
    'received_hair', coalesce((p_answers->>'received_hair')::boolean, true),
    'received_makeup', coalesce((p_answers->>'received_makeup')::boolean, true),
    'overall', v_overall,
    'hair_rating', case when v_hair between 1 and 5 then v_hair end,
    'makeup_rating', case when v_makeup between 1 and 5 then v_makeup end,
    'hair_topics', coalesce((
      select jsonb_agg(x) from jsonb_array_elements_text(coalesce(p_answers->'hair_topics', '[]'::jsonb)) x
      where x in ('Shape', 'Volume', 'Face framing', 'Hold', 'Accessories')), '[]'::jsonb),
    'hair_notes', left(nullif(trim(p_answers->>'hair_notes'), ''), 600),
    'makeup_topics', coalesce((
      select jsonb_agg(x) from jsonb_array_elements_text(coalesce(p_answers->'makeup_topics', '[]'::jsonb)) x
      where x in ('Complexion', 'Eyes', 'Lashes', 'Lip color', 'Overall tone')), '[]'::jsonb),
    'makeup_notes', left(nullif(trim(p_answers->>'makeup_notes'), ''), 600),
    'confidence', v_conf,
    'anything_else', left(nullif(trim(p_answers->>'anything_else'), ''), 600),
    'photo_permission', coalesce((p_answers->>'photo_permission')::boolean, false)
  );

  update trial_sessions set
    overall_rating = v_overall,
    hair_rating = case when v_hair between 1 and 5 then v_hair else hair_rating end,
    makeup_rating = case when v_makeup between 1 and 5 then v_makeup else makeup_rating end,
    feedback_answers = v_clean,
    feedback_submitted_at = now()
  where id = v_row.id;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.submit_preview_feedback_v2(uuid, jsonb) to anon, authenticated;

-- ============================================================================
-- Discount codes
-- Codes you hand out (founding members, promos). Only katebenson@vayled.com can
-- create/edit them (page: /admin/codes). Anyone can CHECK a code through
-- check_discount_code(), which never reveals the table itself. When someone
-- joins the waitlist with a code, the trigger below validates it and counts the
-- use; an invalid code is quietly dropped so the signup still goes through.
-- kind: 'percent' (value = % off) or 'free_months' (value = months free).
-- ============================================================================

create table if not exists discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  kind text not null check (kind in ('percent', 'free_months')),
  value numeric not null check (value > 0),
  note text,
  max_uses integer,
  uses integer not null default 0,
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists discount_codes_code_key on discount_codes (upper(code));

alter table discount_codes enable row level security;

drop policy if exists "Admin manages discount codes" on discount_codes;
create policy "Admin manages discount codes" on discount_codes
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'katebenson@vayled.com')
  with check ((auth.jwt() ->> 'email') = 'katebenson@vayled.com');

create or replace function check_discount_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c discount_codes%rowtype;
begin
  select * into c from discount_codes where upper(code) = upper(trim(p_code)) limit 1;
  if not found or not c.active then
    return jsonb_build_object('valid', false, 'message', 'That code isn''t valid.');
  end if;
  if c.expires_at is not null and c.expires_at < now() then
    return jsonb_build_object('valid', false, 'message', 'That code has expired.');
  end if;
  if c.max_uses is not null and c.uses >= c.max_uses then
    return jsonb_build_object('valid', false, 'message', 'That code has been fully claimed.');
  end if;
  return jsonb_build_object('valid', true, 'code', upper(c.code), 'kind', c.kind, 'value', c.value);
end;
$$;
grant execute on function check_discount_code(text) to anon, authenticated;

alter table waitlist_signups add column if not exists discount_code text;

create or replace function redeem_waitlist_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if new.discount_code is null or trim(new.discount_code) = '' then
    new.discount_code := null;
    return new;
  end if;
  result := check_discount_code(new.discount_code);
  if (result ->> 'valid')::boolean then
    new.discount_code := result ->> 'code';
    update discount_codes set uses = uses + 1 where upper(code) = upper(new.discount_code);
  else
    new.discount_code := null;
  end if;
  return new;
end;
$$;

drop trigger if exists waitlist_redeem_code on waitlist_signups;
create trigger waitlist_redeem_code before insert on waitlist_signups
  for each row execute function redeem_waitlist_code();

-- ============================================================================
-- Vayled subscriptions (Stripe)
-- One row per studio, written ONLY by the Stripe webhook (service role). The
-- studio owner can read their own row to show plan and billing status.
-- ============================================================================

create table if not exists studio_subscriptions (
  studio_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  plan text,               -- 'solo' | 'pro' | 'studio'
  billing_interval text,   -- 'month' | 'year'
  status text,             -- trialing, active, past_due, canceled, ...
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table studio_subscriptions enable row level security;

drop policy if exists "Owner reads own subscription" on studio_subscriptions;
create policy "Owner reads own subscription" on studio_subscriptions
  for select to authenticated using (studio_id = auth.uid());

-- ============================================================================
-- Quotes + contracts sent to brides (accept / decline)
-- The stylist sends a snapshot of the quote + contract as it read at send
-- time. The bride opens /quote/<token> (no login), reads it, and either
-- accepts (types her name = signature) or declines (optional reason).
-- Accepting also marks the booking's contract as signed.
-- ============================================================================

create table if not exists quotes (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'withdrawn')),
  snapshot jsonb not null,
  message text,
  sent_to text,
  sent_at timestamptz not null default now(),
  responded_at timestamptz,
  signed_name text,
  decline_reason text,
  opened_at timestamptz,
  notified_at timestamptz
);

create index if not exists quotes_booking_idx on quotes (booking_id);

alter table quotes enable row level security;

drop policy if exists "Studio manages own quotes" on quotes;
create policy "Studio manages own quotes" on quotes
  for all to authenticated
  using (studio_id = auth.uid())
  with check (studio_id = auth.uid());

-- Public read by secret token. Also records the first open time.
create or replace function public.get_quote(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_q quotes%rowtype;
begin
  select * into v_q from quotes where token = p_token;
  if not found then
    return null;
  end if;
  if v_q.opened_at is null then
    update quotes set opened_at = now() where id = v_q.id;
  end if;
  return jsonb_build_object(
    'status', v_q.status,
    'snapshot', v_q.snapshot,
    'message', v_q.message,
    'sent_at', v_q.sent_at,
    'responded_at', v_q.responded_at,
    'signed_name', v_q.signed_name
  );
end;
$$;

grant execute on function public.get_quote(uuid) to anon, authenticated;

-- Public accept / decline. One answer only; the stylist can send a new quote.
create or replace function public.respond_quote(
  p_token uuid,
  p_action text,
  p_name text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_q quotes%rowtype;
  v_name text := nullif(trim(coalesce(p_name, '')), '');
begin
  if p_action not in ('accept', 'decline') then
    return jsonb_build_object('ok', false, 'error', 'Something went wrong. Please try again.');
  end if;

  select * into v_q from quotes where token = p_token for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'We could not find this quote.');
  end if;
  if v_q.status = 'withdrawn' then
    return jsonb_build_object('ok', false, 'error', 'This quote was replaced or withdrawn. Please check your email for the latest one.');
  end if;
  if v_q.status <> 'sent' then
    return jsonb_build_object('ok', false, 'error', 'This quote has already been answered.');
  end if;

  if p_action = 'accept' then
    if v_name is null then
      return jsonb_build_object('ok', false, 'error', 'Please type your full name to sign.');
    end if;
    update quotes
      set status = 'accepted', responded_at = now(), signed_name = left(v_name, 120)
      where id = v_q.id;
    update bookings
      set contract_signed = true, contract_signed_at = now(), contract_sent = true
      where id = v_q.booking_id;
  else
    update quotes
      set status = 'declined', responded_at = now(),
          decline_reason = nullif(left(trim(coalesce(p_reason, '')), 1000), '')
      where id = v_q.id;
  end if;

  return jsonb_build_object('ok', true, 'status', case when p_action = 'accept' then 'accepted' else 'declined' end);
end;
$$;

grant execute on function public.respond_quote(uuid, text, text, text) to anon, authenticated;
-- ============================================================================
-- Preview questionnaires: stylists build their own question sets; the bride
-- gets one automatically when a preview is booked and answers at
-- /questionnaire/<bookingId> (no login). Run once in Supabase SQL Editor.
-- ============================================================================

create table if not exists questionnaires (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  intro text,
  -- [{ id, type: 'short'|'long'|'choice'|'multi'|'yesno', label, options?: string[], required?: boolean }]
  questions jsonb not null default '[]'::jsonb,
  -- The one sent automatically when a preview is booked. Only one per studio.
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

alter table questionnaires enable row level security;
drop policy if exists "Studio manages own questionnaires" on questionnaires;
create policy "Studio manages own questionnaires" on questionnaires
  for all to authenticated
  using (studio_id = auth.uid())
  with check (studio_id = auth.uid());

create table if not exists questionnaire_responses (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  questionnaire_id uuid references questionnaires(id) on delete set null,
  -- Copy of the questions at send time, so editing the template later doesn't change what she saw.
  name text not null,
  intro text,
  questions jsonb not null default '[]'::jsonb,
  answers jsonb,
  sent_at timestamptz not null default now(),
  submitted_at timestamptz
);

create index if not exists questionnaire_responses_booking_idx on questionnaire_responses (booking_id);

alter table questionnaire_responses enable row level security;
drop policy if exists "Studio manages own questionnaire responses" on questionnaire_responses;
create policy "Studio manages own questionnaire responses" on questionnaire_responses
  for all to authenticated
  using (studio_id = auth.uid())
  with check (studio_id = auth.uid());

-- Public: the bride's form for a booking (latest one sent).
create or replace function public.get_questionnaire(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r questionnaire_responses%rowtype;
  v_client clients%rowtype;
  v_studio text;
begin
  select * into r from questionnaire_responses
    where booking_id = p_booking_id order by sent_at desc limit 1;
  if not found then return null; end if;
  select c.* into v_client from clients c join bookings b on b.client_id = c.id where b.id = p_booking_id;
  select studio_name into v_studio from studio_settings where studio_id = r.studio_id;
  return jsonb_build_object(
    'name', r.name,
    'intro', r.intro,
    'questions', r.questions,
    'submitted', r.submitted_at is not null,
    'bride_name', v_client.bride_name,
    'studio_name', coalesce(v_studio, 'Your stylist')
  );
end;
$$;
grant execute on function public.get_questionnaire(uuid) to anon, authenticated;

-- Public: save her answers (once).
create or replace function public.submit_questionnaire(p_booking_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r questionnaire_responses%rowtype;
begin
  select * into r from questionnaire_responses
    where booking_id = p_booking_id order by sent_at desc limit 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'We could not find this questionnaire.');
  end if;
  if r.submitted_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Thank you, your answers were already received.');
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 60000 then
    return jsonb_build_object('ok', false, 'error', 'Something went wrong. Please try again.');
  end if;
  update questionnaire_responses set answers = p_answers, submitted_at = now() where id = r.id;
  return jsonb_build_object('ok', true);
end;
$$;
grant execute on function public.submit_questionnaire(uuid, jsonb) to anon, authenticated;

-- Inquiry form: services the bride picked, used to pre-fill the quote.
alter table bookings add column if not exists inquiry_details jsonb;

-- Run once in Supabase SQL Editor: weekly working hours per stylist.
-- (Days off keep using the existing stylist_time_off table.)

create table if not exists stylist_working_hours (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references stylists(id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  unique (stylist_id, day_of_week),
  check (start_time < end_time)
);

alter table stylist_working_hours enable row level security;

drop policy if exists "Studios manage their own stylist working hours" on stylist_working_hours;
create policy "Studios manage their own stylist working hours" on stylist_working_hours
  for all to authenticated
  using (exists (select 1 from stylists st where st.id = stylist_id and st.studio_id = auth.uid()))
  with check (exists (select 1 from stylists st where st.id = stylist_id and st.studio_id = auth.uid()));
alter table studio_settings add column if not exists contract_details jsonb not null default '{}'::jsonb;
-- Run once in the Supabase SQL editor. Creates the public availability calendar.

-- (Same as availability-setup.sql; safe to run again.)
create table if not exists stylist_working_hours (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references stylists(id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  unique (stylist_id, day_of_week),
  check (start_time < end_time)
);
alter table stylist_working_hours enable row level security;
drop policy if exists "Studios manage their own stylist working hours" on stylist_working_hours;
create policy "Studios manage their own stylist working hours" on stylist_working_hours
  for all to authenticated
  using (exists (select 1 from stylists st where st.id = stylist_id and st.studio_id = auth.uid()))
  with check (exists (select 1 from stylists st where st.id = stylist_id and st.studio_id = auth.uid()));

-- Dates the stylist blocks herself (travel, vacation). Closes the date on the public calendar.
create table if not exists studio_blocked_dates (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text,
  created_at timestamptz not null default now(),
  check (start_date <= end_date)
);
alter table studio_blocked_dates enable row level security;
drop policy if exists "Studios manage their own blocked dates" on studio_blocked_dates;
create policy "Studios manage their own blocked dates" on studio_blocked_dates
  for all to authenticated using (studio_id = auth.uid()) with check (studio_id = auth.uid());

alter table studio_settings add column if not exists availability_public boolean not null default false;
alter table studio_settings add column if not exists availability_note text;
alter table studio_settings add column if not exists availability_show_stylists boolean not null default false;

-- Returns ONLY which dates are taken. No names, no booking details.
create or replace function get_public_availability(p_studio uuid, p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
  n int;
  taken jsonb;
  people jsonb := '[]'::jsonb;
begin
  select studio_name, availability_public, availability_note, availability_show_stylists into s
    from studio_settings where studio_id = p_studio;
  if not found then
    return jsonb_build_object('status', 'no_settings');
  end if;
  if not coalesce(s.availability_public, false) then
    return jsonb_build_object('status', 'off');
  end if;
  if p_to - p_from > 550 then p_to := p_from + 550; end if;

  select greatest(count(*), 1) into n from stylists where studio_id = p_studio and active;

  -- Whole studio: blocked by the owner, or every stylist has a booked wedding that day.
  select coalesce(jsonb_agg(to_char(g.day, 'YYYY-MM-DD') order by g.day), '[]'::jsonb) into taken
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as g(day)
  where exists (select 1 from studio_blocked_dates sb
                 where sb.studio_id = p_studio and g.day::date between sb.start_date and sb.end_date)
  or (
    (select count(*) from stylists st
       where st.studio_id = p_studio and st.active
         and exists (select 1 from booking_stylists bs
                       join bookings b on b.id = bs.booking_id
                       join clients c on c.id = b.client_id
                      where bs.stylist_id = st.id and b.status = 'booked' and c.wedding_date = g.day::date))
    +
    (select count(*) from bookings b
       join clients c on c.id = b.client_id
      where b.stylist_id = p_studio and b.status = 'booked' and c.wedding_date = g.day::date
        and not exists (select 1 from booking_stylists bs where bs.booking_id = b.id))
  ) >= n;

  -- Each stylist on her own (only when the owner turned this on): her booked weddings,
  -- her time off, and any dates the owner blocked for everyone.
  if coalesce(s.availability_show_stylists, false) then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', st.id,
      'name', st.name,
      'taken', (
        select coalesce(jsonb_agg(to_char(g.day, 'YYYY-MM-DD') order by g.day), '[]'::jsonb)
        from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as g(day)
        where exists (select 1 from studio_blocked_dates sb
                       where sb.studio_id = p_studio and g.day::date between sb.start_date and sb.end_date)
           or exists (select 1 from booking_stylists bs
                        join bookings b on b.id = bs.booking_id
                        join clients c on c.id = b.client_id
                       where bs.stylist_id = st.id and b.status = 'booked' and c.wedding_date = g.day::date)
           or exists (select 1 from stylist_time_off t
                       where t.stylist_id = st.id and g.day::date between t.start_date and t.end_date)
      )
    ) order by st.name), '[]'::jsonb) into people
    from stylists st where st.studio_id = p_studio and st.active;
  end if;

  return jsonb_build_object('status', 'ok', 'studio_name', s.studio_name, 'note', s.availability_note, 'taken', taken, 'stylists', people);
end;
$$;

grant execute on function get_public_availability(uuid, date, date) to anon, authenticated;

-- ===== Invite-code signup =====
-- Invite-code signup. Run once in Supabase > SQL Editor.
-- Codes are only readable/usable by the server (service role); the table is
-- locked to everyone else.

create table if not exists invite_codes (
  code text primary key,
  max_uses int not null default 1,
  uses int not null default 0,
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);
create unique index if not exists invite_codes_code_upper on invite_codes (upper(code));
alter table invite_codes enable row level security;
-- (no policies on purpose: only the service role can touch this table)

-- Atomically uses one seat of a code. Returns true if the code was valid.
create or replace function consume_invite_code(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  update invite_codes
     set uses = uses + 1
   where upper(code) = upper(trim(p_code))
     and active
     and uses < max_uses;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Gives a seat back (used if account creation fails after the code was used).
create or replace function release_invite_code(p_code text)
returns void
language sql
security definer
set search_path = public
as $$
  update invite_codes set uses = greatest(uses - 1, 0) where upper(code) = upper(trim(p_code));
$$;

revoke all on function consume_invite_code(text) from public, anon, authenticated;
revoke all on function release_invite_code(text) from public, anon, authenticated;
grant execute on function consume_invite_code(text) to service_role;
grant execute on function release_invite_code(text) to service_role;

-- Your first code (change the name/uses to whatever you like):
insert into invite_codes (code, max_uses, note)
values ('VAYLED1', 50, 'Dec launch beta')
on conflict do nothing;

-- To add more later:
--   insert into invite_codes (code, max_uses, note) values ('SOMENAME', 1, 'for Jane');
-- To turn one off:
--   update invite_codes set active = false where code = 'VAYLED1';

-- ===== PDF guides =====
-- PDF guides: studios upload PDFs, show them on the public inquiry form, and
-- attach them (as download links) to emails. Run once in Supabase > SQL Editor.

-- Public bucket (PDFs are meant to be shared; file names are unguessable).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('studio-documents', 'studio-documents', true, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = true, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

drop policy if exists "Studios manage their own document files" on storage.objects;
create policy "Studios manage their own document files" on storage.objects
  for all
  using (bucket_id = 'studio-documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'studio-documents' and (storage.foldername(name))[1] = auth.uid()::text);

create table if not exists studio_documents (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  file_path text not null,
  size_bytes int,
  show_on_inquiry boolean not null default false,
  created_at timestamptz not null default now()
);
alter table studio_documents enable row level security;

drop policy if exists "Studios manage their own documents" on studio_documents;
create policy "Studios manage their own documents" on studio_documents
  for all using (studio_id = auth.uid()) with check (studio_id = auth.uid());

-- Brides (not signed in) can see only the PDFs marked "show on inquiry form".
create or replace function get_inquiry_documents(p_studio uuid)
returns table (name text, file_path text)
language sql
security definer
set search_path = public
as $$
  select d.name, d.file_path
    from studio_documents d
   where d.studio_id = p_studio and d.show_on_inquiry
   order by d.created_at;
$$;
grant execute on function get_inquiry_documents(uuid) to anon, authenticated;

-- Remembers that the inquiry confirmation email (with the PDF links) went out.
alter table clients add column if not exists inquiry_confirmation_sent_at timestamptz;

-- ===== Beta feedback =====
-- Beta feedback form (vayled.com/feedback). Run once in Supabase > SQL Editor.
-- Anyone can submit; nobody can read responses through the app. You read them
-- in Supabase > Table Editor > beta_feedback.

create table if not exists beta_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text,
  email text,
  overall int check (overall between 1 and 5),
  ease_of_setup int check (ease_of_setup between 1 and 5),
  features_used text[],
  love text,
  frustrating text,
  missing text,
  price_fair text,
  price_comment text,
  bugs text,
  ok_to_contact boolean not null default false
);

alter table beta_feedback enable row level security;

drop policy if exists "Public can submit beta feedback" on beta_feedback;
create policy "Public can submit beta feedback" on beta_feedback
  for insert to anon, authenticated with check (true);

-- ===== Trial-ending reminder =====
-- Remembers that a studio has been emailed its "trial ends soon" reminder.
-- Run once in Supabase > SQL Editor.
alter table studio_subscriptions add column if not exists trial_reminder_sent_at timestamptz;

-- ===== Contractor tax forms (W-9) =====
-- Contractor W-9 storage for the Payroll > Tax summary tab.
-- Run once in Supabase > SQL Editor.
-- W-9s contain SSNs/EINs, so the bucket is PRIVATE: files can only be opened by
-- the studio owner (through short-lived signed links).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contractor-tax-forms', 'contractor-tax-forms', false, 10485760,
        array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg'];

drop policy if exists "Studios manage their own tax form files" on storage.objects;
create policy "Studios manage their own tax form files" on storage.objects
  for all
  using (bucket_id = 'contractor-tax-forms' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'contractor-tax-forms' and (storage.foldername(name))[1] = auth.uid()::text);

create table if not exists stylist_tax_docs (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  stylist_id uuid not null references stylists(id) on delete cascade,
  form_type text not null default 'W-9',
  file_path text not null,
  file_name text,
  received_on date not null default current_date,
  created_at timestamptz not null default now()
);
alter table stylist_tax_docs enable row level security;

drop policy if exists "Studios manage their own tax docs" on stylist_tax_docs;
create policy "Studios manage their own tax docs" on stylist_tax_docs
  for all using (studio_id = auth.uid()) with check (studio_id = auth.uid());

-- ===== Stylist earnings / expenses / mileage =====
-- Stylist-side expenses and mileage (private to each stylist).
-- Run once in Supabase > SQL Editor.
-- Stylists already see their own pay % and job assignments through existing
-- policies, so the new Earnings page needs nothing else.

create table if not exists stylist_expenses (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  stylist_id uuid not null references stylists(id) on delete cascade,
  expense_date date not null default current_date,
  category text not null default 'Other',
  amount numeric not null default 0,
  vendor text,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists stylist_mileage_trips (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  stylist_id uuid not null references stylists(id) on delete cascade,
  trip_date date not null default current_date,
  client_name text,
  from_location text,
  to_location text,
  miles numeric not null default 0,
  created_at timestamptz not null default now()
);

alter table stylist_expenses enable row level security;
alter table stylist_mileage_trips enable row level security;

-- Only the stylist who logged them can see or change them. (The studio owner
-- can't read these; they're the stylist's own tax records.)
drop policy if exists "Stylists manage their own expenses" on stylist_expenses;
create policy "Stylists manage their own expenses" on stylist_expenses
  for all
  using (stylist_id = current_stylist_id(studio_id))
  with check (stylist_id = current_stylist_id(studio_id));

drop policy if exists "Stylists manage their own mileage" on stylist_mileage_trips;
create policy "Stylists manage their own mileage" on stylist_mileage_trips
  for all
  using (stylist_id = current_stylist_id(studio_id))
  with check (stylist_id = current_stylist_id(studio_id));

-- ===== Studio mini-website =====
-- Studio mini-website (vayled.com/s/your-name) + extra website questions on the
-- beta feedback form. Run once in Supabase > SQL Editor.

-- Public bucket for website photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-images', 'site-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Studios manage their own site images" on storage.objects;
create policy "Studios manage their own site images" on storage.objects
  for all
  using (bucket_id = 'site-images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'site-images' and (storage.foldername(name))[1] = auth.uid()::text);

create table if not exists studio_sites (
  studio_id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  enabled boolean not null default false,
  theme text not null default 'classic',
  hero_heading text,
  hero_sub text,
  hero_image text,
  about_text text,
  about_image text,
  services jsonb not null default '[]',
  gallery jsonb not null default '[]',
  testimonials jsonb not null default '[]',
  instagram text,
  email text,
  phone text,
  location text,
  show_availability boolean not null default true,
  show_guides boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table studio_sites enable row level security;

drop policy if exists "Studios manage their own site" on studio_sites;
create policy "Studios manage their own site" on studio_sites
  for all using (studio_id = auth.uid()) with check (studio_id = auth.uid());

alter table studio_documents add column if not exists show_on_site boolean not null default false;

-- Public read of a PUBLISHED site by its address, plus the few extras it shows.
create or replace function get_public_site(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'studio_id', s.studio_id,
    'studio_name', ss.studio_name,
    'availability_public', coalesce(ss.availability_public, false),
    'site', to_jsonb(s) - 'updated_at',
    'guides', case when s.show_guides then (
      select coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'file_path', d.file_path) order by d.created_at), '[]'::jsonb)
        from studio_documents d
       where d.studio_id = s.studio_id and d.show_on_site
    ) else '[]'::jsonb end
  ) into result
  from studio_sites s
  left join studio_settings ss on ss.studio_id = s.studio_id
  where s.slug = lower(trim(p_slug)) and s.enabled;
  return result;
end $$;
grant execute on function get_public_site(text) to anon, authenticated;

-- Beta feedback: website interest.
alter table beta_feedback add column if not exists website_interest text;
alter table beta_feedback add column if not exists website_needs text[];
alter table beta_feedback add column if not exists website_comment text;

-- ===== Website PDF choice =====
alter table studio_documents add column if not exists show_on_site boolean not null default false;

-- ===== Bride reviews =====
-- Bride reviews: request one after the wedding, approve it, show it on the website.
-- Run once in Supabase > SQL Editor (run AFTER website-setup.sql and website-update-guides.sql).

create table if not exists client_reviews (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid not null references bookings(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  status text not null default 'requested' check (status in ('requested', 'submitted')),
  requested_at timestamptz not null default now(),
  submitted_at timestamptz,
  rating int check (rating between 1 and 5),
  review_text text,
  reviewer_name text,
  ok_to_share boolean not null default false,
  show_on_site boolean not null default false,
  unique (booking_id)
);
alter table client_reviews enable row level security;

drop policy if exists "Studios manage their own reviews" on client_reviews;
create policy "Studios manage their own reviews" on client_reviews
  for all using (studio_id = auth.uid()) with check (studio_id = auth.uid());

-- What the bride sees when she opens her review link.
create or replace function get_review_request(p_token uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'studio_name', coalesce(ss.studio_name, 'Your stylist'),
    'bride_name', c.bride_name,
    'status', r.status
  )
  from client_reviews r
  join bookings b on b.id = r.booking_id
  join clients c on c.id = b.client_id
  left join studio_settings ss on ss.studio_id = r.studio_id
  where r.token = p_token;
$$;
grant execute on function get_review_request(uuid) to anon, authenticated;

-- The bride submits her review (once per link).
create or replace function submit_review(p_token uuid, p_rating int, p_text text, p_name text, p_ok boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    return jsonb_build_object('ok', false, 'error', 'Please choose a star rating.');
  end if;
  if p_text is null or char_length(trim(p_text)) = 0 or char_length(p_text) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'Please write a few words (up to 2000 characters).');
  end if;
  update client_reviews
     set status = 'submitted',
         rating = p_rating,
         review_text = trim(p_text),
         reviewer_name = left(trim(coalesce(p_name, '')), 80),
         ok_to_share = coalesce(p_ok, false),
         submitted_at = now()
   where token = p_token and status = 'requested';
  get diagnostics n = row_count;
  if n = 0 then
    return jsonb_build_object('ok', false, 'error', 'This review link has already been used or is not valid.');
  end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function submit_review(uuid, int, text, text, boolean) to anon, authenticated;

-- Website: now also returns the reviews you approved (and the bride agreed to share).
create or replace function get_public_site(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'studio_id', s.studio_id,
    'studio_name', ss.studio_name,
    'availability_public', coalesce(ss.availability_public, false),
    'site', to_jsonb(s) - 'updated_at',
    'guides', case when s.show_guides then (
      select coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'file_path', d.file_path) order by d.created_at), '[]'::jsonb)
        from studio_documents d
       where d.studio_id = s.studio_id and d.show_on_site
    ) else '[]'::jsonb end,
    'reviews', (
      select coalesce(jsonb_agg(jsonb_build_object('name', r.reviewer_name, 'text', r.review_text, 'rating', r.rating)
                                order by r.submitted_at desc), '[]'::jsonb)
        from (
          select * from client_reviews
           where studio_id = s.studio_id and status = 'submitted' and show_on_site and ok_to_share
           order by submitted_at desc
           limit 6
        ) r
    )
  ) into result
  from studio_sites s
  left join studio_settings ss on ss.studio_id = s.studio_id
  where s.slug = lower(trim(p_slug)) and s.enabled;
  return result;
end $$;
grant execute on function get_public_site(text) to anon, authenticated;
