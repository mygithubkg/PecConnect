create extension if not exists pgcrypto;
create extension if not exists vector with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create type public.app_role as enum ('member', 'moderator', 'admin');
create type public.member_type as enum ('student', 'alumni');
create type public.alumni_category as enum ('recent_alumni', 'established_alumni', 'entrepreneur');
create type public.account_status as enum ('active', 'suspended', 'banned');
create type public.visibility_level as enum ('only_me', 'verified_members', 'public_to_verified');

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  headline text,
  bio text,
  member_type public.member_type,
  alumni_category public.alumni_category,
  branch text,
  degree text,
  admission_year integer,
  graduation_year integer,
  current_year integer,
  roll_number text,
  current_company text,
  "current_role" text,
  industry text,
  phone text,
  city text,
  country text,
  skills text[] not null default '{}',
  interests text[] not null default '{}',
  linkedin_url text,
  is_verified boolean not null default false,
  verification_method text check (verification_method in ('pec_email', 'google_domain', 'manual_review', 'admin')),
  verified_at timestamptz,
  role public.app_role not null default 'member',
  status public.account_status not null default 'active',
  onboarding_completed boolean not null default false,
  last_seen_at timestamptz,
  reputation_points integer not null default 0 check (reputation_points >= 0),
  search_vector tsvector not null default ''::tsvector,
  embedding extensions.vector(1536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (admission_year is null or admission_year between 1950 and 2100),
  check (graduation_year is null or graduation_year between 1950 and 2100),
  check (current_year is null or current_year between 1 and 8),
  check (member_type is distinct from 'alumni' or graduation_year is not null),
  check (member_type is distinct from 'student' or current_year is not null or onboarding_completed = false)
);

create or replace function public.update_profile_search_vector()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.search_vector := to_tsvector(
    'simple'::regconfig,
    coalesce(new.full_name, '') || ' ' || coalesce(new.headline, '') || ' ' ||
    coalesce(new.bio, '') || ' ' || coalesce(new.current_company, '') || ' ' ||
    coalesce(new."current_role", '') || ' ' || coalesce(new.branch, '') || ' ' ||
    array_to_string(new.skills, ' ')
  );
  return new;
end;
$$;

create trigger profiles_update_search_vector
  before insert or update of full_name, headline, bio, current_company, "current_role", branch, skills
  on public.profiles
  for each row execute function public.update_profile_search_vector();

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;
  insert into public.privacy_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create table public.privacy_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email_visibility public.visibility_level not null default 'only_me',
  phone_visibility public.visibility_level not null default 'only_me',
  linkedin_url_visibility public.visibility_level not null default 'verified_members',
  company_visibility public.visibility_level not null default 'verified_members',
  roll_number_visibility public.visibility_level not null default 'only_me' check (roll_number_visibility = 'only_me'),
  city_visibility public.visibility_level not null default 'verified_members',
  profile_discoverable boolean not null default true,
  open_to_mentoring boolean not null default false,
  open_to_referrals boolean not null default false,
  open_to_chat boolean not null default false,
  max_active_mentees integer not null default 3 check (max_active_mentees between 0 and 50),
  max_chat_requests_per_week integer not null default 5 check (max_chat_requests_per_week between 0 and 50),
  email_notifications boolean not null default true,
  push_notifications boolean not null default true,
  updated_at timestamptz not null default now()
);

create or replace function public.derive_alumni_category()
returns trigger language plpgsql as $$
begin
  if new.member_type = 'student' then
    new.alumni_category = null;
  elsif new.member_type = 'alumni' and new.alumni_category is distinct from 'entrepreneur' then
    new.alumni_category = case
      when new.graduation_year >= extract(year from now())::integer - 2
        then 'recent_alumni'::public.alumni_category
      else 'established_alumni'::public.alumni_category
    end;
  end if;
  return new;
end;
$$;
create trigger profiles_derive_alumni_category
  before insert or update of member_type, graduation_year, alumni_category on public.profiles
  for each row execute function public.derive_alumni_category();

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_type text not null check (document_type in ('terms', 'privacy')),
  version text not null,
  accepted_at timestamptz not null default now(),
  ip inet,
  unique (user_id, document_type, version)
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null,
  roll_number text not null,
  degree text not null,
  branch text not null,
  admission_year integer not null,
  graduation_year integer not null,
  proof_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (admission_year between 1950 and 2100),
  check (graduation_year between admission_year and 2100),
  check (proof_path is null or proof_path like user_id::text || '/%')
);

create table public.email_otps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts between 0 and 5),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_otps_user_email_created_idx on public.email_otps(user_id, email, created_at desc);
create unique index verification_one_pending_per_user_idx
  on public.verification_requests(user_id) where status = 'pending';

