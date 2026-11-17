-- Run in the SQL Editor of the production Supabase project after confirming the project identity.
-- This only prepares the private Storage bucket; it does not modify existing accounts or objects.
-- If the permissions object is absent, the application defaults to s_tani, s_oka, and s_sugita.
-- Existing permissions objects are deliberately preserved. Run the accompanying
-- scripts/initialize-evaluation-access.mjs with the production Supabase environment
-- to initialize the three IDs through the Storage API without overwriting an object.
-- If this raises an exception, stop and inspect the existing bucket before making changes.

begin;

insert into storage.buckets (id, name, public)
values ('staff', 'staff', false)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'staff' and public = false) then
    raise exception 'The staff bucket is missing or public; review its existing configuration';
  end if;
end
$$;

select id, public from storage.buckets where id = 'staff';
select exists (
  select 1 from storage.objects
  where bucket_id = 'staff' and name = 'permissions/evaluation-access.json'
) as existing_evaluation_permissions_object;

commit;
