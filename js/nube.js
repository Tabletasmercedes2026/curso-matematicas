// Habla con Supabase por medio de funciones protegidas (RPC). No usa librerías.
const Nube = {
  configurada() {
    return typeof SUPABASE_URL === "string" && /^https:\/\/.+\.supabase\.co\/?$/.test(SUPABASE_URL) &&
      typeof SUPABASE_KEY === "string" && SUPABASE_KEY.length > 20 && !SUPABASE_KEY.includes("PEGA_AQUI");
  },
  // Devuelve { ok:true, data } o { ok:false, error }
  async rpc(fn, params) {
    if (!this.configurada()) {
      return { ok: false, error: "Falta conectar la base de datos: abre js/conexion.js y pega tu URL y tu clave de Supabase." };
    }
    const headers = { "Content-Type": "application/json", apikey: SUPABASE_KEY };
    if (!SUPABASE_KEY.startsWith("sb_")) headers.Authorization = "Bearer " + SUPABASE_KEY; // claves antiguas (JWT)
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const res = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/" + fn, {
        method: "POST", headers, body: JSON.stringify(params || {}), signal: ctl.signal,
      });
      let data = null;
      try { data = await res.json(); } catch (e) { /* respuesta vacía */ }
      if (!res.ok) {
        const msg = (data && (data.message || data.error)) || "Error " + res.status;
        // un token que no es un UUID válido también significa "sesión inválida"
        if (/uuid/i.test(msg)) return { ok: true, data: { ok: false, error: "sesion" } };
        return { ok: false, error: "El servidor respondió con un error: " + msg };
      }
      return { ok: true, data };
    } catch (e) {
      return { ok: false, error: e.name === "AbortError" ? "El servidor tardó demasiado en responder." : "No hay conexión con el servidor. Revisa tu internet." };
    } finally {
      clearTimeout(timer);
    }
  },
  rutaRaiz() {
    return /\/(administrador|docente|estudiante)\//.test(location.pathname) ? "../index.html" : "index.html";
  },
  sesionVencida() {
    sessionStorage.removeItem("nsm-sesion");
    alert("Tu sesión venció. Vuelve a ingresar con tu DNI.");
    location.href = this.rutaRaiz();
  },
};
window.Nube = Nube;
