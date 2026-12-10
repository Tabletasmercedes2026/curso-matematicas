-- =====================================================================
-- AULA DE MATEMÁTICA · I.E. "NUESTRA SEÑORA DE LAS MERCEDES"
-- ETAPA 1: usuarios e ingreso por DNI
-- Pega TODO este archivo en Supabase → SQL Editor → Run.
-- Se puede ejecutar más de una vez sin borrar datos.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- TABLAS ----------
create table if not exists public.usuarios (
  dni               text primary key check (dni ~ '^[0-9]{8}$'),
  nombre            text not null check (length(btrim(nombre)) > 0),
  rol               text not null check (rol in ('estudiante','docente','admin','director','subdirector')),
  estado            text not null default 'activo' check (estado in ('activo','inactivo')),
  grado             text check (grado is null or grado in ('1','2','3','4','5')),
  seccion           text check (seccion is null or seccion in ('A','B','C','D','E','F','G','H')),
  salones           jsonb not null default '[]'::jsonb,   -- solo docentes: [{"grado":"1","seccion":"A"}]
  perfil            jsonb not null default '{}'::jsonb,   -- correo, teléfono, apoderada, etc.
  foto              text,
  pin_hash          text,                                  -- código opcional (admin/director/subdirector)
  intentos_fallidos int  not null default 0,
  bloqueado_hasta   timestamptz,
  creado_at         timestamptz not null default now(),
  actualizado_at    timestamptz not null default now()
);
create index if not exists usuarios_salon_idx on public.usuarios (rol, grado, seccion);

create table if not exists public.sesiones (
  token     uuid primary key default gen_random_uuid(),
  dni       text not null references public.usuarios(dni) on delete cascade,
  creado_at timestamptz not null default now(),
  expira_at timestamptz not null default (now() + interval '12 hours')
);
create index if not exists sesiones_dni_idx on public.sesiones (dni);

-- ---------- CERRAR LAS TABLAS ----------
-- La clave pública queda visible en la página, por eso nadie puede leer
-- las tablas directamente: solo pueden usar las funciones de abajo.
alter table public.usuarios enable row level security;
alter table public.sesiones enable row level security;
revoke all on public.usuarios from anon, authenticated;
revoke all on public.sesiones from anon, authenticated;

-- ---------- FUNCIONES INTERNAS (no se pueden llamar desde la página) ----------
create or replace function public.sesion_usuario(p_token uuid)
returns public.usuarios
language sql stable security definer set search_path = public as $$
  select u.* from public.usuarios u
  join public.sesiones s on s.dni = u.dni
  where s.token = p_token and s.expira_at > now() and u.estado = 'activo'
  limit 1;
$$;

create or replace function public.usuario_json(u public.usuarios, con_perfil boolean, con_foto boolean)
returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
           'dni', u.dni, 'nombre', u.nombre, 'rol', u.rol, 'estado', u.estado,
           'grado', u.grado, 'seccion', u.seccion, 'salones', u.salones, 'creado_at', u.creado_at)
      || case when con_perfil then jsonb_build_object('perfil', u.perfil) else '{}'::jsonb end
      || case when con_foto and u.foto is not null then jsonb_build_object('foto', u.foto) else '{}'::jsonb end;
$$;

create or replace function public.salones_validos(j jsonb)
returns boolean
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(j) = 'array' then
    not exists (
      select 1 from jsonb_array_elements(j) e
      where jsonb_typeof(e) <> 'object'
         or (e->>'grado') is null or (e->>'grado') not in ('1','2','3','4','5')
         or (e->>'seccion') is null or (e->>'seccion') not in ('A','B','C','D','E','F','G','H'))
  else false end;
$$;

create or replace function public.perfil_de(j jsonb)
returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'correo',          coalesce(j->>'correo', ''),
    'fechaNacimiento', coalesce(j->>'fechaNacimiento', ''),
    'telefono',        coalesce(j->>'telefono', ''),
    'direccion',       coalesce(j->>'direccion', ''),
    'apoderada',       coalesce(j->>'apoderada', ''),
    'telApoderada',    coalesce(j->>'telApoderada', ''));
$$;

-- ---------- FUNCIONES QUE USA LA PÁGINA ----------

