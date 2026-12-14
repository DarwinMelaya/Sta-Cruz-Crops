-- NDVI GeoTIFFs attached to a parcel dataset (municipality), one per satellite capture date.
-- Same pattern as parcel_dataset_files: RLS on, no policies, access only through the functions below.
create table if not exists public.parcel_ndvi (
  id          uuid primary key default gen_random_uuid(),
  dataset_id  uuid not null references public.parcel_datasets(id) on delete cascade,
  captured_on date not null,
  complete    boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index if not exists parcel_ndvi_dataset_date on public.parcel_ndvi (dataset_id, captured_on);

create table if not exists public.parcel_ndvi_chunks (
  ndvi_id uuid not null references public.parcel_ndvi(id) on delete cascade,
  seq     int  not null check (seq >= 0),
  content bytea not null,
  primary key (ndvi_id, seq)
);
alter table public.parcel_ndvi enable row level security;
alter table public.parcel_ndvi_chunks enable row level security;

create or replace function public.start_parcel_ndvi(p_token uuid, p_dataset uuid, p_date date)
returns uuid language plpgsql security definer set search_path to '' as $$
declare
  v_user uuid := private.require_role(p_token, array['sarai']);
  v_id uuid;
begin
  if v_user is null then raise exception 'Not authorized'; end if;
  if p_date is null then raise exception 'Capture date is required'; end if;
  if not exists (select 1 from public.parcel_datasets d where d.id = p_dataset and d.uploaded_by = v_user)
    then raise exception 'Dataset not found'; end if;
  delete from public.parcel_ndvi n where n.dataset_id = p_dataset and n.captured_on = p_date;
  insert into public.parcel_ndvi (dataset_id, captured_on) values (p_dataset, p_date) returning id into v_id;
  return v_id;
end $$;

create or replace function public.add_parcel_ndvi_chunk(p_token uuid, p_ndvi uuid, p_seq int, p_data text)
returns void language plpgsql security definer set search_path to '' as $$
declare v_user uuid := private.require_role(p_token, array['sarai']);
begin
  if v_user is null then raise exception 'Not authorized'; end if;
  if not exists (
    select 1 from public.parcel_ndvi n join public.parcel_datasets d on d.id = n.dataset_id
    where n.id = p_ndvi and d.uploaded_by = v_user and not n.complete
  ) then raise exception 'NDVI upload is not open'; end if;
  insert into public.parcel_ndvi_chunks (ndvi_id, seq, content) values (p_ndvi, p_seq, decode(p_data, 'base64'))
  on conflict (ndvi_id, seq) do update set content = excluded.content;
end $$;

create or replace function public.finish_parcel_ndvi(p_token uuid, p_ndvi uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_user uuid := private.require_role(p_token, array['sarai']);
  v_n int; v_hi int;
begin
  if v_user is null then raise exception 'Not authorized'; end if;
  if not exists (
    select 1 from public.parcel_ndvi n join public.parcel_datasets d on d.id = n.dataset_id
    where n.id = p_ndvi and d.uploaded_by = v_user and not n.complete
  ) then raise exception 'NDVI upload is not open'; end if;
  select count(*), coalesce(max(seq), -1) into v_n, v_hi from public.parcel_ndvi_chunks where ndvi_id = p_ndvi;
  if v_n = 0 or v_n <> v_hi + 1 then raise exception 'NDVI upload interrupted'; end if;
  update public.parcel_ndvi set complete = true where id = p_ndvi;
end $$;

create or replace function public.list_public_ndvi()
returns table(id uuid, dataset_id uuid, captured_on date, chunks int)
language sql stable security definer set search_path to '' as $$
  select n.id, n.dataset_id, n.captured_on, (select count(*)::int from public.parcel_ndvi_chunks c where c.ndvi_id = n.id)
  from public.parcel_ndvi n join public.parcel_datasets d on d.id = n.dataset_id
  where n.complete and d.complete order by n.captured_on;
$$;

create or replace function public.get_parcel_ndvi_chunk(p_id uuid, p_seq int)
returns text language sql stable security definer set search_path to '' as $$
  select encode(c.content, 'base64') from public.parcel_ndvi_chunks c join public.parcel_ndvi n on n.id = c.ndvi_id
  where n.id = p_id and n.complete and c.seq = p_seq;
$$;

grant execute on function public.start_parcel_ndvi(uuid, uuid, date), public.add_parcel_ndvi_chunk(uuid, uuid, int, text),
  public.finish_parcel_ndvi(uuid, uuid), public.list_public_ndvi(), public.get_parcel_ndvi_chunk(uuid, int) to anon, authenticated;
