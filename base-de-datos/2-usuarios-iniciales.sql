-- =====================================================================
-- PRIMEROS USUARIOS: el administrador y el director.
-- Ejecútalo DESPUÉS de 1-crear-base.sql. Con el administrador ya puedes
-- entrar y subir los Excel de alumnas y docentes desde la página.
-- =====================================================================
insert into public.usuarios (dni, nombre, rol, perfil) values
  ('28303463', 'José Carlos Huamani Quicana', 'admin',    public.perfil_de('{}'::jsonb)),
  ('28298986', 'Ubaldo Galindo Quispe',       'director', public.perfil_de('{}'::jsonb))
on conflict (dni) do nothing;
