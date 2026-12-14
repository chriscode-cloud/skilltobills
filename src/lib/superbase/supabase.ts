import { supabase, isSupabaseConfigured } from "./client";

export type OnboardingInput = {
  track: string;
  goal: string;
  timeCommitment: string;
  experienceLevel: string;
};

export type Profile = {
  id: string;
  email: string;
  track: string;
  goal: string | null;
  time_commitment: string | null;
  experience_level: string | null;
  created_at: string;
  updated_at?: string;
  role?: string;
  name?: string;
  status?: string;
  source?: string;
  last_sign_in_at?: string | null;
};

export type SupabaseProfile = Profile;

export { supabase, isSupabaseConfigured };

export const DEFAULT_SQL_SYNC_SCRIPT = `-- =================================================================
-- Pathivo: 1-Click Safe & Hardened Supabase Sync Script
-- Run this in Supabase Dashboard -> SQL Editor
-- (https://supabase.com/dashboard/project/_/sql)
--
-- 100% SAFE & NON-DESTRUCTIVE:
-- - DOES NOT reset, wipe, or delete any data, users, or progress.
-- - Enforces strict row-level security, role protection triggers, and admin-only RPCs.
-- - Preserves all existing learner progress and profiles.
-- =================================================================

-- 1. Ensure public.profiles table exists and has proper columns
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text default 'student',
  onboarding_completed boolean default false,
  name text,
  track text default 'ai-virtual-influencers',
  goal text default 'Scale my personal brand',
  time_commitment text default '5-15',
  experience_level text default 'Beginner',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.profiles add column if not exists role text default 'student';
alter table public.profiles add column if not exists onboarding_completed boolean default false;
alter table public.profiles add column if not exists name text;
alter table public.profiles add column if not exists track text default 'ai-virtual-influencers';
alter table public.profiles add column if not exists goal text default 'Scale my personal brand';
alter table public.profiles add column if not exists time_commitment text default '5-15';
alter table public.profiles add column if not exists experience_level text default 'Beginner';

-- 2. Security helpers: is_admin() & protect_profile_role()
create or replace function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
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

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if current_user in ('postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'student';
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

-- 3. Ensure public.user_progress table exists and is compatible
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

alter table public.user_progress drop constraint if exists user_progress_lesson_id_fkey;
alter table public.user_progress alter column completed_at drop not null;
alter table public.user_progress add column if not exists started_at timestamp with time zone default timezone('utc'::text, now());
alter table public.user_progress add column if not exists last_active_at timestamp with time zone default timezone('utc'::text, now());
alter table public.user_progress add column if not exists is_completed boolean default false;
alter table public.user_progress add column if not exists course_slug text default 'ai-virtual-influencers';

create index if not exists user_progress_user_id_idx on public.user_progress(user_id);
create index if not exists user_progress_lesson_id_idx on public.user_progress(lesson_id);
create index if not exists user_progress_course_slug_idx on public.user_progress(course_slug);

-- 4. Strict RLS Policies for Profiles (Owner or Admin only)
alter table public.profiles enable row level security;

drop policy if exists "Allow reading all profiles" on public.profiles;
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Allow inserting own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Allow updating own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin() or auth.role() = 'service_role')
  with check (auth.uid() = id or public.is_admin() or auth.role() = 'service_role');

-- 5. Strict RLS Policies for User Progress (Owner or Admin only)
alter table public.user_progress enable row level security;

drop policy if exists "Users can view own progress" on public.user_progress;
drop policy if exists "Allow select on user_progress" on public.user_progress;
create policy "Users can view own progress"
  on public.user_progress for select
  using (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Users can insert own progress" on public.user_progress;
create policy "Users can insert own progress"
  on public.user_progress for insert
  with check (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Users can update own progress" on public.user_progress;
create policy "Users can update own progress"
  on public.user_progress for update
  using (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role')
  with check (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role');

drop policy if exists "Users can delete own progress" on public.user_progress;
create policy "Users can delete own progress"
  on public.user_progress for delete
  using (auth.uid() = user_id or public.is_admin() or auth.role() = 'service_role');

-- 6. Backfill all existing auth.users into public.profiles (non-destructive)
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

update public.profiles
set role = 'admin', onboarding_completed = true
where lower(email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com');

-- 7. Trigger to automatically sync future signups
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (id, email, name, role, onboarding_completed, track, goal, time_commitment, experience_level, created_at, updated_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case when lower(new.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then 'admin' else 'student' end,
    case when lower(new.email) in ('christianaboagye06@gmail.com', 'christianaaboagye06@gmail.com') then true else false end,
    'AI & Virtual Influencers',
    'Scale my personal brand',
    '5-15',
    'Beginner',
    new.created_at,
    now()
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 8. Admin-only RPC returning all registered users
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

-- 9. Admin-only RPC returning ALL learner progress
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

-- 10. Membership Plans, Lifetime Memberships & Payments (Safe & Idempotent)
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
  ('plan-free', 'free', 'Free Starter', 'For exploring creator workflows and foundational lessons.', 0.00, 'USD', false, true, null, '["Access to starter curated tracks and lessons","Embedded YouTube video playback across lessons","Starter lesson notes and progress tracking","Cross-device learning progress sync"]'::jsonb),
  ('plan-lifetime-premium', 'premium-lifetime', 'Lifetime Premium', 'One-time payment. Full academy library, community, and opportunities forever.', 29.00, 'USD', true, true, 'Pay once, keep Lifetime Premium forever — no recurring subscriptions', '["Full curated curriculum notes, prompts, and templates","Interactive lesson quizzes & completion roadmaps","Private Pathivo Creator Community access","Full Creator Learning Resources & prompt packs","Curated Creator Opportunities & brand briefs","All future Lifetime Premium feature releases"]'::jsonb)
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

drop policy if exists "Only admins or service role can write memberships" on public.memberships;
create policy "Only admins or service role can write memberships"
  on public.memberships for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.memberships (user_id, plan_id, tier, status, is_lifetime)
select u.id, 'plan-free', 'free', 'active', false
from auth.users u
on conflict (user_id) do nothing;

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
  return exists (select 1 from public.memberships m where m.user_id = target_uid and m.tier = 'premium' and m.status = 'active');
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

create table if not exists public.track_access_rules (
  track_slug text primary key,
  access_tier text not null default 'free' check (access_tier in ('free', 'premium')),
  free_lesson_limit integer not null default 3,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.track_access_rules enable row level security;
drop policy if exists "Anyone can read track access rules" on public.track_access_rules;
create policy "Anyone can read track access rules" on public.track_access_rules for select using (true);
drop policy if exists "Admins can manage track access rules" on public.track_access_rules;
create policy "Admins can manage track access rules" on public.track_access_rules for all using (public.is_admin() or auth.role() = 'service_role') with check (public.is_admin() or auth.role() = 'service_role');

insert into public.track_access_rules (track_slug, access_tier, free_lesson_limit)
values ('ai-virtual-influencers', 'free', 3), ('youtube-automation', 'premium', 1), ('content-clipping', 'premium', 1), ('live-streaming', 'premium', 1)
on conflict (track_slug) do nothing;

create table if not exists public.resources (
  id text primary key,
  title text not null,
  description text not null,
  category text not null,
  resource_type text not null default 'toolkit',
  url text not null,
  track_slug text,
  access_tier text not null default 'premium',
  is_published boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.resources enable row level security;
drop policy if exists "Learners read permitted published resources" on public.resources;
create policy "Learners read permitted published resources" on public.resources for select using ((is_published = true and (access_tier = 'free' or public.has_premium_access())) or public.is_admin() or auth.role() = 'service_role');
drop policy if exists "Admins manage resources" on public.resources;
create policy "Admins manage resources" on public.resources for all using (public.is_admin() or auth.role() = 'service_role') with check (public.is_admin() or auth.role() = 'service_role');

create table if not exists public.opportunities (
  id text primary key,
  title text not null,
  company text not null,
  category text not null,
  compensation text not null,
  location text not null default 'Remote (Global)',
  description text not null,
  apply_url text not null,
  access_tier text not null default 'premium',
  is_published boolean not null default true,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.opportunities enable row level security;
drop policy if exists "Learners read permitted published opportunities" on public.opportunities;
create policy "Learners read permitted published opportunities" on public.opportunities for select using ((is_published = true and (access_tier = 'free' or public.has_premium_access())) or public.is_admin() or auth.role() = 'service_role');
drop policy if exists "Admins manage opportunities" on public.opportunities;
create policy "Admins manage opportunities" on public.opportunities for all using (public.is_admin() or auth.role() = 'service_role') with check (public.is_admin() or auth.role() = 'service_role');

create table if not exists public.community_config (
  id text primary key default 'default',
  community_name text not null default 'Pathivo Private Creator Community',
  invite_url text not null default 'https://discord.gg',
  welcome_message text not null default 'Connect with fellow creators, share AI renders, and catch live briefs.',
  channels_json jsonb not null default '[]'::jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.community_config enable row level security;
drop policy if exists "Only admins or service role read community config" on public.community_config;
create policy "Only admins or service role read community config" on public.community_config for select using (public.is_admin() or auth.role() = 'service_role');
drop policy if exists "Only admins or service role write community config" on public.community_config;
create policy "Only admins or service role write community config" on public.community_config for all using (public.is_admin() or auth.role() = 'service_role') with check (public.is_admin() or auth.role() = 'service_role');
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
`;

