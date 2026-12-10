const NAV = [
  { hash: "#/curso", label: "Información del curso" },
  { hash: "#/aula", label: "Mi aula", alias: "#/evaluacion" },
  { hash: "#/notas", label: "Calificaciones" },
  { hash: "#/videos", label: "Videos guía" },
  { hash: "#/biblioteca", label: "Libros y clases" },
  { hash: "#/publicaciones", label: "Publicaciones" },
  { hash: "#/juegos", label: "Juegos" },
  { hash: "#/mensajes", label: "Mensajes" },
  { hash: "#/perfil", label: "Perfil" },
  { hash: IA_URL, label: "Asistente IA ↗", ext: true },
  { hash: "proyectos.html", label: "Asignaciones →" },
  { hash: "inicio.html", label: "← Inicio" },
];
const u = exigirRol(["estudiante"]);
if (!u) throw new Error("sin sesión");
function nav() {
  pintarChrome(NAV);
  document.getElementById("ruta").textContent = `${etiquetaGrado(u.grado)} · Sección ${u.seccion}`;
}
function render() {
  const alumna = DB.sesion();
  nav();
  const h = (location.hash || "#/curso").split("?")[0];
  if (h.startsWith("#/evaluacion")) return evaluacion(alumna, Number(h.split("/")[2] || 1));
  if (h === "#/notas") return notas(alumna);
  if (h === "#/mensajes") return mensajes(alumna);
  if (h === "#/videos") return videos(alumna);
  if (h === "#/juegos") return juegos();
  if (h === "#/perfil") return perfil(alumna);
  if (h === "#/aula") return aula(alumna);
  if (h === "#/biblioteca") return biblioteca(alumna);
  if (h === "#/publicaciones") return listaPub(alumna, "Publicaciones del curso", (t) => !["tarea", "libro", "clase", "juego"].includes(t));
  return curso(alumna);
}
function curso(alumna) {
  document.getElementById("titulo").textContent = "Información del curso";
  const doc = DB.docenteDelSalon(alumna.grado, alumna.seccion);
  const filas = BIMESTRES.map((n) => {
    const c = DB.configBim(alumna.grado, alumna.seccion, n);
    return `<tr><td>Bimestre ${n}</td><td>${c.activo ? "Activo" : "Cerrado"}</td><td>${c.inicio || "—"} al ${c.fin || "—"}</td><td>${DB.preguntasDe(alumna.grado, alumna.seccion, n).length}</td></tr>`;
  }).join("");
  const infos = DB.publicaciones(alumna).filter((p) => p.tipo === "info").slice(0, 3);
  document.getElementById("vista").innerHTML = `
    <section class="aula-hero rise"><p class="chip gold">Matemática</p><h2>${etiquetaGrado(alumna.grado)} · Sección ${alumna.seccion}</h2>
      <p>Docente: ${doc ? escapeHtml(doc.nombre) : "por asignar"}. Evaluación por bimestre con preguntas de alternativas, explicación y foto de tu procedimiento.</p></section>
    <div class="card" style="margin:14px 0;overflow:auto"><h3>Calendario del curso</h3>
      <table><thead><tr><th>Bimestre</th><th>Estado</th><th>Fechas</th><th>Preguntas</th></tr></thead><tbody>${filas}</tbody></table></div>
    <div class="grid cols-2">${infos.map((p) => tarjetaPub(p, false)).join("") || '<p class="muted">Aún no hay información publicada.</p>'}</div>`;
}
function listaPub(alumna, titulo, filtro) {
  document.getElementById("titulo").textContent = titulo;
  const l = DB.publicaciones(alumna).filter((p) => filtro(p.tipo));
  document.getElementById("vista").innerHTML = `<div class="grid cols-2 rise">${l.map((p) => `<div class="grid">${tarjetaPub(p, false)}${bloqueComentarios(alumna, p)}</div>`).join("") || '<p class="muted">Todavía no hay nada publicado.</p>'}</div>`;
}
function biblioteca(alumna) { listaPub(alumna, "Libros y clases realizadas", (t) => t === "libro" || t === "clase"); }
function aula(alumna) {
  document.getElementById("titulo").textContent = "Bienvenida, " + alumna.nombre.split(" ")[0];
  const doc = DB.docenteDelSalon(alumna.grado, alumna.seccion);
  const notasOk = BIMESTRES.filter((n) => DB.bimestreCompleto(alumna.id, n)).map((n) => DB.resumenIntento(DB.intentoDe(alumna.id, n)).nota);
  const prom = notasOk.length ? Math.round((notasOk.reduce((a, b) => a + b, 0) / notasOk.length) * 10) / 10 : "—";
  const nVid = DB.videosDe(alumna.grado, alumna.seccion).length;
  const nMsg = DB.mensajesVisibles(alumna).length;
  const cards = BIMESTRES.map((n) => {
    const acc = DB.puedeEntrarBimestre(alumna, n);
    const it = DB.intentoDe(alumna.id, n);
    const r = DB.resumenIntento(it);
    const done = DB.bimestreCompleto(alumna.id, n);
    return `
      <article class="card bim-card ${acc.ok || done ? "" : "locked"}" data-b="${n}" data-ok="${acc.ok}">
        <span class="chip gold">Bimestre ${n}</span>
        <h3>${done ? "Culminado" : acc.ok ? (it ? "En curso" : "Disponible") : "Cerrado"}</h3>
        <p class="muted">${acc.ok || done ? (done ? `Nota ${r.nota} / 20` : "Entra a resolver hasta 20 preguntas al azar") : acc.motivo}</p>
        ${it ? `<div class="progress" style="margin-top:10px"><i style="width:${done ? 100 : Math.round((r.hechas / (r.total || 1)) * 100)}%"></i></div>` : ""}
      </article>`;
  }).join("");
  document.getElementById("vista").innerHTML = `
    <section class="aula-hero rise">
      <p class="chip gold">Colegio de señoritas</p>
      <h2>${etiquetaGrado(alumna.grado)} · Sección ${alumna.seccion}</h2>
      <p>${doc ? "Docente de matemática: " + escapeHtml(doc.nombre) + ". " : ""}Aquí está tu contenido, tus cuatro bimestres, mensajes y videos. Todo lo que envíes lo ve tu docente.</p>
    </section>
    <div class="grid cols-4" style="margin:14px 0">
      <a class="card stat" href="#/notas"><h3>${notasOk.length}/4</h3><p class="muted">Bimestres culminados</p></a>
      <a class="card stat" href="#/notas"><h3>${prom}</h3><p class="muted">Promedio</p></a>
      <a class="card stat" href="#/videos"><h3>${nVid}</h3><p class="muted">Videos guía</p></a>
      <a class="card stat" href="#/mensajes"><h3>${nMsg}</h3><p class="muted">Mensajes</p></a>
    </div>
    <h3>Contenido por bimestre</h3>
    <div class="grid cols-2">${cards}</div>`;
  document.querySelectorAll(".bim-card").forEach((el) => {
    el.onclick = () => {
      const n = Number(el.dataset.b);
      const acc = DB.puedeEntrarBimestre(alumna, n);
      if (!acc.ok && !DB.bimestreCompleto(alumna.id, n)) return;
      location.hash = "#/evaluacion/" + n;
    };
  });
}
function evaluacion(alumna, n) {
  const acc = DB.puedeEntrarBimestre(alumna, n);
  const done = DB.bimestreCompleto(alumna.id, n);
  if (!acc.ok && !done) {
    document.getElementById("vista").innerHTML = `<div class="card flash">${escapeHtml(acc.motivo)}</div>`;
    return;
  }
  const bancoOk = DB.preguntasDe(alumna.grado, alumna.seccion, n);
  if (!bancoOk.length) {
    document.getElementById("vista").innerHTML = `<div class="card">Tu docente aún no carga preguntas de este bimestre.</div>`;
    return;
  }
  const it = DB.iniciarIntento(alumna, n);
  const idx = it.respuestas.length;
  document.getElementById("titulo").textContent = `Bimestre ${n}`;
  if (idx >= it.preguntaIds.length) return cierre(alumna, n, it);
  const pid = it.preguntaIds[idx];
  const p = DB.load().preguntas.find((x) => x.id === pid);
  const t0 = Date.now();
  document.getElementById("vista").innerHTML = `
    <div class="card rise">
      <p class="muted">Pregunta ${idx + 1} de ${it.preguntaIds.length} · se eligen al azar del banco de tu docente</p>
      <h3>${escapeHtml(p.enunciado)}</h3>
      <form id="f-preg">
        ${LETRAS.map((L) => `
          <label class="opcion"><input type="radio" name="alt" value="${L}" required> <strong>${L}.</strong> ${escapeHtml(p.opciones[L])}</label>
        `).join("")}
        <label>Tu explicación</label>
        <textarea name="exp" required placeholder="Explica cómo lo resolviste"></textarea>
        <label>Foto de tu solución (obligatoria)</label>
        <input type="file" name="foto" accept="image/*" required>
        <p id="err" class="flash bad hidden"></p>
        <button class="btn gold" type="submit">Enviar respuesta</button>
      </form>
      <div id="feedback"></div>
    </div>`;
    document.querySelectorAll(".opcion").forEach((lab) => {
    lab.onclick = () => {
      document.querySelectorAll(".opcion").forEach((x) => x.classList.remove("sel"));
      lab.classList.add("sel");
    };
  });
  document.getElementById("f-preg").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const file = fd.get("foto");
    if (!file || !file.size) {
      const err = document.getElementById("err");
      err.textContent = "Debes adjuntar la foto de tu solución.";
      err.classList.remove("hidden");
      return;
    }
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    const foto = await leerImagen(file);
    const res = DB.enviarRespuesta(alumna.id, n, {
      preguntaId: p.id,
      alternativa: fd.get("alt"),
      explicacion: fd.get("exp"),
      foto,
      segundos: Math.round((Date.now() - t0) / 1000),
    });
    if (!res || res.error) {
      btn.disabled = false;
      const err = document.getElementById("err");
      err.textContent = "No se pudo guardar tu respuesta. Avisa a tu docente.";
      err.classList.remove("hidden");
      return;
    }
    e.target.classList.add("hidden");
    document.getElementById("feedback").innerHTML = `
      <div class="flash ${res.correcta ? "ok" : "bad"}">${res.correcta ? "Correcta" : "Incorrecta"}. La alternativa correcta es ${res.pregunta.correcta}.</div>
      <p><strong>Explicación de la docente:</strong> ${escapeHtml(res.pregunta.explicacion)}</p>
      ${res.pregunta.imagenSolucion ? `<img class="preview" src="${res.pregunta.imagenSolucion}" alt="Solución">` : ""}
      <p class="muted">Ya no puedes cambiar esta respuesta. Quedó registrada la hora y el tiempo.</p>
      <button class="btn navy" type="button" id="sig">${idx + 1 >= it.preguntaIds.length ? "Ver mi nota" : "Siguiente pregunta"}</button>
    `;
    document.getElementById("sig").onclick = () => render();
  };
}
function cierre(alumna, n, it) {
  const r = DB.resumenIntento(it);
  document.getElementById("vista").innerHTML = `
    <div class="card rise">
      <h3>Bimestre ${n} culminado</h3>
      <p>Nota: <strong>${r.nota} / 20</strong></p>
      <p>Correctas ${r.correctas} · Incorrectas ${r.incorrectas} · Sin responder ${r.vacias}</p>
      <p class="muted">Inicio ${fmtFecha(it.iniciadoAt)} · Fin ${fmtFecha(it.terminadoAt)}</p>
      <a class="btn gold" href="#/aula">Volver al aula</a>
    </div>`;
}
function notas(alumna) {
  document.getElementById("titulo").textContent = "Libro de calificaciones";
  const filas = BIMESTRES.map((n) => {
    const it = DB.intentoDe(alumna.id, n);
    const r = DB.resumenIntento(it);
    const det = (it?.respuestas || []).map((resp, i) => {
      const estado = !resp.enviada ? "Vacía" : resp.correcta ? "Correcta" : "Incorrecta";
      return `<tr><td>${i + 1}</td><td>${resp.alternativa || "—"}</td><td>${estado}</td><td>${resp.segundos || 0}s</td><td>${fmtFecha(resp.at)}</td></tr>`;
    }).join("");
    return `
      <article class="card">
        <h3>Bimestre ${n} · ${it ? r.nota + " / 20" : "Sin iniciar"}</h3>
        <p class="muted">Correctas ${r.correctas} · Incorrectas ${r.incorrectas} · Faltantes ${r.vacias}</p>
        ${it ? `<table><thead><tr><th>#</th><th>Marca</th><th>Estado</th><th>Tiempo</th><th>Fecha</th></tr></thead><tbody>${det || ""}</tbody></table>` : ""}
      </article>`;
  }).join("");
  const comentarios = DB.comentariosDe(alumna.id);
  document.getElementById("vista").innerHTML = `
    <div class="grid rise">${filas}
      <article class="card">
        <h3>Comentarios de tu docente</h3>
        ${comentarios.length ? comentarios.map((c) => `<p>${escapeHtml(c.texto)} <small class="muted">${fmtFecha(c.at)}</small></p>`).join("") : `<p class="muted">Aún no hay comentarios.</p>`}
      </article>
    </div>`;
}
function mensajes(alumna) {
  document.getElementById("titulo").textContent = "Mensajes";
  const doc = DB.docenteDelSalon(alumna.grado, alumna.seccion);
  const destinos = [
    { valor: "u_admin", label: "Administración" },
    ...(doc ? [{ valor: doc.id, label: "Docente · " + doc.nombre }] : []),
  ];
  document.getElementById("vista").innerHTML = cajaMensajes(alumna, destinos);
  engancharMensajes(alumna, destinos, render);
}
function videos(alumna) {
  document.getElementById("titulo").textContent = "Videos guía";
  const lista = DB.videosDe(alumna.grado, alumna.seccion);
  document.getElementById("vista").innerHTML = `
    <div class="grid cols-2 rise">
      ${lista.length ? lista.map((v) => `
        <article class="card video-card">
          <img src="${miniatura(v.url)}" alt="">
          <h3>${escapeHtml(v.titulo)}</h3>
          <button class="btn gold" type="button" data-url="${escapeHtml(v.url)}">Ver video</button>
        </article>`).join("") : `<p class="muted">Tu docente aún no publica videos.</p>`}
    </div>`;
  document.querySelectorAll("[data-url]").forEach((b) => {
    b.onclick = () => abrirVideo(b.dataset.url);
  });
}
function juegos() {
  document.getElementById("titulo").textContent = "Juegos de matemática";
  const links = DB.juegosDe(u);
  const viejos = DB.publicaciones(u).filter((p) => p.tipo === "juego");
  document.getElementById("vista").innerHTML = `<div class="grid cols-2 rise">${links.map((j) => tarjetaJuego(j, false)).join("")}${viejos.map((p) => tarjetaPub(p, false)).join("")}${!links.length && !viejos.length ? '<p class="muted">Tu docente aún no agrega juegos.</p>' : ""}</div>`;
}
function perfil(alumna) {
  document.getElementById("titulo").textContent = "Perfil";
  document.getElementById("vista").innerHTML = vistaPerfil(alumna);
  engancharPerfil(alumna);
}
addEventListener("hashchange", render);
render();