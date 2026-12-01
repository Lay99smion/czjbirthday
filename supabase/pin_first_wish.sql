-- 在 DBX 或 Supabase SQL Editor 中，以数据库所有者身份执行整个文件。
-- 复用已有 is_pinned 字段：true 表示固定展示在第一条，全表最多一条。
-- 首次执行默认标记最早的一条祝福；已有标记时保留它，不删除祝福。
begin;

alter table public.wishes
  add column if not exists is_pinned boolean not null default false;
lock table public.wishes in share row exclusive mode;

comment on column public.wishes.is_pinned is
  '固定首条：true 的祝福始终展示在第一条；全表最多一条，其余为 false。';

create unique index if not exists wishes_one_pinned
  on public.wishes (is_pinned) where is_pinned;

update public.wishes
set is_pinned = true
where id = (
  select id from public.wishes order by created_at asc, id asc limit 1
)
and not exists (select 1 from public.wishes where is_pinned);

-- 空表的第一条新祝福自动获得标记；之后的新祝福不会顶替它。
-- 使用与现有数量上限触发器相同的事务锁，处理并发提交。
create or replace function public.set_first_wish_pin()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(831027, 100);
  new.is_pinned := not exists (select 1 from public.wishes where is_pinned);
  return new;
end;
$$;

revoke all on function public.set_first_wish_pin() from public, anon, authenticated;
drop trigger if exists wishes_pin_first on public.wishes;
create trigger wishes_pin_first
  before insert on public.wishes
  for each row execute function public.set_first_wish_pin();

-- 网页读取标记用于排序；访客提交权限仍仅限正文。
grant select (id, content, created_at, is_pinned) on public.wishes to anon;
notify pgrst, 'reload schema';
commit;