create or replace function public.consume_email_otp(p_user_id uuid, p_email text, p_code_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare otp public.email_otps%rowtype;
begin
  select * into otp from public.email_otps
  where user_id = p_user_id and email = lower(p_email) and consumed_at is null
    and expires_at > now() and attempts < 5
  order by created_at desc limit 1 for update;
  if not found then return false; end if;
  if otp.code_hash <> p_code_hash then
    update public.email_otps set attempts = attempts + 1 where id = otp.id;
    return false;
  end if;
  update public.email_otps set consumed_at = now() where id = otp.id;
  return true;
end;
$$;
revoke all on function public.consume_email_otp(uuid, text, text) from public, anon, authenticated;
grant execute on function public.consume_email_otp(uuid, text, text) to service_role;

create or replace function public.verify_profile_with_otp(p_user_id uuid, p_email text, p_ip inet)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set is_verified = true, verification_method = 'pec_email', verified_at = now()
  where id = p_user_id;
  if not found then raise exception 'Profile not found'; end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata, ip)
  values (p_user_id, 'verification.approved', 'profile', p_user_id,
    jsonb_build_object('method', 'pec_email', 'email_domain', split_part(lower(p_email), '@', 2)), p_ip);
end;
$$;
revoke all on function public.verify_profile_with_otp(uuid, text, inet) from public, anon, authenticated;
grant execute on function public.verify_profile_with_otp(uuid, text, inet) to service_role;

create or replace function public.verify_profile_with_google(p_user_id uuid, p_email text, p_ip inet)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
  set is_verified = true, verification_method = 'pec_email', verified_at = now()
  where id = p_user_id;
  if not found then raise exception 'Profile not found'; end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata, ip)
  values (p_user_id, 'verification.approved', 'profile', p_user_id,
    jsonb_build_object('method', 'google_domain', 'email_domain', split_part(lower(p_email), '@', 2)), p_ip);
end;
$$;
revoke all on function public.verify_profile_with_google(uuid, text, inet) from public, anon, authenticated;
grant execute on function public.verify_profile_with_google(uuid, text, inet) to service_role;

create or replace function public.review_verification_request(
  p_request_id uuid, p_actor_id uuid, p_action text, p_reason text, p_ip inet
)
returns public.verification_requests language plpgsql security definer set search_path = '' as $$
declare request_row public.verification_requests%rowtype;
begin
  if p_action not in ('approved', 'rejected') then raise exception 'Invalid decision'; end if;
  update public.verification_requests
  set status = p_action, decision_reason = nullif(p_reason, ''), reviewed_by = p_actor_id, reviewed_at = now()
  where id = p_request_id and status = 'pending'
  returning * into request_row;
  if not found then raise exception 'Pending verification request not found'; end if;

  if p_action = 'approved' then
    update public.profiles
    set full_name = request_row.full_name, roll_number = request_row.roll_number, degree = request_row.degree,
      branch = request_row.branch, admission_year = request_row.admission_year,
      graduation_year = request_row.graduation_year, member_type = 'alumni',
      alumni_category = case when request_row.graduation_year >= extract(year from now())::integer - 2
        then 'recent_alumni'::public.alumni_category else 'established_alumni'::public.alumni_category end,
      is_verified = true, verification_method = 'manual_review', verified_at = now()
    where id = request_row.user_id;
  end if;

  insert into public.notifications (user_id, type, payload)
  values (request_row.user_id, 'verification_decision',
    jsonb_build_object('status', p_action, 'reason', nullif(p_reason, '')));
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata, ip)
  values (p_actor_id, 'verification.' || p_action, 'verification_request', p_request_id,
    jsonb_build_object('user_id', request_row.user_id, 'reason', nullif(p_reason, '')), p_ip);
  return request_row;
end;
$$;
revoke all on function public.review_verification_request(uuid, uuid, text, text, inet) from public, anon, authenticated;
grant execute on function public.review_verification_request(uuid, uuid, text, text, inet) to service_role;

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  type text not null check (type in ('general', 'branch', 'batch', 'placements', 'startups', 'custom')),
  visibility text not null default 'verified_members' check (visibility in ('verified_members', 'private')),
  created_by uuid references public.profiles(id) on delete set null,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'moderator', 'owner')),
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create or replace function public.is_community_member(p_community_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.community_members cm
    where cm.community_id = p_community_id and cm.user_id = auth.uid()
  );
$$;
revoke all on function public.is_community_member(uuid) from public, anon;
grant execute on function public.is_community_member(uuid) to authenticated, service_role;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) between 1 and 20000),
  tags text[] not null default '{}',
  is_anonymous boolean not null default false,
  status text not null default 'open' check (status in ('open', 'answered', 'closed', 'hidden')),
  accepted_answer_id uuid,
  view_count integer not null default 0 check (view_count >= 0),
  search_vector tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.update_post_search_vector()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.search_vector := to_tsvector(
    'simple'::regconfig,
    coalesce(new.title, '') || ' ' || coalesce(new.body, '') || ' ' || array_to_string(new.tags, ' ')
  );
  return new;
end;
$$;
create trigger posts_update_search_vector
  before insert or update of title, body, tags on public.posts
  for each row execute function public.update_post_search_vector();
create index posts_search_idx on public.posts using gin(search_vector);
create index posts_community_created_idx on public.posts(community_id, created_at desc);
create or replace function public.reject_duplicate_post()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.posts p
    where p.author_id = new.author_id and p.id is distinct from new.id and p.created_at >= now() - interval '10 minutes'
      and extensions.similarity(lower(p.title || ' ' || p.body), lower(new.title || ' ' || new.body)) >= 0.85
  ) then
    raise exception using errcode = '23514', message = 'Duplicate post content';
  end if;
  return new;
