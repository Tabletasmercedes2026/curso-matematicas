-- =====================================================================
-- ETAPA 2: preguntas, respuestas, mensajes, publicaciones, tareas, etc.
-- Ejecútalo DESPUÉS de 1-crear-base.sql y 2-usuarios-iniciales.sql.
-- Pega TODO en Supabase → SQL Editor → Run. Se puede repetir sin borrar datos.
-- =====================================================================

-- ---------- TABLAS ----------
-- Cada "documento" es una pregunta, un intento, un mensaje, una publicación, etc.
-- Las columnas de abajo (salones, alumnas_leen, ...) dicen QUIÉN puede leerlo.
-- Las calcula el servidor, nunca la página.
create table if not exists public.docs (
  coleccion      text    not null check (coleccion in
                   ('bimestres','preguntas','videos','intentos','comentarios','mensajes',
                    'publicaciones','comentariosPub','entregas','juegos')),
  id             text    not null check (id ~ '^[A-Za-z0-9_.:-]{1,80}$'),
  datos          jsonb   not null default '{}'::jsonb,
  salones        text[]  not null default '{}',     -- ej. {'1-A'} o {'todos'}
  alumnas_leen   boolean not null default false,    -- las alumnas de esos salones lo ven
  docentes_leen  boolean not null default false,    -- los docentes de esos salones lo ven
  admin_ve       boolean not null default true,     -- admin, director y subdirector lo ven
  duenos         text[]  not null default '{}',     -- ids (u_DNI) que siempre lo ven
  borrado        boolean not null default false,
  actualizado_at timestamptz not null default clock_timestamp(),
  primary key (coleccion, id)
);
create index if not exists docs_actualizado_idx on public.docs (actualizado_at);
create index if not exists docs_col_idx on public.docs (coleccion, borrado);

-- Fotos y archivos. Se piden de a uno, solo cuando se muestran.
create table if not exists public.archivos (
  id        text primary key check (id ~ '^a[a-z0-9]{10,70}$'),
  dueno     text,
  contenido text not null,
  creado_at timestamptz not null default now()
);

alter table public.docs enable row level security;
alter table public.archivos enable row level security;
revoke all on public.docs from anon, authenticated;
revoke all on public.archivos from anon, authenticated;

-- ---------- FUNCIONES INTERNAS ----------
create or replace function public.mis_salones(u public.usuarios)
returns text[]
language sql stable set search_path = public as $$
  select case
    when u.rol = 'estudiante' then
      case when u.grado is null or u.seccion is null then '{}'::text[] else array[u.grado || '-' || u.seccion] end
    else coalesce((select array_agg((s->>'grado') || '-' || (s->>'seccion'))
                   from jsonb_array_elements(u.salones) s), '{}'::text[])
  end;
$$;

