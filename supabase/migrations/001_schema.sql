begin;
create table public.semestres (id uuid primary key default gen_random_uuid(), codigo text not null unique, inicio date, fin date, check(fin >= inicio));
create table public.facultades (id uuid primary key default gen_random_uuid(), nombre text not null unique);
create table public.escuelas (id uuid primary key default gen_random_uuid(), facultad_id uuid not null references public.facultades, nombre text not null, director text, correo_director text, celular_director text, unique(facultad_id,nombre));
create table public.estados_curso (id uuid primary key default gen_random_uuid(), nombre text not null unique);
create table public.cursos (id uuid primary key default gen_random_uuid(), escuela_id uuid not null references public.escuelas, nombre text not null, ciclo integer not null check(ciclo>0), creditos numeric(6,2) not null check(creditos>0), ht numeric(8,2) not null default 0 check(ht>=0), hp numeric(8,2) not null default 0 check(hp>=0));
create table public.cursos_semestre (id uuid primary key default gen_random_uuid(), curso_id uuid not null references public.cursos, semestre_id uuid not null references public.semestres, estado_id uuid references public.estados_curso, carpeta_url text, observacion text, unique(curso_id,semestre_id));
create table public.docentes (id uuid primary key default gen_random_uuid(), nombres text not null, apellidos text not null, correo text, celular text);
create table public.tipos_contrato (id uuid primary key default gen_random_uuid(), nombre text not null unique);
create table public.docentes_contratos (docente_id uuid not null references public.docentes, contrato_id uuid not null references public.tipos_contrato, primary key(docente_id,contrato_id));
create table public.responsabilidades (id uuid primary key default gen_random_uuid(), principal text not null, secundaria text not null, unique(principal,secundaria));
create table public.asignaciones (id uuid primary key default gen_random_uuid(), curso_semestre_id uuid not null references public.cursos_semestre, docente_id uuid not null references public.docentes, responsabilidad_id uuid not null references public.responsabilidades, contrato_id uuid not null, estado_informacion text not null default 'Pendiente' check(estado_informacion in ('Enviado','Terminado','No tiene material','Pendiente')), foreign key(docente_id,contrato_id) references public.docentes_contratos(docente_id,contrato_id), unique(curso_semestre_id,docente_id,responsabilidad_id,contrato_id));
create table public.tarifarios (id uuid primary key default gen_random_uuid(), nombre text not null unique);
create table public.tarifas (id uuid primary key default gen_random_uuid(), tarifario_id uuid not null references public.tarifarios, responsabilidad_id uuid not null references public.responsabilidades, tramo text not null check(tramo in ('hasta_2','3_a_5','6_o_mas')), monto_unitario numeric(12,2) not null check(monto_unitario>=0), cantidad_referencia integer not null default 1 check(cantidad_referencia>0), unique(tarifario_id,responsabilidad_id,tramo));
create table public.componentes_curso (id uuid primary key default gen_random_uuid(), curso_semestre_id uuid not null references public.cursos_semestre, tarifa_id uuid not null references public.tarifas, cantidad numeric(10,2) not null check(cantidad>0), monto_unitario numeric(12,2) not null check(monto_unitario>=0), unique(curso_semestre_id,tarifa_id));
create table public.trabajos_realizados (id uuid primary key default gen_random_uuid(), asignacion_id uuid not null references public.asignaciones, componente_id uuid not null references public.componentes_curso, horas numeric(10,2) not null default 0 check(horas>=0), cantidad numeric(10,2) not null check(cantidad>0), observacion text);
create table public.remuneraciones (id uuid primary key default gen_random_uuid(), trabajo_id uuid not null unique references public.trabajos_realizados, bonificacion numeric(12,2) not null default 0 check(bonificacion>=0), monto numeric(12,2) not null check(monto>=0), estado_administrativo text not null default 'Pendiente' check(estado_administrativo in ('Pendiente','En proceso','Aprobado')), observacion text);
create table public.desembolsos (id uuid primary key default gen_random_uuid(), remuneracion_id uuid not null references public.remuneraciones, fecha date not null, monto numeric(12,2) not null check(monto>0), referencia text, observacion text);
create table public.presupuestos (id uuid primary key default gen_random_uuid(), semestre_id uuid not null unique references public.semestres, monto_asignado numeric(14,2) not null check(monto_asignado>=0));
create table public.asesores (id uuid primary key default gen_random_uuid(), nombres text not null, apellidos text not null);
create table public.pagos_asesores (id uuid primary key default gen_random_uuid(), asesor_id uuid not null references public.asesores, semestre_id uuid not null references public.semestres, escuela_id uuid not null references public.escuelas, cantidad_cursos integer not null check(cantidad_cursos>0), costo_por_curso numeric(12,2) not null default 800 check(costo_por_curso>=0), observacion text, unique(asesor_id,semestre_id,escuela_id));
create table public.disenadores (id uuid primary key default gen_random_uuid(), nombres text not null, apellidos text not null);
create table public.tipos_recurso (id uuid primary key default gen_random_uuid(), nombre text not null unique);
create table public.recursos_curso (id uuid primary key default gen_random_uuid(), curso_semestre_id uuid not null references public.cursos_semestre, tipo_recurso_id uuid not null references public.tipos_recurso, nombre text not null, enlace text);
create table public.tarifas_recursos (id uuid primary key default gen_random_uuid(), tipo_recurso_id uuid not null references public.tipos_recurso, tipo_personal text not null check(tipo_personal in ('Interno','Externo')), fuera_horario boolean not null, monto numeric(12,2) not null check(monto>=0), vigente_desde date not null, unique(tipo_recurso_id,tipo_personal,fuera_horario,vigente_desde));
create table public.trabajos_diseno (id uuid primary key default gen_random_uuid(), recurso_id uuid not null references public.recursos_curso, disenador_id uuid not null references public.disenadores, tarifa_id uuid references public.tarifas_recursos, tipo_personal text not null check(tipo_personal in ('Interno','Externo')), fuera_horario boolean not null, costo numeric(12,2) not null check(costo>=0), observacion text);
create table public.trabajos_extras (id uuid primary key default gen_random_uuid(), curso_semestre_id uuid not null references public.cursos_semestre, responsable text not null, descripcion text not null, fuera_horario boolean not null, costo numeric(12,2) not null check(costo>=0), observacion text);
-- Control de coherencia entre asignacion y componente.
create function public.validar_trabajo() returns trigger language plpgsql set search_path = '' as $$
begin
 if not exists(select 1 from public.asignaciones a join public.componentes_curso c on c.curso_semestre_id=a.curso_semestre_id join public.tarifas t on t.id=c.tarifa_id and t.responsabilidad_id=a.responsabilidad_id where a.id=new.asignacion_id and c.id=new.componente_id) then raise exception 'Asignacion y componente incompatibles'; end if;
 return new;