end;
$$;
create trigger posts_reject_duplicate before insert on public.posts
  for each row execute function public.reject_duplicate_post();

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 10000),
  is_accepted boolean not null default false,
  helpful_count integer not null default 0 check (helpful_count >= 0),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.posts add constraint posts_accepted_answer_fk
  foreign key (accepted_answer_id) references public.comments(id) on delete set null;

create or replace function public.accept_post_answer(p_actor_id uuid, p_post_id uuid, p_comment_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.posts where id = p_post_id and author_id = p_actor_id and status in ('open', 'answered')
  ) then raise exception 'Post not found'; end if;
  if not exists (
    select 1 from public.comments where id = p_comment_id and post_id = p_post_id and status = 'visible'
  ) then raise exception 'Comment not found'; end if;
  update public.comments set is_accepted = (id = p_comment_id) where post_id = p_post_id;
  update public.posts set accepted_answer_id = p_comment_id, status = 'answered' where id = p_post_id;
end;
$$;
revoke all on function public.accept_post_answer(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.accept_post_answer(uuid, uuid, uuid) to service_role;

create or replace function public.close_community_post(p_actor_id uuid, p_post_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.posts set status = 'closed'
  where id = p_post_id and author_id = p_actor_id and status in ('open', 'answered');
  if not found then raise exception 'Post not found or cannot be closed'; end if;
end;
$$;
revoke all on function public.close_community_post(uuid, uuid) from public, anon, authenticated;
grant execute on function public.close_community_post(uuid, uuid) to service_role;

create table public.helpful_marks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment_id uuid not null references public.comments(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comment_id)
);
create or replace function public.update_helpful_count()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.comments set helpful_count = helpful_count + 1 where id = new.comment_id;
    return new;
  end if;
  update public.comments set helpful_count = greatest(0, helpful_count - 1) where id = old.comment_id;
  return old;
end;
$$;
create trigger helpful_marks_count_insert after insert on public.helpful_marks
  for each row execute function public.update_helpful_count();
create trigger helpful_marks_count_delete after delete on public.helpful_marks
  for each row execute function public.update_helpful_count();

create table public.mentor_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  topics text[] not null default '{}',
  bio_for_mentoring text not null default '',
  session_length_minutes integer not null default 15 check (session_length_minutes between 10 and 180),
  timezone text not null default 'Asia/Kolkata',
  is_accepting_requests boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.mentor_profiles(user_id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_booked boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (mentor_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
);
create table public.weekly_availability_rules (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.mentor_profiles(user_id) on delete cascade,
  day_of_week integer not null check (day_of_week between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  timezone text not null default 'Asia/Kolkata',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
alter table public.availability_slots add column rule_id uuid
  references public.weekly_availability_rules(id) on delete set null;

create or replace function public.clear_generated_slots_for_rule()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.availability_slots
  where rule_id = old.id and is_booked = false and starts_at > now();
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger weekly_rule_clear_generated
  before update or delete on public.weekly_availability_rules
  for each row execute function public.clear_generated_slots_for_rule();

create or replace function public.generate_weekly_availability(p_mentor_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  session_minutes integer;
  inserted_count integer;
  candidate record;
begin
  select session_length_minutes into session_minutes
  from public.mentor_profiles where user_id = p_mentor_id;
  if session_minutes is null then raise exception 'Mentor profile not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_mentor_id::text, 1));

  inserted_count := 0;
  for candidate in
    select r.id as rule_id, r.mentor_id,
      (slot_start at time zone r.timezone) as starts_at,
      ((slot_start + make_interval(mins => session_minutes)) at time zone r.timezone) as ends_at
    from public.weekly_availability_rules r
    cross join generate_series(
      current_date::timestamp,
      (current_date + interval '28 days')::timestamp,
      interval '1 day'
    ) as days(day_start)
    cross join lateral generate_series(
      day_start + r.starts_at,
      day_start + r.ends_at - make_interval(mins => session_minutes),
      make_interval(mins => session_minutes)
    ) as slots(slot_start)
    where r.mentor_id = p_mentor_id and r.active
      and extract(dow from day_start)::integer = r.day_of_week
      and (slot_start at time zone r.timezone) > now()
    order by starts_at
  loop
    if not exists (
      select 1 from public.availability_slots s
      where s.mentor_id = candidate.mentor_id
        and candidate.starts_at < s.ends_at and candidate.ends_at > s.starts_at
    ) then
      insert into public.availability_slots (mentor_id, starts_at, ends_at, rule_id)
      values (candidate.mentor_id, candidate.starts_at, candidate.ends_at, candidate.rule_id);
      inserted_count := inserted_count + 1;
    end if;
  end loop;
  return inserted_count;
end;
$$;
revoke all on function public.generate_weekly_availability(uuid) from public, anon, authenticated;
grant execute on function public.generate_weekly_availability(uuid) to service_role;
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  mentee_id uuid not null references public.profiles(id) on delete cascade,
  mentor_id uuid not null references public.mentor_profiles(user_id) on delete cascade,
  slot_id uuid not null references public.availability_slots(id) on delete restrict,
  topic text not null check (char_length(topic) between 1 and 160),
  message text not null default '' check (char_length(message) <= 3000),
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'declined', 'cancelled', 'completed', 'no_show')),
  meeting_link text,
  decline_reason text,
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '72 hours'),
  updated_at timestamptz not null default now(),
  check (mentee_id <> mentor_id)
);
create index bookings_mentee_status_idx on public.bookings(mentee_id, status);
create index bookings_expiry_idx on public.bookings(expires_at) where status = 'requested';
create unique index bookings_active_slot_unique_idx on public.bookings(slot_id)
  where status in ('requested', 'accepted');

create or replace function public.create_booking(
  p_mentee_id uuid, p_mentor_id uuid, p_slot_id uuid, p_topic text, p_message text
)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare
  slot_row public.availability_slots%rowtype;
  max_mentees integer;
  active_mentees integer;
  pending_count integer;
  booking_row public.bookings%rowtype;
begin
  if p_mentee_id = p_mentor_id then raise exception 'Cannot book yourself'; end if;

  select * into slot_row from public.availability_slots
  where id = p_slot_id and mentor_id = p_mentor_id for update;
  if not found or slot_row.is_booked or slot_row.starts_at <= now() then
    raise exception 'Slot is unavailable';
  end if;
  if not exists (
    select 1 from public.mentor_profiles mp
    join public.profiles p on p.id = mp.user_id
    join public.privacy_settings ps on ps.user_id = mp.user_id
    where mp.user_id = p_mentor_id and mp.is_accepting_requests
      and p.is_verified and p.status = 'active' and ps.open_to_mentoring
  ) then raise exception 'Mentor is unavailable'; end if;

  select max_active_mentees into max_mentees from public.privacy_settings where user_id = p_mentor_id;
  select count(distinct mentee_id) into active_mentees from public.bookings
  where mentor_id = p_mentor_id and status = 'accepted';
  if active_mentees >= coalesce(max_mentees, 0) then raise exception 'Mentor capacity reached'; end if;

  select count(*) into pending_count from public.bookings
  where mentee_id = p_mentee_id and status = 'requested' and expires_at > now();
  if pending_count >= 5 then raise exception 'Pending request limit reached'; end if;

  insert into public.bookings (mentee_id, mentor_id, slot_id, topic, message)
  values (p_mentee_id, p_mentor_id, p_slot_id, p_topic, p_message)
  returning * into booking_row;
  update public.availability_slots set is_booked = true where id = p_slot_id;
  insert into public.notifications (user_id, type, payload)
  values (p_mentor_id, 'booking_requested', jsonb_build_object('booking_id', booking_row.id, 'mentee_id', p_mentee_id));
  return booking_row;
end;
$$;
revoke all on function public.create_booking(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, uuid, text, text) to service_role;

create or replace function public.transition_booking(
  p_booking_id uuid, p_actor_id uuid, p_target_status text, p_reason text, p_meeting_link text
)
returns public.bookings language plpgsql security definer set search_path = '' as $$
declare
  booking_row public.bookings%rowtype;
  allowed boolean := false;
begin
  select * into booking_row from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'Booking not found'; end if;

  if booking_row.status = 'requested' and p_target_status in ('accepted', 'declined')
    and p_actor_id = booking_row.mentor_id then allowed := true; end if;
  if booking_row.status = 'requested' and p_target_status = 'cancelled'
    and p_actor_id = booking_row.mentee_id then allowed := true; end if;
  if booking_row.status = 'accepted' and p_target_status = 'cancelled'
    and p_actor_id in (booking_row.mentee_id, booking_row.mentor_id) then allowed := true; end if;
  if booking_row.status = 'accepted' and p_target_status in ('completed', 'no_show')
    and p_actor_id = booking_row.mentor_id then allowed := true; end if;
  if not allowed then raise exception 'Invalid booking transition'; end if;
  if p_target_status = 'declined' and length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Decline reason is required';
  end if;

  update public.bookings set status = p_target_status,
    decline_reason = case when p_target_status = 'declined' then p_reason else decline_reason end,
    meeting_link = coalesce(p_meeting_link, meeting_link)
  where id = p_booking_id returning * into booking_row;
  if p_target_status in ('declined', 'cancelled') then
    update public.availability_slots set is_booked = false where id = booking_row.slot_id;
  end if;
  insert into public.notifications (user_id, type, payload)
  values (
    case when p_actor_id = booking_row.mentor_id then booking_row.mentee_id else booking_row.mentor_id end,
    'booking_' || p_target_status,
    jsonb_build_object('booking_id', booking_row.id)
  );
  return booking_row;
end;
$$;
revoke all on function public.transition_booking(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.transition_booking(uuid, uuid, text, text, text) to service_role;

create or replace function public.expire_bookings()
returns integer language plpgsql security definer set search_path = '' as $$
declare expired_count integer;
begin
  with expired as (
    update public.bookings set status = 'cancelled'
    where status = 'requested' and expires_at <= now()
    returning id, slot_id, mentee_id, mentor_id
  ), released as (
    update public.availability_slots s set is_booked = false
    from expired e where s.id = e.slot_id
    returning s.id
  )
  select count(*) into expired_count from expired;
  return expired_count;
end;
$$;
revoke all on function public.expire_bookings() from public, anon, authenticated;
grant execute on function public.expire_bookings() to service_role;

create table public.mentor_reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 3000),
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  mentor_id uuid not null references public.mentor_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now()
);
create or replace function public.build_mentor_stats()
returns table (
  user_id uuid,
  average_rating numeric,
  sessions_completed bigint,
  response_rate numeric,
  helpful_answers bigint
) language sql stable security definer set search_path = '' as $$
  with booking_totals as (
    select b.mentor_id, count(*) as total,
      count(*) filter (where b.status = 'completed') as completed,
      count(*) filter (where b.status <> 'requested') as responded
    from public.bookings b group by b.mentor_id
  ), review_totals as (
    select r.mentor_id, round(avg(r.rating)::numeric, 2) as average_rating
    from public.mentor_reviews r group by r.mentor_id
  )
  select mp.user_id, rt.average_rating, coalesce(bt.completed, 0),
    case when coalesce(bt.total, 0) = 0 then 0 else round(bt.responded::numeric / bt.total, 2) end,
    (select count(*) from public.comments c where c.author_id = mp.user_id and c.status = 'visible' and c.helpful_count > 0)
  from public.mentor_profiles mp
  left join booking_totals bt on bt.mentor_id = mp.user_id
  left join review_totals rt on rt.mentor_id = mp.user_id
  where exists (select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active')
$$;
revoke all on function public.build_mentor_stats() from public, anon;
grant execute on function public.build_mentor_stats() to authenticated;

create table public.referral_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  company text not null,
  role_title text not null,
  location text,
  work_mode text,
  job_type text not null check (job_type in ('full_time', 'internship')),
  description text not null,
  eligibility jsonb not null default '{}'::jsonb,
  apply_method text not null check (apply_method in ('in_platform', 'external_link', 'email')),
  external_url text,
  deadline date,
  slots_available integer check (slots_available is null or slots_available >= 0),
  status text not null default 'open' check (status in ('open', 'closed', 'expired', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((apply_method <> 'external_link') or external_url is not null)
);
create index referral_posts_status_created_idx on public.referral_posts(status, created_at desc);

create table public.referral_applications (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.referral_posts(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 3000),
  resume_url text,
  status text not null default 'submitted'
    check (status in ('submitted', 'shortlisted', 'referred', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, applicant_id)
);
create or replace function public.limit_referral_applications()
returns trigger language plpgsql security definer set search_path = '' as $$
declare application_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.applicant_id::text, 0));
  if exists (select 1 from public.referral_posts r where r.id = new.post_id and r.author_id = new.applicant_id) then
    raise exception using errcode = '23514', message = 'Cannot apply to your own referral';
  end if;
  select count(*) into application_count from public.referral_applications a
  where a.applicant_id = new.applicant_id and a.created_at >= now() - interval '24 hours';
  if application_count >= 10 then
    raise exception using errcode = '23514', message = 'Daily referral application limit reached';
  end if;
  return new;
end;
$$;
create trigger referral_applications_daily_limit before insert on public.referral_applications
  for each row execute function public.limit_referral_applications();

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('user', 'post', 'comment', 'referral', 'profile')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harassment', 'fake_profile', 'inappropriate', 'scam', 'other')),
  details text not null default '' check (char_length(details) <= 5000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles(id),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_queue_idx on public.reports(status, created_at);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id),
  target_type text not null,
  target_id uuid not null,
  action text not null check (action in ('hide', 'restore', 'warn', 'suspend', 'ban', 'unban', 'revoke_verification')),
  reason text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications(user_id, created_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create or replace function public.create_community(
  p_name text, p_slug text, p_description text, p_type text, p_visibility text, p_created_by uuid
)
returns public.communities language plpgsql security definer set search_path = '' as $$
declare community_row public.communities%rowtype;
begin
  insert into public.communities (name, slug, description, type, visibility, created_by)
  values (p_name, p_slug, p_description, p_type, p_visibility, p_created_by)
  returning * into community_row;
  insert into public.community_members (community_id, user_id, role)
  values (community_row.id, p_created_by, 'owner');
  insert into public.audit_logs (actor_id, action, entity, entity_id)
  values (p_created_by, 'community.created', 'community', community_row.id);
  return community_row;
end;
$$;
revoke all on function public.create_community(text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_community(text, text, text, text, text, uuid) to service_role;

create table public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  moderation_action_id uuid not null references public.moderation_actions(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 3000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text,
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, moderation_action_id)
);

create table public.content_flags (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('post', 'comment')),
  content_id uuid not null,
  author_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (content_type, content_id, reason)
);

create or replace function public.apply_moderation_action(
  p_actor_id uuid, p_target_type text, p_target_id uuid, p_action text, p_reason text, p_expires_at timestamptz
)
returns public.moderation_actions language plpgsql security definer set search_path = '' as $$
declare
  actor_role public.app_role;
  target_owner uuid;
  target_row public.moderation_actions%rowtype;
begin
  select role into actor_role from public.profiles where id = p_actor_id and status = 'active';
  if actor_role is null or actor_role not in ('moderator', 'admin') then raise exception 'Moderator role required'; end if;
  if p_action in ('ban', 'unban', 'revoke_verification') and actor_role <> 'admin' then
    raise exception 'Administrator role required';
  end if;

  if p_target_type in ('profile', 'user') then
    target_owner := p_target_id;
    if p_action = 'suspend' then
      update public.profiles set status = 'suspended' where id = p_target_id;
    elsif p_action = 'ban' then
      update public.profiles set status = 'banned' where id = p_target_id;
    elsif p_action = 'unban' then
      update public.profiles set status = 'active' where id = p_target_id;
    elsif p_action = 'revoke_verification' then
      update public.profiles set is_verified = false, verification_method = null, verified_at = null where id = p_target_id;
    elsif p_action not in ('warn') then
      raise exception 'Action is not valid for profile targets';
    end if;
    if not exists (select 1 from public.profiles where id = p_target_id) then raise exception 'Target not found'; end if;
  elsif p_target_type = 'post' then
    select author_id into target_owner from public.posts where id = p_target_id;
    if p_action = 'hide' then update public.posts set status = 'hidden' where id = p_target_id;
    elsif p_action = 'restore' then update public.posts set status = 'open' where id = p_target_id and status = 'hidden';
    elsif p_action <> 'warn' then raise exception 'Action is not valid for post targets'; end if;
  elsif p_target_type = 'comment' then
    select author_id into target_owner from public.comments where id = p_target_id;
    if p_action = 'hide' then update public.comments set status = 'hidden' where id = p_target_id;
    elsif p_action = 'restore' then update public.comments set status = 'visible' where id = p_target_id and status = 'hidden';
    elsif p_action <> 'warn' then raise exception 'Action is not valid for comment targets'; end if;
  elsif p_target_type = 'referral' then
    select author_id into target_owner from public.referral_posts where id = p_target_id;
    if p_action = 'hide' then update public.referral_posts set status = 'hidden' where id = p_target_id;
    elsif p_action = 'restore' then update public.referral_posts set status = 'open' where id = p_target_id and status = 'hidden';
    elsif p_action <> 'warn' then raise exception 'Action is not valid for referral targets'; end if;
  else
    raise exception 'Target type is invalid';
  end if;
  if target_owner is null then raise exception 'Target not found'; end if;

  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, expires_at)
  values (p_actor_id, p_target_type, p_target_id, p_action, p_reason, p_expires_at)
  returning * into target_row;
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
  values (p_actor_id, 'moderation.' || p_action, p_target_type, p_target_id,
    jsonb_build_object('reason', p_reason, 'expires_at', p_expires_at));
  if p_action in ('warn', 'suspend', 'ban', 'revoke_verification') then
    insert into public.notifications (user_id, type, payload)
    values (target_owner, 'moderation_action', jsonb_build_object('action', p_action, 'reason', p_reason));
  end if;
  return target_row;
