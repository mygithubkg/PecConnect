-- Communities chat, rich member profiles, personal DMs, blocks, attachments, moderation, and Realtime

alter table public.community_members
  add column if not exists last_read_at timestamptz not null default now();

drop policy if exists "community_members_self_update" on public.community_members;
create policy "community_members_self_update" on public.community_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.community_members from authenticated;
grant update (last_read_at) on public.community_members to authenticated;

alter table public.privacy_settings
  add column if not exists allow_direct_messages boolean not null default true;

create table public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked_idx on public.user_blocks(blocked_id, blocker_id);

alter table public.user_blocks enable row level security;
create policy "user_blocks_participant_read" on public.user_blocks for select to authenticated
  using (blocker_id = auth.uid() or blocked_id = auth.uid());
create policy "user_blocks_self_insert" on public.user_blocks for insert to authenticated
  with check (blocker_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ));
create policy "user_blocks_self_delete" on public.user_blocks for delete to authenticated
  using (blocker_id = auth.uid());

create table public.community_messages (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  reply_to_id uuid references public.community_messages(id) on delete set null,
  body text not null default '' check (char_length(body) <= 4000),
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size integer check (attachment_size is null or (attachment_size > 0 and attachment_size <= 10485760)),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (id <> reply_to_id),
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null and attachment_size is not null)
  ),
  check (attachment_path is null or attachment_path like 'community/' || community_id::text || '/' || sender_id::text || '/%'),
  check (deleted_at is not null or char_length(trim(body)) >= 1 or attachment_path is not null)
);
create index community_messages_comm_created_idx on public.community_messages(community_id, created_at desc, id desc);
alter table public.community_messages replica identity full;

create or replace function public.validate_community_message_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to_id is not null and not exists (
    select 1 from public.community_messages m
    where m.id = new.reply_to_id and m.community_id = new.community_id
  ) then
    raise exception 'Reply target must belong to the same community';
  end if;
  return new;
end;
$$;
create trigger community_messages_validate_write
  before insert or update of reply_to_id on public.community_messages
  for each row execute function public.validate_community_message_write();

create or replace function public.sync_community_read_on_send()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.community_members
  set last_read_at = greatest(last_read_at, new.created_at)
  where community_id = new.community_id and user_id = new.sender_id;
  return new;
end;
$$;
create trigger community_messages_sync_read
  after insert on public.community_messages
  for each row execute function public.sync_community_read_on_send();

create trigger community_messages_set_updated_at
  before update on public.community_messages
  for each row execute function public.set_updated_at();

alter table public.community_messages enable row level security;
create policy "community_messages_member_read" on public.community_messages for select to authenticated
  using (
    status = 'visible'
    and public.is_community_member(community_id)
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
    and exists (select 1 from public.communities c where c.id = community_id and not c.is_archived)
  );
create policy "community_messages_member_insert" on public.community_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_community_member(community_id)
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
    and exists (select 1 from public.communities c where c.id = community_id and not c.is_archived)
  );
create policy "community_messages_sender_update" on public.community_messages for update to authenticated
  using (
    sender_id = auth.uid()
    and public.is_community_member(community_id)
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
  )
  with check (
    sender_id = auth.uid()
    and public.is_community_member(community_id)
  );
revoke insert, update on public.community_messages from authenticated;
grant insert (community_id, sender_id, reply_to_id, body, attachment_path, attachment_name, attachment_mime, attachment_size)
  on public.community_messages to authenticated;
grant update (body, edited_at, deleted_at, attachment_path, attachment_name, attachment_mime, attachment_size)
  on public.community_messages to authenticated;

create table public.dm_conversations (
  id uuid primary key default gen_random_uuid(),
  user_one_id uuid not null references public.profiles(id) on delete cascade,
  user_two_id uuid not null references public.profiles(id) on delete cascade,
  user_one_last_read_at timestamptz not null default now(),
  user_two_last_read_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  last_message_sender_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (user_one_id < user_two_id),
  unique (user_one_id, user_two_id)
);
create index dm_conversations_user_one_idx on public.dm_conversations(user_one_id, last_message_at desc);
create index dm_conversations_user_two_idx on public.dm_conversations(user_two_id, last_message_at desc);
alter table public.dm_conversations replica identity full;

