const u = exigirRol(["docente"]);
if (!u) throw new Error("sin sesión");
function salonActual() {
  const m = location.hash.match(/#\/salon\/(\d)-([A-H])/);
  if (!m) return null;
  const s = { grado: m[1], seccion: m[2] };
  const ok = (u.salones || []).some((x) => x.grado === s.grado && x.seccion === s.seccion);
  return ok ? s : null;
}
function nav() {
  const s = salonActual();
  const items = [
    { hash: "#/salones", label: "Mis salones" },
    { hash: "#/publicaciones", label: "Publicaciones" },
    { hash: IA_URL, label: "Asistente IA ↗", ext: true },
    ...(s ? [
      { hash: `#/salon/${s.grado}-${s.seccion}`, label: "Este salón" },
      { hash: `#/salon/${s.grado}-${s.seccion}/tareas`, label: "Tareas y trabajos" },
      { hash: `#/salon/${s.grado}-${s.seccion}/preguntas`, label: "Preguntas" },
      { hash: `#/salon/${s.grado}-${s.seccion}/bimestres`, label: "Bimestres" },
      { hash: `#/salon/${s.grado}-${s.seccion}/revision`, label: "Revisión" },
      { hash: `#/salon/${s.grado}-${s.seccion}/videos`, label: "Videos" },
      { hash: `#/salon/${s.grado}-${s.seccion}/juegos`, label: "Juegos (enlaces)" },
      { hash: `#/salon/${s.grado}-${s.seccion}/biblioteca`, label: "Libros y clases" },
      { hash: `#/salon/${s.grado}-${s.seccion}/mensajes`, label: "Mensajes" },
    ] : []),
    { hash: "#/perfil", label: "Perfil" },
  ];
  pintarChrome(items);
}
function render() {
  nav();
  const h = (location.hash || "#/salones").split("?")[0];
  if (h === "#/perfil") return perfil();
  if (h === "#/publicaciones") return panelPublicaciones(u, (u.salones || []).map((s) => ({ valor: `${s.grado}-${s.seccion}`, label: `Salón ${s.grado}° ${s.seccion}` })), render);
  const s = salonActual();
  if (!s) return salones();
  if (h.endsWith("/tareas")) return tareasSalon(s);
  if (h.endsWith("/juegos")) return juegosSalon(s);
  if (h.endsWith("/biblioteca")) return bibliotecaSalon(s);
  if (h.endsWith("/preguntas")) return preguntas(s);
  if (h.endsWith("/bimestres")) return bimestres(s);
  if (h.endsWith("/revision")) return revision(s);
  if (h.endsWith("/videos")) return videos(s);
  if (h.endsWith("/mensajes")) return mensajes(s);
  return salonHome(s);
}
function salones() {
  document.getElementById("titulo").textContent = "Tus grados y secciones";
  document.getElementById("ruta").textContent = "No ves salones que no te corresponden";
  const tiles = (u.salones || []).map((s) => {
    const n = DB.alumnasDe(s.grado, s.seccion).length;
    return `
      <article class="card salon-tile" data-g="${s.grado}" data-s="${s.seccion}">
        <span class="chip gold">${etiquetaGrado(s.grado)}</span>
        <h3>Sección ${s.seccion}</h3>
        <p class="muted">${n} alumnas</p>
      </article>`;
  }).join("");
  document.getElementById("vista").innerHTML = `<div class="grid cols-2 rise">${tiles || "<p>Administración aún no te asigna salones.</p>"}</div>`;
  document.querySelectorAll(".salon-tile").forEach((el) => {
    el.onclick = () => { location.hash = `#/salon/${el.dataset.g}-${el.dataset.s}`; };
  });
}
function salonHome(s) {
  document.getElementById("titulo").textContent = `${etiquetaGrado(s.grado)} · Sección ${s.seccion}`;
  const alumnas = DB.alumnasDe(s.grado, s.seccion);
  document.getElementById("vista").innerHTML = `
    <div class="aula-hero rise">
      <p class="chip gold">Salón a tu cargo</p>
      <h2>${etiquetaGrado(s.grado)} ${s.seccion}</h2>
      <p>${alumnas.length} alumnas. Desde aquí cargas preguntas, abres bimestres, revisas el proceso y envías videos o mensajes.</p>
    </div>
    <div class="grid cols-4" style="margin:14px 0">
      ${BIMESTRES.map((b) => {
        const r = DB.resumenSalon(s.grado, s.seccion, b);
        const pct = r.alumnas ? Math.round((r.culminaron / r.alumnas) * 100) : 0;
        return `<article class="card stat"><span class="chip gold">Bimestre ${b}</span><h3 style="margin-top:8px">${r.culminaron}/${r.alumnas}</h3><p class="muted">culminaron · ${r.iniciaron} iniciaron · promedio ${r.promedio ?? "—"}</p><div class="progress" style="margin-top:10px"><i style="width:${pct}%"></i></div></article>`;
      }).join("")}
    </div>
    <div class="grid cols-2">
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/preguntas"><h3>Preguntas</h3><p class="muted">Hasta 50 por bimestre, alternativas A–E</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/revision"><h3>Revisión</h3><p class="muted">Proceso, fotos, horas y notas</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/bimestres"><h3>Bimestres</h3><p class="muted">Activar, fechas de inicio y cierre</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/videos"><h3>Videos guía</h3><p class="muted">Enlace con vista previa</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/mensajes"><h3>Mensajes</h3><p class="muted">Avisos al grupo o a una alumna</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/tareas"><h3>Tareas y trabajos</h3><p class="muted">Asignar tareas y ver lo que entregó cada alumna</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/juegos"><h3>Juegos</h3><p class="muted">Agregar enlaces de juegos de otras páginas</p></a>
      <a class="card" href="#/salon/${s.grado}-${s.seccion}/biblioteca"><h3>Libros y clases</h3><p class="muted">Subir libros, fotos de pizarra o clases realizadas</p></a>
    </div>`;
}
function preguntas(s) {
  document.getElementById("titulo").textContent = "Banco de preguntas";
  const n = Number((location.hash.match(/b=(\d)/) || [])[1] || 1);
  const lista = DB.preguntasDe(s.grado, s.seccion, n);
  document.getElementById("vista").innerHTML = `
    <div class="grid rise">
      <div class="row">${BIMESTRES.map((b) => `<a class="btn ${b === n ? "gold" : "ghost"}" href="#/salon/${s.grado}-${s.seccion}/preguntas?b=${b}">Bimestre ${b}</a>`).join("")}
        <span class="muted">${lista.length} / 50</span>
      </div>
      <form class="card form" id="f-p">
        <h3>Nueva pregunta</h3>
        <label>Enunciado</label>
        <textarea name="enunciado" required></textarea>
        ${LETRAS.map((L) => `<div><label>Alternativa ${L}</label><input name="${L}" required></div>`).join("")}
        <label>Correcta</label>
        <select name="correcta">${LETRAS.map((L) => `<option>${L}</option>`).join("")}</select>
        <label>Explicación para la alumna (después de enviar)</label>
        <textarea name="explicacion" required></textarea>
        <label>Foto de la solución (opcional)</label>
        <input type="file" name="img" accept="image/*">
        <button class="btn gold" type="submit" ${lista.length >= 50 ? "disabled" : ""}>Guardar pregunta</button>
      </form>
      <div class="card">
        <h3>Cargadas</h3>
        ${lista.map((p, i) => `<p><strong>${i + 1}.</strong> ${escapeHtml(p.enunciado)} <span class="chip ok">Clave ${p.correcta}</span></p>`).join("") || "<p class='muted'>Aún no hay preguntas.</p>"}
      </div>
    </div>`;
  document.getElementById("f-p").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    let imagenSolucion = "";
    const file = fd.get("img");
    if (file && file.size) imagenSolucion = await leerImagen(file);
    const gp = DB.guardarPregunta({
      grado: s.grado,
      seccion: s.seccion,
      bimestre: n,
      enunciado: fd.get("enunciado"),
      opciones: { A: fd.get("A"), B: fd.get("B"), C: fd.get("C"), D: fd.get("D"), E: fd.get("E") },
      correcta: fd.get("correcta"),
      explicacion: fd.get("explicacion"),
      imagenSolucion,
      docenteId: u.id,
    });
    if (!gp) return alert("Este bimestre ya tiene 50 preguntas.");
    location.hash = `#/salon/${s.grado}-${s.seccion}/preguntas?b=${n}`;
    render();
  };
}
function bimestres(s) {
  document.getElementById("titulo").textContent = "Activar bimestres";
  const forms = BIMESTRES.map((n) => {
    const c = DB.configBim(s.grado, s.seccion, n);
    return `
      <form class="card form f-bim" data-n="${n}">
        <h3>Bimestre ${n}</h3>
        <label><input type="checkbox" name="activo" ${c.activo ? "checked" : ""}> Activo para las alumnas</label>
        <label><input type="checkbox" name="aperturaManual" ${c.aperturaManual ? "checked" : ""}> Abrir aunque no hayan culminado el anterior</label>
        <div class="grid cols-2">
          <div><label>Inicio</label><input type="date" name="inicio" value="${c.inicio || ""}"></div>
          <div><label>Cierre</label><input type="date" name="fin" value="${c.fin || ""}"></div>
        </div>
        <button class="btn navy" type="submit">Guardar</button>
      </form>`;
  }).join("");
  document.getElementById("vista").innerHTML = `<div class="grid cols-2 rise">${forms}</div>`;
  document.querySelectorAll(".f-bim").forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      DB.setBimestre(s.grado, s.seccion, Number(f.dataset.n), {
        activo: fd.get("activo") === "on",
        aperturaManual: fd.get("aperturaManual") === "on",
        inicio: fd.get("inicio"),
        fin: fd.get("fin"),
      });
      f.insertAdjacentHTML("beforeend", "<p class='flash ok'>Guardado</p>");
    };
  });
}
function revision(s) {
  document.getElementById("titulo").textContent = "Revisión y proceso";
  const alumnas = DB.alumnasDe(s.grado, s.seccion);
  const n = Number((location.hash.match(/b=(\d)/) || [])[1] || 1);
  const filas = alumnas.map((a) => {
    const it = DB.intentoDe(a.id, n);
    const r = DB.resumenIntento(it);
    return `
      <tr>
        <td><a href="#/salon/${s.grado}-${s.seccion}/revision?b=${n}&a=${a.id}">${escapeHtml(a.nombre)}</a></td>
        <td>${it ? r.nota : "—"}</td>
        <td>${r.correctas}/${r.total || 0}<div class="progress" style="margin-top:6px"><i style="width:${r.total ? Math.round((r.hechas / r.total) * 100) : 0}%"></i></div></td>
        <td>${it ? fmtFecha(it.iniciadoAt) : "Sin iniciar"}</td>
        <td>${it?.terminadoAt ? fmtFecha(it.terminadoAt) : (it ? "En proceso" : "—")}</td>
      </tr>`;
  }).join("");
  const aid = (location.hash.match(/a=(u_[a-z0-9]+)/) || [])[1];
  const alumna = aid && alumnas.find((x) => x.id === aid);
  let detalle = "";
  if (alumna) {
    const it = DB.intentoDe(alumna.id, n);
    const resp = (it?.respuestas || []).map((r, i) => {
      const p = DB.load().preguntas.find((x) => x.id === r.preguntaId);
      return `
        <article class="card">
          <p><strong>${i + 1}. ${escapeHtml(p?.enunciado || "")}</strong></p>
          <p>Marcó ${r.alternativa} · <span class="chip ${r.correcta ? "ok" : "bad"}">${r.correcta ? "Correcta" : "Incorrecta"}</span> · clave ${p?.correcta || "—"} · ${r.segundos}s · ${fmtFecha(r.at)}</p>
          <p><span class="muted">Explicación de la alumna:</span> ${escapeHtml(r.explicacion)}</p>
          ${r.foto ? `<img class="preview" src="${r.foto}" alt="Solución de la alumna">` : ""}
        </article>`;
    }).join("");
    detalle = `
      <div class="card">
        <h3>${escapeHtml(alumna.nombre)}</h3>
        <form class="form" id="f-com">
          <label>Comentario para ella</label>
          <textarea name="texto" required></textarea>
          <button class="btn gold" type="submit">Publicar comentario</button>
        </form>
        ${DB.comentariosDe(alumna.id).filter((c) => c.bimestre === n).map((c) => `<p class="msg">${escapeHtml(c.texto)} <small class="muted">${fmtFecha(c.at)}</small></p>`).join("")}
      </div>
      ${resp || "<p class='muted'>Aún no envía respuestas.</p>"}`;
  }
  document.getElementById("vista").innerHTML = `
    <div class="row">${BIMESTRES.map((b) => `<a class="btn ${b === n ? "gold" : "ghost"}" href="#/salon/${s.grado}-${s.seccion}/revision?b=${b}">Bimestre ${b}</a>`).join("")}</div>
    <div class="card rise" style="overflow:auto">
      <table>
        <thead><tr><th>Alumna</th><th>Nota</th><th>Aciertos y avance</th><th>Inicio</th><th>Fin</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>
    </div>
    ${detalle}`;
  const f = document.getElementById("f-com");
  if (f) f.onsubmit = (e) => {
    e.preventDefault();
    DB.comentar(alumna.id, n, u.id, new FormData(f).get("texto"));
    render();
  };
}
function videos(s) {
  document.getElementById("titulo").textContent = "Videos guía";
  const lista = DB.videosDe(s.grado, s.seccion);
  document.getElementById("vista").innerHTML = `
    <form class="card form rise" id="f-v">
      <label>Título</label><input name="titulo" required>
      <label>Enlace (YouTube o Drive)</label><input name="url" required placeholder="https://www.youtube.com/watch?v=...">
      <button class="btn gold" type="submit">Publicar</button>
    </form>
    <div class="grid cols-2" style="margin-top:14px">
      ${lista.map((v) => `
        <article class="card video-card">
          <img src="${miniatura(v.url)}" alt="Vista previa">
          <h3>${escapeHtml(v.titulo)}</h3>
          <button class="btn navy" data-url="${escapeHtml(v.url)}">Abrir</button>
        </article>`).join("")}
    </div>`;
  document.getElementById("f-v").onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    DB.agregarVideo({ grado: s.grado, seccion: s.seccion, titulo: fd.get("titulo"), url: fd.get("url"), docenteId: u.id });
    render();
  };
  document.querySelectorAll("[data-url]").forEach((b) => { b.onclick = () => abrirVideo(b.dataset.url); });
}
function mensajes(s) {
  document.getElementById("titulo").textContent = "Mensajes del salón";
  const alumnas = DB.alumnasDe(s.grado, s.seccion);
  const destinos = [
    { valor: `grupo:${s.grado}-${s.seccion}`, label: `Todo el grupo ${s.grado}° ${s.seccion}` },
    ...alumnas.map((a) => ({ valor: a.id, label: `👩‍🎓 ${a.nombre}` })),
    { valor: "u_admin", label: "Administración" },
  ];
  document.getElementById("vista").innerHTML = cajaMensajes(u, destinos);
  engancharMensajes(u, destinos, render);
}
function tareasSalon(s) {
  const key = `${s.grado}-${s.seccion}`;
  document.getElementById("titulo").textContent = "Tareas y trabajos · " + key.replace("-", "° ");
  const alumnas = DB.alumnasDe(s.grado, s.seccion);
  const tareas = DB.tareasDeSalon(key);
  const hoy = new Date().toISOString().slice(0, 10);
  const bloques = tareas.map((t) => {
    const porAlumna = new Map(DB.entregasDePub(t.id).map((e) => [e.alumnaId, e]));
    const hechas = alumnas.filter((a) => porAlumna.has(a.id)).length;
    const filas = alumnas.map((a) => {
      const e = porAlumna.get(a.id);
      return `<details class="pick-g"><summary><strong>${escapeHtml(a.nombre)}</strong> ${e ? `<span class="chip ok">Entregó · ${fmtFecha(e.at)}</span>` : `<span class="chip ${t.limite && t.limite < hoy ? "bad" : "warn"}">Pendiente</span>`}</summary>
        ${e ? detalleEntrega(e) : '<p class="muted">Aún no entrega.</p>'}
        <form class="form f-priv" data-a="${a.id}" data-t="${t.id}"><label>Mensaje privado para ${escapeHtml(a.nombre.split(" ")[0])}</label><textarea name="texto" required placeholder="Escribe tu comentario..."></textarea><button class="btn navy sm" type="submit">Enviar mensaje</button><p class="flash ok hidden">Mensaje enviado.</p></form></details>`;
    }).join("");
    return `<div class="grid">${tarjetaPub(t, t.autorId === u.id)}<div class="card"><h3 style="font-size:1rem">Entregas: ${hechas} de ${alumnas.length}</h3>${filas || '<p class="muted">Aún no hay alumnas en este salón.</p>'}</div></div>`;
  }).join("");
  document.getElementById("vista").innerHTML = `<div class="grid rise">
    <form class="card form" id="f-tarea"><h3>Asignar tarea o trabajo</h3>
      <p class="muted">Les llega a las alumnas de ${key.replace("-", "° ")} como mensaje y aparece en su sección "Tareas y trabajos".</p>
      <label>Título</label><input name="titulo" required>
      <label>Descripción / indicaciones</label><textarea name="texto"></textarea>
      <div class="grid cols-2"><div><label>Fecha límite</label><input name="limite" type="date"></div><div><label>Enlace (opcional)</label><input name="url" type="url" placeholder="https://"></div></div>
      <label>Foto o imagen (opcional)</label><input type="file" name="imagen" accept="image/*">
      <p id="err-tarea" class="flash bad hidden"></p>
      <button class="btn gold" type="submit">Asignar tarea</button></form>
    <h3>Tareas asignadas (${tareas.length})</h3>${bloques || '<p class="muted">Aún no asignas tareas a este salón.</p>'}</div>`;
  document.getElementById("f-tarea").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const fi = fd.get("imagen");
    let imagen = "";
    if (fi && fi.size) { try { imagen = await leerImagen(fi); } catch (er) { imagen = ""; } }
    const r = DB.asignarTarea({ titulo: fd.get("titulo"), texto: fd.get("texto"), limite: fd.get("limite"), url: fd.get("url"), imagen, salon: key });
    if (!r.ok) {
      const err = document.getElementById("err-tarea");
      err.textContent = r.error;
      err.classList.remove("hidden");
      return;
    }
    render();
  };
  document.querySelectorAll(".f-priv").forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      const t = tareas.find((x) => x.id === f.dataset.t);
      const texto = String(new FormData(f).get("texto") || "").trim();
      if (!texto) return;
      DB.enviarMensaje({ de: u.id, para: f.dataset.a, texto: `Sobre la tarea "${t ? t.titulo : ""}": ${texto}` });
      f.reset();
      f.querySelector(".flash").classList.remove("hidden");
    };
  });
  document.querySelectorAll("[data-delpub]").forEach((b) => {
    b.onclick = () => { if (confirm("¿Quitar esta tarea y sus entregas?")) { DB.quitarPublicacion(b.dataset.delpub); render(); } };
  });
}
function juegosSalon(s) {
  const key = `${s.grado}-${s.seccion}`;
  const opciones = (u.salones || []).map((x) => ({ valor: `${x.grado}-${x.seccion}`, label: `Salón ${x.grado}° ${x.seccion}` }));
  panelJuegos(u, opciones, render, key, [key]);
}
function bibliotecaSalon(s) {
  const key = `${s.grado}-${s.seccion}`;
  document.getElementById("titulo").textContent = "Libros y clases · " + key.replace("-", "° ");
  const lista = DB.load().publicaciones.filter((p) => (p.tipo === "libro" || p.tipo === "clase") && [].concat(p.para).includes(key)).sort((a, b) => b.at.localeCompare(a.at));
  document.getElementById("vista").innerHTML = `<div class="grid rise">
    <form class="card form" id="f-bib"><h3>Subir libro o clase realizada</h3>
      <p class="muted">Las alumnas de ${key.replace("-", "° ")} lo ven en "Libros y clases". Puedes poner la foto de la pizarra, lo escrito, o ambos.</p>
      <label>Tipo</label><select name="tipo"><option value="clase">Clase realizada (pizarra)</option><option value="libro">Libro</option></select>
      <label>Título</label><input name="titulo" required>
      <label>Lo que se escribió / descripción</label><textarea name="texto"></textarea>
      <div class="grid cols-2"><div><label>Foto de la pizarra o del libro</label><input type="file" name="imagen" accept="image/*"></div><div><label>Enlace (opcional)</label><input name="url" type="url" placeholder="https://"></div></div>
      <p id="err-bib" class="flash bad hidden"></p>
      <button class="btn gold" type="submit">Publicar</button></form>
    <h3>Publicado en este salón (${lista.length})</h3>
    <div class="grid cols-2">${lista.map((p) => tarjetaPub(p, p.autorId === u.id)).join("") || '<p class="muted">Aún no hay libros ni clases.</p>'}</div></div>`;
  document.getElementById("f-bib").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const fi = fd.get("imagen");
    let imagen = "";
    if (fi && fi.size) { try { imagen = await leerImagen(fi); } catch (er) { imagen = ""; } }
    const texto = String(fd.get("texto") || "").trim(), url = String(fd.get("url") || "").trim();
    const err = document.getElementById("err-bib");
    if (!texto && !imagen && !url) { err.textContent = "Agrega texto, foto o enlace."; err.classList.remove("hidden"); return; }
    const r = DB.publicar({ tipo: fd.get("tipo"), para: [key], titulo: fd.get("titulo"), texto, url, imagen, autorId: u.id });
    if (!r) { err.textContent = "No se pudo guardar (almacenamiento lleno)."; err.classList.remove("hidden"); return; }
    render();
  };
  document.querySelectorAll("[data-delpub]").forEach((b) => {
    b.onclick = () => { if (confirm("¿Quitar esta publicación?")) { DB.quitarPublicacion(b.dataset.delpub); render(); } };
  });
}
function perfil() {
  document.getElementById("titulo").textContent = "Perfil";
  const extra = `<div><label>Salones asignados</label><input value="${(u.salones || []).map((s) => s.grado + s.seccion).join(", ")}" disabled></div>`;
  document.getElementById("vista").innerHTML = vistaPerfil(u, extra);
  engancharPerfil(u);
}
addEventListener("hashchange", render);
render();