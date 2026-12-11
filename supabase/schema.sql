-- Izin baca dan Realtime untuk dashboard AquaWatch (tabel public.pasta).
-- Jalankan di Supabase Dashboard → SQL Editor. Aman dijalankan berulang.

grant select on table public.pasta to anon, authenticated;

alter table public.pasta enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'pasta' and policyname = 'Dashboard can read pasta'
  ) then
    create policy "Dashboard can read pasta" on public.pasta
      for select to anon, authenticated using (true);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pasta'
  ) then
    alter publication supabase_realtime add table public.pasta;
  end if;
end $$;