end;
$$;
revoke all on function public.apply_moderation_action(uuid, text, uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_moderation_action(uuid, text, uuid, text, text, timestamptz) to service_role;

create or replace function public.change_user_role(p_actor_id uuid, p_target_id uuid, p_role public.app_role, p_ip inet)
returns void language plpgsql security definer set search_path = '' as $$
declare old_role public.app_role;
begin
  if not exists (select 1 from public.profiles where id = p_actor_id and role = 'admin' and status = 'active') then
    raise exception 'Administrator role required';
  end if;
  select role into old_role from public.profiles where id = p_target_id for update;
  if not found then raise exception 'User not found'; end if;
  update public.profiles set role = p_role where id = p_target_id;
  insert into public.audit_logs (actor_id, action, entity, entity_id, metadata, ip)
  values (p_actor_id, 'user.role_changed', 'profile', p_target_id,
    jsonb_build_object('old_role', old_role, 'new_role', p_role), p_ip);
end;
$$;
revoke all on function public.change_user_role(uuid, uuid, public.app_role, inet) from public, anon, authenticated;
grant execute on function public.change_user_role(uuid, uuid, public.app_role, inet) to service_role;

do $$
declare table_name text;
begin
  foreach table_name in array array[
    'profiles', 'privacy_settings', 'verification_requests', 'communities', 'posts',
    'comments', 'mentor_profiles', 'bookings', 'referral_posts',
    'referral_applications', 'reports'
  ] loop
    execute format('create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()', table_name, table_name);
  end loop;
end;
$$;

alter table public.profiles enable row level security;
alter table public.privacy_settings enable row level security;
alter table public.consents enable row level security;
alter table public.verification_requests enable row level security;
alter table public.email_otps enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.helpful_marks enable row level security;
alter table public.mentor_profiles enable row level security;
alter table public.availability_slots enable row level security;
alter table public.weekly_availability_rules enable row level security;
alter table public.bookings enable row level security;
alter table public.mentor_reviews enable row level security;
alter table public.referral_posts enable row level security;
alter table public.referral_applications enable row level security;
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.moderation_appeals enable row level security;
alter table public.content_flags enable row level security;

create policy "profiles_select_self" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles_update_self" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert on public.profiles from authenticated;
revoke select on public.profiles from authenticated;
grant select (id, full_name, avatar_url, headline, bio, member_type, alumni_category, branch, degree, admission_year,
  graduation_year, current_year, current_company, "current_role", industry, city, country, skills, interests,
  linkedin_url, is_verified, verification_method, verified_at, role, status, onboarding_completed, last_seen_at,
  reputation_points, search_vector, created_at, updated_at) on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, headline, bio, member_type, branch, degree, admission_year, graduation_year,
  current_year, current_company, "current_role", industry, city, country, skills, interests, linkedin_url,
  onboarding_completed, last_seen_at) on public.profiles to authenticated;

