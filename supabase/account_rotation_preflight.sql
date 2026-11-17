-- Read-only preflight. This does not initialize permissions or reset passwords.
-- Run only in the confirmed production Supabase project; share only the result rows.
-- Never modify storage.objects to create or replace file contents.

select
  exists (select 1 from storage.buckets where id = 'staff' and public = false)
    as staff_bucket_private,
  exists (
    select 1 from storage.objects
    where bucket_id = 'staff' and name = 'permissions/evaluation-access.json'
  ) as existing_evaluation_permissions_object,
  (
    select count(*) from storage.objects
    where bucket_id = 'staff' and name like 'accounts/%.json'
  ) as account_object_count;

select
  account_id,
  exists (
    select 1 from storage.objects
    where bucket_id = 'staff' and name = 'accounts/' || account_id || '.json'
  ) as matching_storage_object_exists
from (values
  ('acc_sugita'),
  ('acc001'),
  ('acc002'),
  ('acc003'),
  ('acc_admin'),
  ('acc_otomo')
) as exposed_accounts(account_id)
order by account_id;