create or replace function public.texto_a_array(j jsonb)
returns text[]
language sql immutable set search_path = public as $$
  select case jsonb_typeof(j)
    when 'array'  then coalesce((select array_agg(x) from jsonb_array_elements_text(j) x), '{}'::text[])
    when 'string' then array[j #>> '{}']
    else '{}'::text[] end;
$$;

create or replace function public.salon_de(u public.usuarios)
returns text
language sql immutable set search_path = public as $$
  select case when u.grado is null or u.seccion is null then null else u.grado || '-' || u.seccion end;
$$;

-- Guarda o borra UN documento, con todas las reglas de permisos.
create or replace function public.docs_aplicar(me public.usuarios, op jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c        text := op->>'c';
  v_id     text := op->>'id';
  v_op     text := op->>'op';
  d        jsonb := op->'doc';
  me_id    text := 'u_' || me.dni;
  es_admin boolean := (me.rol = 'admin');
  es_doc   boolean := (me.rol = 'docente');
  es_alu   boolean := (me.rol = 'estudiante');
  es_dir   boolean := (me.rol in ('director','subdirector'));
  sal      text[] := public.mis_salones(me);
  ex       public.docs;
  pb       public.docs;
  tu       public.usuarios;
  al       public.usuarios;
  v_salon  text;
  v_para   text[];
  v_txt    text;
  k        text;
  a_sal    text[] := '{}';
  a_alu    boolean := false;
  a_doc    boolean := false;
  a_adm    boolean := true;
  a_due    text[] := '{}';
  n_preg   int;
begin
  if c is null or c not in ('bimestres','preguntas','videos','intentos','comentarios','mensajes',
                            'publicaciones','comentariosPub','entregas','juegos') then
    return jsonb_build_object('ok', false, 'error', 'Colección no válida.');
  end if;
  if v_id is null or v_id !~ '^[A-Za-z0-9_.:-]{1,80}$' then
    return jsonb_build_object('ok', false, 'error', 'Identificador no válido.');
  end if;

  select * into ex from public.docs where coleccion = c and id = v_id;

  -- ===================== BORRAR =====================
  if v_op = 'del' then
    if ex.id is null or ex.borrado then return jsonb_build_object('ok', true); end if;
    if not (es_admin or case c
        when 'bimestres'      then es_doc and ex.salones && sal
        when 'preguntas'      then es_doc and ex.salones && sal
        when 'videos'         then me_id = any(ex.duenos)
        when 'comentarios'    then es_doc and me_id = any(ex.duenos)
        when 'publicaciones'  then ex.datos->>'autorId' = me_id
        when 'juegos'         then ex.datos->>'autorId' = me_id
        when 'comentariosPub' then ex.datos->>'autorId' = me_id
        when 'entregas'       then ex.datos->>'alumnaId' = me_id
        else false end) then
      return jsonb_build_object('ok', false, 'error', 'No tienes permiso para quitar esto.');
    end if;
    if c = 'publicaciones' then
      update public.docs set borrado = true, datos = '{}'::jsonb, actualizado_at = clock_timestamp()
       where coleccion in ('comentariosPub','entregas') and datos->>'publicacionId' = v_id and not borrado;
    end if;
    update public.docs set borrado = true, datos = '{}'::jsonb, actualizado_at = clock_timestamp()
     where coleccion = c and id = v_id;
    return jsonb_build_object('ok', true);
  end if;

  -- ===================== GUARDAR =====================
  if v_op is distinct from 'set' then return jsonb_build_object('ok', false, 'error', 'Operación no válida.'); end if;
  if es_dir and c <> 'comentariosPub' then
    return jsonb_build_object('ok', false, 'error', 'El director y el subdirector solo pueden comentar.');
  end if;
  if d is null or jsonb_typeof(d) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'Datos no válidos.');
  end if;
  if pg_column_size(d) > 300000 then
    return jsonb_build_object('ok', false, 'error', 'El documento es demasiado grande.');
  end if;
  d := d || jsonb_build_object('id', v_id);

  -- quién puede tocar un documento que ya existe
  if ex.id is not null and not ex.borrado then
    if not (case c
        when 'bimestres'      then es_admin or (es_doc and ex.salones && sal)
        when 'preguntas'      then es_admin or (es_doc and ex.salones && sal)
        when 'videos'         then es_admin or me_id = any(ex.duenos)
        when 'comentarios'    then es_admin or (es_doc and me_id = any(ex.duenos))
        when 'intentos'       then ex.datos->>'alumnaId' = me_id
        when 'publicaciones'  then es_admin or ex.datos->>'autorId' = me_id
        when 'juegos'         then es_admin or ex.datos->>'autorId' = me_id
        when 'entregas'       then ex.datos->>'alumnaId' = me_id
        else false end) then
      -- mensajes y comentariosPub no se pueden editar: si ya existe, no se hace nada
      if c in ('mensajes','comentariosPub') then return jsonb_build_object('ok', true); end if;
      return jsonb_build_object('ok', false, 'error', 'No tienes permiso para cambiar esto.');
    end if;
  end if;

  if c = 'bimestres' then
    v_salon := coalesce(d->>'grado', '') || '-' || coalesce(d->>'seccion', '');
    if v_salon !~ '^[1-5]-[A-H]$' or coalesce(d->>'n', '') !~ '^[1-4]$' then
      return jsonb_build_object('ok', false, 'error', 'Bimestre no válido.');
    end if;
    if v_id <> 'b_' || coalesce(d->>'grado', '') || coalesce(d->>'seccion', '') || '_' || coalesce(d->>'n', '') then
      return jsonb_build_object('ok', false, 'error', 'Identificador de bimestre no válido.');
    end if;
    if not (es_admin or (es_doc and v_salon = any(sal))) then
      return jsonb_build_object('ok', false, 'error', 'Ese salón no es tuyo.');
    end if;
    a_sal := array[v_salon]; a_alu := true; a_doc := true;

  elsif c = 'preguntas' then
    v_salon := coalesce(d->>'grado', '') || '-' || coalesce(d->>'seccion', '');
    if v_salon !~ '^[1-5]-[A-H]$' or coalesce(d->>'bimestre', '') !~ '^[1-4]$' then
      return jsonb_build_object('ok', false, 'error', 'Pregunta no válida.');
    end if;
    if not (es_admin or (es_doc and v_salon = any(sal))) then
      return jsonb_build_object('ok', false, 'error', 'Ese salón no es tuyo.');
    end if;
    if ex.id is null or ex.borrado then
      select count(*) into n_preg from public.docs
       where coleccion = 'preguntas' and not borrado
         and datos->>'grado' = d->>'grado' and datos->>'seccion' = d->>'seccion' and datos->>'bimestre' = d->>'bimestre';
      if n_preg >= 50 then
        return jsonb_build_object('ok', false, 'error', 'Ya hay 50 preguntas en ese bimestre.');
      end if;
    end if;
    a_sal := array[v_salon]; a_alu := true; a_doc := true;
    a_due := array[coalesce(d->>'docenteId', me_id)];

  elsif c = 'videos' then
    v_salon := coalesce(d->>'grado', '') || '-' || coalesce(d->>'seccion', '');
    if v_salon !~ '^[1-5]-[A-H]$' then return jsonb_build_object('ok', false, 'error', 'Salón no válido.'); end if;
    if not (es_admin or (es_doc and v_salon = any(sal))) then
      return jsonb_build_object('ok', false, 'error', 'Ese salón no es tuyo.');
    end if;
    a_sal := array[v_salon]; a_alu := true; a_doc := true;
    a_due := array[coalesce(d->>'docenteId', me_id)];

  elsif c = 'intentos' then
    if not es_alu then return jsonb_build_object('ok', false, 'error', 'Solo las alumnas responden.'); end if;
    v_salon := coalesce(d->>'grado', '') || '-' || coalesce(d->>'seccion', '');
    if d->>'alumnaId' is distinct from me_id or v_salon is distinct from public.salon_de(me) or coalesce(d->>'bimestre', '') !~ '^[1-4]$' then
      return jsonb_build_object('ok', false, 'error', 'Intento no válido.');
    end if;
    if exists (select 1 from public.docs x where x.coleccion = 'intentos' and not x.borrado and x.id <> v_id
                and x.datos->>'alumnaId' = me_id and x.datos->>'bimestre' = d->>'bimestre') then
      return jsonb_build_object('ok', false, 'error', 'Ya tienes un intento en este bimestre.');
    end if;
    if ex.id is not null and not ex.borrado then
      -- no se pueden cambiar las preguntas ni las respuestas ya enviadas
      if ex.datos->'preguntaIds' is distinct from d->'preguntaIds' then
        return jsonb_build_object('ok', false, 'error', 'No se puede cambiar el intento.');
      end if;
      if exists (
        select 1 from jsonb_array_elements(coalesce(ex.datos->'respuestas', '[]'::jsonb)) o
        where not exists (
          select 1 from jsonb_array_elements(coalesce(d->'respuestas', '[]'::jsonb)) n
          where n->>'preguntaId' = o->>'preguntaId' and n->>'alternativa' = o->>'alternativa')) then
        return jsonb_build_object('ok', false, 'error', 'No se pueden cambiar respuestas ya enviadas.');
      end if;
    end if;
    -- el servidor calcula si cada respuesta es correcta (la página no puede inventarlo)
    d := jsonb_set(d, '{respuestas}', coalesce((
      select jsonb_agg(r || jsonb_build_object('correcta', coalesce(
               (r->>'alternativa') = (select p.datos->>'correcta' from public.docs p
                                       where p.coleccion = 'preguntas' and p.id = r->>'preguntaId' and not p.borrado),
               false)) order by o)
      from jsonb_array_elements(coalesce(d->'respuestas', '[]'::jsonb)) with ordinality as t(r, o)
    ), '[]'::jsonb));
    a_sal := array[v_salon]; a_doc := true; a_due := array[me_id];

  elsif c = 'comentarios' then
    if not (es_admin or es_doc) then return jsonb_build_object('ok', false, 'error', 'No tienes permiso.'); end if;
    select * into al from public.usuarios where 'u_' || dni = d->>'alumnaId' and rol = 'estudiante';
    if al.dni is null then return jsonb_build_object('ok', false, 'error', 'No existe esa alumna.'); end if;
    if es_doc and not (public.salon_de(al) = any(sal)) then
      return jsonb_build_object('ok', false, 'error', 'Esa alumna no es de tus salones.');
    end if;
    if es_doc and d->>'docenteId' is distinct from me_id then return jsonb_build_object('ok', false, 'error', 'Comentario no válido.'); end if;
    a_sal := array[public.salon_de(al)]; a_doc := true;
    a_due := array['u_' || al.dni, coalesce(d->>'docenteId', me_id)];

  elsif c = 'mensajes' then
    if d->>'de' is distinct from me_id then return jsonb_build_object('ok', false, 'error', 'Mensaje no válido.'); end if;
    v_txt := btrim(coalesce(d->>'texto', ''));
    if length(v_txt) < 1 or length(v_txt) > 4000 then
      return jsonb_build_object('ok', false, 'error', 'El mensaje está vacío o es muy largo.');
    end if;
    v_txt := coalesce(d->>'para', '');
    a_due := array[me_id];
    if v_txt = 'grupo:todos' then
      if not es_admin then return jsonb_build_object('ok', false, 'error', 'Solo administración escribe a todos.'); end if;
      a_sal := array['todos']; a_alu := true; a_doc := true;
    elsif v_txt ~ '^grupo:[1-5]-[A-H]$' then
      v_salon := substr(v_txt, 7);
      if not (es_admin or (es_doc and v_salon = any(sal))) then
        return jsonb_build_object('ok', false, 'error', 'Solo puedes escribir a tus salones.');
      end if;
      a_sal := array[v_salon]; a_alu := true; a_doc := true;
    elsif v_txt ~ '^u_[0-9]{8}$' then
      select * into tu from public.usuarios where dni = substr(v_txt, 3);
      if tu.dni is null then return jsonb_build_object('ok', false, 'error', 'No existe esa persona.'); end if;
      if not (es_admin
              or (es_doc and (tu.rol <> 'estudiante' or public.salon_de(tu) = any(sal)))
              or (es_alu and tu.rol <> 'estudiante')) then
        return jsonb_build_object('ok', false, 'error', 'No puedes escribirle a esa persona.');
      end if;
      a_due := array[me_id, v_txt];
    else
      return jsonb_build_object('ok', false, 'error', 'Destinatario no válido.');
    end if;

  elsif c = 'publicaciones' or c = 'juegos' then
    if not (es_admin or es_doc) then return jsonb_build_object('ok', false, 'error', 'No tienes permiso.'); end if;
    if d->>'autorId' is distinct from me_id and not (es_admin and ex.id is not null and not ex.borrado) then
      return jsonb_build_object('ok', false, 'error', 'Autor no válido.');
    end if;
    v_para := public.texto_a_array(d->'para');
    if coalesce(array_length(v_para, 1), 0) = 0 then
      return jsonb_build_object('ok', false, 'error', 'Elige al menos un salón.');
    end if;
    foreach k in array v_para loop
      if k !~ '^[1-5]-[A-H]$' and k <> 'todos' then
        return jsonb_build_object('ok', false, 'error', 'Salón no válido.');
      end if;
      if es_doc and not (k = any(sal)) then
        return jsonb_build_object('ok', false, 'error', 'Solo puedes publicar para tus salones.');
      end if;
    end loop;
    a_sal := v_para; a_alu := true; a_doc := true;
    a_due := array[coalesce(d->>'autorId', me_id)];

  elsif c = 'comentariosPub' then
    if not es_dir then return jsonb_build_object('ok', false, 'error', 'Solo dirección comenta.'); end if;
    if d->>'autorId' is distinct from me_id then return jsonb_build_object('ok', false, 'error', 'Comentario no válido.'); end if;
    v_txt := btrim(coalesce(d->>'texto', ''));
    if length(v_txt) < 1 or length(v_txt) > 3000 then
      return jsonb_build_object('ok', false, 'error', 'El comentario está vacío o es muy largo.');
    end if;
    select * into pb from public.docs where coleccion = 'publicaciones' and id = d->>'publicacionId' and not borrado;
    if pb.id is null then return jsonb_build_object('ok', false, 'error', 'No existe esa publicación.'); end if;
    a_due := array[me_id, coalesce(pb.datos->>'autorId', me_id)];
    if coalesce(d->>'publico', 'false') = 'true' then
      a_sal := pb.salones; a_alu := true; a_doc := true; a_adm := true;
    else
      a_adm := false;
    end if;

  elsif c = 'entregas' then
    if not es_alu then return jsonb_build_object('ok', false, 'error', 'Solo las alumnas entregan.'); end if;
    if d->>'alumnaId' is distinct from me_id then return jsonb_build_object('ok', false, 'error', 'Entrega no válida.'); end if;
    select * into pb from public.docs where coleccion = 'publicaciones' and id = d->>'publicacionId' and not borrado;
    if pb.id is null or pb.datos->>'tipo' is distinct from 'tarea'
       or not (public.salon_de(me) = any(pb.salones) or 'todos' = any(pb.salones)) then
      return jsonb_build_object('ok', false, 'error', 'Esa tarea no es de tu salón.');
    end if;
    a_sal := pb.salones; a_doc := true; a_due := array[me_id];
  end if;

  insert into public.docs (coleccion, id, datos, salones, alumnas_leen, docentes_leen, admin_ve, duenos, borrado, actualizado_at)
  values (c, v_id, d, a_sal, a_alu, a_doc, a_adm, a_due, false, clock_timestamp())
  on conflict (coleccion, id) do update set
    datos = excluded.datos, salones = excluded.salones, alumnas_leen = excluded.alumnas_leen,
    docentes_leen = excluded.docentes_leen, admin_ve = excluded.admin_ve, duenos = excluded.duenos,
    borrado = false, actualizado_at = clock_timestamp();
  return jsonb_build_object('ok', true);
end $$;

-- ---------- FUNCIONES QUE USA LA PÁGINA ----------

-- Trae los documentos que PUEDE ver quien pregunta. p_desde = solo lo que cambió desde esa hora.
create or replace function public.app_datos(p_token uuid, p_desde timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me     public.usuarios;
  me_id  text;
  sal    text[];
  res    jsonb;
  n      int;
  ultimo timestamptz;
  ahora  timestamptz := clock_timestamp();
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  me_id := 'u_' || me.dni;
  sal := public.mis_salones(me);

  with v as (
    select d.* from public.docs d
    where ((p_desde is null and not d.borrado) or (p_desde is not null and d.actualizado_at >= p_desde))
      and (
           (me.rol in ('admin','director','subdirector') and d.admin_ve)
        or me_id = any(d.duenos)
        or (me.rol = 'estudiante' and d.alumnas_leen and (d.salones && sal or 'todos' = any(d.salones)))
        or (me.rol = 'docente'    and d.docentes_leen and (d.salones && sal or 'todos' = any(d.salones)))
      )
    order by d.actualizado_at, d.coleccion, d.id
    limit 2000
  )
  select coalesce(jsonb_agg(jsonb_build_object('c', coleccion, 'id', id, 'datos', datos, 'borrado', borrado)), '[]'::jsonb),
         count(*), max(actualizado_at)
    into res, n, ultimo from v;

  return jsonb_build_object('ok', true, 'docs', res, 'ahora', ahora,
                            'siguiente', case when n >= 2000 then ultimo else null end);
end $$;

-- Guarda o borra varios documentos a la vez (cada uno con sus permisos).
create or replace function public.app_guardar_docs(p_token uuid, p_ops jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me  public.usuarios;
  op  jsonb;
  r   jsonb;
  out jsonb := '[]'::jsonb;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 100 then
    return jsonb_build_object('ok', false, 'error', 'Demasiados cambios a la vez.');
  end if;
  for op in select value from jsonb_array_elements(p_ops) loop
    begin
      r := public.docs_aplicar(me, op);
    exception when others then
      r := jsonb_build_object('ok', false, 'error', 'Error interno al guardar.');
    end;
    out := out || jsonb_build_array(r);
  end loop;
  return jsonb_build_object('ok', true, 'resultados', out);
end $$;

-- Fotos y archivos
create or replace function public.app_subir_archivo(p_token uuid, p_id text, p_contenido text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.usuarios;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  if me.rol in ('director','subdirector') then return jsonb_build_object('ok', false, 'error', 'No tienes permiso.'); end if;
  if p_id !~ '^a[a-z0-9]{10,70}$' or p_contenido is null or p_contenido not like 'data:%' or length(p_contenido) > 3500000 then
    return jsonb_build_object('ok', false, 'error', 'Archivo no válido.');
  end if;
  insert into public.archivos (id, dueno, contenido) values (p_id, 'u_' || me.dni, p_contenido)
  on conflict (id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_archivo(p_token uuid, p_id text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.usuarios; v text;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  select contenido into v from public.archivos where id = p_id;
  if v is null then return jsonb_build_object('ok', false, 'error', 'No existe.'); end if;
  return jsonb_build_object('ok', true, 'contenido', v);
end $$;

-- ---------- PERMISOS ----------
revoke execute on function public.mis_salones(public.usuarios)            from public, anon, authenticated;
revoke execute on function public.texto_a_array(jsonb)                    from public, anon, authenticated;
revoke execute on function public.salon_de(public.usuarios)               from public, anon, authenticated;
revoke execute on function public.docs_aplicar(public.usuarios, jsonb)    from public, anon, authenticated;

grant execute on function public.app_datos(uuid, timestamptz)             to anon, authenticated;
grant execute on function public.app_guardar_docs(uuid, jsonb)            to anon, authenticated;
grant execute on function public.app_subir_archivo(uuid, text, text)      to anon, authenticated;
grant execute on function public.app_archivo(uuid, text)                  to anon, authenticated;