export type FeedbackEntry = {
  id?: string;
  user_id?: string | null;
  user_email: string;
  track_slug?: string;
  track_title?: string;
  rating: number;
  priority?: string;
  pacing?: string;
  comments?: string;
  metadata?: any;
  created_at: string;
};

/**
 * Saves or updates creator profile in Supabase profiles table,
 * with graceful local fallback if offline or not logged in.
 */
export async function saveOnboardingData(
  arg1: string | OnboardingInput,
  arg2?: OnboardingInput
): Promise<Profile> {
  const email = typeof arg1 === "string" ? arg1 : "student@pathivo.com";
  const onboarding = typeof arg1 === "string" ? arg2! : arg1;

  if (isSupabaseConfigured && supabase) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const profileData = {
          id: user.id,
          email: user.email || email,
          track: onboarding.track,
          goal: onboarding.goal,
          time_commitment: onboarding.timeCommitment,
          experience_level: onboarding.experienceLevel,
          updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabase
          .from("profiles")
          .upsert(profileData, { onConflict: "id" })
          .select()
          .single();

        if (!error && data) {
          return data as Profile;
        }
      }
    } catch {
      // Offline fallback
    }
  }

  // Resilient local storage persistence
  const fallbackProfile: Profile = {
    id: "local-user-" + Math.random().toString(36).substring(2, 9),
    email,
    track: onboarding.track,
    goal: onboarding.goal,
    time_commitment: onboarding.timeCommitment,
    experience_level: onboarding.experienceLevel,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  try {
    localStorage.setItem("pathivo_creator_profile", JSON.stringify(fallbackProfile));
    const existing = JSON.parse(localStorage.getItem("pathivo_creator_leads") || "[]");
    existing.unshift(fallbackProfile);
    localStorage.setItem("pathivo_creator_leads", JSON.stringify(existing));
  } catch {
    // ignore
  }

  return fallbackProfile;
}