create trigger dm_conversations_set_updated_at
  before update on public.dm_conversations
  for each row execute function public.set_updated_at();

create or replace function public.can_start_dm_conversation(p_user_one_id uuid, p_user_two_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select
    auth.uid() is not null
    and (p_user_one_id = auth.uid() or p_user_two_id = auth.uid())
    and p_user_one_id < p_user_two_id
    and exists (
      select 1 from public.profiles p where p.id = p_user_one_id and p.is_verified and p.status = 'active'
    )
    and exists (
      select 1 from public.profiles p where p.id = p_user_two_id and p.is_verified and p.status = 'active'
    )
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = p_user_one_id and b.blocked_id = p_user_two_id)
         or (b.blocker_id = p_user_two_id and b.blocked_id = p_user_one_id)
    );
$$;
revoke all on function public.can_start_dm_conversation(uuid, uuid) from public, anon;
grant execute on function public.can_start_dm_conversation(uuid, uuid) to authenticated, service_role;

alter table public.dm_conversations enable row level security;
create policy "dm_conversations_participant_read" on public.dm_conversations for select to authenticated
  using (
    (user_one_id = auth.uid() or user_two_id = auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
  );
create policy "dm_conversations_participant_insert" on public.dm_conversations for insert to authenticated
  with check (public.can_start_dm_conversation(user_one_id, user_two_id));
revoke update on public.dm_conversations from authenticated;

create table public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.dm_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  reply_to_id uuid references public.dm_messages(id) on delete set null,
  body text not null default '' check (char_length(body) <= 4000),
  attachment_path text,
  attachment_name text,
  attachment_mime text,
  attachment_size integer check (attachment_size is null or (attachment_size > 0 and attachment_size <= 10485760)),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  check (id <> reply_to_id),
  check (
    (attachment_path is null and attachment_name is null and attachment_mime is null and attachment_size is null)
    or (attachment_path is not null and attachment_name is not null and attachment_mime is not null and attachment_size is not null)
  ),
  check (attachment_path is null or attachment_path like 'dm/' || conversation_id::text || '/' || sender_id::text || '/%'),
  check (deleted_at is not null or char_length(trim(body)) >= 1 or attachment_path is not null)
);
create index dm_messages_conv_created_idx on public.dm_messages(conversation_id, created_at desc, id desc);
alter table public.dm_messages replica identity full;

create or replace function public.format_chat_preview(
  p_body text, p_attachment_name text, p_deleted_at timestamptz, p_status text
)
returns text language sql immutable as $$
  select case
    when p_deleted_at is not null then 'Message deleted'
    when p_status = 'hidden' then 'Message removed'
    when char_length(trim(coalesce(p_body, ''))) > 0 then left(trim(p_body), 160)
    when p_attachment_name is not null then '[Attachment] ' || left(p_attachment_name, 140)
    else ''
  end;
$$;

create or replace function public.validate_dm_message_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare conv public.dm_conversations%rowtype;
begin
  select * into conv from public.dm_conversations where id = new.conversation_id;
  if not found then raise exception 'Conversation not found'; end if;

  if not (
    (new.sender_id = conv.user_one_id and new.recipient_id = conv.user_two_id)
    or (new.sender_id = conv.user_two_id and new.recipient_id = conv.user_one_id)
  ) then
    raise exception 'Sender and recipient must belong to the conversation';
  end if;

  if new.reply_to_id is not null and not exists (
    select 1 from public.dm_messages m
    where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
  ) then
    raise exception 'Reply target must belong to the same conversation';
  end if;

  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.profiles p where p.id = new.recipient_id and p.is_verified and p.status = 'active'
    ) then
      raise exception 'Recipient cannot receive messages';
    end if;
    if exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = new.sender_id and b.blocked_id = new.recipient_id)
         or (b.blocker_id = new.recipient_id and b.blocked_id = new.sender_id)
    ) then
      raise exception 'Direct messages are blocked between these users';
    end if;
    if exists (
      select 1 from public.privacy_settings ps
      where ps.user_id = new.recipient_id and not ps.allow_direct_messages
    ) then
      raise exception 'Recipient is not accepting direct messages';
    end if;
  end if;
  return new;
