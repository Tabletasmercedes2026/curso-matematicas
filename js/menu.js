// Menú desplegable para celular: botón ☰, fondo oscuro y cierre al elegir una opción.
(function () {
  const b = document.createElement("button");
  b.id = "menu-btn";
  b.type = "button";
  b.setAttribute("aria-label", "Abrir menú");
  b.innerHTML = "<span></span><span></span><span></span>";
  const f = document.createElement("div");
  f.id = "menu-fondo";
  const cerrar = () => document.body.classList.remove("menu-open");
  b.onclick = () => document.body.classList.toggle("menu-open");
  f.onclick = cerrar;
  document.body.append(b, f);
  document.addEventListener("click", (e) => { if (e.target.closest(".sidebar a")) cerrar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
  addEventListener("resize", () => { if (innerWidth > 860) cerrar(); });
})();

// Resplandor que sigue al mouse y números que cuentan al aparecer.
(function () {
  document.addEventListener("mousemove", (e) => {
    const c = e.target.closest && e.target.closest(".stat, a.card, .bim-card, .video-card");
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--mx", e.clientX - r.left + "px");
    c.style.setProperty("--my", e.clientY - r.top + "px");
  });
  const contar = (el) => {
    const txt = el.textContent.trim();
    if (!/^\d+$/.test(txt)) return;
    const n = Number(txt);
    if (n === 0 || n > 9999) return;
    const t0 = performance.now();
    const paso = (t) => {
      const p = Math.min(1, (t - t0) / 700);
      el.textContent = Math.round(n * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  };
  const aplicar = () => document.querySelectorAll(".stat h3:not([data-c])").forEach((el) => { el.dataset.c = "1"; contar(el); });
  aplicar();
  new MutationObserver(aplicar).observe(document.body, { childList: true, subtree: true });
})();
