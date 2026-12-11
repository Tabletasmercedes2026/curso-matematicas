function destinoRol(rol) {
  if (rol === "estudiante") return "estudiante/inicio.html";
  if (rol === "docente") return "docente/index.html";
  if (rol === "admin" || rol === "director" || rol === "subdirector") return "administrador/index.html";
  return "index.html";
}
function exigirRol(roles) {
  const u = DB.sesion();
  if (!u) {
    location.href = "../index.html";
    return null;
  }
  if (roles && !roles.includes(u.rol)) {
    location.href = "../" + destinoRol(u.rol);
    return null;
  }
  return u;
}
function youtubeId(url) {
  const m = (url || "").match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}
function miniatura(url) {
  const id = youtubeId(url);
  if (id) return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
  return "../assets/video-default.jpg";
}
function abrirVideo(url) {
  window.open(url, "_blank", "noopener");
}
function leerImagen(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Falta la foto"));
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 720;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.65));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function fmtFecha(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("es-PE", { dateStyle: "short", timeStyle: "short" });
}
function nombreDe(id) {
  const u = DB.usuario(id);
  return u ? u.nombre : id;
}
function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
window.destinoRol = destinoRol;
window.exigirRol = exigirRol;
window.youtubeId = youtubeId;
window.miniatura = miniatura;
window.abrirVideo = abrirVideo;
window.leerImagen = leerImagen;
window.fmtFecha = fmtFecha;
window.nombreDe = nombreDe;
window.escapeHtml = escapeHtml;
// Si hay una sesión abierta, revisa en segundo plano si el administrador cambió algo.
if (DB.sesion() && window.Sync) Sync.iniciar();
