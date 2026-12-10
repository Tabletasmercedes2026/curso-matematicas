const u = exigirRol(["estudiante"]);
if (!u) throw new Error("sin sesión");
const $ = (id) => document.getElementById(id);
const pendientes = () => {
  const hechas = new Set(DB.entregasDe(u.id).map((e) => e.publicacionId));
  return DB.publicaciones(u).filter((p) => p.tipo === "tarea" && !hechas.has(p.id));
};
function nav() {
  const n = pendientes().length;
  pintarChrome([
    { hash: "#/notificaciones", label: `Notificaciones ${n ? `<span class="chip warn">${n}</span>` : ""}` },
    { hash: "#/tareas", label: "Tareas y trabajos" },
    { hash: "#/areas", label: "Áreas de estudio" },
    { hash: "#/entregas", label: "Mis entregas" },
    { hash: "#/publicaciones", label: "Publicaciones" },
    { hash: "#/mensajes", label: "Mensajes" },
    { hash: "index.html", label: "Aula interactiva →" },
    { hash: "inicio.html", label: "← Inicio" },
  ]);
  $("ruta").textContent = `${etiquetaGrado(u.grado)} · Sección ${u.seccion} · Práctica`;
}
function render() {
  nav();
  const h = (location.hash || "#/notificaciones").split("?")[0];
  if (h === "#/tareas") return tareas();
  if (h === "#/areas") return areas();
  if (h === "#/entregas") return entregas();
  if (h === "#/publicaciones") return pubs();
  if (h === "#/mensajes") return mensajes();
  return notificaciones();
}
function notificaciones() {
  $("titulo").textContent = "Notificaciones";
  const hoy = new Date().toISOString().slice(0, 10);
  const p = pendientes();
  const nuevas = DB.publicaciones(u).filter((x) => x.tipo !== "tarea").slice(0, 4);
  $("vista").innerHTML = `<div class="grid rise">
    <section class="aula-hero"><p class="chip gold">Pendientes</p><h2>${p.length ? `Tienes ${p.length} tarea(s) por entregar` : "Estás al día"}</h2><p>Las tareas que dejan tus docentes aparecen aquí.</p></section>
    ${p.map((x) => `<a class="card" href="#/tareas"><span class="chip ${x.limite && x.limite < hoy ? "bad" : "warn"}">${x.limite ? (x.limite < hoy ? "Vencida " : "Entrega ") + escapeHtml(x.limite) : "Sin fecha"}</span><h3>${escapeHtml(x.titulo)}</h3><p class="muted">${escapeHtml(x.texto || "")}</p></a>`).join("")}
    ${nuevas.length ? "<h3>Publicaciones recientes</h3>" : ""}${nuevas.map((x) => tarjetaPub(x, false)).join("")}</div>`;
}
function tareas() {
  $("titulo").textContent = "Tareas y trabajos";
  const hechas = new Map(DB.entregasDe(u.id).map((e) => [e.publicacionId, e]));
  const l = DB.publicaciones(u).filter((p) => p.tipo === "tarea");
  $("vista").innerHTML = `<div class="grid rise">${l.map((p) => `<div class="grid">${tarjetaPub(p, false)}
    <form class="card form f-ent" data-pid="${p.id}">
      ${hechas.has(p.id) ? '<span class="chip ok">Entregado · puedes reenviar</span>' : ""}
      <label>Tu respuesta o comentario</label><textarea name="texto"></textarea>
      <div class="grid cols-2"><div><label>Enlace (opcional)</label><input name="url" type="url" placeholder="https://"></div>
      <div><label>Foto o PDF (opcional)</label><input type="file" name="archivo" accept="image/*,application/pdf"></div></div>
      <p class="flash bad hidden"></p><button class="btn gold" type="submit">${hechas.has(p.id) ? "Reenviar" : "Entregar"}</button></form></div>`).join("") || '<p class="muted">Tus docentes aún no dejan tareas.</p>'}</div>`;
  document.querySelectorAll(".f-ent").forEach((f) => {
    const err = (m) => { const e = f.querySelector(".flash"); e.textContent = m; e.classList.remove("hidden"); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const file = fd.get("archivo");
      let archivo = "", archivoNombre = "";
      if (file && file.size) {
        const img = file.type.startsWith("image/");
        if (!img && file.size > 1.5e6) return err("El PDF debe pesar menos de 1.5 MB.");
        archivo = img ? await leerImagen(file) : await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
        archivoNombre = file.name;
      }
      const texto = String(fd.get("texto") || "").trim(), url = String(fd.get("url") || "").trim();
      if (!texto && !url && !archivo) return err("Agrega texto, enlace o archivo.");
      if (!DB.entregar({ alumnaId: u.id, publicacionId: f.dataset.pid, texto, url, archivo, archivoNombre })) return err("No hay espacio para guardar el archivo.");
      render();
    };
  });
}
function areas() {
  $("titulo").textContent = "Áreas de estudio";
  const activos = BIMESTRES.filter((n) => DB.preguntasDe(u.grado, u.seccion, n).length > 0);
  if (!activos.length) {
    $("vista").innerHTML = `<div class="card rise"><p class="muted">Tu docente aún no carga preguntas. Cuando las agregue, aparecerán aquí.</p></div>`;
    return;
  }
  $("vista").innerHTML = `<div class="grid cols-2 rise">${activos.map((n) => {
    const acc = DB.puedeEntrarBimestre(u, n), it = DB.intentoDe(u.id, n), r = DB.resumenIntento(it), done = DB.bimestreCompleto(u.id, n);
    const total = DB.preguntasDe(u.grado, u.seccion, n).length;
    return `<article class="card bim-portada bim-${n}"><span class="chip gold">Bimestre ${n}</span><h3>${done ? `Nota ${r.nota} / 20` : acc.ok ? "Práctica disponible" : "Cerrado"}</h3>
      <p class="muted">${total} preguntas en el banco · ${acc.ok || done ? "resuelve con explicación y foto" : escapeHtml(acc.motivo)}</p>
      ${it ? `<div class="progress" style="margin:10px 0"><i style="width:${done ? 100 : Math.round((r.hechas / (r.total || 1)) * 100)}%"></i></div>` : ""}
      ${acc.ok || done ? `<a class="btn gold sm" href="index.html#/evaluacion/${n}">${done ? "Ver resultado" : it ? "Continuar" : "Empezar"}</a>` : ""}</article>`;
  }).join("")}</div>`;
}
function entregas() {
  $("titulo").textContent = "Mis entregas";
  const l = DB.entregasDe(u.id);
  $("vista").innerHTML = `<div class="grid cols-2 rise">${l.map((e) => tarjetaEntrega(e, false)).join("") || '<p class="muted">Aún no entregas trabajos.</p>'}</div>`;
}
function pubs() {
  $("titulo").textContent = "Publicaciones";
  const l = DB.publicaciones(u);
  $("vista").innerHTML = `<div class="grid cols-2 rise">${l.map((p) => tarjetaPub(p, false)).join("") || '<p class="muted">Sin publicaciones.</p>'}</div>`;
}
function mensajes() {
  $("titulo").textContent = "Mensajes";
  const doc = DB.docenteDelSalon(u.grado, u.seccion);
  const destinos = [{ valor: "u_admin", label: "Administración" }, ...(doc ? [{ valor: doc.id, label: "Docente · " + doc.nombre }] : [])];
  $("vista").innerHTML = cajaMensajes(u, destinos);
  engancharMensajes(u, destinos, render);
}
addEventListener("hashchange", render);
render();
