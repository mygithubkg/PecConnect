create table public.experiences (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('placement', 'interview')),
  company text not null check (char_length(company) between 1 and 160),
  role_title text not null check (char_length(role_title) between 1 and 160),
  title text not null check (char_length(title) between 1 and 180),
  body text not null check (char_length(body) between 20 and 12000),
  tags text[] not null default '{}',
  is_anonymous boolean not null default false,
  helpful_count integer not null default 0 check (helpful_count >= 0),
  search_vector tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.update_experience_search_vector()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.search_vector := to_tsvector(
    'simple'::regconfig,
    coalesce(new.company, '') || ' ' || coalesce(new.role_title, '') || ' ' ||
    coalesce(new.title, '') || ' ' || coalesce(new.body, '') || ' ' || array_to_string(new.tags, ' ')
  );
  return new;
end;
$$;
create trigger experiences_update_search_vector
  before insert or update of company, role_title, title, body, tags on public.experiences
  for each row execute function public.update_experience_search_vector();
create index experiences_search_idx on public.experiences using gin(search_vector);
create index experiences_created_idx on public.experiences(created_at desc);

create table public.experience_helpful_marks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  experience_id uuid not null references public.experiences(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, experience_id)
);

create table public.startups (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  tagline text not null check (char_length(tagline) between 1 and 200),
  description text not null check (char_length(description) between 20 and 5000),
  industry text not null check (char_length(industry) between 1 and 100),
  stage text not null check (stage in ('idea', 'pre_seed', 'seed', 'series_a', 'growth', 'bootstrapped')),
  location text check (location is null or char_length(location) <= 120),
  website text check (website is null or char_length(website) <= 1000),
  looking_for text[] not null default '{}',
  is_listed boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (website is null or website ~ '^https://')
);
create index startups_listed_created_idx on public.startups(is_listed, created_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text not null check (char_length(description) between 1 and 10000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Asia/Kolkata',
  location text check (location is null or char_length(location) <= 200),
  meeting_url text check (meeting_url is null or char_length(meeting_url) <= 1000),
  capacity integer check (capacity is null or capacity between 1 and 10000),
  status text not null default 'published' check (status in ('published', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (meeting_url is null or meeting_url ~ '^https://')
);
create index events_upcoming_idx on public.events(status, starts_at);

create table public.event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('going', 'interested', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create table public.resume_review_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_id uuid references public.profiles(id) on delete set null,
  resume_path text not null,
  request_message text not null default '' check (char_length(request_message) <= 3000),
  status text not null default 'requested' check (status in ('requested', 'claimed', 'completed', 'cancelled')),
  feedback text check (feedback is null or char_length(feedback) between 20 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check (resume_path like requester_id::text || '/%'),
  check ((status = 'requested' and reviewer_id is null and feedback is null)
    or (status = 'claimed' and reviewer_id is not null and feedback is null)
    or (status = 'completed' and reviewer_id is not null and feedback is not null and completed_at is not null)
    or status = 'cancelled')
);
create index resume_review_queue_idx on public.resume_review_requests(status, created_at)
  where status = 'requested';
create index resume_review_requester_idx on public.resume_review_requests(requester_id, created_at desc);
create index resume_review_reviewer_idx on public.resume_review_requests(reviewer_id, created_at desc);

create table public.reputation_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null,
  source_id uuid not null,
  points integer not null check (points > 0),
  created_at timestamptz not null default now(),
  unique (event_type, source_id)
);
create index reputation_events_period_idx on public.reputation_events(created_at desc, user_id);

create table public.badge_catalog (
  code text primary key,
  title text not null,
  description text not null,
  points_required integer not null check (points_required > 0),
  sort_order integer not null unique
);
create table public.profile_badges (
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_code text not null references public.badge_catalog(code) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_code)
);

insert into public.badge_catalog (code, title, description, points_required, sort_order) values
  ('contributor', 'PEC Contributor', 'Earned 100 reputation points by sharing helpful knowledge.', 100, 1),
  ('community_builder', 'Community Builder', 'Earned 500 reputation points through sustained community participation.', 500, 2),
  ('campus_ambassador', 'PEC Ambassador', 'Earned 1,000 reputation points by helping the PEC community thrive.', 1000, 3)
on conflict (code) do update set
  title = excluded.title,
  description = excluded.description,
  points_required = excluded.points_required,
  sort_order = excluded.sort_order;

create or replace function public.award_reputation(
  p_user_id uuid, p_event_type text, p_source_id uuid, p_points integer
)
returns void language plpgsql security definer set search_path = '' as $$
declare updated_points integer;
begin
  if p_points <= 0 or p_points > 100 then raise exception 'Invalid reputation award'; end if;
  insert into public.reputation_events (user_id, event_type, source_id, points)
  values (p_user_id, p_event_type, p_source_id, p_points)
  on conflict (event_type, source_id) do nothing;
  if not found then return; end if;

  update public.profiles set reputation_points = reputation_points + p_points
  where id = p_user_id returning reputation_points into updated_points;
  if not found then raise exception 'Profile not found'; end if;

  insert into public.profile_badges (user_id, badge_code)
  select p_user_id, code from public.badge_catalog
  where points_required <= updated_points
  on conflict (user_id, badge_code) do nothing;
end;
$$;
revoke all on function public.award_reputation(uuid, text, uuid, integer) from public, anon, authenticated;

create or replace function public.award_post_reputation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.award_reputation(new.author_id, 'community_post', new.id, 5);
  return new;
end;
$$;
create trigger posts_award_reputation after insert on public.posts
  for each row execute function public.award_post_reputation();

create or replace function public.award_comment_reputation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.award_reputation(new.author_id, 'community_comment', new.id, 2);
  return new;
end;
$$;
create trigger comments_award_reputation after insert on public.comments
  for each row execute function public.award_comment_reputation();

create or replace function public.award_helpful_comment_reputation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare comment_author uuid;
begin
  select author_id into comment_author from public.comments where id = new.comment_id;
  if comment_author is not null and comment_author <> new.user_id then
    perform public.award_reputation(comment_author, 'helpful_answer', new.comment_id, 3);
  end if;
  return new;
end;
$$;
create trigger helpful_marks_award_reputation after insert on public.helpful_marks
  for each row execute function public.award_helpful_comment_reputation();

create or replace function public.award_experience_reputation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.award_reputation(new.author_id, 'experience_shared', new.id, 8);
  return new;
end;
$$;
create trigger experiences_award_reputation after insert on public.experiences
  for each row execute function public.award_experience_reputation();

create or replace function public.update_experience_helpful_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare experience_author uuid;
begin
  if tg_op = 'INSERT' then
    update public.experiences set helpful_count = helpful_count + 1 where id = new.experience_id
      returning author_id into experience_author;
    if experience_author is not null and experience_author <> new.user_id then
      perform public.award_reputation(experience_author, 'helpful_experience', new.experience_id, 3);
    end if;
    return new;
  end if;
  update public.experiences set helpful_count = greatest(0, helpful_count - 1) where id = old.experience_id;
  return old;
end;
$$;
create trigger experience_helpful_count_insert after insert on public.experience_helpful_marks
  for each row execute function public.update_experience_helpful_count();
create trigger experience_helpful_count_delete after delete on public.experience_helpful_marks
  for each row execute function public.update_experience_helpful_count();

create or replace function public.award_startup_reputation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.award_reputation(new.founder_id, 'startup_listed', new.id, 5);
  return new;
end;
$$;
create trigger startups_award_reputation after insert on public.startups
  for each row execute function public.award_startup_reputation();

create or replace function public.award_event_reputation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.award_reputation(new.created_by, 'event_hosted', new.id, 5);
  return new;
end;
$$;
create trigger events_award_reputation after insert on public.events
  for each row execute function public.award_event_reputation();

create or replace function public.claim_resume_review(p_request_id uuid, p_reviewer_id uuid)
returns public.resume_review_requests language plpgsql security definer set search_path = '' as $$
declare request_row public.resume_review_requests%rowtype;
begin
  if p_request_id is null or p_reviewer_id is null then raise exception 'Invalid request'; end if;
  update public.resume_review_requests
  set reviewer_id = p_reviewer_id, status = 'claimed'
  where id = p_request_id and status = 'requested' and requester_id <> p_reviewer_id
  returning * into request_row;
  if not found then raise exception 'Resume request is no longer available'; end if;
  if not exists (
    select 1 from public.profiles where id = p_reviewer_id and is_verified and status = 'active'
  ) then raise exception 'Verified active reviewer required'; end if;
  insert into public.notifications (user_id, type, payload)
  values (request_row.requester_id, 'resume_review_claimed', jsonb_build_object('request_id', request_row.id));
  return request_row;
end;
$$;
revoke all on function public.claim_resume_review(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_resume_review(uuid, uuid) to service_role;

create or replace function public.complete_resume_review(
  p_request_id uuid, p_reviewer_id uuid, p_feedback text
)
returns public.resume_review_requests language plpgsql security definer set search_path = '' as $$
declare request_row public.resume_review_requests%rowtype;
begin
  update public.resume_review_requests
  set status = 'completed', feedback = p_feedback, completed_at = now()
  where id = p_request_id and reviewer_id = p_reviewer_id and status = 'claimed'
  returning * into request_row;
  if not found then raise exception 'Claimed resume request not found'; end if;
  perform public.award_reputation(p_reviewer_id, 'resume_review', request_row.id, 10);
  insert into public.notifications (user_id, type, payload)
  values (request_row.requester_id, 'resume_review_completed', jsonb_build_object('request_id', request_row.id));
  return request_row;
end;
$$;
revoke all on function public.complete_resume_review(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.complete_resume_review(uuid, uuid, text) to service_role;

create or replace function public.cancel_resume_review(p_request_id uuid, p_requester_id uuid)
returns public.resume_review_requests language plpgsql security definer set search_path = '' as $$
declare request_row public.resume_review_requests%rowtype;
begin
  update public.resume_review_requests set status = 'cancelled'
  where id = p_request_id and requester_id = p_requester_id and status = 'requested'
  returning * into request_row;
  if not found then raise exception 'Resume request cannot be cancelled'; end if;
  return request_row;
end;
$$;
revoke all on function public.cancel_resume_review(uuid, uuid) from public, anon, authenticated;
grant execute on function public.cancel_resume_review(uuid, uuid) to service_role;

create or replace function public.rsvp_for_event(
  p_event_id uuid, p_user_id uuid, p_status text
)
returns public.event_rsvps language plpgsql security definer set search_path = '' as $$
declare event_row public.events%rowtype; rsvp_row public.event_rsvps%rowtype; current_going integer;
begin
  if p_status not in ('going', 'interested', 'cancelled') then raise exception 'Invalid RSVP status'; end if;
  select * into event_row from public.events where id = p_event_id for update;
  if not found or event_row.status <> 'published' or event_row.starts_at <= now() then
    raise exception 'Event is no longer accepting RSVPs';
  end if;
  if p_status = 'going' and event_row.capacity is not null then
    select count(*) into current_going from public.event_rsvps
    where event_id = p_event_id and status = 'going' and user_id <> p_user_id;
    if current_going >= event_row.capacity then raise exception 'Event is full'; end if;
  end if;
  insert into public.event_rsvps (event_id, user_id, status)
  values (p_event_id, p_user_id, p_status)
  on conflict (event_id, user_id) do update set status = excluded.status, updated_at = now()
  returning * into rsvp_row;
  return rsvp_row;
end;
$$;
revoke all on function public.rsvp_for_event(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.rsvp_for_event(uuid, uuid, text) to service_role;

create or replace function public.get_event_rsvp_counts(p_event_ids uuid[])
returns table (event_id uuid, going_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_verified and status = 'active') then
    raise exception 'Verified active member required';
  end if;
  return query
  select e.id, count(r.id)
  from public.events e
  left join public.event_rsvps r on r.event_id = e.id and r.status = 'going'
  where e.id = any(p_event_ids) and e.status = 'published'
  group by e.id;
end;
$$;
revoke all on function public.get_event_rsvp_counts(uuid[]) from public, anon;
grant execute on function public.get_event_rsvp_counts(uuid[]) to authenticated, service_role;

create or replace function public.get_leaderboard(p_since timestamptz, p_limit integer)
returns table ("position" bigint, user_id uuid, full_name text, avatar_url text, score bigint)
language sql stable security definer set search_path = '' as $$
  with eligible as (
    select p.id, p.full_name, p.avatar_url,
      case when p_since is null then p.reputation_points::bigint
        else coalesce(sum(re.points) filter (where re.created_at >= p_since), 0)::bigint end as points
    from public.profiles p
    join public.privacy_settings ps on ps.user_id = p.id and ps.profile_discoverable
    left join public.reputation_events re on re.user_id = p.id
    where p.is_verified and p.status = 'active'
      and exists (select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active')
    group by p.id, p.full_name, p.avatar_url, p.reputation_points
  ), ranked as (
    select row_number() over (order by eligible.points desc, eligible.full_name asc, eligible.id) as place,
      eligible.id, eligible.full_name, eligible.avatar_url, eligible.points
    from eligible
    where eligible.points > 0
  )
  select ranked.place, ranked.id, ranked.full_name, ranked.avatar_url, ranked.points
  from ranked
  order by ranked.place
  limit greatest(1, least(p_limit, 100));
$$;
revoke all on function public.get_leaderboard(timestamptz, integer) from public, anon;
grant execute on function public.get_leaderboard(timestamptz, integer) to authenticated, service_role;

alter table public.experiences enable row level security;
alter table public.experience_helpful_marks enable row level security;
alter table public.startups enable row level security;
alter table public.events enable row level security;
alter table public.event_rsvps enable row level security;
alter table public.resume_review_requests enable row level security;
alter table public.reputation_events enable row level security;
alter table public.badge_catalog enable row level security;
alter table public.profile_badges enable row level security;

create policy "experiences_verified_read" on public.experiences for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'));
create policy "experiences_self_insert" on public.experiences for insert to authenticated
  with check (author_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "experiences_self_update" on public.experiences for update to authenticated
  using (author_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  )) with check (author_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "experiences_self_delete" on public.experiences for delete to authenticated
  using (author_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
revoke insert, update on public.experiences from authenticated;
grant insert (author_id, category, company, role_title, title, body, tags, is_anonymous) on public.experiences to authenticated;
grant update (category, company, role_title, title, body, tags, is_anonymous) on public.experiences to authenticated;
create policy "experience_helpful_self" on public.experience_helpful_marks for all to authenticated
  using (user_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  )) with check (user_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create or replace function public.prevent_self_helpful_experience()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id <> auth.uid() then raise exception 'Helpful mark must belong to the current user'; end if;
  if exists (select 1 from public.experiences e where e.id = new.experience_id and e.author_id = new.user_id) then
    raise exception 'Cannot mark your own experience helpful';
  end if;
  return new;
end;
$$;
create trigger experience_helpful_self_guard before insert on public.experience_helpful_marks
  for each row execute function public.prevent_self_helpful_experience();

create policy "startups_verified_read" on public.startups for select to authenticated
  using (exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ) and (is_listed or founder_id = auth.uid()));
create policy "startups_self_insert" on public.startups for insert to authenticated
  with check (founder_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "startups_self_update" on public.startups for update to authenticated
  using (founder_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  )) with check (founder_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "startups_self_delete" on public.startups for delete to authenticated using (founder_id = auth.uid() and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
));
revoke insert, update on public.startups from authenticated;
grant insert (founder_id, name, tagline, description, industry, stage, location, website, looking_for, is_listed) on public.startups to authenticated;
grant update (name, tagline, description, industry, stage, location, website, looking_for, is_listed) on public.startups to authenticated;

create policy "events_verified_read" on public.events for select to authenticated
  using (exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ) and (status = 'published' or created_by = auth.uid()));
create policy "events_verified_insert" on public.events for insert to authenticated
  with check (created_by = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "events_creator_update" on public.events for update to authenticated
  using (created_by = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  )) with check (created_by = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "events_creator_delete" on public.events for delete to authenticated using (created_by = auth.uid() and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
));
revoke insert, update on public.events from authenticated;
grant insert (created_by, title, description, starts_at, ends_at, timezone, location, meeting_url, capacity) on public.events to authenticated;
grant update (title, description, starts_at, ends_at, timezone, location, meeting_url, capacity, status) on public.events to authenticated;
create policy "event_rsvps_self_read" on public.event_rsvps for select to authenticated using (user_id = auth.uid() and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
));
create policy "event_rsvps_self_insert" on public.event_rsvps for insert to authenticated with check (user_id = auth.uid());
create policy "event_rsvps_self_update" on public.event_rsvps for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update on public.event_rsvps from authenticated;

create policy "resume_review_participants_read" on public.resume_review_requests for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
    and (requester_id = auth.uid() or reviewer_id = auth.uid()));
create policy "resume_review_self_insert" on public.resume_review_requests for insert to authenticated
  with check (requester_id = auth.uid() and reviewer_id is null and status = 'requested'
    and feedback is null and completed_at is null and resume_path like auth.uid()::text || '/%'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'));
create policy "resume_review_no_direct_update" on public.resume_review_requests for update to authenticated
  using (false) with check (false);
revoke update on public.resume_review_requests from authenticated;
create policy "reputation_verified_read" on public.reputation_events for select to authenticated
  using (exists (select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active')
    and exists (select 1 from public.profiles subject where subject.id = user_id and subject.is_verified and subject.status = 'active'));
create policy "badge_catalog_verified_read" on public.badge_catalog for select to authenticated
  using (exists (select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'));
create policy "profile_badges_verified_read" on public.profile_badges for select to authenticated
  using (exists (select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active')
    and exists (select 1 from public.profiles subject where subject.id = user_id and subject.is_verified and subject.status = 'active'));

create trigger experiences_set_updated_at before update on public.experiences
  for each row execute function public.set_updated_at();
create trigger startups_set_updated_at before update on public.startups
  for each row execute function public.set_updated_at();
create trigger events_set_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger event_rsvps_set_updated_at before update on public.event_rsvps
  for each row execute function public.set_updated_at();
create trigger resume_review_requests_set_updated_at before update on public.resume_review_requests
  for each row execute function public.set_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resume-reviews', 'resume-reviews', false, 10485760,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace view public.member_directory with (security_barrier = true) as
select p.id, p.full_name, p.avatar_url, p.headline, p.bio, p.member_type, p.alumni_category, p.branch, p.degree,
  p.admission_year, p.graduation_year, p.current_year,
  case when p.id = auth.uid() or ps.company_visibility <> 'only_me' then p.current_company end as current_company,
  case when p.id = auth.uid() or ps.company_visibility <> 'only_me' then p."current_role" end as "current_role",
  p.industry,
  case when p.id = auth.uid() or ps.city_visibility <> 'only_me' then p.city end as city,
  p.country, p.skills, p.interests,
  case when p.id = auth.uid() or ps.linkedin_url_visibility <> 'only_me' then p.linkedin_url end as linkedin_url,
  p.search_vector, ps.open_to_mentoring, ps.open_to_referrals, ps.open_to_chat, p.created_at,
  p.reputation_points
from public.profiles p
join public.privacy_settings ps on ps.user_id = p.id
where p.is_verified and p.status = 'active' and ps.profile_discoverable
  and (
    p.id = auth.uid() or exists (
      select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'
    )
  );
grant select on public.member_directory to authenticated;

create or replace view public.startup_directory with (security_barrier = true) as
select s.id,
  case when s.founder_id = auth.uid() or m.id is not null then s.founder_id end as founder_id,
  coalesce(m.full_name, own_profile.full_name) as founder_name,
  coalesce(m.avatar_url, own_profile.avatar_url) as founder_avatar,
  s.name, s.tagline, s.description, s.industry, s.stage, s.location, s.website, s.looking_for,
  s.is_listed, s.created_at, s.updated_at
from public.startups s
left join public.member_directory m on m.id = s.founder_id
left join public.profiles own_profile on own_profile.id = s.founder_id and s.founder_id = auth.uid()
where exists (
  select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'
) and (s.is_listed or s.founder_id = auth.uid());
grant select on public.startup_directory to authenticated;
revoke select on public.startups from authenticated;
grant select (id) on public.startups to authenticated;

create or replace view public.event_directory with (security_barrier = true) as
select e.id,
  case when e.created_by = auth.uid() or m.id is not null then e.created_by end as created_by,
  e.title, e.description, e.starts_at, e.ends_at, e.timezone, e.location, e.meeting_url, e.capacity,
  e.status, e.created_at, e.updated_at
from public.events e
left join public.member_directory m on m.id = e.created_by
where exists (
  select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'
) and (e.status = 'published' or e.created_by = auth.uid());
grant select on public.event_directory to authenticated;
revoke select on public.events from authenticated;
grant select (id) on public.events to authenticated;

create or replace view public.resume_review_directory with (security_barrier = true) as
select r.id,
  case when r.requester_id = auth.uid() then r.requester_id end as requester_id,
  case when r.reviewer_id = auth.uid() then r.reviewer_id end as reviewer_id,
  case when r.requester_id = auth.uid() or r.reviewer_id = auth.uid()
    then coalesce(requester.full_name, 'PEC member') else 'PEC member' end as requester_name,
  case when r.reviewer_id is null then null
    when r.requester_id = auth.uid() or r.reviewer_id = auth.uid()
    then coalesce(reviewer.full_name, 'PEC member') else 'PEC member' end as reviewer_name,
  r.request_message, r.status,
  case when r.requester_id = auth.uid() or r.reviewer_id = auth.uid() then r.feedback end as feedback,
  r.created_at, r.updated_at, r.completed_at
from public.resume_review_requests r
left join public.member_directory requester on requester.id = r.requester_id
left join public.member_directory reviewer on reviewer.id = r.reviewer_id
where exists (
  select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'
) and (r.requester_id = auth.uid() or r.reviewer_id = auth.uid()
  or (r.status = 'requested' and r.requester_id <> auth.uid()));
grant select on public.resume_review_directory to authenticated;
revoke select on public.resume_review_requests from authenticated;

create or replace view public.experience_feed with (security_barrier = true) as
select e.id,
  case when e.author_id <> auth.uid() and (e.is_anonymous or m.id is null) then null else e.author_id end as author_id,
  case when e.is_anonymous and e.author_id <> auth.uid() then 'PEC member'
    else coalesce(m.full_name, own_profile.full_name, 'PEC member') end as author_name,
  case when e.is_anonymous and e.author_id <> auth.uid() then null
    else coalesce(m.avatar_url, own_profile.avatar_url) end as author_avatar,
  e.category, e.company, e.role_title, e.title, e.body, e.tags, e.is_anonymous,
  e.helpful_count, e.created_at, e.updated_at, e.search_vector
from public.experiences e
left join public.member_directory m on m.id = e.author_id
left join public.profiles own_profile on own_profile.id = e.author_id and e.author_id = auth.uid()
where exists (
  select 1 from public.profiles viewer where viewer.id = auth.uid() and viewer.is_verified and viewer.status = 'active'
);
grant select on public.experience_feed to authenticated;
revoke select on public.experiences from authenticated;
grant select (id) on public.experiences to authenticated;