create policy "privacy_self" on public.privacy_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "consents_self_select" on public.consents for select to authenticated using (user_id = auth.uid());
create policy "consents_self_insert" on public.consents for insert to authenticated with check (user_id = auth.uid());
revoke insert on public.consents from authenticated;
grant insert (user_id, document_type, version) on public.consents to authenticated;
create policy "verification_self_select" on public.verification_requests for select to authenticated using (user_id = auth.uid());
create policy "verification_self_insert" on public.verification_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null and decision_reason is null);
create policy "otp_no_user_access" on public.email_otps for select to authenticated using (false);
create policy "otp_no_user_insert" on public.email_otps for insert to authenticated with check (false);

create policy "communities_verified_read" on public.communities for select to authenticated
  using (not is_archived and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
    and (visibility = 'verified_members' or public.is_community_member(id)));
create policy "community_members_read_verified" on public.community_members for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified)
    and (user_id = auth.uid() or exists (
      select 1 from public.communities c where c.id = community_id
        and c.visibility = 'verified_members' and not c.is_archived
    )));
create policy "community_members_self_join" on public.community_members for insert to authenticated
  with check (user_id = auth.uid() and role = 'member' and exists (
    select 1 from public.communities c where c.id = community_id and c.visibility = 'verified_members' and not c.is_archived
  ));
