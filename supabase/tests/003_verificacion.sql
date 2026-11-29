select tablename,rowsecurity from pg_tables where schemaname='public' order by tablename;
select tramo,sum(monto_unitario*cantidad_referencia) as total from public.tarifas group by tramo order by tramo;
select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated','service_role') order by table_name,grantee,privilege_type;
