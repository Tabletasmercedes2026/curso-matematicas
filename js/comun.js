// ---- Buscador: ignora tildes y mayúsculas; sirve con cualquier parte del nombre, en cualquier orden ----
function normBusca(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
function coincideBusca(texto, consulta) {
  const t = normBusca(texto);
  return normBusca(consulta).split(/\s+/).filter(Boolean).every((w) => t.includes(w));
}
function pintarChrome(items) {
  const u = DB.sesion();
  const side = document.getElementById("sidebar");
  const hash = (location.hash || items[0].hash).split("?")[0];
  side.innerHTML = `
    <div class="brand">
      <img src="../assets/logo.png" alt="Escudo">
      <div>
        <strong>Nuestra Señora de las Mercedes</strong>
        <span>Aula de Matemática</span>
      </div>
    </div>
    ${items.map((it) => `<a class="${hash === it.hash || (it.alias && hash.startsWith(it.alias)) ? "active" : ""}" href="${it.hash}"${it.ext ? ' target="_blank" rel="noopener"' : ""}>${it.label}</a>`).join("")}
    <div class="who">
      ${escapeHtml(u.nombre)}<br>
      <span class="chip gold">${escapeHtml(etiquetaRol(u.rol))}</span>
      <div class="row" style="margin-top:10px">
        <button class="btn gold" type="button" id="salir">Cerrar sesión</button>
      </div>
    </div>
  `;
  document.getElementById("salir").onclick = () => {
    DB.logout();
    location.href = "../index.html";
  };
}
function vistaPerfil(u, extra = "") {
  const bloqueado = DB.esSoloLectura(u) && u.rol !== "estudiante";
  const soloEst = u.rol === "estudiante";
  const foto = u.fotoPerfil; // ✅ Sin imagen por defecto

  return `
    <div class="rise card">
      <h2 class="page-title">Perfil</h2>
      <p class="muted">Tu DNI es único: no se edita aquí.</p>
      
      <!-- 📸 CÍRCULO VACÍO SI NO HAY FOTO -->
      <div style="text-align:center; margin-bottom: 24px;">
        <div style="width:140px; height:140px; border-radius:50%; overflow:hidden; margin:0 auto 12px; border:4px solid #D4AF37; background:#E0E7FF;">
          <img id="foto-mostrar" src="${foto || ''}" alt="Foto de perfil" style="width:100%; height:100%; object-fit:cover; ${!foto ? 'display:none;' : ''}">
        </div>
        <label class="btn gold" style="display:inline-block; cursor:pointer; margin:0;">
          📷 Cambiar foto
          <input type="file" id="foto-archivo" accept="image/*" style="display:none;">
        </label>
      </div>

      <form class="form" id="f-perfil">
        <div class="grid cols-2">
          <div><label>DNI (usuario)</label><input value="${escapeHtml(u.login)}" disabled></div>
          <div><label>Nombre</label><input name="nombre" value="${escapeHtml(u.nombre || "")}" ${bloqueado ? "disabled" : ""}></div>
          <div><label>Correo</label><input name="correo" type="email" value="${escapeHtml(u.correo || "")}" ${bloqueado ? "disabled" : ""}></div>
          ${soloEst ? `
            <div><label>Fecha de cumpleaños</label><input name="fechaNacimiento" type="date" value="${escapeHtml(u.fechaNacimiento || "")}"></div>
            <div><label>Teléfono</label><input name="telefono" value="${escapeHtml(u.telefono || "")}"></div>
            <div><label>Dirección</label><input name="direccion" value="${escapeHtml(u.direccion || "")}"></div>
            <div><label>Nombre de la apoderada</label><input name="apoderada" value="${escapeHtml(u.apoderada || "")}"></div>
            <div><label>Teléfono de la apoderada</label><input name="telApoderada" value="${escapeHtml(u.telApoderada || "")}"></div>
            <div><label>Grado y sección</label><input value="${etiquetaGrado(u.grado)} — Sección ${u.seccion}" disabled></div>
          ` : extra}
        </div>
        ${bloqueado ? "" : `<button class="btn gold" type="submit">Guardar cambios</button>`}
        <p id="ok-perfil" class="flash ok hidden">Datos guardados.</p>
      </form>
    </div>`;
}
async function engancharPerfil(u) {
  //Subir y guardar foto
  const inputFoto = document.getElementById("foto-archivo");
  if (inputFoto) {
    inputFoto.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      
      const fotoBase64 = await leerImagen(file);
      
      // Guardar en el perfil
      DB.actualizarPerfil(u.id, { fotoPerfil: fotoBase64 });
      
      // Mostrar la foto al instante
      const img = document.getElementById("foto-mostrar");
      if (img) {
        img.src = fotoBase64;
        img.style.display = "block";
      }
      
      alert("Foto guardada");
    };
  }

  //TU PARTE ORIGINAL: se queda IGUALITA
  const f = document.getElementById("f-perfil");
  if (!f) return;
  f.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const campos = {};
    fd.forEach((v, k) => { campos[k] = v; });
    DB.actualizarPerfil(u.id, campos);
    document.getElementById("ok-perfil").classList.remove("hidden");
  };
}