end;
$$;
create trigger dm_messages_validate_write
  before insert or update of reply_to_id on public.dm_messages
  for each row execute function public.validate_dm_message_write();

create or replace function public.sync_dm_conversation_summary()
returns trigger language plpgsql security definer set search_path = '' as $$
declare latest_row public.dm_messages%rowtype;
begin
  if tg_op = 'INSERT' then
    update public.dm_conversations
    set
      last_message_at = new.created_at,
      last_message_preview = public.format_chat_preview(new.body, new.attachment_name, new.deleted_at, new.status),
      last_message_sender_id = new.sender_id,
      user_one_last_read_at = case
        when user_one_id = new.sender_id then greatest(user_one_last_read_at, new.created_at)
        else user_one_last_read_at
      end,
      user_two_last_read_at = case
        when user_two_id = new.sender_id then greatest(user_two_last_read_at, new.created_at)
        else user_two_last_read_at
      end
    where id = new.conversation_id;
    return new;
  end if;

  select * into latest_row
  from public.dm_messages
  where conversation_id = new.conversation_id
  order by created_at desc, id desc
  limit 1;

  if latest_row.id = new.id then
    update public.dm_conversations
    set last_message_preview = public.format_chat_preview(new.body, new.attachment_name, new.deleted_at, new.status)
    where id = new.conversation_id;
  end if;
  return new;
end;
$$;
create trigger dm_messages_sync_summary_insert
  after insert on public.dm_messages
  for each row execute function public.sync_dm_conversation_summary();
create trigger dm_messages_sync_summary_update
  after update of body, deleted_at, status, attachment_name on public.dm_messages
  for each row execute function public.sync_dm_conversation_summary();

create trigger dm_messages_set_updated_at
  before update on public.dm_messages
  for each row execute function public.set_updated_at();

alter table public.dm_messages enable row level security;
create policy "dm_messages_participant_read" on public.dm_messages for select to authenticated
  using (
    (sender_id = auth.uid() or recipient_id = auth.uid())
    and status = 'visible'
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
  );
create policy "dm_messages_sender_insert" on public.dm_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
  );
create policy "dm_messages_sender_update" on public.dm_messages for update to authenticated
  using (
    sender_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
  )
  with check (sender_id = auth.uid());
revoke insert, update on public.dm_messages from authenticated;
grant insert (conversation_id, sender_id, recipient_id, reply_to_id, body, attachment_path, attachment_name, attachment_mime, attachment_size)
  on public.dm_messages to authenticated;
grant update (body, edited_at, deleted_at, attachment_path, attachment_name, attachment_mime, attachment_size)
  on public.dm_messages to authenticated;

create or replace function public.mark_dm_conversation_read(p_conversation_id uuid)
returns public.dm_conversations language plpgsql security definer set search_path = '' as $$
declare conv public.dm_conversations%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.dm_conversations
  set
    user_one_last_read_at = case when user_one_id = auth.uid() then now() else user_one_last_read_at end,
    user_two_last_read_at = case when user_two_id = auth.uid() then now() else user_two_last_read_at end
  where id = p_conversation_id
    and (user_one_id = auth.uid() or user_two_id = auth.uid())
  returning * into conv;
  if not found then raise exception 'Conversation not found'; end if;
  return conv;
end;
$$;
revoke all on function public.mark_dm_conversation_read(uuid) from public, anon;
grant execute on function public.mark_dm_conversation_read(uuid) to authenticated, service_role;

