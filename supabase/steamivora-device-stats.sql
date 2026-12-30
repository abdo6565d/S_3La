-- ============================================================
--  Steamivora — عدّاد خاص بالهوست بس (تثبيتات / أجهزة نشطة)
--  بيتلزق مرة واحدة في Supabase (مشروع mindivora) > SQL Editor > Run
--  آمن يتشغل أكتر من مرة، وإضافي بس: ما بيمسحش أي بيانات.
--
--  - التطبيق بيبعت ping صامت عند كل فتح: معرّف جهاز عشوائي + نسخة
--    التطبيق بس. مفيش اسم ولا إيميل ولا أي بيانات شخصية.
--  - المستخدم ما بيشوفش أي حاجة في التطبيق.
--  - الأرقام بتتقرأ للأدمن بس (public.is_admin())، وبتظهر في
--    أدمن Mindivora > إحصائيات الموقع.
-- ============================================================

create table if not exists public.steamivora_devices (
  device_id     uuid primary key,
  app_version   text not null default '',
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  launch_count  bigint not null default 1
);

create index if not exists steamivora_devices_last_seen_idx
  on public.steamivora_devices (last_seen_at desc);

alter table public.steamivora_devices enable row level security;

-- مفيش قراءة مباشرة للجدول لأي حد من الـ API؛ القراءة من دالة
-- الإحصائيات اللي تحت، وهي للأدمن بس.
revoke all on public.steamivora_devices from anon, authenticated;
grant all on public.steamivora_devices to service_role;

-- ping التطبيق: أول مرة = جهاز جديد عمل setup وفتح، وبعدها تحديث
-- آخر ظهور وعدد مرات الفتح لنفس الجهاز.
create or replace function public.steamivora_ping(p_device_id uuid, p_app_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_device_id is null or length(coalesce(p_app_version, '')) > 32 then
    return;
  end if;
  insert into public.steamivora_devices (device_id, app_version)
  values (p_device_id, coalesce(p_app_version, ''))
  on conflict (device_id) do update
    set app_version  = excluded.app_version,
        last_seen_at = now(),
        launch_count = public.steamivora_devices.launch_count + 1;
end;
$$;

revoke all on function public.steamivora_ping(uuid, text) from public;
grant execute on function public.steamivora_ping(uuid, text) to anon, authenticated;

-- الأرقام للهوست بس: إجمالي الأجهزة، والنشطة آخر 7 و30 يوم.
create or replace function public.steamivora_device_stats()
returns table (total_devices bigint, active_7d bigint, active_30d bigint)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;
  return query
  select
    count(*)::bigint,
    count(*) filter (where last_seen_at >= now() - interval '7 days')::bigint,
    count(*) filter (where last_seen_at >= now() - interval '30 days')::bigint
  from public.steamivora_devices;
end;
$$;

revoke all on function public.steamivora_device_stats() from public, anon;
grant execute on function public.steamivora_device_stats() to authenticated;

notify pgrst, 'reload schema';

-- خلصنا ✅ الأرقام هتظهر في أدمن Mindivora > إحصائيات الموقع،
-- أو من هنا: select * from public.steamivora_device_stats();
