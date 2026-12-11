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

// =====================================================================
// SINCRONIZACIÓN: preguntas, respuestas, mensajes, publicaciones, etc.
// La página sigue trabajando con DB como siempre; cada vez que algo cambia
// se detecta y se envía a Supabase, y cada pocos segundos se traen los
// cambios de los demás.
// =====================================================================
const SYNC_COLS = ["bimestres", "preguntas", "videos", "intentos", "comentarios", "mensajes", "publicaciones", "comentariosPub", "entregas", "juegos"];
// Qué colecciones puede escribir cada rol (el servidor lo vuelve a comprobar)
const SYNC_ESCRIBE = {
  estudiante: ["intentos", "entregas", "mensajes"],
  docente: ["bimestres", "preguntas", "videos", "comentarios", "mensajes", "publicaciones", "juegos"],
  admin: SYNC_COLS,
  director: ["comentariosPub"],
  subdirector: ["comentariosPub"],
};
const LS_BASE = "nsm-sync-base", LS_COLA = "nsm-sync-cola", LS_DESDE = "nsm-sync-desde", LS_ARCH = "nsm-sync-arch";

function h53(str, seed) {
  let h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
  for (let i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
function leerLS(k, def) { try { return JSON.parse(localStorage.getItem(k) || "null") || def; } catch (e) { return def; } }
function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio: se reintenta luego */ } }