function cajaMensajes(usuario, destinos) {
  const lista = DB.mensajesVisibles(usuario);
  const ro = DB.esSoloLectura(usuario);

  // Separar los destinos por tipo
  const grupos = destinos.filter(d => d.valor.startsWith("grupo:"));
  const grupo = grupos[0];
  const admin = destinos.find(d => d.valor === "u_admin");
  const alumnos = destinos.filter(d => !d.valor.startsWith("grupo:") && d.valor !== "u_admin");

  return `
    <div class="rise grid">
      ${ro ? "" : `
      <form class="card form" id="f-msg">
        <h3>Enviar mensaje</h3>

        <!--TODO EL GRUPO -->
        ${grupo ? `
        <label style="display:block; margin: 10px 0; cursor:pointer;">
          <input type="radio" name="tipo" value="grupo" checked
                 onclick="document.getElementById('lista-alumnos').style.display='none'">
          ${grupos.length > 1 ? `<select name="grupo" style="margin-top:6px">${grupos.map(g => `<option value="${g.valor}">${escapeHtml(g.label)}</option>`).join("")}</select>` : escapeHtml(grupo.label)}
        </label>
        ` : ""}

        <!--ALUMNOS SELECCIONADOS -->
        <label style="display:block; margin: 10px 0; cursor:pointer;">
          <input type="radio" name="tipo" value="individual" ${!grupo ? "checked" : ""}
                 onclick="document.getElementById('lista-alumnos').style.display='block'">
          Elegir destinatarios en particular
        </label>

        <div id="lista-alumnos" style="${grupo ? 'display:none;' : ''}; padding-left: 20px; border-left: 2px solid #ddd; margin: 8px 0;">
          <input type="search" id="q-dest" placeholder="Buscar por nombre o apellido…" autocomplete="off" style="margin-bottom:8px">
          ${alumnos.length === 0
            ? `<p class="muted">No hay alumnos registrados aún.</p>`
            : alumnos.map(a => `
              <label class="op-dest" data-q="${escapeHtml(normBusca(a.label))}" style="display:block; margin:6px 0; cursor:pointer;">
                <input type="checkbox" name="para_individual" value="${a.valor}">
                ${escapeHtml(a.label)}
              </label>
            `).join("")
          }
        </div>

        <!--ADMINISTRACIÓN -->
        ${admin ? `
        <label style="display:block; margin: 10px 0; cursor:pointer;">
          <input type="radio" name="tipo" value="admin"
                 onclick="document.getElementById('lista-alumnos').style.display='none'">
          ${escapeHtml(admin.label)}
        </label>
        ` : ""}

        <label>Mensaje</label>
        <textarea name="texto" required placeholder="Escribe tu mensaje..."></textarea>
        <button class="btn gold" type="submit">Enviar</button>
      </form>
      `}

      <!-- Bandeja de entrada -->
      <div class="card">
        <h3>Bandeja de entrada</h3>
        <div style="max-height: 500px; overflow-y: auto;">
          ${lista.length === 0
            ? `<p class="muted">Sin mensajes todavía.</p>`
            : lista.map(m => {
                const remitente = nombreDe(m.de);
                const destinatario = m.para.startsWith("grupo:")
                  ? `Grupo ${m.para.split(":")[1]}`
                  : (DB.usuario(m.para)?.nombre || m.para);
                return `
                  <div style="border-bottom:1px solid #eee; padding:10px 0;">
                    <strong>${escapeHtml(remitente)}</strong>
                    <span class="muted" style="font-size:12px;"> → ${escapeHtml(destinatario)}</span>
                    <p style="margin:6px 0;">${escapeHtml(m.texto)}</p>
                    <small class="muted">${fmtFecha(m.at)}</small>
                  </div>
                `;
              }).join("")
          }
        </div>
      </div>
    </div>
  `;
}
function engancharMensajes(user, destinos, done) {
  const f = document.getElementById("f-msg");
  if (!f) return;
  const qd = f.querySelector("#q-dest");
  if (qd) qd.oninput = () => f.querySelectorAll(".op-dest").forEach((l) => { l.style.display = coincideBusca(l.dataset.q, qd.value) ? "block" : "none"; });
  f.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const tipo = fd.get("tipo");
    const texto = String(fd.get("texto") || "").trim();
    if (!texto) return alert("Escribe el mensaje.");
    let para = [];
    if (tipo === "grupo") para = [fd.get("grupo") || destinos.find((d) => d.valor.startsWith("grupo:")).valor];
    else if (tipo === "admin") para = ["u_admin"];
    else para = fd.getAll("para_individual");
    if (!para.length) return alert("Marca al menos un destinatario.");
    para.forEach((p) => DB.enviarMensaje({ de: user.id, para: p, texto }));
    done();
  };
}
const TIPOS = { info: "Información", libro: "Libro", clase: "Clase realizada", tarea: "Tarea / trabajo", juego: "Juego", ia: "Asistente IA" };
const esUrl = (s) => /^https?:\/\//i.test(s || "");
function etiquetaPara(para) {
  const ps = [].concat(para);
  if (ps.includes("todos")) return "Todos los salones";
  if (ps.length > 4) return ps.length + " salones";
  return "Salón " + escapeHtml(ps.map((k) => k.replace("-", "° ")).join(", "));
}
function tarjetaPub(p, borrable) {
  return `<article class="card"><div class="row"><span class="chip gold">${TIPOS[p.tipo] || p.tipo}</span><span class="chip">${etiquetaPara(p.para)}</span>${p.limite ? `<span class="chip warn">Entrega: ${escapeHtml(p.limite)}</span>` : ""}</div>
    <h3>${escapeHtml(p.titulo)}</h3><p>${escapeHtml(p.texto || "")}</p>${String(p.imagen || "").startsWith("data:image/") ? `<img class="preview" src="${p.imagen}" alt="Imagen">` : ""}
    <div class="row">${esUrl(p.url) ? `<a class="btn navy sm" href="${escapeHtml(p.url)}" target="_blank" rel="noopener">Abrir enlace</a>` : ""}${borrable ? `<button class="btn danger sm" data-delpub="${p.id}">Quitar</button>` : ""}<small class="muted">${escapeHtml(nombreDe(p.autorId))} · ${fmtFecha(p.at)}</small></div></article>`;
}
function tarjetaEntrega(e, conAlumna) {
  const p = DB.load().publicaciones.find((x) => x.id === e.publicacionId);
  const img = e.archivo && e.archivo.startsWith("data:image") ? `<img class="preview" src="${e.archivo}" alt="Trabajo">` : "";
  const pdf = e.archivo && !img ? `<a class="btn ghost sm" href="${e.archivo}" download="${escapeHtml(e.archivoNombre || "archivo")}">Descargar ${escapeHtml(e.archivoNombre || "archivo")}</a>` : "";
  return `<article class="card"><h3>${escapeHtml(p?.titulo || "Trabajo")}</h3>${conAlumna ? `<p><strong>${escapeHtml(nombreDe(e.alumnaId))}</strong></p>` : ""}<p>${escapeHtml(e.texto || "")}</p>
    <div class="row">${esUrl(e.url) ? `<a class="btn navy sm" href="${escapeHtml(e.url)}" target="_blank" rel="noopener">Ver enlace</a>` : ""}${pdf}</div>${img}<small class="muted">${fmtFecha(e.at)}</small></article>`;
}
function bloqueComentarios(u, p) {
  const esDir = u.rol === "director" || u.rol === "subdirector";
  const esAutor = p.autorId === u.id;
  const l = DB.comentariosPub(u, p.id);
  // Quien no es dirección ni autor solo ve los comentarios marcados "visible para todos"
  if (!esDir && !esAutor && !l.length) return "";
  const items = l.map((c) => `<p class="msg"><strong>${escapeHtml(nombreDe(c.autorId))}</strong> · ${escapeHtml(etiquetaRol(DB.usuario(c.autorId)?.rol))} <span class="chip ${c.publico ? "gold" : ""}" style="margin-left:6px">${c.publico ? "Visible para todos" : "Solo para quien publicó"}</span><br>${escapeHtml(c.texto)} <small class="muted">${fmtFecha(c.at)}</small></p>`).join("");
  return `<div class="card"><h3 style="font-size:1rem">Comentarios de dirección (${l.length})</h3>
    ${items || '<p class="muted">Sin comentarios.</p>'}
    ${esDir ? `<form class="form f-cpub" data-pid="${p.id}"><textarea name="texto" required placeholder="Escribe un comentario..."></textarea>
      <div class="row" style="margin:6px 0">
        <label class="chip" style="margin:0"><input type="radio" name="vis" value="personal" checked> Solo para quien publicó</label>
        <label class="chip" style="margin:0"><input type="radio" name="vis" value="todos"> Que lo vean todos</label>
      </div>
      <button class="btn navy sm" type="submit">Comentar</button></form>` : ""}</div>`;
}
function panelPublicaciones(u, opciones, render) {
  const ro = DB.esSoloLectura(u);
  const lista = DB.publicaciones(u);
  const grados = GRADOS.filter((g) => opciones.some((o) => o.valor.startsWith(g + "-")));
  document.getElementById("titulo").textContent = "Publicaciones";
  document.getElementById("vista").innerHTML = `<div class="grid rise">
    ${ro ? "" : `<form class="card form" id="f-pub"><h3>Nueva publicación</h3>
      <div><label>Tipo</label><select name="tipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
      <div><label>Grado(s) y sección(es): selecciona los que necesites</label>
        <div class="row" style="margin-bottom:10px"><button type="button" class="btn navy sm" id="pub-todos">Todos</button><button type="button" class="btn ghost sm" id="pub-ninguno">Ninguno</button></div>
        ${grados.map((g) => `<div class="pick-g"><div class="row" style="justify-content:space-between"><strong>${etiquetaGrado(g)}</strong><button type="button" class="btn ghost sm" data-grado="${g}">Marcar / quitar grado</button></div>
          <div class="pick-s">${opciones.filter((o) => o.valor.startsWith(g + "-")).map((o) => `<label class="sec"><input type="checkbox" name="para" value="${o.valor}"> Sec. ${o.valor.split("-")[1]}</label>`).join("")}</div></div>`).join("")}
      </div>
      <label>Título</label><input name="titulo" required>
      <label>Descripción</label><textarea name="texto"></textarea>
      <label>Foto (opcional)</label><input type="file" name="imagen" accept="image/*">
      <div class="grid cols-2">
        <div><label>Enlace (Drive, libro, juego, IA…)</label><input name="url" type="url" placeholder="https://"></div>
        <div><label>Fecha límite (solo tareas)</label><input name="limite" type="date"></div>
      </div>
      <button class="btn gold" type="submit">Publicar</button></form>`}
    ${lista.map((p) => `<div class="grid">${tarjetaPub(p, !ro && (u.rol !== "docente" || p.autorId === u.id))}${bloqueComentarios(u, p)}</div>`).join("") || '<p class="muted">Aún no hay publicaciones.</p>'}</div>`;
  const f = document.getElementById("f-pub");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    let para = fd.getAll("para");
    if (!para.length) return alert("Selecciona al menos un grado y sección.");
    if (u.rol !== "docente" && para.length === f.querySelectorAll('input[name="para"]').length) para = ["todos"];
    const fi = fd.get("imagen");
    let imagen = "";
    if (fi && fi.size) { try { imagen = await leerImagen(fi); } catch (err) { return alert("No se pudo leer la foto."); } }
    const r = DB.publicar({ tipo: fd.get("tipo"), para, titulo: fd.get("titulo"), texto: fd.get("texto"), url: fd.get("url"), limite: fd.get("limite"), imagen, autorId: u.id });
    if (!r) return;
    render();
  };
  if (f) {
    const cks = () => [...f.querySelectorAll('input[name="para"]')];
    document.getElementById("pub-todos").onclick = () => cks().forEach((c) => (c.checked = true));
    document.getElementById("pub-ninguno").onclick = () => cks().forEach((c) => (c.checked = false));
    f.querySelectorAll("[data-grado]").forEach((b) => {
      b.onclick = () => {
        const cs = cks().filter((c) => c.value.startsWith(b.dataset.grado + "-"));
        const todo = cs.every((c) => c.checked);
        cs.forEach((c) => (c.checked = !todo));
      };
    });
  }
  document.querySelectorAll(".f-cpub").forEach((fc) => {
    fc.onsubmit = (e) => {
      e.preventDefault();
      { const fd = new FormData(fc); DB.comentarPub(fc.dataset.pid, fd.get("texto"), fd.get("vis") === "todos"); }
      render();
    };
  });
  document.querySelectorAll("[data-delpub]").forEach((b) => {
    b.onclick = () => { if (confirm("¿Quitar esta publicación?")) { DB.quitarPublicacion(b.dataset.delpub); render(); } };
  });
}
function cajaMensajesAdmin(user) {
  const db = DB.load();
  const ro = DB.esSoloLectura(user);
  const alumnas = db.usuarios.filter((x) => x.rol === "estudiante" && x.estado !== "inactivo");
  const staff = db.usuarios.filter((x) => x.rol !== "estudiante" && x.id !== user.id);
  const salonesConAlumnas = GRADOS.flatMap((g) => SECCIONES.map((s) => [g, s])).filter(([g, s]) => alumnas.some((a) => a.grado === g && a.seccion === s));
  const etiq = (p) => p === "grupo:todos" ? "Todos los usuarios" : p.startsWith("grupo:") ? "Grupo " + p.slice(6).replace("-", "° ") : (DB.usuario(p)?.nombre || p);
  const form = ro ? "" : `<form class="card form" id="f-msg-adm">
    <h3>Enviar mensaje</h3>
    <label class="chip" style="margin:0;width:fit-content"><input type="checkbox" name="grupo" value="grupo:todos"> Todos los usuarios</label>
    <div><label>Buscar persona (alumna, docente o directivo)</label><input type="search" id="q-adm" placeholder="Escribe cualquier nombre o apellido, o el DNI…" autocomplete="off"><p class="muted" id="n-adm" style="margin:4px 0 0"></p></div>
    <div><label>Alumnas en particular</label>
      ${salonesConAlumnas.map(([g, s]) => `<details class="pick-g"><summary><strong>${etiquetaGrado(g)} · Sec. ${s}</strong></summary>
        <div class="row" style="margin:8px 0"><button type="button" class="btn ghost sm" data-sal="${g}-${s}">Marcar / desmarcar todas</button></div>
        <div class="pick-s">${alumnas.filter((a) => a.grado === g && a.seccion === s).map((a) => `<label class="sec op-adm" data-q="${escapeHtml(normBusca(a.nombre + " " + a.login))}"><input type="checkbox" name="persona" data-sal="${g}-${s}" value="${a.id}"> ${escapeHtml(a.nombre)}</label>`).join("")}</div></details>`).join("") || '<p class="muted">Aún no hay alumnas registradas.</p>'}
    </div>
    <div><label>Docentes y directivos</label>
      <details class="pick-g"><summary><strong>Ver lista (${staff.length})</strong></summary><div class="pick-s" style="margin-top:8px">${staff.map((x) => `<label class="sec op-adm" data-q="${escapeHtml(normBusca(x.nombre + " " + x.login))}"><input type="checkbox" name="persona" value="${x.id}"> ${escapeHtml(x.nombre)} · ${escapeHtml(etiquetaRol(x.rol))}</label>`).join("")}</div></details>
    </div>
    <div><label>Grados y secciones: selecciona los que necesites</label>
      <div class="row" style="margin-bottom:10px"><button type="button" class="btn navy sm" id="adm-todos">Todos</button><button type="button" class="btn ghost sm" id="adm-ninguno">Ninguno</button></div>
      ${GRADOS.map((g) => `<div class="pick-g"><div class="row" style="justify-content:space-between"><strong>${etiquetaGrado(g)}</strong><button type="button" class="btn ghost sm" data-grado="${g}">Marcar / desmarcar grado</button></div>
        <div class="pick-s">${SECCIONES.map((s) => `<label class="sec"><input type="checkbox" name="grupo" value="grupo:${g}-${s}"> Sec. ${s}</label>`).join("")}</div></div>`).join("")}
    </div>
    <label>Mensaje</label><textarea name="texto" required placeholder="Escribe tu mensaje..."></textarea>
    <button class="btn gold" type="submit">Enviar</button></form>`;
  const lista = DB.mensajesVisibles(user);
  return `<div class="rise grid">${form}<div class="card"><h3>Bandeja</h3><div style="max-height:500px;overflow-y:auto">
    ${lista.map((m) => `<div class="msg" style="margin-bottom:8px"><strong>${escapeHtml(nombreDe(m.de))}</strong> <span class="muted">→ ${escapeHtml(etiq(m.para))}</span><div>${escapeHtml(m.texto)}</div><small class="muted">${fmtFecha(m.at)}</small></div>`).join("") || '<p class="muted">Sin mensajes todavía.</p>'}</div></div></div>`;
}
function engancharMensajesAdmin(user, done) {
  const f = document.getElementById("f-msg-adm");
  if (!f) return;
  const q = (sel) => [...f.querySelectorAll(sel)];
  const alternar = (cs) => { const on = !cs.every((c) => c.checked); cs.forEach((c) => { c.checked = on; }); };
  const grupos = () => q('input[name="grupo"]').filter((c) => c.value !== "grupo:todos");
  f.querySelector("#adm-todos").onclick = () => grupos().forEach((c) => { c.checked = true; });
  f.querySelector("#adm-ninguno").onclick = () => grupos().forEach((c) => { c.checked = false; });
  q("[data-grado]").forEach((b) => { b.onclick = () => alternar(grupos().filter((c) => c.value.startsWith("grupo:" + b.dataset.grado + "-"))); });
  q("button[data-sal]").forEach((b) => { b.onclick = () => alternar(q('input[name="persona"]').filter((c) => c.dataset.sal === b.dataset.sal)); });
  const qa = f.querySelector("#q-adm");
  const na = f.querySelector("#n-adm");
  qa.oninput = () => {
    const hay = normBusca(qa.value) !== "";
    let n = 0;
    f.querySelectorAll(".op-adm").forEach((l) => { const ok = !hay || coincideBusca(l.dataset.q, qa.value); l.style.display = ok ? "" : "none"; if (hay && ok) n++; });
    f.querySelectorAll("details.pick-g").forEach((d) => {
      const ls = [...d.querySelectorAll(".op-adm")];
      if (!ls.length) return;
      const vis = ls.some((l) => l.style.display !== "none");
      d.style.display = vis ? "" : "none";
      d.open = hay && vis;
    });
    na.textContent = hay ? (n ? n + " resultado(s). Marca a quien quieras." : "No se encontró a nadie con ese nombre.") : "";
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const texto = String(fd.get("texto") || "").trim();
    const para = [...new Set([...fd.getAll("grupo"), ...fd.getAll("persona")])];
    if (!texto) return alert("Escribe el mensaje.");
    if (!para.length) return alert("Selecciona al menos un destinatario.");
    para.forEach((p) => DB.enviarMensaje({ de: user.id, para: p, texto }));
    done();
  };
}
function detalleEntrega(e) {
  const img = e.archivo && e.archivo.startsWith("data:image") ? `<img class="preview" src="${e.archivo}" alt="Trabajo">` : "";
  const pdf = e.archivo && !img ? `<a class="btn ghost sm" href="${e.archivo}" download="${escapeHtml(e.archivoNombre || "archivo")}">Descargar ${escapeHtml(e.archivoNombre || "archivo")}</a>` : "";
  return `<div>${e.texto ? `<p>${escapeHtml(e.texto)}</p>` : ""}<div class="row">${esUrl(e.url) ? `<a class="btn navy sm" href="${escapeHtml(e.url)}" target="_blank" rel="noopener">Ver enlace</a>` : ""}${pdf}</div>${img}</div>`;
}
function tarjetaJuego(j, borrable) {
  let host = "";
  try { host = new URL(j.url).hostname.replace(/^www\./, ""); } catch (e) {}
  const href = esUrl(j.url) ? escapeHtml(j.url) : "#";
  return `<article class="card juego"><div class="row"><span class="chip gold">Juego</span><span class="chip">${etiquetaPara(j.para)}</span></div>
    <h3>${escapeHtml(j.titulo)}</h3>${j.descripcion ? `<p>${escapeHtml(j.descripcion)}</p>` : ""}<p class="muted">${escapeHtml(host)}</p>
    <div class="row"><a class="btn gold sm" href="${href}" target="_blank" rel="noopener noreferrer">Ir a jugar ↗</a>${borrable ? `<button class="btn danger sm" data-deljuego="${j.id}">Quitar</button>` : ""}<small class="muted">${escapeHtml(nombreDe(j.autorId))} · ${fmtFecha(j.at)}</small></div></article>`;
}
function panelJuegos(u, opciones, render, filtroSalon, marcados) {
  const ro = DB.esSoloLectura(u);
  marcados = marcados || [];
  let lista = DB.juegosDe(u);
  if (filtroSalon) lista = lista.filter((j) => [].concat(j.para).some((k) => k === "todos" || k === filtroSalon));
  document.getElementById("titulo").textContent = "Asignar juegos";
  document.getElementById("vista").innerHTML = `<div class="grid rise">
    ${ro ? "" : `<form class="card form" id="f-juego"><h3>Agregar un juego por enlace</h3>
      <p class="muted">Pega el link de un juego que esté en otra página web. Las alumnas lo ven en "Juegos" y se abre en una pestaña nueva.</p>
      <label>Nombre del juego</label><input name="titulo" required>
      <label>Enlace del juego</label><input name="url" type="url" required placeholder="https://">
      <label>Indicación para las alumnas (opcional)</label><textarea name="descripcion"></textarea>
      <label>Enviar a</label>
      <div class="row">${opciones.map((o) => `<label class="chip" style="margin:0"><input type="checkbox" name="para" value="${o.valor}" ${marcados.includes(o.valor) ? "checked" : ""}> ${escapeHtml(o.label)}</label>`).join("")}</div>
      <p id="err-juego" class="flash bad hidden"></p>
      <button class="btn gold" type="submit">Agregar juego</button></form>`}
    <h3>Juegos enviados (${lista.length})</h3>
    <div class="grid cols-2">${lista.map((j) => tarjetaJuego(j, !ro && (u.rol === "admin" || j.autorId === u.id))).join("") || '<p class="muted">Aún no hay juegos.</p>'}</div></div>`;
  const f = document.getElementById("f-juego");
  if (f) f.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const r = DB.agregarJuego({ titulo: fd.get("titulo"), url: fd.get("url"), descripcion: fd.get("descripcion"), para: fd.getAll("para") });
    if (!r.ok) {
      const err = document.getElementById("err-juego");
      err.textContent = r.error;
      err.classList.remove("hidden");
      return;
    }
    render();
  };
  document.querySelectorAll("[data-deljuego]").forEach((b) => {
    b.onclick = () => { if (confirm("¿Quitar este juego?")) { DB.quitarJuego(b.dataset.deljuego); render(); } };
  });
}
window.pintarChrome = pintarChrome;
window.detalleEntrega = detalleEntrega;
window.tarjetaJuego = tarjetaJuego;
window.panelJuegos = panelJuegos;
window.vistaPerfil = vistaPerfil;
window.engancharPerfil = engancharPerfil;
window.cajaMensajes = cajaMensajes;