end $$;
create trigger validar_trabajo before insert or update on public.trabajos_realizados for each row execute function public.validar_trabajo();
-- Auditoria temporal, indices de FK y cierre de acceso directo a todos los roles cliente.
create function public.actualizar_fecha() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at=now(); return new; end $$;
do $$ declare t text; r record; begin
 foreach t in array array['semestres','facultades','escuelas','estados_curso','cursos','cursos_semestre','docentes','tipos_contrato','docentes_contratos','responsabilidades','asignaciones','tarifarios','tarifas','componentes_curso','trabajos_realizados','remuneraciones','desembolsos','presupuestos','asesores','pagos_asesores','disenadores','tipos_recurso','recursos_curso','tarifas_recursos','trabajos_diseno','trabajos_extras'] loop
 execute format('alter table public.%I add column created_at timestamptz not null default now(), add column updated_at timestamptz not null default now()',t);
 execute format('create trigger actualizar_fecha before update on public.%I for each row execute function public.actualizar_fecha()',t);
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
 execute format('grant select, insert, update on public.%I to service_role',t);
 execute format('create policy bloquear_clientes on public.%I as restrictive for all to anon, authenticated using (false) with check (false)',t);
 end loop;
 for r in select c.conrelid::regclass as tabla, a.attname as columna from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1] where c.contype='f' and c.connamespace='public'::regnamespace loop
 execute format('create index if not exists %I on %s (%I)', 'idx_'||replace(r.tabla::text,'.','_')||'_'||r.columna,r.tabla,r.columna);
 end loop;
end $$;
-- No permitir editar ni borrar desembolsos desde la API del MVP.
revoke update on public.desembolsos from service_role;
revoke execute on function public.validar_trabajo(), public.actualizar_fecha() from public, anon, authenticated;
commit;