const Sync = {
  cache: {},          // id de archivo -> contenido (data URL) ya descargado
  enCurso: false,
  timer: null,
  intervalo: null,
  avisoError: false,

  // ---- fotos y archivos: se sacan del documento y se suben aparte ----
  sacarArchivos(obj) {
    let cambio = false;
    const visitar = (o) => {
      for (const k of Object.keys(o)) {
        const v = o[k];
        if (typeof v === "string") {
          const m = v.length > 1500 && v.match(/^data:([^;,]+);base64,/);
          if (m) {
            const id = "a" + h53(v).toString(36) + h53(v, 7).toString(36) + v.length.toString(36);
            this.cache[id] = v;
            const pend = leerLS(LS_ARCH, {});
            if (!pend[id]) { pend[id] = v; guardarLS(LS_ARCH, pend); }
            o[k] = "data:" + m[1] + ";arch=" + id + ",";
            cambio = true;
          }
        } else if (v && typeof v === "object") visitar(v);
      }
    };
    visitar(obj);
    return cambio;
  },

  // Compara los documentos de la página con lo último que se sincronizó y prepara los envíos
  detectar(db) {
    const t = DB.token();
    if (!t) return;
    const rol = DB.sesionRol();
    const escribe = SYNC_ESCRIBE[rol] || [];
    if (!escribe.length) return;
    const base = leerLS(LS_BASE, {});
    const cola = leerLS(LS_COLA, []);
    const enCola = new Map(cola.map((o) => [o.c + "/" + o.id, o]));
    const vistos = new Set();
    let nuevo = false;
    for (const c of SYNC_COLS) {
      const arr = db[c] || [];
      for (const doc of arr) {
        if (c === "bimestres" && !doc.id) doc.id = "b_" + doc.grado + doc.seccion + "_" + doc.n;
        if (!doc.id) continue;
        const key = c + "/" + doc.id;
        vistos.add(key);
        if (!escribe.includes(c)) continue;
        this.sacarArchivos(doc);
        const h = String(h53(JSON.stringify(doc)));
        if (base[key] !== h && !(enCola.get(key) && enCola.get(key).h === h)) {
          enCola.set(key, { op: "set", c, id: doc.id, doc: JSON.parse(JSON.stringify(doc)), h });
          nuevo = true;
        }
      }
    }
    for (const key of Object.keys(base)) {
      const c = key.split("/")[0];
      if (!escribe.includes(c) || vistos.has(key)) continue;
      enCola.set(key, { op: "del", c, id: key.slice(c.length + 1), h: "del" });
      nuevo = true;
    }
    if (nuevo) {
      guardarLS(LS_COLA, [...enCola.values()]);
      this.programar();
    }
  },

  programar() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.vaciar(), 400);
  },

  // Envía todo lo pendiente (primero las fotos, luego los documentos)
  async vaciar() {
    if (this.enCurso) { this.programar(); return; }
    const t = DB.token();
    if (!t || !Nube.configurada()) return;
    this.enCurso = true;
    try {
      // 1) fotos pendientes
      const pend = leerLS(LS_ARCH, {});
      for (const id of Object.keys(pend)) {
        const r = await Nube.rpc("app_subir_archivo", { p_token: t, p_id: id, p_contenido: pend[id] });
        if (!r.ok) return; // sin conexión: se reintenta
        if (r.data && r.data.error === "sesion") return Nube.sesionVencida();
        delete pend[id];
        guardarLS(LS_ARCH, pend);
      }
      // 2) documentos pendientes, de 50 en 50
      let cola = leerLS(LS_COLA, []);
      const base = leerLS(LS_BASE, {});
      let hubo_error = null;
      while (cola.length) {
        const lote = cola.slice(0, 50);
        const r = await Nube.rpc("app_guardar_docs", {
          p_token: t,
          p_ops: lote.map((o) => (o.op === "set" ? { op: "set", c: o.c, id: o.id, doc: o.doc } : { op: "del", c: o.c, id: o.id })),
        });
        if (!r.ok) return; // sin conexión: queda en la cola
        if (r.data && r.data.error === "sesion") return Nube.sesionVencida();
        if (!r.data || !r.data.ok) { hubo_error = (r.data && r.data.error) || "error"; cola = cola.slice(lote.length); continue; }
        r.data.resultados.forEach((res, i) => {
          const o = lote[i];
          const key = o.c + "/" + o.id;
          if (res.ok) { if (o.op === "set") base[key] = o.h; else delete base[key]; }
          else hubo_error = res.error || "error";
        });
        cola = cola.slice(lote.length);
        guardarLS(LS_BASE, base);
        guardarLS(LS_COLA, cola);
      }
      guardarLS(LS_COLA, []);
      if (hubo_error) {
        alert("No se pudo guardar algo en el servidor: " + hubo_error + "\nSe volverá a cargar la información.");
        await this.pull(true);
        window.dispatchEvent(new Event("nsm-datos"));
      }
    } finally {
      this.enCurso = false;
    }
  },

  // Trae lo que cambió (o todo, si completo = true)
  async pull(completo) {
    const t = DB.token();
    if (!t) return { ok: false };
    let desde = completo ? null : (localStorage.getItem(LS_DESDE) || null);
    const primeraHora = { v: null };
    const db = DB.load();
    const base = completo ? {} : leerLS(LS_BASE, {});
    if (completo) { for (const c of SYNC_COLS) db[c] = []; localStorage.removeItem(LS_COLA); }
    const idx = {};
    for (const c of SYNC_COLS) { idx[c] = new Map((db[c] || []).map((d, i) => [d.id, i])); }
    const pendientes = new Set(leerLS(LS_COLA, []).map((o) => o.c + "/" + o.id));
    let cambios = 0;
    for (let vuelta = 0; vuelta < 200; vuelta++) {
      const r = await Nube.rpc("app_datos", { p_token: t, p_desde: desde });
      if (!r.ok) return r;
      if (!r.data || !r.data.ok) {
        if (r.data && r.data.error === "sesion") Nube.sesionVencida();
        return { ok: false, error: "No se pudieron cargar los datos." };
      }
      if (!primeraHora.v) primeraHora.v = r.data.ahora;
      for (const x of r.data.docs) {
        const c = x.c, key = c + "/" + x.id;
        if (!SYNC_COLS.includes(c)) continue;
        const i = idx[c].get(x.id);
        if (pendientes.has(key)) continue; // hay un cambio local sin enviar: no se pisa
        if (i !== undefined && base[key] !== undefined && String(h53(JSON.stringify(db[c][i]))) !== base[key]) continue;
        if (x.borrado) {
          if (i !== undefined) { db[c][i] = null; idx[c].delete(x.id); cambios++; }
          delete base[key];
        } else {
          const doc = x.datos;
          if (i !== undefined) { if (JSON.stringify(db[c][i]) !== JSON.stringify(doc)) cambios++; db[c][i] = doc; }
          else { db[c].push(doc); idx[c].set(x.id, db[c].length - 1); cambios++; }
          base[key] = String(h53(JSON.stringify(doc)));
        }
      }
      if (!r.data.siguiente) break;
      desde = r.data.siguiente;
    }
    for (const c of SYNC_COLS) db[c] = (db[c] || []).filter(Boolean);
    DB.save(db, true);
    guardarLS(LS_BASE, base);
    const d0 = new Date(primeraHora.v || Date.now());
    localStorage.setItem(LS_DESDE, new Date(d0.getTime() - 15000).toISOString());
    return { ok: true, cambios };
  },

  // Revisión periódica: sube lo pendiente, trae lo nuevo y avisa a la pantalla
  async ciclo() {
    if (!DB.token() || document.visibilityState === "hidden" || this.enCurso) return;
    await this.vaciar();
    if (leerLS(LS_COLA, []).length) return; // no traer datos mientras haya algo sin subir
    const antesU = JSON.stringify(DB.load().usuarios.map((u) => [u.id, u.nombre, u.estado, u.grado, u.seccion, u.salones]));
    const r = await this.pull(false);
    let cambio = r.ok && r.cambios > 0;
    if (Date.now() - Number(localStorage.getItem("nsm-ult-ref") || 0) > 60000) {
      await DB.refrescarUsuarios();
      const despuesU = JSON.stringify(DB.load().usuarios.map((u) => [u.id, u.nombre, u.estado, u.grado, u.seccion, u.salones]));
      if (despuesU !== antesU) cambio = true;
    }
    if (cambio) this.avisarPantalla();
  },

  // Vuelve a dibujar la pantalla, pero sin molestar si la persona está escribiendo o resolviendo
  avisarPantalla() {
    const a = document.activeElement;
    const escribiendo = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    const contenido = [...document.querySelectorAll("textarea, input[type=text], input[type=search]")].some((e) => e.value && e.id !== "q-reg");
    const enExamen = /bimestre\/|\/preguntas|\/nueva/.test(location.hash);
    if (escribiendo || contenido || enExamen) { this.pendiente = true; return; }
    this.pendiente = false;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  },

  iniciar() {
    if (this.intervalo || !DB.token() || !Nube.configurada()) return;
    this.vaciar();
    setTimeout(() => this.ciclo(), 1500);
    this.intervalo = setInterval(() => this.ciclo(), 15000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.ciclo(); });
    window.addEventListener("online", () => this.ciclo());
    window.addEventListener("focusout", () => { setTimeout(() => { if (this.pendiente) this.avisarPantalla(); }, 800); });
    // al cerrar la pestaña, intenta enviar lo último
    window.addEventListener("pagehide", () => { if (leerLS(LS_COLA, []).length) this.vaciar(); });
    this.resolverImagenes();
  },

  // Las fotos viajan aparte: aquí se descargan solo cuando se van a mostrar
  async archivo(id) {
    if (this.cache[id]) return this.cache[id];
    const t = DB.token();
    if (!t) return null;
    const r = await Nube.rpc("app_archivo", { p_token: t, p_id: id });
    if (r.ok && r.data && r.data.ok) { this.cache[id] = r.data.contenido; return r.data.contenido; }
    return null;
  },
  resolverImagenes() {
    const re = /^data:[^;,]+;arch=([a-z0-9]+),$/;
    const pasar = async (el, attr) => {
      const m = (el.getAttribute(attr) || "").match(re);
      if (!m || el.dataset.cargando === m[1]) return;
      el.dataset.cargando = m[1];
      const c = await this.archivo(m[1]);
      if (c) el.setAttribute(attr, c);
      else el.dataset.cargando = "";
    };
    const buscar = () => {
      document.querySelectorAll('img[src*=";arch="]').forEach((el) => pasar(el, "src"));
      document.querySelectorAll('a[href*=";arch="]').forEach((el) => pasar(el, "href"));
    };
    new MutationObserver(buscar).observe(document.documentElement, { childList: true, subtree: true });
    buscar();
  },
};
window.Sync = Sync;
