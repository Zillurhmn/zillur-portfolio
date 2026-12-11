document.documentElement.classList.add("js");

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

// Year
$("#year").textContent = new Date().getFullYear();

// Header shadow on scroll
const header = $("#header");
const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 20);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// Mobile menu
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

// Reveal on scroll (with small stagger for siblings)
$$(".reveal").forEach((el) => {
  const i = [...el.parentElement.children].indexOf(el);
  el.style.setProperty("--d", `${Math.min(i, 4) * 0.08}s`);
});
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    if (e.target.classList.contains("about-side")) countUp();
    io.unobserve(e.target);
  }),
  { threshold: 0.12 }
);
$$(".reveal").forEach((el) => io.observe(el));

// Count-up stats
let counted = false;
function countUp() {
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
}

// Active nav link
const links = $$(".nav-menu a[href^='#']:not(.nav-cta)");
const spy = new IntersectionObserver(
  (entries) => entries.forEach((e) => {
    if (e.isIntersecting) {
      links.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === `#${e.target.id}`));
    }
  }),
  { rootMargin: "-45% 0px -50% 0px" }
);
$$("main section[id]").forEach((s) => spy.observe(s));

// Project filter
const filters = $$(".filter");
const projects = $$(".project");
filters.forEach((btn) =>
  btn.addEventListener("click", () => {
    filters.forEach((b) => {
      const on = b === btn;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    const f = btn.dataset.filter;
    projects.forEach((p) => p.classList.toggle("hide", f !== "all" && p.dataset.category !== f));
  })
);

// Copy email
const toast = $(".toast");
let t;
const showToast = (msg) => {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(t);
  t = setTimeout(() => toast.classList.remove("show"), 2200);
};
$(".copy-email").addEventListener("click", async (e) => {
  const email = e.currentTarget.dataset.email;
  try {
    await navigator.clipboard.writeText(email);
    showToast("Email copied ✓");
  } catch {
    showToast(email);
  }
});

// Cursor glow (desktop)
const glow = $(".cursor");
window.addEventListener("pointermove", (e) => {
  glow.style.opacity = 1;
  glow.style.transform = `translate(${e.clientX - 210}px, ${e.clientY - 210}px)`;
}, { passive: true });