-- Ingreso con DNI (y código si la persona tiene uno)
create or replace function public.app_login(p_dni text, p_pin text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u public.usuarios;
  t uuid;
begin
  p_dni := btrim(coalesce(p_dni, ''));
  if p_dni !~ '^[0-9]{8}$' then
    return jsonb_build_object('ok', false, 'error', 'El DNI debe tener 8 números.');
  end if;
  select * into u from public.usuarios where dni = p_dni;
  if u.dni is null then
    return jsonb_build_object('ok', false, 'error', 'No existe ese DNI.');
  end if;
  if u.estado <> 'activo' then
    return jsonb_build_object('ok', false, 'error', 'La cuenta está inactiva.');
  end if;
  if u.bloqueado_hasta is not null and u.bloqueado_hasta > now() then
    return jsonb_build_object('ok', false, 'error', 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
  end if;
  if u.pin_hash is not null then
    if p_pin is null or btrim(p_pin) = '' then
      return jsonb_build_object('ok', false, 'necesita_pin', true, 'error', 'Escribe tu código de acceso.');
    end if;
    if crypt(btrim(p_pin), u.pin_hash) <> u.pin_hash then
      update public.usuarios
         set intentos_fallidos = case when intentos_fallidos >= 4 then 0 else intentos_fallidos + 1 end,
             bloqueado_hasta   = case when intentos_fallidos >= 4 then now() + interval '15 minutes' else null end
       where dni = u.dni;
      return jsonb_build_object('ok', false, 'necesita_pin', true, 'error', 'Código incorrecto.');
    end if;
    update public.usuarios set intentos_fallidos = 0, bloqueado_hasta = null where dni = u.dni;
  end if;
  delete from public.sesiones where dni = u.dni and expira_at < now();
  insert into public.sesiones (dni) values (u.dni) returning token into t;
  return jsonb_build_object('ok', true, 'token', t, 'usuario', public.usuario_json(u, true, true));
end $$;

create or replace function public.app_logout(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from public.sesiones where token = p_token;
  return jsonb_build_object('ok', true);
end $$;

-- Lista de usuarios que PUEDE ver quien pregunta:
--   admin/director/subdirector → todos
--   docente → su personal + las alumnas de SUS salones
--   alumna → ella misma + el personal del colegio
create or replace function public.app_usuarios(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.usuarios;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  return jsonb_build_object('ok', true, 'usuarios', coalesce((
    select jsonb_agg(
             public.usuario_json(u, (me.rol in ('admin','director','subdirector') or u.dni = me.dni), (u.dni = me.dni))
             order by u.rol, u.nombre)
    from public.usuarios u
    where me.rol in ('admin','director','subdirector')
       or u.dni = me.dni
       or u.rol <> 'estudiante'
       or (me.rol = 'docente' and u.estado = 'activo' and exists (
             select 1 from jsonb_array_elements(me.salones) s
             where s->>'grado' = u.grado and s->>'seccion' = u.seccion))
  ), '[]'::jsonb));
end $$;

-- Subir Excel (solo administrador). p_simular = true → solo cuenta, no guarda.
-- p_tipo: 'alumnas' o 'personal'
create or replace function public.app_importar_usuarios(
  p_token uuid, p_filas jsonb, p_tipo text,
  p_simular boolean default true, p_desactivar boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.usuarios;
  f jsonb;
  ex public.usuarios;
  i int := 0;
  v_dni text; v_nombre text; v_rol text; v_grado text; v_seccion text; v_fila text;
  nuevos int := 0; actualizados int := 0; iguales int := 0; desact int := 0; n_err int := 0;
  errores jsonb := '[]'::jsonb;
  dnis text[] := '{}';
  activas int;
  motivo text;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  if me.rol <> 'admin' then
    return jsonb_build_object('ok', false, 'error', 'Solo el administrador puede subir un Excel.');
  end if;
  if p_tipo not in ('alumnas','personal') then
    return jsonb_build_object('ok', false, 'error', 'Tipo de Excel no válido.');
  end if;
  if jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then
    return jsonb_build_object('ok', false, 'error', 'El Excel no tiene filas.');
  end if;
  if jsonb_array_length(p_filas) > 5000 then
    return jsonb_build_object('ok', false, 'error', 'El Excel tiene demasiadas filas (máximo 5000).');
  end if;

  for f in select value from jsonb_array_elements(p_filas) loop
    i := i + 1;
    v_fila   := coalesce(f->>'fila', i::text);
    v_dni    := btrim(coalesce(f->>'dni', ''));
    v_nombre := regexp_replace(btrim(coalesce(f->>'nombre', '')), '\s+', ' ', 'g');
    v_grado  := nullif(btrim(coalesce(f->>'grado', '')), '');
    v_seccion:= upper(nullif(btrim(coalesce(f->>'seccion', '')), ''));
    v_rol    := case when p_tipo = 'alumnas' then 'estudiante' else lower(btrim(coalesce(f->>'rol', ''))) end;
    motivo := null;

    if v_dni !~ '^[0-9]{8}$' then motivo := 'DNI no válido (deben ser 8 números)';
    elsif v_dni = any(dnis) then motivo := 'DNI repetido dentro del Excel';
    elsif length(v_nombre) < 3 then motivo := 'Falta el nombre';
    elsif v_rol not in ('estudiante','docente','admin','director','subdirector') then motivo := 'Rol no válido';
    elsif p_tipo = 'personal' and v_rol = 'estudiante' then motivo := 'El rol no puede ser alumna en el Excel del personal';
    elsif p_tipo = 'alumnas' and (v_grado is null or v_grado not in ('1','2','3','4','5')) then motivo := 'Grado no válido (1 a 5)';
    elsif p_tipo = 'alumnas' and (v_seccion is null or v_seccion not in ('A','B','C','D','E','F','G','H')) then motivo := 'Sección no válida (A a H)';
    end if;

    if motivo is null then
      select * into ex from public.usuarios where dni = v_dni;
      if ex.dni is not null then
        if p_tipo = 'alumnas' and ex.rol <> 'estudiante' then motivo := 'Ese DNI pertenece al personal';
        elsif p_tipo = 'personal' and ex.rol = 'estudiante' then motivo := 'Ese DNI pertenece a una alumna';
        elsif p_tipo = 'personal' and ex.dni = me.dni and v_rol <> 'admin' then motivo := 'No puedes cambiar tu propio rol';
        end if;
      end if;
    end if;

    if motivo is not null then
      n_err := n_err + 1;
      if n_err <= 100 then
        errores := errores || jsonb_build_object('fila', v_fila, 'dni', v_dni, 'motivo', motivo);
      end if;
      continue;
    end if;

    dnis := dnis || v_dni;

    if ex.dni is null then
      nuevos := nuevos + 1;
      if not p_simular then
        insert into public.usuarios (dni, nombre, rol, grado, seccion, perfil)
        values (v_dni, v_nombre, v_rol,
                case when v_rol = 'estudiante' then v_grado end,
                case when v_rol = 'estudiante' then v_seccion end,
                public.perfil_de('{}'::jsonb));
      end if;
    elsif ex.nombre = v_nombre and ex.rol = v_rol and ex.estado = 'activo'
          and ex.grado is not distinct from (case when v_rol = 'estudiante' then v_grado end)
          and ex.seccion is not distinct from (case when v_rol = 'estudiante' then v_seccion end) then
      iguales := iguales + 1;
    else
      actualizados := actualizados + 1;
      if not p_simular then
        update public.usuarios
           set nombre  = v_nombre,
               rol     = v_rol,
               estado  = 'activo',
               grado   = case when v_rol = 'estudiante' then v_grado end,
               seccion = case when v_rol = 'estudiante' then v_seccion end,
               salones = case when v_rol = 'docente' then salones else '[]'::jsonb end,
               actualizado_at = now()
         where dni = v_dni;
      end if;
    end if;
  end loop;

  -- Pasar a inactivas las alumnas que ya no vienen en el Excel
  if p_desactivar and p_tipo = 'alumnas' then
    select count(*) into activas from public.usuarios where rol = 'estudiante' and estado = 'activo';
    select count(*) into desact from public.usuarios
     where rol = 'estudiante' and estado = 'activo' and not (dni = any(dnis));
    if activas > 0 and desact > 0 and desact::numeric / activas > 0.4 then
      return jsonb_build_object('ok', false, 'error',
        'Este Excel dejaría inactivas a ' || desact || ' de ' || activas ||
        ' alumnas. Parece incompleto, así que no se guardó nada. Revisa el archivo.');
    end if;
    if not p_simular and desact > 0 then
      update public.usuarios set estado = 'inactivo', actualizado_at = now()
       where rol = 'estudiante' and estado = 'activo' and not (dni = any(dnis));
      delete from public.sesiones where dni in (select dni from public.usuarios where estado = 'inactivo');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'simulado', p_simular,
    'nuevos', nuevos, 'actualizados', actualizados, 'iguales', iguales,
    'desactivados', desact, 'total_errores', n_err, 'errores', errores);
end $$;

-- Registrar a una persona (solo administrador)
create or replace function public.app_crear_usuario(p_token uuid, p_usuario jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.usuarios;
  v_dni text; v_nombre text; v_rol text; v_grado text; v_seccion text; v_sal jsonb;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  if me.rol <> 'admin' then return jsonb_build_object('ok', false, 'error', 'Solo el administrador puede registrar.'); end if;

  v_dni     := btrim(coalesce(p_usuario->>'login', p_usuario->>'dni', ''));
  v_nombre  := regexp_replace(btrim(coalesce(p_usuario->>'nombre', '')), '\s+', ' ', 'g');
  v_rol     := coalesce(p_usuario->>'rol', '');
  v_grado   := nullif(p_usuario->>'grado', '');
  v_seccion := nullif(p_usuario->>'seccion', '');
  v_sal     := coalesce(p_usuario->'salones', '[]'::jsonb);

  if v_dni !~ '^[0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'El DNI debe tener 8 números.'); end if;
  if length(v_nombre) < 3 then return jsonb_build_object('ok', false, 'error', 'Falta el nombre.'); end if;
  if v_rol not in ('estudiante','docente','admin','director','subdirector') then
    return jsonb_build_object('ok', false, 'error', 'Rol no válido.');
  end if;
  if v_rol = 'estudiante' and (v_grado is null or v_grado not in ('1','2','3','4','5') or v_seccion is null or v_seccion not in ('A','B','C','D','E','F','G','H')) then
    return jsonb_build_object('ok', false, 'error', 'Grado o sección no válidos.');
  end if;
  if v_rol = 'docente' and not public.salones_validos(v_sal) then
    return jsonb_build_object('ok', false, 'error', 'Salones no válidos.');
  end if;
  if exists (select 1 from public.usuarios where dni = v_dni) then
    return jsonb_build_object('ok', false, 'error', 'Ese DNI ya existe.');
  end if;

  insert into public.usuarios (dni, nombre, rol, grado, seccion, salones, perfil)
  values (v_dni, v_nombre, v_rol,
          case when v_rol = 'estudiante' then v_grado end,
          case when v_rol = 'estudiante' then v_seccion end,
          case when v_rol = 'docente' then v_sal else '[]'::jsonb end,
          public.perfil_de(p_usuario));
  return jsonb_build_object('ok', true);
end $$;

-- Editar a una persona. Admin: todo. Cada persona: solo su propio perfil.
create or replace function public.app_actualizar_usuario(p_token uuid, p_dni text, p_cambios jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.usuarios;
  obj public.usuarios;
  es_admin boolean;
  v_rol text; v_estado text; v_grado text; v_seccion text; v_sal jsonb; v_foto text;
  v_perfil jsonb;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  es_admin := (me.rol = 'admin');
  if not es_admin and me.dni <> p_dni then
    return jsonb_build_object('ok', false, 'error', 'No tienes permiso para editar a otra persona.');
  end if;
  select * into obj from public.usuarios where dni = p_dni;
  if obj.dni is null then return jsonb_build_object('ok', false, 'error', 'No existe esa persona.'); end if;

  v_perfil := coalesce((
    select jsonb_object_agg(k, p_cambios->>k)
    from unnest(array['correo','fechaNacimiento','telefono','direccion','apoderada','telApoderada']) k
    where p_cambios ? k), '{}'::jsonb);
  v_foto := case when p_cambios ? 'fotoPerfil' then nullif(p_cambios->>'fotoPerfil', '') else obj.foto end;
  if v_foto is not null and length(v_foto) > 400000 then
    return jsonb_build_object('ok', false, 'error', 'La foto es muy pesada.');
  end if;

  if es_admin then
    v_rol     := coalesce(p_cambios->>'rol', obj.rol);
    v_estado  := coalesce(p_cambios->>'estado', obj.estado);
    v_grado   := case when p_cambios ? 'grado'   then nullif(p_cambios->>'grado', '')   else obj.grado end;
    v_seccion := case when p_cambios ? 'seccion' then nullif(p_cambios->>'seccion', '') else obj.seccion end;
    v_sal     := case when p_cambios ? 'salones' then p_cambios->'salones' else obj.salones end;
    if v_rol not in ('estudiante','docente','admin','director','subdirector') then
      return jsonb_build_object('ok', false, 'error', 'Rol no válido.');
    end if;
    if v_estado not in ('activo','inactivo') then
      return jsonb_build_object('ok', false, 'error', 'Estado no válido.');
    end if;
    if v_rol = 'estudiante' and (v_grado is null or v_grado not in ('1','2','3','4','5') or v_seccion is null or v_seccion not in ('A','B','C','D','E','F','G','H')) then
      return jsonb_build_object('ok', false, 'error', 'Grado o sección no válidos.');
    end if;
    if v_rol = 'docente' and not public.salones_validos(v_sal) then
      return jsonb_build_object('ok', false, 'error', 'Salones no válidos.');
    end if;
    if p_dni = me.dni and (v_rol <> 'admin' or v_estado <> 'activo') then
      return jsonb_build_object('ok', false, 'error', 'No puedes quitarte tu propio acceso de administrador.');
    end if;
    update public.usuarios set
      nombre  = coalesce(nullif(regexp_replace(btrim(coalesce(p_cambios->>'nombre', '')), '\s+', ' ', 'g'), ''), nombre),
      rol     = v_rol,
      estado  = v_estado,
      grado   = case when v_rol = 'estudiante' then v_grado end,
      seccion = case when v_rol = 'estudiante' then v_seccion end,
      salones = case when v_rol = 'docente' then v_sal else '[]'::jsonb end,
      perfil  = perfil || v_perfil,
      foto    = v_foto,
      actualizado_at = now()
    where dni = p_dni;
    if v_estado = 'inactivo' then delete from public.sesiones where dni = p_dni; end if;
  else
    update public.usuarios set
      nombre = coalesce(nullif(regexp_replace(btrim(coalesce(p_cambios->>'nombre', '')), '\s+', ' ', 'g'), ''), nombre),
      perfil = perfil || v_perfil,
      foto   = v_foto,
      actualizado_at = now()
    where dni = p_dni;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Eliminar a una persona (solo administrador)
create or replace function public.app_eliminar_usuario(p_token uuid, p_dni text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.usuarios;
  obj public.usuarios;
begin
  select * into me from public.sesion_usuario(p_token);
  if me.dni is null then return jsonb_build_object('ok', false, 'error', 'sesion'); end if;
  if me.rol <> 'admin' then return jsonb_build_object('ok', false, 'error', 'Solo el administrador puede eliminar.'); end if;
  if p_dni = me.dni then return jsonb_build_object('ok', false, 'error', 'No puedes eliminarte a ti mismo.'); end if;
  select * into obj from public.usuarios where dni = p_dni;
  if obj.dni is null then return jsonb_build_object('ok', true); end if;
  if obj.rol = 'admin' and (select count(*) from public.usuarios where rol = 'admin') < 2 then
    return jsonb_build_object('ok', false, 'error', 'Debe quedar al menos un administrador.');
  end if;
  delete from public.usuarios where dni = p_dni;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- CÓDIGO DE ACCESO OPCIONAL (solo tú, desde este SQL Editor) ----------
-- Para pedir un código a admin/director/subdirector:
--     select public.poner_pin('28303463', '4821');
-- Para quitarlo:
--     select public.quitar_pin('28303463');
create or replace function public.poner_pin(p_dni text, p_pin text)
returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(coalesce(p_pin, '')) < 4 then raise exception 'El código debe tener al menos 4 caracteres.'; end if;
  update public.usuarios set pin_hash = crypt(p_pin, gen_salt('bf')), intentos_fallidos = 0, bloqueado_hasta = null where dni = p_dni;
  if not found then raise exception 'No existe ese DNI.'; end if;
  return 'Código guardado.';
end $$;

create or replace function public.quitar_pin(p_dni text)
returns text
language plpgsql security definer set search_path = public as $$
begin
  update public.usuarios set pin_hash = null, intentos_fallidos = 0, bloqueado_hasta = null where dni = p_dni;
  return 'Código quitado.';
end $$;

-- ---------- PERMISOS ----------
revoke execute on function public.sesion_usuario(uuid)                            from public, anon, authenticated;
revoke execute on function public.usuario_json(public.usuarios, boolean, boolean) from public, anon, authenticated;
revoke execute on function public.salones_validos(jsonb)                          from public, anon, authenticated;
revoke execute on function public.perfil_de(jsonb)                                from public, anon, authenticated;
revoke execute on function public.poner_pin(text, text)                           from public, anon, authenticated;
revoke execute on function public.quitar_pin(text)                                from public, anon, authenticated;

grant execute on function public.app_login(text, text)                                   to anon, authenticated;
grant execute on function public.app_logout(uuid)                                        to anon, authenticated;
grant execute on function public.app_usuarios(uuid)                                      to anon, authenticated;
grant execute on function public.app_importar_usuarios(uuid, jsonb, text, boolean, boolean) to anon, authenticated;
grant execute on function public.app_crear_usuario(uuid, jsonb)                          to anon, authenticated;
grant execute on function public.app_actualizar_usuario(uuid, text, jsonb)               to anon, authenticated;
grant execute on function public.app_eliminar_usuario(uuid, text)                        to anon, authenticated;
