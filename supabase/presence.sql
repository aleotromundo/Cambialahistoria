create table if not exists public.player_presence (
  session_id text primary key,
  last_seen timestamptz not null default now()
);

alter table public.player_presence enable row level security;

revoke all on table public.player_presence from public, anon, authenticated;

create or replace function public.touch_presence(p_session text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.player_presence (session_id, last_seen)
  select left(trim(p_session), 64), now()
  where coalesce(trim(p_session), '') <> ''
  on conflict (session_id) do update set last_seen = excluded.last_seen;

  delete from public.player_presence where last_seen < now() - interval '1 hour';
$$;

create or replace function public.leave_presence(p_session text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.player_presence where session_id = left(trim(p_session), 64);
$$;

create or replace function public.online_now()
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select count(*)::integer
  from public.player_presence
  where last_seen > now() - interval '90 seconds';
$$;

revoke all on function public.touch_presence(text) from public, anon, authenticated;
revoke all on function public.leave_presence(text) from public, anon, authenticated;
revoke all on function public.online_now() from public, anon, authenticated;

grant execute on function public.touch_presence(text) to anon, authenticated;
grant execute on function public.leave_presence(text) to anon, authenticated;
grant execute on function public.online_now() to anon, authenticated;

notify pgrst, 'reload schema';