/**
 * Verifies whether the current Supabase Auth session belongs to a verified admin in public.profiles.
 */
export async function verifyCallerIsAdmin(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  try {
    const { data: userRes, error: userErr } = await supabase.auth.getUser();
    const user = userRes?.user;
    if (userErr || !user) return false;

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    return !profErr && profile?.role === "admin";
  } catch {
    return false;
  }
}

/**
 * Batch import user emails manually (Admin-only operation)
 */
export async function batchImportEmails(
  rawInput: string,
  assignedTrack: string = "AI & Virtual Influencers"
): Promise<Profile[]> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin) {
    throw new Error("Unauthorized: Admin privileges required.");
  }

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const matches = rawInput.match(emailRegex) || [];
  const uniqueEmails = Array.from(new Set(matches.map((e) => e.toLowerCase().trim())));

  if (uniqueEmails.length === 0) {
    return [];
  }

  const existingLeads: Profile[] = JSON.parse(localStorage.getItem("pathivo_creator_leads") || "[]");
  const existingMap = new Map<string, Profile>();
  existingLeads.forEach((p) => existingMap.set(p.email.toLowerCase().trim(), p));

  const importedProfiles: Profile[] = [];

  for (const email of uniqueEmails) {
    const existing = existingMap.get(email);
    const newProfile: Profile = {
      id: existing?.id || "imported-" + Math.random().toString(36).substring(2, 9),
      email,
      name: email.split("@")[0],
      role: "student",
      track: assignedTrack,
      goal: "Scale personal brand & monetize",
      time_commitment: "5-15",
      experience_level: "Beginner",
      status: "Supabase User",
      source: "Supabase Import",
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    existingMap.set(email, newProfile);
    importedProfiles.push(newProfile);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.from("profiles").upsert(
          {
            id: newProfile.id,
            email: newProfile.email,
            name: newProfile.name,
            track: newProfile.track,
            goal: newProfile.goal,
            time_commitment: newProfile.time_commitment,
            experience_level: newProfile.experience_level,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "email" }
        );
      } catch {
        // ignore
      }
    }
  }

  const allUpdated = Array.from(existingMap.values());
  try {
    localStorage.setItem("pathivo_creator_leads", JSON.stringify(allUpdated));
    window.dispatchEvent(new Event("pathivo_profile_updated"));
  } catch {
    // ignore
  }

  return importedProfiles;
}