create policy "community_members_self_leave" on public.community_members for delete to authenticated using (user_id = auth.uid());

create policy "posts_verified_read" on public.posts for select to authenticated
  using (status <> 'hidden' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified)
    and exists (
      select 1 from public.communities c where c.id = community_id and not c.is_archived
          and (c.visibility = 'verified_members' or public.is_community_member(c.id))
    ));
create policy "posts_self_insert" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and exists (
    select 1 from public.community_members cm where cm.community_id = community_id and cm.user_id = auth.uid()
  ));
create policy "posts_self_update" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "posts_self_delete" on public.posts for delete to authenticated using (author_id = auth.uid());
revoke insert, update on public.posts from authenticated;
grant insert (community_id, author_id, title, body, tags, is_anonymous) on public.posts to authenticated;
grant update (title, body, tags, is_anonymous) on public.posts to authenticated;
create policy "comments_verified_read" on public.comments for select to authenticated
  using (status = 'visible' and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified)
    and exists (select 1 from public.posts post where post.id = public.comments.post_id and post.status <> 'hidden'));
create policy "comments_self_insert" on public.comments for insert to authenticated
  with check (author_id = auth.uid() and exists (
    select 1 from public.posts post where post.id = public.comments.post_id and post.status in ('open', 'answered')
  ));
