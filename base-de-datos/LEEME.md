# Cómo conectar la página con Supabase (Etapa 1: usuarios e ingreso)

Esta carpeta tiene 2 archivos SQL. La página **no** los lee: los pegas tú una sola vez en Supabase.

## Paso 1 · Crear el proyecto en Supabase
1. Entra a supabase.com e inicia sesión. Pulsa **New project**.
2. Ponle un nombre (ej. `aula-matematica-nsm`) y una contraseña de base de datos. **Guarda esa contraseña.**
3. Espera 1 o 2 minutos a que termine de crearse.

## Paso 2 · Crear las tablas y las funciones
1. En el menú izquierdo abre **SQL Editor** → **New query**.
2. Abre `1-crear-base.sql`, copia **todo** y pégalo. Pulsa **Run**. Debe decir "Success".
3. Nueva consulta: abre `2-usuarios-iniciales.sql`, pégalo y **Run**. (Crea al administrador y al director.)
4. Comprueba en **Table Editor → usuarios** que hay 2 filas.

## Paso 3 · Pegar tus 2 datos en la página
1. En Supabase entra a **Project Settings → API** (o "API Keys").
2. Copia el **Project URL** y la clave **publishable** (empieza con `sb_publishable_`; en cuentas antiguas se llama `anon`).
3. Abre `js/conexion.js` y pégalos entre las comillas.
4. **Nunca** pegues la clave `secret` o `service_role`.

## Paso 4 · Probar
1. Abre `index.html` (doble clic) e ingresa con el DNI del administrador.
2. Ve a **Registros → Actualizar desde Excel**.
3. Sube primero el Excel de **alumnas** (columnas: DNI, Nombre, Grado, Sección). Verás una vista previa con cuántas son nuevas, cuántas cambian y cuáles tienen problemas. Si todo está bien, pulsa **Confirmar y guardar**.
4. Sube el Excel del **personal** (columnas: DNI, Nombre, Rol; roles: docente, admin, director, subdirector).
5. En **Editar** de cada docente marca sus salones.
6. Cierra sesión y entra con el DNI de una alumna y de un docente para comprobar.

Cada vez que el administrador sube un Excel nuevo:
- DNI nuevo → se agrega.
- DNI que ya existe → se actualizan nombre, grado y sección.
- La casilla "Pasar a inactivas las alumnas que ya no estén en el Excel" las desactiva sin borrar su trabajo. Si el Excel dejaría inactivas a más del 40 % de las alumnas, no se guarda nada (protección contra un archivo incompleto).
- Los demás usuarios ven el cambio al ingresar de nuevo o al abrir la página (se revisa cada minuto como máximo).

## Paso 5 · Publicar en GitHub Pages
1. Crea un repositorio en GitHub y sube **todo el contenido de esta carpeta**.
2. En **Settings → Pages**, elige la rama `main` y la carpeta `/ (root)`.
3. El archivo `.gitignore` evita que se suban los Excel y CSV. **No subas nunca** los Excel con los datos de las alumnas.
4. La URL y la clave publishable de `conexion.js` pueden estar en GitHub. Las tablas están cerradas: desde la página solo se pueden usar las funciones del SQL, que revisan quién eres y qué rol tienes.

## Código de acceso opcional (admin, director, subdirector)
Con solo el DNI, quien conozca el DNI del administrador puede entrar como administrador. Para pedirle un código además del DNI, ejecuta en el SQL Editor:

    select public.poner_pin('DNI_DEL_ADMIN', 'un-codigo-que-solo-el-sepa');

Para quitarlo: `select public.quitar_pin('DNI_DEL_ADMIN');`
La página pedirá el código solo a quien lo tenga. Tras 5 códigos incorrectos se bloquea 15 minutos.

## Qué falta (Etapa 2)
Hoy en Supabase están los **usuarios y el ingreso**. Todavía se guardan en el navegador de cada computadora: preguntas, respuestas, mensajes, publicaciones, entregas y comentarios. En la Etapa 2 pasan también a Supabase para que todos vean lo mismo.
