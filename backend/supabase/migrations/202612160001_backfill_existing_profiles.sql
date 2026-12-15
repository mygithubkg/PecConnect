insert into public.profiles (id, full_name, avatar_url)
select
  id,
  raw_user_meta_data ->> 'full_name',
  raw_user_meta_data ->> 'avatar_url'
from auth.users
on conflict (id) do nothing;

insert into public.privacy_settings (user_id)
select id
from auth.users
on conflict (user_id) do nothing;