export async function getAllProfiles(): Promise<Profile[]> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) {
    return [];
  }

  const profileMap = new Map<string, Profile>();

  // 1. Call admin-guarded RPC get_all_registered_users
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc("get_all_registered_users");
    if (!rpcError && rpcData && Array.isArray(rpcData)) {
      rpcData.forEach((u: any) => {
        const emailVal = (u.email || "").toLowerCase().trim();
        if (emailVal) {
          profileMap.set(emailVal, {
            id: u.id,
            email: emailVal,
            name: u.name || emailVal.split("@")[0],
            role: u.role || "student",
            track: u.track || "AI & Virtual Influencers",
            goal: u.goal || "Scale personal brand & monetize",
            time_commitment: u.time_commitment || "5-15",
            experience_level: u.experience_level || "Beginner",
            status: "Registered",
            source: "Supabase DB",
            created_at: u.created_at || new Date().toISOString(),
            last_sign_in_at: u.last_sign_in_at,
          });
        }
      });
    }
  } catch {
    // RPC not yet installed in Supabase
  }

  // 2. Fetch from Supabase profiles table (RLS enforces admin access)
  try {
    let { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      const retry = await supabase.from("profiles").select("*");
      data = retry.data;
    }

    if (data && Array.isArray(data)) {
      data.forEach((p: any) => {
        const emailVal = (p.email || p.user_email || "").toLowerCase().trim();
        if (emailVal) {
          const existing = profileMap.get(emailVal);
          profileMap.set(emailVal, {
            id: p.id || existing?.id,
            email: emailVal,
            name: p.name || existing?.name || emailVal.split("@")[0],
            role: p.role || existing?.role || "student",
            track: p.track || p.track_slug || existing?.track || "AI & Virtual Influencers",
            goal: p.goal || existing?.goal || "Build personal brand & monetize",
            time_commitment: p.time_commitment || p.commitment || existing?.time_commitment || "5-15",
            experience_level: p.experience_level || p.experience || existing?.experience_level || "Beginner",
            status: "Active Learner",
            source: "Supabase Profiles",
            created_at: p.created_at || existing?.created_at || new Date().toISOString(),
            updated_at: p.updated_at,
          });
        }
      });
    }
  } catch (err) {
    console.warn("Could not fetch profiles from Supabase:", err);
  }

  // 3. Check Supabase feedback table for learners
  try {
    const { data: fbData } = await supabase.from("feedback").select("*");
    if (fbData && Array.isArray(fbData)) {
      fbData.forEach((fb: any) => {
        const emailVal = (fb.user_email || fb.email || "").toLowerCase().trim();
        if (emailVal && !profileMap.has(emailVal)) {
          profileMap.set(emailVal, {
            id: fb.user_id || `fb-${Math.random().toString(36).substring(2, 8)}`,
            email: emailVal,
            name: emailVal.split("@")[0],
            role: "student",
            track: fb.track_title || fb.track_slug || "AI & Virtual Influencers",
            goal: "Active Learner (Feedback Submitted)",
            time_commitment: "5-15",
            experience_level: "Intermediate",
            status: "Feedback Submitter",
            source: "Supabase Feedback",
            created_at: fb.created_at || new Date().toISOString(),
          });
        }
      });
    }
  } catch {
    // ignore
  }

  // 4. Check newsletter subscribers
  try {
    const { data: newsData } = await supabase.from("newsletter_subscribers").select("*");
    if (newsData && Array.isArray(newsData)) {
      newsData.forEach((ns: any) => {
        const emailVal = (ns.email || "").toLowerCase().trim();
        if (emailVal && !profileMap.has(emailVal)) {
          profileMap.set(emailVal, {
            id: ns.id || `news-${Math.random().toString(36).substring(2, 8)}`,
            email: emailVal,
            name: emailVal.split("@")[0],
            role: "student",
            track: "AI & Virtual Influencers",
            goal: "Newsletter Subscriber",
            time_commitment: "5-15",
            experience_level: "Beginner",
            status: "Subscribed",
            source: "Newsletter",
            created_at: ns.created_at || new Date().toISOString(),
          });
        }
      });
    }
  } catch {
    // ignore
  }

  // 5. Merge any admin-imported leads cached locally
  try {
    const localLeads = JSON.parse(localStorage.getItem("pathivo_creator_leads") || "[]");
    localLeads.forEach((p: any) => {
      const emailVal = (p.email || "").toLowerCase().trim();
      if (emailVal && !profileMap.has(emailVal)) {
        profileMap.set(emailVal, {
          ...p,
          email: emailVal,
          track: p.track || "AI & Virtual Influencers",
          role: p.role === "admin" ? "admin" : "student",
        } as Profile);
      }
    });
  } catch {
    // ignore
  }

  return Array.from(profileMap.values()).sort((a, b) => {
    if (a.role === "admin" && b.role !== "admin") return -1;
    if (b.role === "admin" && a.role !== "admin") return 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

export async function getAllFeedbacks(): Promise<FeedbackEntry[]> {
  const isAdmin = await verifyCallerIsAdmin();
  if (!isAdmin || !isSupabaseConfigured || !supabase) {
    return [];
  }

  const feedbacks: FeedbackEntry[] = [];
  const seenKeys = new Set<string>();

  try {
    const { data, error } = await supabase
      .from("feedback")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data && Array.isArray(data)) {
      data.forEach((fb: any) => {
        const key = `${fb.user_email}-${fb.created_at}`;
        seenKeys.add(key);
        feedbacks.push({
          id: fb.id,
          user_id: fb.user_id,
          user_email: fb.user_email || "Anonymous",
          track_slug: fb.track_slug,
          track_title: fb.track_title || "Pathivo",
          rating: typeof fb.rating === "number" ? fb.rating : 5,
          priority: fb.priority,
          pacing: fb.pacing,
          comments: fb.comments,
          metadata: fb.metadata,
          created_at: fb.created_at || new Date().toISOString(),
        });
      });
    }
  } catch (err) {
    console.warn("Could not fetch feedback from Supabase:", err);
  }

  return feedbacks.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}