create policy "comments_self_update" on public.comments for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "comments_self_delete" on public.comments for delete to authenticated using (author_id = auth.uid());
revoke insert, update on public.comments from authenticated;
grant insert (post_id, parent_id, author_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;
create policy "helpful_marks_self" on public.helpful_marks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and not exists (
    select 1 from public.comments c where c.id = comment_id and c.author_id = auth.uid()
  ));

create policy "mentor_profiles_read_verified" on public.mentor_profiles for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified));
create policy "mentor_profiles_self_write" on public.mentor_profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "availability_read_verified" on public.availability_slots for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified));
create policy "availability_mentor_write" on public.availability_slots for all to authenticated
  using (mentor_id = auth.uid()) with check (mentor_id = auth.uid());
create policy "weekly_rules_mentor_all" on public.weekly_availability_rules for all to authenticated
  using (mentor_id = auth.uid()) with check (mentor_id = auth.uid());
create policy "bookings_participant_read" on public.bookings for select to authenticated
  using (mentee_id = auth.uid() or mentor_id = auth.uid());
create policy "bookings_mentee_insert" on public.bookings for insert to authenticated
  with check (mentee_id = auth.uid() and mentee_id <> mentor_id);
revoke insert, update on public.bookings from authenticated;
create policy "reviews_verified_read" on public.mentor_reviews for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified));
create policy "reviews_mentee_insert" on public.mentor_reviews for insert to authenticated
  with check (reviewer_id = auth.uid() and exists (
    select 1 from public.bookings b where b.id = booking_id and b.mentee_id = auth.uid() and b.status = 'completed' and b.mentor_id = mentor_id
  ));
create policy "referrals_verified_read" on public.referral_posts for select to authenticated
  using (status in ('open', 'closed') and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified));
create policy "referrals_alumni_insert" on public.referral_posts for insert to authenticated
  with check (author_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.member_type = 'alumni'));
