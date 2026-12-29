-- Conserver les départs historiques. Seules les suppressions réelles ouvrent un trou.
create table public.caek_released_numbers (
  code_projet text not null, n integer not null check(n>0),
  primary key(code_projet,n)
);
alter table public.caek_released_numbers enable row level security;
revoke all on public.caek_released_numbers from public, anon, authenticated;

create function public.caek_release_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare suffix text; project text := upper(old.code_projet);
begin
  if project is null or project='' or not starts_with(old.ref,project) then return old; end if;
  suffix := substr(old.ref,length(project)+1);
  if suffix ~ '^[0-9]{3,9}$' and suffix !~ '^0+$' then
    insert into public.caek_released_numbers(code_projet,n)
    values(project,suffix::int) on conflict do nothing;
    update public.project_counters set last_n=coalesce((
      select max(substring(c.ref from length(project)+1)::int)
      from public.coulages c where c.code_projet=project and starts_with(c.ref,project)
      and substring(c.ref from length(project)+1) ~ '^[0-9]{3,9}$'
    ),0),updated_at=now() where code_projet=project;
  end if;
  return old;
end $$;
revoke execute on function public.caek_release_number() from public,anon,authenticated;
create trigger caek_release_after_delete after delete on public.coulages
for each row execute function public.caek_release_number();

create function public.caek_next_number(project text) returns integer
language plpgsql set search_path = '' as $$
declare candidate int; next_tail int;
begin
  select max(substring(c.ref from length(project)+1)::integer)+1 into next_tail
  from public.coulages c where c.code_projet=project and starts_with(c.ref,project)
    and substring(c.ref from length(project)+1) ~ '^[0-9]{3,9}$';
  select min(f.n) into candidate from public.caek_released_numbers f
    where f.code_projet=project and not exists (
      select 1 from public.coulages c where c.ref=project||lpad(f.n::text,greatest(3,length(f.n::text)),'0'));
  candidate := greatest(coalesce(least(candidate,next_tail),1),
    case project when 'API' then 75 when 'ECPM' then 159 else 1 end);
  while exists(select 1 from public.coulages c where c.ref=project||lpad(candidate::text,greatest(3,length(candidate::text)),'0')) loop
    candidate := candidate+1;
  end loop;
  return candidate;
end $$;
revoke execute on function public.caek_next_number(text) from public,anon,authenticated;

create or replace function public.op_next_ref(p_token text,p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare r public.operators; pat text := upper(coalesce(p_code,'')); n int;
begin
  r := public._op_by_token(p_token);
  if r.id is null then return json_build_object('ok',false,'error','auth'); end if;
  if pat='' then return json_build_object('ok',false,'error','code'); end if;
  n := public.caek_next_number(pat);
  return json_build_object('ok',true,'n',n,'ref',pat||lpad(n::text,greatest(3,length(n::text)),'0'));
end $$;

create or replace function public._alloc_official_ref(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare pat text := upper(coalesce(p_code,'')); n int;
begin
  if pat='' then return null; end if;
  insert into public.project_counters(code_projet,last_n) values(pat,0) on conflict do nothing;
  perform 1 from public.project_counters where code_projet=pat for update;
  n := public.caek_next_number(pat);
  update public.project_counters set last_n=greatest(last_n,n),updated_at=now() where code_projet=pat;
  return pat||lpad(n::text,greatest(3,length(n::text)),'0');
end $$;
revoke execute on function public._alloc_official_ref(text) from public,anon,authenticated;

