-- Pathivo Database Schema for Supabase (PostgreSQL)
-- Copy and paste this directly into the Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)
-- Fully idempotent: Safe to run repeatedly without throwing "already exists" errors.

create extension if not exists pgcrypto;

-- 1. Profiles Table (Tracks onboarded creators, learners, and admins)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text default 'student' check (role in ('student', 'instructor', 'admin')),
  onboarding_completed boolean default false,
  name text,
  username text unique,
  avatar_url text,
  bio text,
  links jsonb default '{}'::jsonb,
  email_notifications boolean default true,
  track text default 'none',
  goal text,
  time_commitment text,
  experience_level text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Ensure all columns exist for existing tables
alter table public.profiles add column if not exists role text default 'student';
alter table public.profiles add column if not exists onboarding_completed boolean default false;
alter table public.profiles add column if not exists name text;
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists links jsonb default '{}'::jsonb;
alter table public.profiles add column if not exists email_notifications boolean default true;

-- Helper security definer function to avoid recursive RLS queries
create or replace function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  -- Exemption for direct SQL editor operations and service_role
  if current_user in ('postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role' then
    return true;
  end if;

  if auth.uid() is null then
    return false;
  end if;

  return exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
end;
$$;

-- Protect role from client-side privilege escalation (both INSERT and UPDATE)
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  -- Allow updates from Supabase SQL Editor / database superusers / service role or active admins
  if current_user in ('postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    return new;
  end if;

  -- On client INSERT: force role to 'student'
  if tg_op = 'INSERT' then
    new.role := 'student';
  -- On client UPDATE: prevent role modification
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      new.role := old.role;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tr_protect_profile_role on public.profiles;
create trigger tr_protect_profile_role
  before insert or update on public.profiles
  for each row
  execute function public.protect_profile_role();

-- Enable RLS
alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id or public.is_admin());

-- 2. Courses Table
create table if not exists public.courses (
  id text primary key,
  slug text unique not null,
  title text not null,
  description text,
  badge text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.courses enable row level security;

drop policy if exists "Public can read courses" on public.courses;
create policy "Public can read courses"
  on public.courses for select
  using (true);

drop policy if exists "Admins can manage courses" on public.courses;
create policy "Admins can manage courses"
  on public.courses for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

-- 3. Modules Table
create table if not exists public.modules (
  id text primary key,
  course_id text references public.courses(id) on delete cascade not null,
  title text not null,
  order_index integer not null
);

create index if not exists modules_course_id_idx on public.modules(course_id);
alter table public.modules enable row level security;

drop policy if exists "Public can read modules" on public.modules;
create policy "Public can read modules"
  on public.modules for select
  using (true);

drop policy if exists "Admins can manage modules" on public.modules;
create policy "Admins can manage modules"
  on public.modules for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

-- 4. Lessons Table
create table if not exists public.lessons (
  id text primary key,
  module_id text references public.modules(id) on delete cascade not null,
  title text not null,
  duration text,
  video_url text not null,
  body_content text,
  quiz_json jsonb,
  resources_json jsonb,
  order_index integer not null
);

create index if not exists lessons_module_id_idx on public.lessons(module_id);
alter table public.lessons enable row level security;

drop policy if exists "Public can read lessons" on public.lessons;
create policy "Public can read lessons"
  on public.lessons for select
  using (true);

drop policy if exists "Admins can manage lessons" on public.lessons;
create policy "Admins can manage lessons"
  on public.lessons for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

-- 5. User Progress Table (Tracks lesson opening, active learning, and completion)
create table if not exists public.user_progress (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  lesson_id text not null,
  completed_at timestamp with time zone,
  started_at timestamp with time zone default timezone('utc'::text, now()),
  last_active_at timestamp with time zone default timezone('utc'::text, now()),
  is_completed boolean default false,
  course_slug text default 'ai-virtual-influencers',
  unique (user_id, lesson_id)
);

-- Safely drop foreign key constraint on lesson_id if it exists, so LMS lessons (e.g. les-ai-1) insert without constraint errors
alter table public.user_progress drop constraint if exists user_progress_lesson_id_fkey;

-- Idempotent column migrations for existing user_progress tables
alter table public.user_progress alter column completed_at drop not null;
alter table public.user_progress add column if not exists started_at timestamp with time zone default timezone('utc'::text, now());
alter table public.user_progress add column if not exists last_active_at timestamp with time zone default timezone('utc'::text, now());
alter table public.user_progress add column if not exists is_completed boolean default false;
alter table public.user_progress add column if not exists course_slug text default 'ai-virtual-influencers';

create index if not exists user_progress_user_id_idx on public.user_progress(user_id);
create index if not exists user_progress_lesson_id_idx on public.user_progress(lesson_id);
create index if not exists user_progress_course_slug_idx on public.user_progress(course_slug);
alter table public.user_progress enable row level security;

drop policy if exists "Users can view own progress" on public.user_progress;
drop policy if exists "Allow select on user_progress" on public.user_progress;
create policy "Users can view own progress"
  on public.user_progress for select
  using (
    auth.uid() = user_id
    or public.is_admin()
    or auth.role() = 'service_role'
  );

drop policy if exists "Users can insert own progress" on public.user_progress;
create policy "Users can insert own progress"
  on public.user_progress for insert
  with check (
    auth.uid() = user_id
    or public.is_admin()
    or auth.role() = 'service_role'
  );

drop policy if exists "Users can update own progress" on public.user_progress;
create policy "Users can update own progress"
  on public.user_progress for update
  using (
    auth.uid() = user_id
    or public.is_admin()
    or auth.role() = 'service_role'
  )
  with check (
    auth.uid() = user_id
    or public.is_admin()
    or auth.role() = 'service_role'
  );

drop policy if exists "Users can delete own progress" on public.user_progress;
create policy "Users can delete own progress"
  on public.user_progress for delete
  using (
    auth.uid() = user_id
    or public.is_admin()
    or auth.role() = 'service_role'
  );

-- 6. Enrollments Table
create table if not exists public.enrollments (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  course_id text references public.courses(id) on delete cascade not null,
  enrolled_at timestamp with time zone default timezone('utc'::text, now()) not null,
  status text default 'active' check (status in ('active', 'completed', 'dropped')),
  unique (user_id, course_id)
);

create index if not exists enrollments_user_id_idx on public.enrollments(user_id);
create index if not exists enrollments_course_id_idx on public.enrollments(course_id);
alter table public.enrollments enable row level security;

drop policy if exists "Users can view own enrollments" on public.enrollments;
create policy "Users can view own enrollments"
  on public.enrollments for select
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Users can enroll themselves" on public.enrollments;
create policy "Users can enroll themselves"
  on public.enrollments for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own enrollments" on public.enrollments;
create policy "Users can update own enrollments"
  on public.enrollments for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Account Deletion Requests (Privacy Compliance)
create table if not exists public.deletion_requests (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  email text not null,
  reason text,
  status text default 'pending' check (status in ('pending', 'processed', 'rejected')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.deletion_requests enable row level security;

drop policy if exists "Users can create own deletion request" on public.deletion_requests;
create policy "Users can create own deletion request"
  on public.deletion_requests for insert
  with check (auth.uid() = user_id);

drop policy if exists "Admins can view deletion requests" on public.deletion_requests;
create policy "Admins can view deletion requests"
  on public.deletion_requests for select
  using (auth.uid() = user_id or public.is_admin());

-- 8. Support Messages Table
create table if not exists public.support_messages (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  subject text not null,
  message text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.support_messages enable row level security;

drop policy if exists "Anyone can submit support message" on public.support_messages;
create policy "Anyone can submit support message"
  on public.support_messages for insert
  with check (true);

drop policy if exists "Admins can view support messages" on public.support_messages;
create policy "Admins can view support messages"
  on public.support_messages for select
  using (public.is_admin() or auth.role() = 'service_role');

-- 9. Newsletter Subscribers Table (Insert-only for anon, Admin-only read)
create table if not exists public.newsletter_subscribers (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "Anyone can subscribe to newsletter" on public.newsletter_subscribers;
create policy "Anyone can subscribe to newsletter"
  on public.newsletter_subscribers for insert
  with check (true);

drop policy if exists "Admins can view newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins can view newsletter subscribers"
  on public.newsletter_subscribers for select
  using (public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Admins can manage newsletter subscribers" on public.newsletter_subscribers;
create policy "Admins can manage newsletter subscribers"
  on public.newsletter_subscribers for delete
  using (public.is_admin() or auth.role() = 'service_role');

-- 10. Auto-update profiles timestamp
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc'::text, now());
  return new;
end;
$$;

drop trigger if exists set_updated_at on public.profiles;
create trigger set_updated_at
  before update on public.profiles
  for each row
  execute function public.handle_updated_at();

-- 11. Auto profile creation on signup (assigns admin strictly on server for designated founder emails)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (id, email, name, role, onboarding_completed, track)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    case when lower(new.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then 'admin' else 'student' end,
    case when lower(new.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then true else false end,
    'ai-virtual-influencers'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 12. Seed data for courses
insert into public.courses (id, slug, title, description, badge) values
  ('course-clip-mastery', 'clipping-mastery', 'Content Clipping & VOD Repurposing Mastery', 'Learn how to take long-form podcast & stream footage, cut high-retention vertical clips, and get paid retainer fees by creators.', 'Highest Demand'),
  ('course-stream-engine', 'stream-engineer', 'Live Broadcast & Stream Engineering', 'Master OBS Studio, multi-camera audio routing, Twitch alerts, and hardware encoders to manage top streamers live shows.', 'Tech Heavy'),
  ('course-creator-rep', 'talent-management', 'Creator Representation & Sponsorship Brokerage', 'Bridge the gap between brands and creators. Learn rate cards, pitch decks, inbound deal filtering, and 15-20% commission structures.', 'Business Core')
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  badge = excluded.badge;

-- 13. Track-Specific Learner Feedback Table
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  track_slug text not null,
  track_title text not null,
  rating integer not null check (rating between 1 and 5),
  priority text,
  pacing text,
  comments text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.feedback enable row level security;

drop policy if exists "Users can insert their own feedback" on public.feedback;
create policy "Users can insert their own feedback"
  on public.feedback for insert
  with check (auth.uid() is null or auth.uid() = user_id);

drop policy if exists "Admins can view feedback" on public.feedback;
create policy "Admins can view feedback"
  on public.feedback for select
  using (public.is_admin() or auth.uid() = user_id);

-- 14. Backfill all existing auth.users into public.profiles
insert into public.profiles (id, email, name, role, track, goal, time_commitment, experience_level, created_at, updated_at)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
  case when lower(u.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then 'admin' else 'student' end,
  'AI & Virtual Influencers',
  'Scale my personal brand',
  '5-15',
  'Beginner',
  u.created_at,
  now()
from auth.users u
on conflict (id) do update set
  email = excluded.email,
  role = case when lower(excluded.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then 'admin' else public.profiles.role end;

-- 15. Admin-only RPC returning all registered users from auth.users + profiles
create or replace function public.get_all_registered_users()
returns table (
  id uuid,
  email text,
  name text,
  role text,
  track text,
  goal text,
  time_commitment text,
  experience_level text,
  created_at timestamp with time zone,
  last_sign_in_at timestamp with time zone
)
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  return query
  select
    u.id,
    u.email::text,
    coalesce(p.name, split_part(u.email, '@', 1))::text,
    case when lower(u.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then 'admin' else coalesce(p.role, 'student') end::text,
    coalesce(p.track, 'AI & Virtual Influencers')::text,
    coalesce(p.goal, 'Scale my personal brand')::text,
    coalesce(p.time_commitment, '5-15')::text,
    coalesce(p.experience_level, 'Beginner')::text,
    u.created_at,
    u.last_sign_in_at
  from auth.users u
  left join public.profiles p on u.id = p.id
  order by u.created_at desc;
end;
$$ language plpgsql;

revoke all on function public.get_all_registered_users() from public, anon;
grant execute on function public.get_all_registered_users() to authenticated;

-- 16. Admin-only RPC returning ALL learner progress
create or replace function public.get_all_learner_progress()
returns table (
  id uuid,
  user_id uuid,
  user_email text,
  user_name text,
  lesson_id text,
  completed_at timestamp with time zone,
  started_at timestamp with time zone,
  last_active_at timestamp with time zone,
  is_completed boolean,
  course_slug text
)
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;

  return query
  select
    up.id,
    up.user_id,
    coalesce(u.email, p.email, '')::text as user_email,
    coalesce(p.name, u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1), 'Learner')::text as user_name,
    up.lesson_id,
    up.completed_at,
    up.started_at,
    up.last_active_at,
    up.is_completed,
    up.course_slug
  from public.user_progress up
  left join auth.users u on up.user_id = u.id
  left join public.profiles p on up.user_id = p.id
  order by coalesce(up.last_active_at, up.completed_at, up.started_at) desc nulls last;
end;
$$ language plpgsql;

revoke all on function public.get_all_learner_progress() from public, anon;
grant execute on function public.get_all_learner_progress() to authenticated;

-- 17. Membership Plans, Lifetime Memberships, Payments & Gated Features
create table if not exists public.membership_plans (
  id text primary key,
  slug text unique not null,
  name text not null,
  tagline text,
  price_amount numeric(12, 2) not null check (price_amount >= 0),
  currency text not null default 'USD',
  is_lifetime boolean not null default true,
  active boolean not null default true,
  special_offer_text text,
  features_json jsonb not null default '[]'::jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.membership_plans enable row level security;

drop policy if exists "Public can read active membership plans" on public.membership_plans;
create policy "Public can read active membership plans"
  on public.membership_plans for select
  using (active = true or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Admins can manage membership plans" on public.membership_plans;
create policy "Admins can manage membership plans"
  on public.membership_plans for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.membership_plans (id, slug, name, tagline, price_amount, currency, is_lifetime, active, special_offer_text, features_json)
values
  (
    'plan-free',
    'free',
    'Free Starter',
    'For exploring creator workflows and foundational lessons.',
    0.00,
    'USD',
    false,
    true,
    null,
    '["Access to starter curated tracks and lessons","Embedded YouTube video playback across lessons","Starter lesson notes and progress tracking","Cross-device learning progress sync"]'::jsonb
  ),
  (
    'plan-lifetime-premium',
    'premium-lifetime',
    'Lifetime Premium',
    'One-time payment. Full academy library, community, and opportunities forever.',
    29.00,
    'USD',
    true,
    true,
    'Pay once, keep Lifetime Premium forever — no recurring subscriptions',
    '["Full curated curriculum notes, prompts, and templates","Interactive lesson quizzes & completion roadmaps","Private Pathivo Creator Community access","Full Creator Learning Resources & prompt packs","Curated Creator Opportunities & brand briefs","All future Lifetime Premium feature releases"]'::jsonb
  )
on conflict (id) do nothing;

create table if not exists public.memberships (
  id uuid default gen_random_uuid() primary key,
  user_id uuid unique not null references auth.users(id) on delete cascade,
  plan_id text references public.membership_plans(id) on delete set null default 'plan-free',
  tier text not null default 'free' check (tier in ('free', 'premium')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  is_lifetime boolean not null default false,
  activated_at timestamp with time zone,
  activated_by_payment_id uuid,
  granted_by_admin uuid references auth.users(id) on delete set null,
  notes text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.memberships enable row level security;

drop policy if exists "Users can view own membership" on public.memberships;
create policy "Users can view own membership"
  on public.memberships for select
  using (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Only admins or service role can insert memberships" on public.memberships;
create policy "Only admins or service role can insert memberships"
  on public.memberships for insert
  with check (public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Only admins or service role can update memberships" on public.memberships;
create policy "Only admins or service role can update memberships"
  on public.memberships for update
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Only admins or service role can delete memberships" on public.memberships;
create policy "Only admins or service role can delete memberships"
  on public.memberships for delete
  using (public.is_admin() or auth.role() = 'service_role');

insert into public.memberships (user_id, plan_id, tier, status, is_lifetime)
select u.id, 'plan-free', 'free', 'active', false
from auth.users u
on conflict (user_id) do nothing;

create or replace function public.protect_membership_escalation()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if current_user in ('postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    new.updated_at = timezone('utc'::text, now());
    return new;
  end if;
  raise exception 'Unauthorized: Memberships can only be updated after server-side payment verification or by an administrator.';
end;
$$;

drop trigger if exists tr_protect_membership_escalation on public.memberships;
create trigger tr_protect_membership_escalation
  before insert or update on public.memberships
  for each row
  execute function public.protect_membership_escalation();

create or replace function public.ensure_free_membership()
returns public.memberships
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  rec public.memberships;
begin
  if uid is null then
    raise exception 'Authentication required';
  end if;
  insert into public.memberships (user_id, plan_id, tier, status, is_lifetime)
  values (uid, 'plan-free', 'free', 'active', false)
  on conflict (user_id) do nothing;
  select * into rec from public.memberships where user_id = uid;
  return rec;
end;
$$;

revoke all on function public.ensure_free_membership() from public, anon;
grant execute on function public.ensure_free_membership() to authenticated;

create or replace function public.has_premium_access(target_uid uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if current_user in ('postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    return true;
  end if;
  if target_uid is null then
    return false;
  end if;
  return exists (
    select 1 from public.memberships m
    where m.user_id = target_uid and m.tier = 'premium' and m.status = 'active'
  );
end;
$$;

create table if not exists public.payments (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id text references public.membership_plans(id) on delete set null,
  provider text not null check (provider in ('stripe', 'paystack', 'admin_manual')),
  reference text unique not null,
  provider_transaction_id text,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'USD',
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'cancelled')),
  redirect_after text,
  metadata jsonb not null default '{}'::jsonb,
  verified_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.payments enable row level security;

drop policy if exists "Users can view own payments" on public.payments;
create policy "Users can view own payments"
  on public.payments for select
  using (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Only service role or admins can write payments" on public.payments;
create policy "Only service role or admins can write payments"
  on public.payments for all
  using (auth.role() = 'service_role' or public.is_admin())
  with check (auth.role() = 'service_role' or public.is_admin());

create table if not exists public.membership_audit_logs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.membership_audit_logs enable row level security;

drop policy if exists "Only admins or service role can view audit logs" on public.membership_audit_logs;
create policy "Only admins or service role can view audit logs"
  on public.membership_audit_logs for select
  using (public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Only admins or service role can insert audit logs" on public.membership_audit_logs;
create policy "Only admins or service role can insert audit logs"
  on public.membership_audit_logs for insert
  with check (public.is_admin() or auth.role() = 'service_role');

create table if not exists public.track_access_rules (
  track_slug text primary key,
  access_tier text not null default 'free' check (access_tier in ('free', 'premium')),
  free_lesson_limit integer not null default 3,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.track_access_rules enable row level security;

drop policy if exists "Anyone can read track access rules" on public.track_access_rules;
create policy "Anyone can read track access rules"
  on public.track_access_rules for select
  using (true);

drop policy if exists "Admins can manage track access rules" on public.track_access_rules;
create policy "Admins can manage track access rules"
  on public.track_access_rules for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.track_access_rules (track_slug, access_tier, free_lesson_limit)
values
  ('ai-virtual-influencers', 'free', 3),
  ('youtube-automation', 'premium', 1),
  ('content-clipping', 'premium', 1),
  ('live-streaming', 'premium', 1)
on conflict (track_slug) do nothing;

create table if not exists public.lesson_access_rules (
  lesson_id text primary key,
  track_slug text not null,
  materials_tier text not null default 'premium' check (materials_tier in ('free', 'premium')),
  quiz_tier text not null default 'premium' check (quiz_tier in ('free', 'premium')),
  is_free_preview boolean not null default false,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.lesson_access_rules enable row level security;

drop policy if exists "Anyone can read lesson access rules" on public.lesson_access_rules;
create policy "Anyone can read lesson access rules"
  on public.lesson_access_rules for select
  using (true);

drop policy if exists "Admins can manage lesson access rules" on public.lesson_access_rules;
create policy "Admins can manage lesson access rules"
  on public.lesson_access_rules for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.lesson_access_rules (lesson_id, track_slug, materials_tier, quiz_tier, is_free_preview)
values
  ('les-ai-1', 'ai-virtual-influencers', 'free', 'free', true),
  ('les-ai-2', 'ai-virtual-influencers', 'free', 'free', true),
  ('les-ai-3', 'ai-virtual-influencers', 'free', 'free', true),
  ('les-yt-1', 'youtube-automation', 'free', 'free', true)
on conflict (lesson_id) do nothing;

create table if not exists public.resources (
  id text primary key,
  title text not null,
  description text not null,
  category text not null,
  resource_type text not null default 'toolkit' check (resource_type in ('template', 'prompt_pack', 'toolkit', 'guide')),
  url text not null,
  track_slug text,
  access_tier text not null default 'premium' check (access_tier in ('free', 'premium')),
  is_published boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.resources enable row level security;

drop policy if exists "Learners read permitted published resources" on public.resources;
create policy "Learners read permitted published resources"
  on public.resources for select
  using ((is_published = true and (access_tier = 'free' or public.has_premium_access())) or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Admins manage resources" on public.resources;
create policy "Admins manage resources"
  on public.resources for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.resources (id, title, description, category, resource_type, url, track_slug, access_tier)
values
  ('res-ai-starter-checklist', 'AI Persona Identity Starter Sheet', 'Define your virtual creator backstory, visual anchors, and disclosure checklist before generating assets.', 'AI Influencers', 'guide', 'https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking', 'ai-virtual-influencers', 'free'),
  ('res-character-board-template', 'Canva 1920x1080 Multi-Angle Character Board Template', 'Ready-to-duplicate layout for organizing front, side, and 3/4 reference sheets to lock facial geometry.', 'Character Design', 'template', 'https://www.canva.com', 'ai-virtual-influencers', 'premium'),
  ('res-prompt-vault-2026', 'Photorealistic AI Influencer Prompt & Scene Swap Vault', '25 structured lighting, camera-lens, and dual-reference scene swap prompt blueprints for Claude & Flow.', 'Prompt Engineering', 'prompt_pack', 'https://claude.ai', 'ai-virtual-influencers', 'premium'),
  ('res-ugc-brand-pitch-kit', 'UGC Brand Outreach & Rate Card Kit', 'Inbound deal filtering checklist, 15-20% retainer rate sheet structure, and cold brand email scripts.', 'Monetization', 'toolkit', 'https://notion.so', 'ai-virtual-influencers', 'premium'),
  ('res-youtube-high-rpm-matrix', 'High-RPM Faceless Niche & Retention Script Matrix', 'Curated breakdown of finance, AI, and documentary CPM benchmarks paired with hook retention outlines.', 'YouTube Automation', 'toolkit', 'https://youtube.com/creators', 'youtube-automation', 'premium')
on conflict (id) do nothing;

create table if not exists public.opportunities (
  id text primary key,
  title text not null,
  company text not null,
  category text not null check (category in ('bounty', 'retainer', 'sponsorship', 'collaboration')),
  compensation text not null,
  location text not null default 'Remote (Global)',
  description text not null,
  apply_url text not null,
  access_tier text not null default 'premium' check (access_tier in ('free', 'premium')),
  is_published boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.opportunities enable row level security;

drop policy if exists "Learners read permitted published opportunities" on public.opportunities;
create policy "Learners read permitted published opportunities"
  on public.opportunities for select
  using ((is_published = true and (access_tier = 'free' or public.has_premium_access())) or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Admins manage opportunities" on public.opportunities;
create policy "Admins manage opportunities"
  on public.opportunities for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.opportunities (id, title, company, category, compensation, location, description, apply_url, access_tier)
values
  ('opp-starter-portfolio-challenge', 'Pathivo Creator Showcase Submission', 'Pathivo Creator Network', 'collaboration', 'Featured Portfolio Placement', 'Remote (Global)', 'Submit your first consistent AI character sheet or short-form edit to receive peer showcase placement.', '/support', 'free'),
  ('opp-ai-ugc-retainer', 'AI Product Reel & Lifestyle Ad Creator', 'Direct-to-Consumer Skincare Partner', 'retainer', '$600 – $1,200 / campaign', 'Remote (Global)', 'Produce 8 vertical AI-assisted UGC reels showcasing seasonal skincare routines with consistent brand aesthetic.', 'https://www.pathivo.com/support', 'premium'),
  ('opp-podcast-clip-retainer', 'Weekly Long-Form Podcast Short-Form Clipper', 'Founder Stories Network', 'retainer', '$500 / month + view bonus', 'Remote (US / EU / Global)', 'Cut 15 vertical TikTok, Reels, and Shorts weekly with dynamic retention pacing and clean typographic captions.', 'https://www.pathivo.com/support', 'premium'),
  ('opp-faceless-script-partner', 'Documentary Script & Retention Editor Collaboration', 'Horizon Media Labs', 'bounty', '$180 per 10-min video', 'Remote (Global)', 'Collaborate on high-retention faceless YouTube documentary packages covering emerging AI hardware and creator business.', 'https://www.pathivo.com/support', 'premium')
on conflict (id) do nothing;

create table if not exists public.community_config (
  id text primary key default 'default',
  community_name text not null default 'Pathivo Private Creator Community',
  invite_url text not null default 'https://discord.gg',
  welcome_message text not null default 'Connect with fellow creators, share AI renders, get portfolio critiques, and catch live briefs.',
  channels_json jsonb not null default '[{"name":"#ai-character-critiques","topic":"Share reference sheets and get feedback on facial consistency"},{"name":"#clipping-breakdowns","topic":"Retention hooks, pacing reviews, and campaign wins"},{"name":"#opportunities-alerts","topic":"Real-time notifications when new creator briefs drop"},{"name":"#accountability-wins","topic":"Weekly sprint check-ins and shipped portfolio pieces"}]'::jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.community_config enable row level security;

drop policy if exists "Only admins or service role read community config" on public.community_config;
create policy "Only admins or service role read community config"
  on public.community_config for select
  using (public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Only admins or service role write community config" on public.community_config;
create policy "Only admins or service role write community config"
  on public.community_config for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.community_config (id) values ('default') on conflict (id) do nothing;

create or replace function public.get_community_access()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  cfg public.community_config;
begin
  if auth.uid() is null then
    return jsonb_build_object('has_access', false, 'invite_url', null, 'channels', '[]'::jsonb);
  end if;
  select * into cfg from public.community_config where id = 'default' limit 1;
  if not public.has_premium_access() then
    return jsonb_build_object('has_access', false, 'community_name', coalesce(cfg.community_name, 'Pathivo Private Creator Community'), 'invite_url', null, 'channels', '[]'::jsonb);
  end if;
  return jsonb_build_object('has_access', true, 'community_name', coalesce(cfg.community_name, 'Pathivo Private Creator Community'), 'welcome_message', coalesce(cfg.welcome_message, ''), 'invite_url', coalesce(cfg.invite_url, 'https://discord.gg'), 'channels', coalesce(cfg.channels_json, '[]'::jsonb));
end;
$$;

revoke all on function public.get_community_access() from public, anon;
grant execute on function public.get_community_access() to authenticated;

create or replace function public.admin_get_memberships()
returns table (
  user_id uuid,
  email text,
  name text,
  role text,
  tier text,
  status text,
  is_lifetime boolean,
  activated_at timestamp with time zone,
  updated_at timestamp with time zone
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;
  return query
  select
    u.id as user_id,
    u.email::text,
    coalesce(p.name, split_part(u.email, '@', 1))::text,
    coalesce(p.role, 'student')::text,
    coalesce(m.tier, 'free')::text,
    coalesce(m.status, 'active')::text,
    coalesce(m.is_lifetime, false),
    m.activated_at,
    coalesce(m.updated_at, u.created_at)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.memberships m on m.user_id = u.id
  order by coalesce(m.activated_at, m.updated_at, u.created_at) desc;
end;
$$;

revoke all on function public.admin_get_memberships() from public, anon;
grant execute on function public.admin_get_memberships() to authenticated;

create or replace function public.admin_set_user_membership(
  target_user_id uuid,
  new_tier text,
  note text default null
)
returns public.memberships
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  rec public.memberships;
  clean_tier text := lower(trim(new_tier));
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin privileges required';
  end if;
  if clean_tier not in ('free', 'premium') then
    raise exception 'Invalid membership tier: %', new_tier;
  end if;

  insert into public.memberships (user_id, plan_id, tier, status, is_lifetime, activated_at, granted_by_admin, notes, updated_at)
  values (target_user_id, case when clean_tier = 'premium' then 'plan-lifetime-premium' else 'plan-free' end, clean_tier, 'active', clean_tier = 'premium', case when clean_tier = 'premium' then timezone('utc'::text, now()) else null end, auth.uid(), note, timezone('utc'::text, now()))
  on conflict (user_id) do update set
    plan_id = case when clean_tier = 'premium' then 'plan-lifetime-premium' else 'plan-free' end,
    tier = clean_tier,
    status = 'active',
    is_lifetime = (clean_tier = 'premium'),
    activated_at = case when clean_tier = 'premium' then coalesce(public.memberships.activated_at, timezone('utc'::text, now())) else null end,
    granted_by_admin = auth.uid(),
    notes = coalesce(note, public.memberships.notes),
    updated_at = timezone('utc'::text, now())
  returning * into rec;

  insert into public.membership_audit_logs (user_id, actor_id, action, details)
  values (target_user_id, auth.uid(), case when clean_tier = 'premium' then 'admin_grant_premium' else 'admin_set_free' end, jsonb_build_object('tier', clean_tier, 'note', note));

  return rec;
end;
$$;

revoke all on function public.admin_set_user_membership(uuid, text, text) from public, anon;
grant execute on function public.admin_set_user_membership(uuid, text, text) to authenticated;

