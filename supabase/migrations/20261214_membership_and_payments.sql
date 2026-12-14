-- =================================================================
-- Pathivo Membership, Paywall, One-Time Payments & Entitlements
-- Non-destructive, idempotent Supabase PostgreSQL migration
-- =================================================================

create extension if not exists pgcrypto;

-- 1. Configurable Membership Plans (Price & Currency configurable via DB/Admin)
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

-- Seed Free & Lifetime Premium plans without overwriting admin-customized pricing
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
    '[
      "Access to starter curated tracks and lessons",
      "Embedded YouTube video playback across lessons",
      "Starter lesson notes and progress tracking",
      "Cross-device learning progress sync"
    ]'::jsonb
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
    '[
      "Full curated curriculum notes, prompts, and templates",
      "Interactive lesson quizzes & completion roadmaps",
      "Private Pathivo Creator Community access",
      "Full Creator Learning Resources & prompt packs",
      "Curated Creator Opportunities & brand briefs",
      "All future Lifetime Premium feature releases"
    ]'::jsonb
  )
on conflict (id) do nothing;

-- 2. User Memberships (Strictly 1 row per user, protected from client escalation)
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

create index if not exists memberships_user_id_idx on public.memberships(user_id);
create index if not exists memberships_tier_status_idx on public.memberships(tier, status);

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

-- Backfill Free memberships for all existing users non-destructively
insert into public.memberships (user_id, plan_id, tier, status, is_lifetime)
select u.id, 'plan-free', 'free', 'active', false
from auth.users u
on conflict (user_id) do nothing;

-- Defense-in-depth trigger preventing non-admin/non-service writes to memberships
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

-- Safe RPC for authenticated user to ensure their own Free row exists (never grants Premium)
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

-- 3. SQL Helper for Premium Access Checks across RLS and RPCs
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
    select 1
    from public.memberships m
    where m.user_id = target_uid
      and m.tier = 'premium'
      and m.status = 'active'
  );
end;
$$;

-- 4. One-Time Payments Table (Verified strictly server-side; read-only for owner)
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

create index if not exists payments_user_id_idx on public.payments(user_id);
create index if not exists payments_reference_idx on public.payments(reference);
create index if not exists payments_status_idx on public.payments(status);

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

-- 5. Membership Audit Logs (Admin & Server verified trail)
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

-- 6. Configurable Track & Lesson Access Matrix (Without duplicating lessons)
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

-- 7. Learning Resources Library (Protected via RLS)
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
  using (
    is_published = true and (
      access_tier = 'free'
      or public.has_premium_access()
    )
    or public.is_admin()
    or auth.role() = 'service_role'
  );

drop policy if exists "Admins manage resources" on public.resources;
create policy "Admins manage resources"
  on public.resources for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.resources (id, title, description, category, resource_type, url, track_slug, access_tier)
values
  (
    'res-ai-starter-checklist',
    'AI Persona Identity Starter Sheet',
    'Define your virtual creator backstory, visual anchors, and disclosure checklist before generating assets.',
    'AI Influencers',
    'guide',
    'https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking',
    'ai-virtual-influencers',
    'free'
  ),
  (
    'res-character-board-template',
    'Canva 1920x1080 Multi-Angle Character Board Template',
    'Ready-to-duplicate layout for organizing front, side, and 3/4 reference sheets to lock facial geometry.',
    'Character Design',
    'template',
    'https://www.canva.com',
    'ai-virtual-influencers',
    'premium'
  ),
  (
    'res-prompt-vault-2026',
    'Photorealistic AI Influencer Prompt & Scene Swap Vault',
    '25 structured lighting, camera-lens, and dual-reference scene swap prompt blueprints for Claude & Flow.',
    'Prompt Engineering',
    'prompt_pack',
    'https://claude.ai',
    'ai-virtual-influencers',
    'premium'
  ),
  (
    'res-ugc-brand-pitch-kit',
    'UGC Brand Outreach & Rate Card Kit',
    'Inbound deal filtering checklist, 15-20% retainer rate sheet structure, and cold brand email scripts.',
    'Monetization',
    'toolkit',
    'https://notion.so',
    'ai-virtual-influencers',
    'premium'
  ),
  (
    'res-youtube-high-rpm-matrix',
    'High-RPM Faceless Niche & Retention Script Matrix',
    'Curated breakdown of finance, AI, and documentary CPM benchmarks paired with hook retention outlines.',
    'YouTube Automation',
    'toolkit',
    'https://youtube.com/creators',
    'youtube-automation',
    'premium'
  )
on conflict (id) do nothing;

-- 8. Creator Opportunities Board (Protected via RLS)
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
  using (
    is_published = true and (
      access_tier = 'free'
      or public.has_premium_access()
    )
    or public.is_admin()
    or auth.role() = 'service_role'
  );