create policy "referrals_author_update" on public.referral_posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "referrals_author_delete" on public.referral_posts for delete to authenticated using (author_id = auth.uid());
revoke insert, update on public.referral_posts from authenticated;
grant insert (author_id, company, role_title, location, work_mode, job_type, description,
  eligibility, apply_method, external_url, deadline, slots_available) on public.referral_posts to authenticated;
grant update (company, role_title, location, work_mode, job_type, description,
  eligibility, apply_method, external_url, deadline, slots_available) on public.referral_posts to authenticated;
create policy "applications_participant_read" on public.referral_applications for select to authenticated
  using (applicant_id = auth.uid() or exists (select 1 from public.referral_posts r where r.id = post_id and r.author_id = auth.uid()));
create policy "applications_self_insert" on public.referral_applications for insert to authenticated
  with check (applicant_id = auth.uid() and status = 'submitted' and exists (
    select 1 from public.referral_posts r where r.id = post_id and r.status = 'open'
      and (r.deadline is null or r.deadline >= current_date)
  ));
create policy "applications_self_update" on public.referral_applications for update to authenticated
  using (applicant_id = auth.uid()) with check (applicant_id = auth.uid() and status = 'withdrawn');
create policy "applications_author_update" on public.referral_applications for update to authenticated
  using (exists (select 1 from public.referral_posts r where r.id = post_id and r.author_id = auth.uid()))
  with check (exists (select 1 from public.referral_posts r where r.id = post_id and r.author_id = auth.uid()));
revoke update on public.referral_applications from authenticated;
grant update (note, resume_url) on public.referral_applications to authenticated;

create policy "reports_self_insert" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and resolved_by is null and resolution_note is null);
create policy "reports_self_read" on public.reports for select to authenticated using (reporter_id = auth.uid());
create policy "moderation_no_user_access" on public.moderation_actions for select to authenticated using (false);
create policy "moderation_actions_self_read" on public.moderation_actions for select to authenticated
  using (target_id = auth.uid());
create policy "notifications_self" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "notifications_self_update" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "audit_logs_no_user_access" on public.audit_logs for select to authenticated using (false);
create policy "audit_logs_no_user_insert" on public.audit_logs for insert to authenticated with check (false);
create policy "appeals_self_read" on public.moderation_appeals for select to authenticated using (user_id = auth.uid());
create policy "appeals_self_insert" on public.moderation_appeals for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and resolved_by is null and resolved_at is null
    and exists (select 1 from public.moderation_actions a where a.id = moderation_action_id and a.target_id = auth.uid()));
create policy "content_flags_no_user_read" on public.content_flags for select to authenticated using (false);
create policy "content_flags_no_user_insert" on public.content_flags for insert to authenticated with check (false);

create view public.community_posts with (security_barrier = true) as
select p.id, p.community_id,
  case when not p.is_anonymous or p.author_id = auth.uid() or exists (
    select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.role in ('moderator', 'admin')
  ) then p.author_id else null end as author_id,
  p.title, p.body, p.tags, p.is_anonymous, p.status, p.accepted_answer_id,
  p.view_count, p.search_vector, p.created_at, p.updated_at
from public.posts p
where p.status <> 'hidden'
  and exists (select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active')
  and exists (
    select 1 from public.communities c where c.id = p.community_id and not c.is_archived
      and (c.visibility = 'verified_members' or exists (
        select 1 from public.community_members cm where cm.community_id = c.id and cm.user_id = auth.uid()
      ))
  );
grant select on public.community_posts to authenticated;
revoke select on public.posts from authenticated;
grant select (id, community_id, title, body, tags, is_anonymous, status, accepted_answer_id,
  view_count, search_vector, created_at, updated_at) on public.posts to authenticated;

create view public.member_directory with (security_barrier = true) as
select p.id, p.full_name, p.avatar_url, p.headline, p.bio, p.member_type, p.alumni_category, p.branch, p.degree,
  p.admission_year, p.graduation_year, p.current_year,
  case when p.id = auth.uid() or ps.company_visibility <> 'only_me' then p.current_company end as current_company,
  case when p.id = auth.uid() or ps.company_visibility <> 'only_me' then p."current_role" end as "current_role",
  p.industry,
  case when p.id = auth.uid() or ps.city_visibility <> 'only_me' then p.city end as city,
  p.country, p.skills, p.interests,
  case when p.id = auth.uid() or ps.linkedin_url_visibility <> 'only_me' then p.linkedin_url end as linkedin_url,
  p.search_vector, ps.open_to_mentoring, ps.open_to_referrals, ps.open_to_chat, p.created_at
from public.profiles p
join public.privacy_settings ps on ps.user_id = p.id
where p.is_verified and p.status = 'active' and ps.profile_discoverable
  and (
    p.id = auth.uid() or exists (
      select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'
    )
  );
grant select on public.member_directory to authenticated;
create view public.mentor_stats with (security_barrier = true) as
select * from public.build_mentor_stats();
grant select on public.mentor_stats to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-proofs', 'verification-proofs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
create policy "verification_proof_owner_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "verification_proof_admin_read" on storage.objects for select to authenticated
  using (bucket_id = 'verification-proofs' and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  ));
