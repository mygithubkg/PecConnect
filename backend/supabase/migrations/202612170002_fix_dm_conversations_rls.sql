-- Fix dm_conversations insert RLS policy (avoid querying another user's profiles row under invoker RLS)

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

drop policy if exists "dm_conversations_participant_insert" on public.dm_conversations;
create policy "dm_conversations_participant_insert" on public.dm_conversations for insert to authenticated
  with check (public.can_start_dm_conversation(user_one_id, user_two_id));

notify pgrst, 'reload schema';
