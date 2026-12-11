const DB_KEY = "nsm-matematicas-v5"; // v5: todo viene de Supabase; el navegador solo guarda una copia temporal
const SESION_KEY = "nsm-sesion";
const GRADOS = ["1", "2", "3", "4", "5"];
const SECCIONES = ["A", "B", "C", "D", "E", "F", "G", "H"];
const BIMESTRES = [1, 2, 3, 4];
const LETRAS = ["A", "B", "C", "D", "E"];
// Pon false para ocultar las cuentas de prueba en la pantalla de ingreso.
const MODO_DEMO = false;
// >>> AQUÍ CAMBIAS EL LINK DEL ASISTENTE IA <<< (aparece en el menú "Asistente IA ↗" de alumnas y docentes).
const IA_URL = "https://claude.ai/";
const ROLES = { estudiante: "Alumna", docente: "Docente", director: "Director", subdirector: "Subdirector(a)", admin: "Administrador" };
function etiquetaRol(r) { return ROLES[r] || r; }
function uid(p = "id") {
  return `${p}_${Math.random().toString(36).slice(2, 10)}`;
}
function ahora() {
  return new Date().toISOString();
}
function etiquetaGrado(g) {
  const n = { 1: "1.º", 2: "2.º", 3: "3.º", 4: "4.º", 5: "5.º" };
  return `${n[g] || g} de secundaria`;
}
function salonKey(grado, seccion) {
  return `${grado}-${seccion}`;
}
function preguntasSemilla() {
  const base = [
    ["¿Cuál es el valor de 7 × 8?", "56", "54", "63", "48", "58", "A", "7×8=56."],
    ["Resuelve: 3x + 5 = 20. ¿Cuánto vale x?", "5", "15", "3", "6", "4", "A", "3x=15, x=5."],
    ["¿Cuál es una fracción equivalente a 1/2?", "2/4", "2/5", "3/5", "1/3", "4/6", "A", "Se multiplica numerador y denominador por 2."],
    ["El área de un cuadrado de lado 6 es:", "36", "12", "24", "18", "30", "A", "Área = lado² = 36."],
    ["¿Cuál es el resultado de (−3) + 8?", "5", "−11", "11", "−5", "3", "A", "8−3=5."],
    ["La media de 4, 6 y 8 es:", "6", "18", "4", "8", "5", "A", "(4+6+8)/3=6."],
    ["¿Cuántos grados tiene un ángulo llano?", "180", "90", "360", "45", "120", "A", "Un llano mide 180°."],
    ["Simplifica 12/18:", "2/3", "3/4", "4/6", "1/2", "3/5", "A", "Se divide entre 6."],
    ["Si un triángulo es equilátero, sus lados son:", "iguales", "distintos", "dos iguales", "perpendiculares", "paralelos", "A", "Los tres lados miden lo mismo."],
    ["2³ vale:", "8", "6", "9", "4", "16", "A", "2×2×2=8."],
    ["El 25% de 80 es:", "20", "25", "40", "15", "8", "A", "0.25×80=20."],
    ["¿Cuál es primo?", "13", "15", "21", "27", "33", "A", "13 solo se divide entre 1 y 13."],
    ["Resuelve: 40 ÷ 5:", "8", "7", "9", "6", "10", "A", "5×8=40."],
    ["La raíz cuadrada de 81 es:", "9", "8", "7", "18", "41", "A", "9×9=81."],
    ["Un ángulo recto mide:", "90°", "45°", "60°", "180°", "30°", "A", "Recto = 90°."],
    ["3/4 + 1/4 =", "1", "1/2", "4/8", "2/4", "3/8", "A", "4/4=1."],
    ["El perímetro de un rectángulo 5×3 es:", "16", "15", "8", "30", "12", "A", "2(5+3)=16."],
    ["Si y = 2x y x = 4, y vale:", "8", "6", "2", "4", "16", "A", "2×4=8."],
    ["¿Cuántos minutos hay en 2 horas y media?", "150", "120", "90", "180", "100", "A", "120+30=150."],
    ["El opuesto de −7 es:", "7", "−7", "0", "14", "1", "A", "El opuesto cambia el signo."],
    ["Una recta tiene:", "infinitos puntos", "dos puntos", "un punto", "tres puntos", "ninguno", "A", "Es un conjunto infinito de puntos."],
    ["15² es:", "225", "215", "30", "150", "200", "A", "15×15=225."],
  ];
  return base.map(([enunciado, A, B, C, D, E, correcta, explicacion], i) => ({
    id: `p_3b_${i + 1}`,
    grado: "3",
    seccion: "B",
    bimestre: 1,
    enunciado,
    opciones: { A, B, C, D, E },
    correcta,
    explicacion,
    imagenSolucion: "",
    docenteId: "u_docente",
    creadaAt: ahora(),
  }));
}
// Convierte un usuario de Supabase al formato que usa la página
function mapUsuarioNube(j) {
  const p = j.perfil || {};
  return {
    id: "u_" + j.dni, login: j.dni, rol: j.rol, estado: j.estado, nombre: j.nombre,
    grado: j.grado || undefined, seccion: j.seccion || undefined, salones: j.salones || [],
    correo: p.correo || "", fechaNacimiento: p.fechaNacimiento || "", telefono: p.telefono || "",
    direccion: p.direccion || "", apoderada: p.apoderada || "", telApoderada: p.telApoderada || "",
    fotoPerfil: j.foto || "", creadoAt: j.creado_at,
  };
}
function semilla() {
  return {
    usuarios: [], // se llenan desde Supabase al ingresar
    bimestres: [],
    preguntas: [],
    intentos: [],
    mensajes: [],
    videos: [],
    comentarios: [],
    publicaciones: [],
    entregas: [],
    comentariosPub: [],
    juegos: [],
    auditoria: [],
  };
}
const DB = {
  // Copia en memoria: si el texto guardado no cambió, no se vuelve a leer (hace la página más rápida)
  _raw: null,
  _cache: null,
  load() {
    let raw = null;
    try { raw = localStorage.getItem(DB_KEY); } catch (e) { /* sin acceso */ }
    if (raw && raw === this._raw && this._cache) return this._cache;
    if (!raw) {
      if (this._cache && this._raw === null && sessionStorage.getItem("nsm-mem")) return this._cache; // guardado solo en memoria
      const data = semilla();
      this.save(data, true);
      return data;
    }
    const d = JSON.parse(raw);
    for (const c of ["publicaciones", "entregas", "comentariosPub", "juegos", "bimestres", "preguntas", "intentos", "mensajes", "videos", "comentarios", "auditoria"]) d[c] = d[c] || [];
    this._raw = raw;
    this._cache = d;
    return d;
  },
  save(data, callar) {
    if (!callar && window.Sync) Sync.detectar(data); // prepara el envío a Supabase
    try {
      const txt = JSON.stringify(data);
      localStorage.setItem(DB_KEY, txt);
      this._raw = txt;
      this._cache = data;
      sessionStorage.removeItem("nsm-mem");
      return true;
    } catch (e) {
      // El navegador no tiene espacio: se trabaja en memoria y se vuelve a pedir a Supabase al cambiar de página
      this._raw = null;
      this._cache = data;
      sessionStorage.setItem("nsm-mem", "1");
      return true;
    }
  },
  borrarLocal() {
    for (const k of ["nsm-matematicas-v1", "nsm-matematicas-v2", "nsm-matematicas-v3", "nsm-matematicas-v4", DB_KEY, "nsm-sync-base", "nsm-sync-cola", "nsm-sync-desde", "nsm-sync-arch", "nsm-ult-ref"]) localStorage.removeItem(k);
    sessionStorage.removeItem("nsm-mem");
    this._raw = null;
    this._cache = null;
  },
  sesionRol() {
    try { return JSON.parse(sessionStorage.getItem(SESION_KEY) || "null")?.rol || null; } catch (e) { return null; }
  },
  log(accion, detalle) {
    const db = this.load();
    db.auditoria.push({ id: uid("log"), accion, detalle, at: ahora(), userId: this.sesion()?.id || null });
    if (db.auditoria.length > 300) db.auditoria = db.auditoria.slice(-300);
    this.save(db, true);
  },
  sesion() {
    const raw = sessionStorage.getItem(SESION_KEY);
    if (!raw) return null;
    const { id } = JSON.parse(raw);
    const u = this.load().usuarios.find((x) => x.id === id && x.estado === "activo");
    return u || null;
  },
  token() {
    try { return JSON.parse(sessionStorage.getItem(SESION_KEY) || "null")?.token || null; } catch (e) { return null; }
  },
  setSesion(u, token) {
    if (!u) sessionStorage.removeItem(SESION_KEY);
    else sessionStorage.setItem(SESION_KEY, JSON.stringify({ id: u.id, rol: u.rol, token }));
  },
  // Ingreso con DNI (y código solo si esa persona lo tiene). Ahora es asíncrono.
  async login(login, pin) {
    const dni = String(login || "").trim();
    if (!/^\d{8}$/.test(dni)) return { ok: false, error: "El DNI debe tener 8 números." };
    const r = await Nube.rpc("app_login", { p_dni: dni, p_pin: pin ? String(pin) : null });
    if (!r.ok) return { ok: false, error: r.error };
    const d = r.data;
    if (!d || !d.ok) return { ok: false, error: (d && d.error) || "No se pudo ingresar.", necesitaPin: !!(d && d.necesita_pin) };
    this.borrarLocal(); // en computadoras compartidas no debe quedar nada de la persona anterior
    const yo = mapUsuarioNube(d.usuario);
    sessionStorage.setItem(SESION_KEY, JSON.stringify({ id: yo.id, rol: yo.rol, token: d.token }));
    const l = await Nube.rpc("app_usuarios", { p_token: d.token });
    if (!l.ok || !l.data || !l.data.ok) {
      sessionStorage.removeItem(SESION_KEY);
      return { ok: false, error: (l.ok ? "No se pudo cargar la lista de usuarios." : l.error) };
    }
    const db = this.load();
    db.usuarios = l.data.usuarios.map(mapUsuarioNube);
    this.save(db, true);
    localStorage.setItem("nsm-ult-ref", String(Date.now()));
    const p = await Sync.pull(true); // trae preguntas, respuestas, mensajes, etc.
    if (!p.ok) {
      this.setSesion(null);
      this.borrarLocal();
      return { ok: false, error: p.error || "No se pudieron cargar los datos del aula." };
    }
    return { ok: true, user: yo };
  },
  logout() {
    const t = this.token();
    const pendiente = (() => { try { return JSON.parse(localStorage.getItem("nsm-sync-cola") || "[]").length; } catch (e) { return 0; } })();
    if (t && Nube.configurada()) {
      if (pendiente) Sync.vaciar();
      Nube.rpc("app_logout", { p_token: t });
    }
    this.setSesion(null);
    if (!pendiente) this.borrarLocal(); // si quedó algo sin enviar, se conserva hasta el próximo ingreso
  },
  // Vuelve a pedir la lista de usuarios al servidor (lo que cambió el admin, el Excel, etc.)
  async refrescarUsuarios() {
    const t = this.token();
    if (!t) return { ok: false, error: "sesion" };
    const r = await Nube.rpc("app_usuarios", { p_token: t });
    if (!r.ok) return r;
    if (!r.data || !r.data.ok) {
      if (r.data && r.data.error === "sesion") Nube.sesionVencida();
      return { ok: false, error: "No se pudo actualizar." };
    }
    const db = this.load();
    db.usuarios = r.data.usuarios.map(mapUsuarioNube);
    this.save(db);
    localStorage.setItem("nsm-ult-ref", String(Date.now()));
    return { ok: true, n: db.usuarios.length };
  },
  // Envía un cambio al servidor sin hacer esperar a la pantalla; si falla, avisa y vuelve a sincronizar
  enviar(fn, params) {
    const t = this.token();
    if (!t) return;
    Nube.rpc(fn, { p_token: t, ...params }).then((r) => {
      if (r.ok && r.data && r.data.ok) return;
      if (r.ok && r.data && r.data.error === "sesion") return Nube.sesionVencida();
      alert("No se pudo guardar en el servidor: " + (r.ok ? (r.data && r.data.error) || "error" : r.error) + "\nSe volverá a cargar la información.");
      this.refrescarUsuarios().then(() => location.reload());
    });
  },
  // Subir Excel: tipo = "alumnas" | "personal". simular=true solo cuenta, sin guardar.
  async importarExcel(tipo, filas, simular, desactivar) {
    const t = this.token();
    if (!t) return { ok: false, error: "Tu sesión venció. Vuelve a ingresar." };
    const r = await Nube.rpc("app_importar_usuarios", { p_token: t, p_filas: filas, p_tipo: tipo, p_simular: !!simular, p_desactivar: !!desactivar });
    if (!r.ok) return r;
    if (r.data && r.data.error === "sesion") { Nube.sesionVencida(); return { ok: false, error: "Tu sesión venció." }; }
    return r.data;
  },
  esSoloLectura(u = this.sesion()) {
    return u && (u.rol === "director" || u.rol === "subdirector");
  },
  puedeEditar(u = this.sesion()) {
    return u && ["admin", "docente", "estudiante"].includes(u.rol);
  },
  usuario(id) {
    return this.load().usuarios.find((x) => x.id === id);
  },
  alumnasDe(grado, seccion) {
    return this.load().usuarios.filter((u) => u.rol === "estudiante" && u.grado === grado && u.seccion === seccion && u.estado === "activo");
  },
  salonesDe(docente) {
    return docente.salones || [];
  },
  docenteDelSalon(grado, seccion) {
    return this.load().usuarios.find((u) => u.rol === "docente" && (u.salones || []).some((s) => s.grado === grado && s.seccion === seccion));
  },
  configBim(grado, seccion, n) {
    const db = this.load();
    let c = db.bimestres.find((b) => b.grado === grado && b.seccion === seccion && b.n === n);
    if (!c) {
      c = { grado, seccion, n, activo: n === 1, inicio: "", fin: "", aperturaManual: false };
      db.bimestres.push(c);
      this.save(db);
    }
    return c;
  },
  setBimestre(grado, seccion, n, campos) {
    const db = this.load();
    const i = db.bimestres.findIndex((b) => b.grado === grado && b.seccion === seccion && b.n === n);
    if (i >= 0) db.bimestres[i] = { ...db.bimestres[i], ...campos };
    else db.bimestres.push({ grado, seccion, n, activo: false, inicio: "", fin: "", aperturaManual: false, ...campos });
    this.save(db);
    this.log("bimestre", `${grado}${seccion} B${n}`);
  },
  intentoDe(alumnaId, bimestre) {
    return this.load().intentos.find((it) => it.alumnaId === alumnaId && it.bimestre === bimestre);
  },
  bimestreCompleto(alumnaId, n) {
    const it = this.intentoDe(alumnaId, n);
    if (!it) return false;
    return it.respuestas.length === it.preguntaIds.length && it.respuestas.every((r) => r.enviada);
  },
  enFecha(cfg) {
    if (!cfg.inicio && !cfg.fin) return true;
    const t = new Date();
    if (cfg.inicio && t < new Date(cfg.inicio + "T00:00:00")) return false;
    if (cfg.fin && t > new Date(cfg.fin + "T23:59:59")) return false;
    return true;
  },
  puedeEntrarBimestre(alumna, n) {
    const cfg = this.configBim(alumna.grado, alumna.seccion, n);
    if (!cfg.activo) return { ok: false, motivo: "El docente aún no activa este bimestre." };
    if (!this.enFecha(cfg)) return { ok: false, motivo: "Está fuera de las fechas de inicio y cierre." };
    if (n > 1 && !this.bimestreCompleto(alumna.id, n - 1) && !cfg.aperturaManual) {
      return { ok: false, motivo: "Primero debes culminar el bimestre anterior." };
    }
    return { ok: true };
  },
  preguntasDe(grado, seccion, bimestre) {
    return this.load().preguntas.filter((p) => p.grado === grado && p.seccion === seccion && p.bimestre === bimestre);
  },
  guardarPregunta(p) {
    const db = this.load();
    if (p.id) {
      const i = db.preguntas.findIndex((x) => x.id === p.id);
      if (i >= 0) db.preguntas[i] = { ...db.preguntas[i], ...p };
      else db.preguntas.push(p);
    } else {
      if (this.preguntasDe(p.grado, p.seccion, p.bimestre).length >= 50) return null;
      p.id = uid("p");
      p.creadaAt = ahora();
      db.preguntas.push(p);
    }
    this.save(db);
    this.log("pregunta", p.id);
    return p;
  },
  barajar(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },
iniciarIntento(alumna, bimestre) {
    let it = this.intentoDe(alumna.id, bimestre);
    if (it) return it;
    const banco = this.preguntasDe(alumna.grado, alumna.seccion, bimestre);
    if (!banco.length) return null;
    const n = Math.min(20, banco.length);
    const preguntaIds = this.barajar(banco).slice(0, n).map((p) => p.id);
    it = {
      id: uid("int"),
      alumnaId: alumna.id,
      grado: alumna.grado,
      seccion: alumna.seccion,
      bimestre,
      preguntaIds,
      respuestas: [],
      iniciadoAt: ahora(),
    };
    const db = this.load();
    db.intentos.push(it);
    this.save(db);
    this.log("intento", it.id);
    return it;
  },
  enviarRespuesta(alumnaId, bimestre, payload) {
    const db = this.load();
    const it = db.intentos.find((x) => x.alumnaId === alumnaId && x.bimestre === bimestre);
    if (!it) return null;
    const pregunta = db.preguntas.find((p) => p.id === payload.preguntaId);
    const previa = it.respuestas.find((r) => r.preguntaId === payload.preguntaId && r.enviada);
    if (previa) return { intento: it, pregunta, correcta: previa.correcta, repetida: true };
    const correcta = pregunta && payload.alternativa === pregunta.correcta;
    it.respuestas.push({
      preguntaId: payload.preguntaId,
      alternativa: payload.alternativa,
      explicacion: payload.explicacion,
      foto: payload.foto,
      enviada: true,
      correcta: !!correcta,
      at: ahora(),
      segundos: payload.segundos || 0,
    });
    if (it.respuestas.length === it.preguntaIds.length) it.terminadoAt = ahora();
    if (!this.save(db)) return { error: true, pregunta, correcta: false };
    this.log("respuesta", payload.preguntaId);
    return { intento: it, pregunta, correcta };
  },
  resumenIntento(it) {
    if (!it) return { total: 0, correctas: 0, incorrectas: 0, vacias: 0, nota: 0, hechas: 0 };
    const total = it.preguntaIds.length;
    const correctas = it.respuestas.filter((r) => r.correcta).length;
    const incorrectas = it.respuestas.filter((r) => r.enviada && !r.correcta).length;
    const vacias = total - it.respuestas.length;
    const nota = total ? Math.round((correctas / total) * 20 * 10) / 10 : 0;
    return { total, correctas, incorrectas, vacias, nota, hechas: it.respuestas.length };
  },
  resumenSalon(grado, seccion, n) {
    const alumnas = this.alumnasDe(grado, seccion);
    const its = alumnas.map((a) => this.intentoDe(a.id, n)).filter(Boolean);
    const fin = its.filter((it) => this.bimestreCompleto(it.alumnaId, n));
    const notas = fin.map((it) => this.resumenIntento(it).nota);
    const promedio = notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null;
    return { alumnas: alumnas.length, iniciaron: its.length, culminaron: fin.length, promedio };
  },
  mensajesVisibles(user) {
    const db = this.load();
    return db.mensajes
      .filter((m) => {
        if (user.rol === "admin" || user.rol === "director" || user.rol === "subdirector") return true;
        if (m.para === "grupo:todos") return true;
        if (m.de === user.id || m.para === user.id) return true;
        if (user.rol === "estudiante" && m.para === `grupo:${user.grado}-${user.seccion}`) return true;
        if (user.rol === "docente") return (user.salones || []).some((s) => m.para === `grupo:${s.grado}-${s.seccion}`);
        return false;
      })
      .sort((a, b) => b.at.localeCompare(a.at));
  },
  enviarMensaje({ de, para, texto }) {
    const db = this.load();
    db.mensajes.unshift({ id: uid("m"), de, para, texto, at: ahora() });
    this.save(db);
    this.log("mensaje", para);
  },
  videosDe(grado, seccion) {
    return this.load().videos.filter((v) => v.grado === grado && v.seccion === seccion).sort((a, b) => b.at.localeCompare(a.at));
  },
  agregarVideo(v) {
    const db = this.load();
    db.videos.unshift({ id: uid("v"), at: ahora(), ...v });
    this.save(db);
    this.log("video", v.titulo);
  },
  comentar(alumnaId, bimestre, docenteId, texto) {
    const db = this.load();
    db.comentarios.push({ id: uid("c"), alumnaId, bimestre, docenteId, texto, at: ahora() });
    this.save(db);
  },
  comentariosDe(alumnaId) {
    return this.load().comentarios.filter((c) => c.alumnaId === alumnaId).sort((a, b) => b.at.localeCompare(a.at));
  },
  publicaciones(user) {
    const clave = `${user.grado}-${user.seccion}`;
    const mis = (user.salones || []).map((s) => `${s.grado}-${s.seccion}`);
    return this.load().publicaciones.filter((p) => {
      if (user.rol !== "estudiante" && user.rol !== "docente") return true;
      const ps = [].concat(p.para);
      if (ps.includes("todos")) return true;
      if (user.rol === "docente") return ps.some((k) => mis.includes(k)) || p.autorId === user.id;
      return ps.includes(clave);
    }).sort((a, b) => b.at.localeCompare(a.at));
  },
  publicar(p) {
    const ses = this.sesion();
    if (!ses || !["admin", "docente"].includes(ses.rol)) return null;
    if (ses.rol === "docente" && !this.puedeEnviarA(ses, p.para)) return null;
    const db = this.load();
    const n = { id: uid("pb"), at: ahora(), ...p };
    db.publicaciones.unshift(n);
    if (!this.save(db)) return null;
    this.log("publicacion", n.titulo);
    return n;
  },
  quitarPublicacion(id) {
    const ses = this.sesion();
    const db = this.load();
    const pub = db.publicaciones.find((p) => p.id === id);
    if (!ses || !pub || (ses.rol !== "admin" && pub.autorId !== ses.id)) return;
    db.comentariosPub = db.comentariosPub.filter((c) => c.publicacionId !== id);
    db.publicaciones = db.publicaciones.filter((p) => p.id !== id);
    db.entregas = db.entregas.filter((e) => e.publicacionId !== id);
    this.save(db);
  },
  comentarPub(pid, texto, publico = false) {
    const ses = this.sesion();
    if (!ses || !["director", "subdirector"].includes(ses.rol)) return null;
    const db = this.load();
    texto = String(texto || "").trim();
    if (!texto || !db.publicaciones.some((p) => p.id === pid)) return null;
    const c = { id: uid("cp"), publicacionId: pid, autorId: ses.id, texto, publico: !!publico, at: ahora() };
    db.comentariosPub.push(c);
    if (!this.save(db)) return null;
    this.log("comentario", pid);
    return c;
  },
  comentariosPub(user, pid) {
    const db = this.load();
    const p = db.publicaciones.find((x) => x.id === pid);
    if (!p) return [];
    return db.comentariosPub.filter((c) => c.publicacionId === pid && (c.publico || p.autorId === user.id || c.autorId === user.id));
  },
  entregar(e) {
    const db = this.load();
    db.entregas = db.entregas.filter((x) => !(x.alumnaId === e.alumnaId && x.publicacionId === e.publicacionId));
    db.entregas.unshift({ id: uid("en"), at: ahora(), ...e });
    return this.save(db);
  },
  entregasDe(alumnaId) {
    return this.load().entregas.filter((e) => e.alumnaId === alumnaId);
  },
  crearUsuario(u) {
    const db = this.load();
    u.login = String(u.login || "").trim();
    if (!/^\d{8}$/.test(u.login)) return { ok: false, error: "El DNI debe tener 8 números." };
    if (db.usuarios.some((x) => x.login.toLowerCase() === u.login.toLowerCase())) {
      return { ok: false, error: "Ese DNI ya existe." };
    }
    const nuevo = { id: "u_" + u.login, estado: "activo", creadoAt: ahora(), ...u };
    db.usuarios.push(nuevo);
    this.save(db);
    this.enviar("app_crear_usuario", { p_usuario: { ...nuevo } });
    this.log("alta", nuevo.login);
    return { ok: true, user: nuevo };
  },
  actualizarUsuario(id, campos) {
    const db = this.load();
    const i = db.usuarios.findIndex((u) => u.id === id);
    if (i < 0) return;
    const bloqueados = ["login", "password", "id", "rol"];
    const limpio = { ...campos };
    if (this.sesion()?.rol !== "admin") {
      bloqueados.forEach((k) => delete limpio[k]);
    }
    db.usuarios[i] = { ...db.usuarios[i], ...limpio };
    this.save(db);
    this.enviar("app_actualizar_usuario", { p_dni: db.usuarios[i].login, p_cambios: limpio });
    this.log("editar", id);
  },
eliminarUsuario(id) {
    const db = this.load();
    const objetivo = db.usuarios.find((u) => u.id === id);
    if (!objetivo || id === this.sesion()?.id) return false;
    if (objetivo.rol === "admin" && db.usuarios.filter((u) => u.rol === "admin").length < 2) return false;
    db.intentos = db.intentos.filter((i) => i.alumnaId !== id);
    db.entregas = db.entregas.filter((e) => e.alumnaId !== id);
    db.comentarios = db.comentarios.filter((c) => c.alumnaId !== id);
    db.usuarios = db.usuarios.filter((u) => u.id !== id);
    this.save(db);
    this.enviar("app_eliminar_usuario", { p_dni: objetivo.login });
    this.log("eliminar", id);
    return true;
  },
  // ---------- Permisos por salón ----------
  puedeEnviarA(user, para) {
    if (!user) return false;
    if (user.rol === "admin") return true;
    if (user.rol !== "docente") return false;
    const mis = (user.salones || []).map((s) => `${s.grado}-${s.seccion}`);
    const ps = [].concat(para || []);
    return ps.length > 0 && ps.every((k) => mis.includes(k));
  },
  // ---------- Juegos por enlace ----------
  juegosDe(user) {
    const clave = `${user.grado}-${user.seccion}`;
    const mis = (user.salones || []).map((s) => `${s.grado}-${s.seccion}`);
    return this.load().juegos.filter((j) => {
      if (user.rol !== "estudiante" && user.rol !== "docente") return true;
      const ps = [].concat(j.para);
      if (ps.includes("todos")) return true;
      if (user.rol === "docente") return j.autorId === user.id || ps.some((k) => mis.includes(k));
      return ps.includes(clave);
    }).sort((a, b) => b.at.localeCompare(a.at));
  },
  agregarJuego({ titulo, url, descripcion, para }) {
    const ses = this.sesion();
    titulo = String(titulo || "").trim();
    url = String(url || "").trim();
    para = [].concat(para || []);
    if (!ses || !["admin", "docente"].includes(ses.rol)) return { ok: false, error: "No tienes permiso." };
    if (!titulo) return { ok: false, error: "Escribe el nombre del juego." };
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: "El enlace debe empezar con http:// o https://" };
    if (!para.length) return { ok: false, error: "Elige al menos un salón." };
    if (!this.puedeEnviarA(ses, para)) return { ok: false, error: "Solo puedes enviar a tus salones." };
    const db = this.load();
    const j = { id: uid("j"), titulo, url, descripcion: String(descripcion || "").trim(), para, autorId: ses.id, at: ahora() };
    db.juegos.unshift(j);
    if (!this.save(db)) return { ok: false, error: "No hay espacio para guardar." };
    this.log("juego", titulo);
    return { ok: true, juego: j };
  },
  quitarJuego(id) {
    const ses = this.sesion();
    const db = this.load();
    const j = db.juegos.find((x) => x.id === id);
    if (!ses || !j || (ses.rol !== "admin" && j.autorId !== ses.id)) return false;
    db.juegos = db.juegos.filter((x) => x.id !== id);
    this.save(db);
    this.log("quitar-juego", id);
    return true;
  },
  // ---------- Tareas y trabajos por salón ----------
  asignarTarea({ titulo, texto, limite, url, imagen, salon }) {
    const ses = this.sesion();
    titulo = String(titulo || "").trim();
    url = String(url || "").trim();
    if (!titulo) return { ok: false, error: "Escribe el título de la tarea." };
    if (url && !/^https?:\/\//i.test(url)) return { ok: false, error: "El enlace debe empezar con http:// o https://" };
    if (!this.puedeEnviarA(ses, [salon])) return { ok: false, error: "No puedes asignar tareas a ese salón." };
    const pub = this.publicar({ tipo: "tarea", para: [salon], titulo, texto: String(texto || "").trim(), url, limite: limite || "", imagen: imagen || "", autorId: ses.id });
    if (!pub) return { ok: false, error: "No se pudo guardar (almacenamiento lleno)." };
    this.enviarMensaje({ de: ses.id, para: `grupo:${salon}`, texto: `Nueva tarea: "${titulo}".${limite ? " Entrega hasta el " + limite + "." : ""} Revísala en Tareas y trabajos.` });
    return { ok: true, tarea: pub };
  },
  tareasDeSalon(salon) {
    return this.load().publicaciones.filter((p) => p.tipo === "tarea" && [].concat(p.para).includes(salon)).sort((a, b) => b.at.localeCompare(a.at));
  },
  entregasDePub(pid) {
    return this.load().entregas.filter((e) => e.publicacionId === pid);
  },
  // ---------- Solo administración ----------
  quitarEntrega(id) {
    if (this.sesion()?.rol !== "admin") return false;
    const db = this.load();
    db.entregas = db.entregas.filter((e) => e.id !== id);
    this.save(db);
    this.log("quitar-entrega", id);
    return true;
  },
  eliminarMensaje(id) {
    if (this.sesion()?.rol !== "admin") return false;
    const db = this.load();
    db.mensajes = db.mensajes.filter((m) => m.id !== id);
    this.save(db);
    this.log("quitar-mensaje", id);
    return true;
  },
  quitarVideo(id) {
    const ses = this.sesion();
    const db = this.load();
    const v = db.videos.find((x) => x.id === id);
    if (!ses || !v || (ses.rol !== "admin" && v.docenteId !== ses.id)) return false;
    db.videos = db.videos.filter((x) => x.id !== id);
    this.save(db);
    this.log("quitar-video", id);
    return true;
  },
  respaldo() {
    return JSON.stringify(this.load());
  },
  restaurar() {
    return false; // los datos viven en Supabase: no se restauran desde un archivo local
  },
  actualizarPerfil(id, campos) {
    const permitidos = ["nombre", "correo", "fechaNacimiento", "telefono", "direccion", "apoderada", "telApoderada"];
    this.actualizarUsuario(id, Object.fromEntries(Object.entries(campos).filter(([k]) => permitidos.includes(k))));
  },
};
window.DB = DB;
window.GRADOS = GRADOS;
window.SECCIONES = SECCIONES;
window.BIMESTRES = BIMESTRES;
window.LETRAS = LETRAS;
window.etiquetaGrado = etiquetaGrado;
window.salonKey = salonKey;
window.uid = uid;
window.ahora = ahora;
window.MODO_DEMO = MODO_DEMO;
window.etiquetaRol = etiquetaRol;