drop policy if exists "Admins manage opportunities" on public.opportunities;
create policy "Admins manage opportunities"
  on public.opportunities for all
  using (public.is_admin() or auth.role() = 'service_role')
  with check (public.is_admin() or auth.role() = 'service_role');

insert into public.opportunities (id, title, company, category, compensation, location, description, apply_url, access_tier)
values
  (
    'opp-starter-portfolio-challenge',
    'Pathivo Creator Showcase Submission',
    'Pathivo Creator Network',
    'collaboration',
    'Featured Portfolio Placement',
    'Remote (Global)',
    'Submit your first consistent AI character sheet or short-form edit to receive peer showcase placement.',
    '/support',
    'free'
  ),
  (
    'opp-ai-ugc-retainer',
    'AI Product Reel & Lifestyle Ad Creator',
    'Direct-to-Consumer Skincare Partner',
    'retainer',
    '$600 – $1,200 / campaign',
    'Remote (Global)',
    'Produce 8 vertical AI-assisted UGC reels showcasing seasonal skincare routines with consistent brand aesthetic.',
    'https://www.pathivo.com/support',
    'premium'
  ),
  (
    'opp-podcast-clip-retainer',
    'Weekly Long-Form Podcast Short-Form Clipper',
    'Founder Stories Network',
    'retainer',
    '$500 / month + view bonus',
    'Remote (US / EU / Global)',
    'Cut 15 vertical TikTok, Reels, and Shorts weekly with dynamic retention pacing and clean typographic captions.',
    'https://www.pathivo.com/support',
    'premium'
  ),
  (
    'opp-faceless-script-partner',
    'Documentary Script & Retention Editor Collaboration',
    'Horizon Media Labs',
    'bounty',
    '$180 per 10-min video',
    'Remote (Global)',
    'Collaborate on high-retention faceless YouTube documentary packages covering emerging AI hardware and creator business.',
    'https://www.pathivo.com/support',
    'premium'
  )
on conflict (id) do nothing;

-- 9. Private Community Config + Server-Gated RPC (Invite link hidden from Free users)
create table if not exists public.community_config (
  id text primary key default 'default',
  community_name text not null default 'Pathivo Private Creator Community',
  invite_url text not null default 'https://discord.gg',
  welcome_message text not null default 'Connect with fellow creators, share AI renders, get portfolio critiques, and catch live briefs.',
  channels_json jsonb not null default '[
    {"name": "#ai-character-critiques", "topic": "Share reference sheets and get feedback on facial consistency"},
    {"name": "#clipping-breakdowns", "topic": "Retention hooks, pacing reviews, and campaign wins"},
    {"name": "#opportunities-alerts", "topic": "Real-time notifications when new creator briefs drop"},
    {"name": "#accountability-wins", "topic": "Weekly sprint check-ins and shipped portfolio pieces"}
  ]'::jsonb,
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

insert into public.community_config (id)
values ('default')
on conflict (id) do nothing;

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
    return jsonb_build_object(
      'has_access', false,
      'community_name', coalesce(cfg.community_name, 'Pathivo Private Creator Community'),
      'invite_url', null,
      'channels', '[]'::jsonb
    );
  end if;

  return jsonb_build_object(
    'has_access', true,
    'community_name', coalesce(cfg.community_name, 'Pathivo Private Creator Community'),
    'welcome_message', coalesce(cfg.welcome_message, ''),
    'invite_url', coalesce(cfg.invite_url, 'https://discord.gg'),
    'channels', coalesce(cfg.channels_json, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_community_access() from public, anon;
grant execute on function public.get_community_access() to authenticated;

-- 10. Update handle_new_user() to also initialize Free membership automatically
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

  insert into public.memberships (user_id, plan_id, tier, status, is_lifetime)
  values (new.id, 'plan-free', 'free', 'active', false)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- 11. Admin RPCs for Membership & Payment Management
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

  insert into public.memberships (
    user_id,
    plan_id,
    tier,
    status,
    is_lifetime,
    activated_at,
    granted_by_admin,
    notes,
    updated_at
  )
  values (
    target_user_id,
    case when clean_tier = 'premium' then 'plan-lifetime-premium' else 'plan-free' end,
    clean_tier,
    'active',
    clean_tier = 'premium',
    case when clean_tier = 'premium' then timezone('utc'::text, now()) else null end,
    auth.uid(),
    note,
    timezone('utc'::text, now())
  )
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
  values (
    target_user_id,
    auth.uid(),
    case when clean_tier = 'premium' then 'admin_grant_premium' else 'admin_set_free' end,
    jsonb_build_object('tier', clean_tier, 'note', note)
  );

  return rec;
end;
$$;

revoke all on function public.admin_set_user_membership(uuid, text, text) from public, anon;
grant execute on function public.admin_set_user_membership(uuid, text, text) to authenticated;