create or replace function public.get_communities_overview()
returns table (
  id uuid,
  name text,
  slug text,
  description text,
  type text,
  visibility text,
  created_by uuid,
  is_archived boolean,
  created_at timestamptz,
  is_member boolean,
  member_count bigint,
  unread_count bigint,
  last_message_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  with viewer as (
    select p.id from public.profiles p
    where p.id = auth.uid() and p.is_verified and p.status = 'active'
  ),
  member_counts as (
    select cm.community_id, count(*)::bigint as member_count
    from public.community_members cm
    group by cm.community_id
  ),
  latest_msgs as (
    select m.community_id, max(m.created_at) as last_message_at
    from public.community_messages m
    where m.status = 'visible'
    group by m.community_id
  )
  select
    c.id, c.name, c.slug, c.description, c.type, c.visibility, c.created_by, c.is_archived, c.created_at,
    (self_cm.user_id is not null) as is_member,
    coalesce(mc.member_count, 0)::bigint as member_count,
    case
      when self_cm.user_id is null then 0::bigint
      else (
        select count(*)::bigint from public.community_messages msg
        where msg.community_id = c.id
          and msg.status = 'visible'
          and msg.deleted_at is null
          and msg.sender_id <> auth.uid()
          and msg.created_at > self_cm.last_read_at
      )
    end as unread_count,
    lm.last_message_at
  from public.communities c
  cross join viewer
  left join public.community_members self_cm on self_cm.community_id = c.id and self_cm.user_id = viewer.id
  left join member_counts mc on mc.community_id = c.id
  left join latest_msgs lm on lm.community_id = c.id
  where not c.is_archived
    and (c.visibility = 'verified_members' or self_cm.user_id is not null)
  order by c.name asc;
$$;
revoke all on function public.get_communities_overview() from public, anon;
grant execute on function public.get_communities_overview() to authenticated, service_role;

create or replace function public.get_dm_conversations_overview()
returns table (
  id uuid,
  user_one_id uuid,
  user_two_id uuid,
  user_one_last_read_at timestamptz,
  user_two_last_read_at timestamptz,
  last_message_at timestamptz,
  last_message_preview text,
  last_message_sender_id uuid,
  created_at timestamptz,
  unread_count bigint
)
language sql stable security definer set search_path = '' as $$
  select
    c.id, c.user_one_id, c.user_two_id, c.user_one_last_read_at, c.user_two_last_read_at,
    c.last_message_at, c.last_message_preview, c.last_message_sender_id, c.created_at,
    (
      select count(*)::bigint from public.dm_messages m
      where m.conversation_id = c.id
        and m.status = 'visible'
        and m.deleted_at is null
        and m.sender_id <> auth.uid()
        and m.created_at > (case when c.user_one_id = auth.uid() then c.user_one_last_read_at else c.user_two_last_read_at end)
    ) as unread_count
  from public.dm_conversations c
  where (c.user_one_id = auth.uid() or c.user_two_id = auth.uid())
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_verified and p.status = 'active')
  order by c.last_message_at desc;
$$;
revoke all on function public.get_dm_conversations_overview() from public, anon;
grant execute on function public.get_dm_conversations_overview() to authenticated, service_role;

-- Extend reports and moderation actions to support community_message and dm_message
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('user', 'post', 'comment', 'referral', 'profile', 'community_message', 'dm_message'));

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
  elsif p_target_type = 'community_message' then
    select sender_id into target_owner from public.community_messages where id = p_target_id;
    if p_action = 'hide' then update public.community_messages set status = 'hidden' where id = p_target_id;
    elsif p_action = 'restore' then update public.community_messages set status = 'visible' where id = p_target_id and status = 'hidden';
    elsif p_action <> 'warn' then raise exception 'Action is not valid for community message targets'; end if;
  elsif p_target_type = 'dm_message' then
    select sender_id into target_owner from public.dm_messages where id = p_target_id;
    if p_action = 'hide' then update public.dm_messages set status = 'hidden' where id = p_target_id;
    elsif p_action = 'restore' then update public.dm_messages set status = 'visible' where id = p_target_id and status = 'hidden';
    elsif p_action <> 'warn' then raise exception 'Action is not valid for direct message targets'; end if;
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

-- Enable Realtime on chat & community membership tables
do $$
declare tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['community_messages', 'dm_conversations', 'dm_messages', 'community_members'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end;
$$;

-- Private storage bucket for chat image/file attachments (access via signed URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-attachments',
  'chat-attachments',
  false,
  10485760,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'application/pdf',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
