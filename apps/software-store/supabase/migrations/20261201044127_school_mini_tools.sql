create table public.school_sport_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.school_sites on delete cascade,
  title text not null check (length(title) between 1 and 120),
  event_date date not null,
  teams text[] not null check (cardinality(teams) between 2 and 8),
  published boolean not null default false,
  closed boolean not null default false
);
create index school_sport_events_site_date_idx on public.school_sport_events(school_id,event_date desc,id);

create table public.school_sport_matches (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.school_sport_events on delete cascade,
  title text not null check (length(title) between 1 and 120),
  starts_at time not null,
  field text not null check (length(field) between 1 and 80),
  format text not null check (format in ('match','points')),
  home smallint check (home between 0 and 7),
  away smallint check (away between 0 and 7 and away <> home),
  home_score smallint check (home_score between 0 and 999),
  away_score smallint check (away_score between 0 and 999),
  points_awarded smallint[],
  check ((home_score is null) = (away_score is null)),
  check (
    (format = 'match' and home is not null and away is not null and points_awarded is null) or
    (format = 'points' and home is null and away is null and home_score is null and away_score is null)
  )
);
create index school_sport_matches_event_time_idx on public.school_sport_matches(event_id,starts_at,id);

create or replace function store_private.check_sport_match()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare event public.school_sport_events%rowtype;
begin
  select * into event from public.school_sport_events where id = new.event_id for share;
  if not found or event.closed or greatest(new.home,new.away) >= cardinality(event.teams)
      or (new.points_awarded is not null and (
        cardinality(new.points_awarded) <> cardinality(event.teams) or exists (
          select 1 from unnest(new.points_awarded) as p(value)
          where p.value is null or p.value < 0 or p.value > 999
        )
      )) then
    raise exception 'Invalid or closed sport event';
  end if;
  return new;
end;
$$;
revoke execute on function store_private.check_sport_match() from public, anon, authenticated;
create trigger check_sport_match before insert or update on public.school_sport_matches
for each row execute function store_private.check_sport_match();

create table public.school_sport_certificates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.school_sport_events on delete cascade,
  recipient text not null check (length(recipient) between 1 and 120),
  award text not null check (length(award) between 1 and 120),
  unique(event_id,recipient,award)
);

create table public.school_attendance_students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.school_sites on delete cascade,
  code text not null check (length(code) between 1 and 32),
  name text not null check (length(name) between 1 and 120),
  room text not null check (length(room) between 1 and 40),
  guardian_line_id text check (guardian_line_id ~ '^U[0-9a-f]{32}$'),
  unique(school_id,code),
  unique(school_id,id)
);
create index school_attendance_students_room_idx on public.school_attendance_students(school_id,room,code);

create table public.school_attendance_records (
  school_id uuid not null,
  student_id uuid not null,
  attendance_date date not null,
  status text not null check (status in ('present','late','excused','absent')),
  foreign key(school_id,student_id) references public.school_attendance_students(school_id,id) on delete cascade,
  primary key(school_id,student_id,attendance_date)
);
create index school_attendance_records_date_idx on public.school_attendance_records(school_id,attendance_date,student_id);

create table public.school_attendance_deliveries (
  school_id uuid not null,
  student_id uuid not null,
  attendance_date date not null,
  status text not null check (status in ('late','absent')),
  recipient text not null check (recipient ~ '^U[0-9a-f]{32}$'),
  retry_key uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  foreign key(school_id,student_id,attendance_date) references public.school_attendance_records on delete cascade,
  primary key(school_id,student_id,attendance_date,status,recipient)
);

create function public.school_attendance_rooms(p_school uuid)
returns table (room text)
language sql stable security invoker set search_path = '' as $$
  select distinct s.room from public.school_attendance_students s where s.school_id = p_school order by s.room;
$$;
revoke all on function public.school_attendance_rooms(uuid) from public, anon, authenticated;
grant execute on function public.school_attendance_rooms(uuid) to service_role;

create function public.school_attendance_summary(p_school uuid, p_room text, p_from date, p_to date)
returns table (id uuid, code text, name text, present int, late int, excused int, absent int)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.code, s.name,
    count(*) filter (where r.status = 'present')::int,
    count(*) filter (where r.status = 'late')::int,
    count(*) filter (where r.status = 'excused')::int,
    count(*) filter (where r.status = 'absent')::int
  from public.school_attendance_students s
  left join public.school_attendance_records r
    on r.school_id = s.school_id and r.student_id = s.id and r.attendance_date between p_from and p_to
  where s.school_id = p_school and s.room = p_room
  group by s.id
  order by s.code;
$$;
revoke all on function public.school_attendance_summary(uuid,text,date,date) from public, anon, authenticated;
grant execute on function public.school_attendance_summary(uuid,text,date,date) to service_role;

create table public.school_learning_materials (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.school_sites on delete cascade,
  title text not null check (length(title) between 1 and 120),
  worksheet text not null check (length(worksheet) <= 5000),
  media_url text check (media_url is null or (length(media_url) <= 500 and media_url like 'https://%')),
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 20),
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index school_learning_materials_site_date_idx on public.school_learning_materials(school_id,created_at desc,id);

-- The existing Store server verifies staff membership before using service_role.
-- Public routes read only explicitly published fields, never roster or answer keys.
do $$
declare table_name text;
begin
  foreach table_name in array array[
    'school_sport_events','school_sport_matches','school_sport_certificates',
    'school_attendance_students','school_attendance_records','school_attendance_deliveries',
    'school_learning_materials'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on public.%I to service_role', table_name);
  end loop;
end;
$$;
