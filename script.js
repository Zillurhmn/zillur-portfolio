document.documentElement.classList.add("js");

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// **bold**  and  *highlight*
const fmt = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
const safeUrl = (u) => (/^(https?:\/\/|mailto:|#|assets\/|\/)/i.test(u || "") ? u : "#");
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/* ---------- static UI (does not depend on content) ---------- */
const header = $("#header");
const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 20);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

const toggle = $(".nav-toggle");
const menu = $("#nav-menu");
const setMenu = (open) => {
  menu.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
};
toggle.addEventListener("click", () => setMenu(!menu.classList.contains("open")));
$$("a", menu).forEach((a) => a.addEventListener("click", () => setMenu(false)));
document.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

const glow = $(".cursor");
window.addEventListener("pointermove", (e) => {
  glow.style.opacity = 1;
  glow.style.transform = `translate(${e.clientX - 210}px, ${e.clientY - 210}px)`;
}, { passive: true });

const toast = $(".toast");
let toastTimer;
const showToast = (msg) => {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
};

/* ---------- render from content.json ---------- */
function render(c) {
  const p = c.profile || {};
  document.title = `${p.name || ""} — ${p.title || ""}`;
  $('meta[name="description"]').content = (p.intro || "").replace(/\*/g, "");

  $("#logo").innerHTML = `${esc(p.logo || "")}<span>.</span>`;

  const st = $("#heroStatus");
  st.hidden = !p.available;
  st.innerHTML = `<span class="dot"></span> ${esc(p.statusText)}`;
  $("#heroTitle").innerHTML = (p.heroLines || []).map((l) => `<span class="line reveal">${fmt(l)}</span>`).join("");
  $("#heroIntro").innerHTML = fmt(p.intro);

  const words = c.marquee || [];
  const row = words.map((w) => `<span>${esc(w)}</span><span>✦</span>`).join("");
  $("#marquee").innerHTML = row + row;

  const a = c.about || {};
  $("#aboutText").innerHTML =
    `<p class="lead">${fmt(a.lead)}</p>` + (a.paragraphs || []).map((t) => `<p>${fmt(t)}</p>`).join("");

  const portrait = p.photo
    ? `<figure class="portrait"><img src="${esc(safeUrl(p.photo))}" alt="Portrait of ${esc(p.name)}" width="484" height="602" loading="lazy" /></figure>` : "";
  const stats = (c.stats || []).map((s) =>
    `<div class="stat"><span class="stat-num" data-count="${Number(s.value) || 0}">0</span><span class="stat-plus">${esc(s.suffix)}</span><p>${esc(s.label)}</p></div>`).join("");
  $("#aboutSide").innerHTML = `${portrait}<div class="stats">${stats}</div>`;

  const groups = c.skills || [];
  const total = groups.reduce((n, g) => n + (g.items || []).length, 0);
  $("#toolkit").innerHTML = groups.length
    ? `<div class="toolkit-head reveal"><h3>Toolkit</h3><span>${total} skills across ${groups.length} areas</span></div>
       <div class="toolkit-grid">${groups.map((g, i) => `
         <article class="tk-card reveal">
           <div class="tk-top"><span class="tk-num">${String(i + 1).padStart(2, "0")}</span><span class="tk-count">${(g.items || []).length} skills</span></div>
           <h4>${esc(g.group)}</h4>
           <ul class="tk-list">${(g.items || []).map((it) => `<li>${esc(it)}</li>`).join("")}</ul>
         </article>`).join("")}</div>`
    : "";

  // projects + filters
  const projects = c.projects || [];
  const cats = [...new Set(projects.map((x) => x.category).filter(Boolean))];
  $("#filters").innerHTML = cats.length > 1
    ? `<button class="filter is-active" data-filter="all" aria-pressed="true">All</button>` +
      cats.map((k) => `<button class="filter" data-filter="${esc(k)}" aria-pressed="false">${esc(cap(k))}</button>`).join("")
    : "";
  $("#projects").innerHTML = projects.map((x) => {
    const media = x.image
      ? `<img src="${esc(safeUrl(x.image))}" alt="${esc(x.title)}" loading="lazy" />`
      : `<div class="mock mock-${x.mock === "phone" ? "phone" : x.mock === "web" ? "web" : "dash"}"><span></span><span></span><span></span><span></span></div>`;
    const inner = `
      <div class="project-media" style="--hue: ${Number(x.hue) || 150}">${media}</div>
      <div class="project-info">
        <div>
          <h3>${esc(x.title)}</h3>
          <p>${esc(x.description)}</p>
          ${x.role ? `<p class="project-role">${esc(x.role)}</p>` : ""}
        </div>
        <ul class="project-tags">${(x.tags || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
      </div>`;
    const card = x.link
      ? `<a class="project-card" href="${esc(safeUrl(x.link))}" target="_blank" rel="noopener">${inner}</a>`
      : `<div class="project-card">${inner}</div>`;
    return `<article class="project reveal" data-category="${esc(x.category)}">${card}</article>`;
  }).join("");

  $("#processList").innerHTML = (c.process || []).map((s, i) =>
    `<li class="step reveal"><span class="step-num">/${String(i + 1).padStart(2, "0")}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join("");

  $("#timeline").innerHTML = (c.experience || []).map((j) =>
    `<li class="job reveal"><span class="job-date">${esc(j.date)}</span><div><h3>${esc(j.role)}</h3><p class="job-company">${esc(j.company)}</p></div><p class="job-desc">${esc(j.text)}</p></li>`).join("");

  const ct = c.contact || {};
  $("#contactKicker").textContent = ct.kicker || "";
  const mail = $("#contactMail");
  mail.href = ct.email ? `mailto:${ct.email}` : "#";
  mail.innerHTML = (ct.headingLines || []).map(esc).join("<br />") + `<span class="arrow" aria-hidden="true">↗</span>`;
  $("#copyEmail").dataset.email = ct.email || "";
  $("#copyEmail .copy-label").textContent = ct.email || "";
  const wa = $("#waLink");
  const waDigits = String(ct.whatsapp || "").replace(/\D/g, "");
  if (waDigits) {
    wa.href = `https://wa.me/${waDigits}`;
    wa.querySelector(".wa-label").textContent = ct.whatsapp;
    wa.hidden = false;
  } else { wa.hidden = true; }
  $("#socials").innerHTML = (ct.socials || []).map((s) =>
    `<li><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`).join("");

  $("#footLeft").textContent = `© ${new Date().getFullYear()} ${p.name || ""}`;
  $("#footNote").textContent = (c.footer && c.footer.note) || "";
}

/* ---------- behaviours that need rendered content ---------- */
function init() {
  // reveal
  $$(".reveal").forEach((el) => {
    const i = [...el.parentElement.children].indexOf(el);
    el.style.setProperty("--d", `${Math.min(i, 4) * 0.08}s`);
  });
  let counted = false;
  const countUp = () => {
    if (counted) return;
    counted = true;
    $$("[data-count]").forEach((el) => {
      const target = +el.dataset.count;
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min((now - start) / 1400, 1);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    if (e.target.classList.contains("about-side")) countUp();
    io.unobserve(e.target);
  }), { threshold: 0.12 });
  $$(".reveal").forEach((el) => io.observe(el));

  // active nav
  const links = $$(".nav-menu a[href^='#']:not(.nav-cta)");
  const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) links.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === `#${e.target.id}`));
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("main section[id]").forEach((s) => spy.observe(s));

  // filters
  const filters = $$(".filter");
  const projects = $$(".project");
  filters.forEach((btn) => btn.addEventListener("click", () => {
    filters.forEach((b) => {
      b.classList.toggle("is-active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });
    const f = btn.dataset.filter;
    projects.forEach((p) => p.classList.toggle("hide", f !== "all" && p.dataset.category !== f));
  }));

  // toolkit card spotlight
  $$(".tk-card").forEach((card) => card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }));

  // copy email
  $("#copyEmail").addEventListener("click", async (e) => {
    const email = e.currentTarget.dataset.email;
    try { await navigator.clipboard.writeText(email); showToast("Email copied ✓"); }
    catch { showToast(email); }
  });
}

/* ---------- boot ---------- */
(async function boot() {
  try {
    const res = await fetch("content.json?v=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    render(await res.json());
  } catch (err) {
    $("#heroTitle").innerHTML = `<span class="line">Couldn't load content.</span>`;
    $("#heroIntro").textContent = "Open this site through a web server (python3 server.py) instead of double-clicking index.html.";
    console.error("content.json failed to load:", err);
  }
  init();
})();
