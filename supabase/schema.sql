create extension if not exists pgcrypto;

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  photo_url text,
  code_hash text,
  code_revoked boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  kind text not null default 'individual' check (kind in ('individual','custom')),
  position integer not null,
  is_main boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists nominees (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id) on delete cascade,
  name text not null,
  participant_id uuid references participants(id) on delete set null,
  photo_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists nominees_category_name_uidx on nominees(category_id,name);
create unique index if not exists categories_name_uidx on categories(name);

create table if not exists settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists ceremony_settings (
  id boolean primary key default true,
  released boolean not null default false,
  scheduled_at timestamptz,
  released_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table ceremony_settings
  add column if not exists scheduled_at timestamptz;

create table if not exists votes (
  participant_id uuid not null references participants(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  nominee_id uuid not null references nominees(id) on delete cascade,
  updated_at timestamptz not null default now(),
  primary key (participant_id, category_id)
);

create table if not exists voter_sessions (
  token text primary key,
  participant_id uuid not null references participants(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists results (
  category_id uuid primary key references categories(id) on delete cascade,
  winner_nominee_ids uuid[] not null default '{}',
  rankings jsonb not null default '[]'::jsonb,
  total_votes integer not null default 0,
  frozen boolean not null default false,
  calculated_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists admin_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

insert into settings(key,value) values
  ('voting', '{"opens_at":null,"closes_at":null,"manual_closed":false}'::jsonb)
  on conflict(key) do nothing;
insert into ceremony_settings(id,released) values(true,false) on conflict(id) do nothing;

create or replace function is_admin() returns boolean language sql stable security definer as $$
  select exists(select 1 from admin_accounts where user_id=auth.uid());
$$;

create or replace function validate_voter_code(p_code text)
returns table(participant_id uuid, session_token text) language plpgsql security definer set search_path=public,extensions as $$
declare v_participant uuid; v_token text;
begin
  if coalesce(p_code,'')='' then
    raise exception 'Código inválido';
  end if;
  select id into v_participant from participants
   where code_revoked=false and active=true
     and code_hash=encode(extensions.digest(upper(trim(p_code)),'sha256'::text),'hex');
  if v_participant is null then
    raise exception 'Código inválido';
  end if;
  v_token := encode(extensions.gen_random_bytes(32),'hex');
  insert into voter_sessions(token,participant_id,expires_at)
  values(v_token,v_participant,now()+interval '12 hours');
  return query select v_participant,v_token;
end;
$$;

create or replace function set_participant_code(p_participant_id uuid,p_code text)
returns void language plpgsql security definer set search_path=public,extensions as $$
begin
  if not is_admin() then
    raise exception 'Acesso negado';
  end if;
  update participants set
    code_hash=encode(extensions.digest(upper(trim(p_code)),'sha256'::text),'hex'),
    code_revoked=false
  where id=p_participant_id;
end;
$$;

create or replace function revoke_participant_code(p_participant_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then
    raise exception 'Acesso negado';
  end if;
  update participants set code_revoked=true where id=p_participant_id;
  delete from voter_sessions where participant_id=p_participant_id;
end;
$$;

create or replace function voting_is_open() returns boolean language sql security definer set search_path=public as $$
  select coalesce(not ((s.value->>'manual_closed')::boolean),true)
     and (s.value->>'opens_at' is null or (s.value->>'opens_at')::timestamptz <= now())
     and (s.value->>'closes_at' is null or (s.value->>'closes_at')::timestamptz > now())
  from settings s where s.key='voting';
$$;

create or replace function cast_vote(p_session_token text,p_category_id uuid,p_nominee_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_participant uuid;
begin
  if not voting_is_open() then
    raise exception 'A votação está encerrada';
  end if;
  select participant_id into v_participant from voter_sessions
   where token=p_session_token and expires_at>now();
  if v_participant is null then
    raise exception 'Sessão inválida';
  end if;
  if not exists(
    select 1 from nominees n
    where n.id=p_nominee_id and n.category_id=p_category_id
  ) then
    raise exception 'Candidato inválido';
  end if;
  insert into votes(participant_id,category_id,nominee_id)
  values(v_participant,p_category_id,p_nominee_id)
  on conflict(participant_id,category_id) do update set nominee_id=excluded.nominee_id,updated_at=now();
end;
$$;

create or replace function calculate_results(p_force boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare c record; v_winners uuid[]; v_rankings jsonb; v_total int;
begin
  if not is_admin() then
    raise exception 'Acesso negado';
  end if;
  for c in select * from categories where active=true loop
    select count(*) into v_total from votes where category_id=c.id;
    select jsonb_agg(jsonb_build_object(
      'nominee_id',n.id,'name',n.name,'votes',count(v.nominee_id),
      'percentage',case when v_total=0 then 0 else round(count(v.nominee_id)*100.0/v_total,1) end
    ) order by count(v.nominee_id) desc,n.sort_order,n.name)
    into v_rankings
    from nominees n
    left join votes v on v.nominee_id=n.id and v.category_id=c.id
    where n.category_id=c.id
    group by n.id,n.name,n.sort_order;

    with counts as (
      select n.id, count(v.nominee_id) as votes
      from nominees n
      left join votes v on v.nominee_id=n.id and v.category_id=c.id
      where n.category_id=c.id group by n.id
    )
    select coalesce(array_agg(id), '{}') into v_winners
    from counts where votes=(select max(votes) from counts);

    insert into results(category_id,winner_nominee_ids,rankings,total_votes,frozen,calculated_at,updated_at)
    values(c.id,coalesce(v_winners,'{}'),coalesce(v_rankings,'[]'),v_total,true,now(),now())
    on conflict(category_id) do update set
      winner_nominee_ids=excluded.winner_nominee_ids,rankings=excluded.rankings,
      total_votes=excluded.total_votes,frozen=true,
      calculated_at=coalesce(results.calculated_at,now()),updated_at=now()
    where p_force or not results.frozen;
  end loop;
end;
$$;

alter table participants enable row level security;
alter table categories enable row level security;
alter table nominees enable row level security;
alter table settings enable row level security;
alter table ceremony_settings enable row level security;
alter table results enable row level security;
alter table votes enable row level security;
alter table voter_sessions enable row level security;
alter table admin_accounts enable row level security;

create policy public_read_categories on categories for select using (active=true);
create policy public_read_nominees on nominees for select using (true);
create policy admin_participants on participants for all using(is_admin()) with check(is_admin());
create policy admin_categories on categories for all using(is_admin()) with check(is_admin());
create policy admin_nominees on nominees for all using(is_admin()) with check(is_admin());
create policy admin_settings on settings for all using(is_admin()) with check(is_admin());
create policy public_voting_settings on settings for select using(key='voting');
create policy public_ceremony_settings on ceremony_settings for select using(released=true);
create policy admin_ceremony on ceremony_settings for all using(is_admin()) with check(is_admin());
drop policy if exists released_results on results;
create policy released_results on results for select using(
  frozen=true and exists(
    select 1 from ceremony_settings
    where id=true
      and released=true
      and (scheduled_at is null or scheduled_at <= now())
  )
);
create policy admin_results on results for all using(is_admin()) with check(is_admin());

grant execute on function validate_voter_code(text) to anon,authenticated;
grant execute on function cast_vote(text,uuid,uuid) to anon,authenticated;
