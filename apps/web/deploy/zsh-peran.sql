-- The two database logins of ZSH (deploy/DEPLOY.md, section 12). Run as postgres once, by zsh-siapkan.ts, and again as
-- the site's own login after every migration that adds a table or a column: until then ZSH cannot see the new one, which
-- is the safe side.
-- Passwords are not set here (scripts/zsh-siapkan.ts does that).

-- Only Postgres' own functions: the site's login may make one of the same name, and postgres would run it.
set search_path = pg_catalog, pg_temp;
do $$
declare
  t record;
  terlihat text;
  tersembunyi constant text[] := array[
    -- TERSEMBUNYI
    'asisten.password_hash', 'perintah.argumen', 'rec_account.pass_hash', 'rec_account.klaim_hash',
    'rec_candidate.kode', 'rec_exam_config.salt',
    'seelabs_akses.segel', 'seelabs_akses.sidik_kunci', 'seelabs_giliran.kunci', 'seelabs_tugas.token',
    'server.agen_kunci_hash', 'server.daftar_token_hash', 'server.hotspot', 'zsh_masuk.token_hash'
    -- akhir
  ];
  hanya_baca constant text[] := array[
    -- HANYA_BACA
    'audit', 'audit_zsh', 'zsh_masuk'
    -- akhir
  ];
begin
  -- The tables' owner runs this again after a restore (deploy/zsh-job.mjs), and may not touch logins.
  if (select rolsuper from pg_roles where rolname = current_user) then
    if not exists (select from pg_roles where rolname = 'iris_zsh_baca') then
      create role iris_zsh_baca login;
    end if;
    if not exists (select from pg_roles where rolname = 'iris_zsh_tulis') then
      create role iris_zsh_tulis login;
    end if;
    alter role iris_zsh_baca nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 10;
    alter role iris_zsh_tulis nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 5;
    alter role iris_zsh_baca set default_transaction_read_only = on;
  end if;

  -- By default every login of this Postgres may connect here, the test copy's too.
  execute format('revoke connect, temporary on database %I from public', current_database());
  execute format('grant connect on database %I to iris_zsh_baca, iris_zsh_tulis', current_database());

  revoke all on all tables in schema public from iris_zsh_baca, iris_zsh_tulis;
  revoke all on all sequences in schema public from iris_zsh_baca, iris_zsh_tulis;
  grant usage on schema public to iris_zsh_baca, iris_zsh_tulis;
  grant usage on all sequences in schema public to iris_zsh_tulis;

  for t in
    select c.oid, c.relname::text as nama
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    select string_agg(quote_ident(attname), ', ' order by attnum) into terlihat
    from pg_attribute
    where attrelid = t.oid and attnum > 0 and not attisdropped
      and not (t.nama || '.' || attname) = any (tersembunyi);
    -- Column by column, never the whole table: that would also show a column added later.
    execute format('grant select (%s) on public.%I to iris_zsh_baca, iris_zsh_tulis', terlihat, t.nama);
    if not t.nama = any (hanya_baca) then
      execute format('grant insert (%1$s), update (%1$s), delete on public.%2$I to iris_zsh_tulis', terlihat, t.nama);
    end if;
  end loop;
  grant insert on public.audit_zsh to iris_zsh_tulis;
end
$$;
