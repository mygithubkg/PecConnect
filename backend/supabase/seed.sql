insert into public.communities (name, slug, description, type, visibility)
values
  ('PEC Connect', 'pec-connect', 'General verified community for PEC students and alumni.', 'general', 'verified_members'),
  ('Career and Placements', 'career-placements', 'Career questions, referrals, and placement preparation.', 'placements', 'verified_members'),
  ('PEC Founders', 'pec-founders', 'A community for PEC founders and startup operators.', 'startups', 'verified_members')
on conflict (slug) do nothing;
