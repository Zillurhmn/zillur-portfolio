const $ = (s, c = document) => c.querySelector(s);
// Live mode authenticates with an HttpOnly session cookie (set by /api/login), so there is no
// token in JS. X-Admin is the CSRF marker the server requires on writes (local server too).
const hdr = (extra = {}) => ({ "X-Admin": "1", ...extra });
let baseSha = ""; // GitHub version of content.json we loaded (live mode only)
const localPreviews = {}; // freshly uploaded images, shown before the live site has redeployed

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const clone = (v) => JSON.parse(JSON.stringify(v));

let data = null;
let dirty = false;

function toast(msg, err = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast show" + (err ? " err" : "");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.className = "toast"), 2400);
}
function markDirty() {
  dirty = true;
  const s = $("#state");
  s.textContent = "Unsaved changes";
  s.classList.add("dirty");
}

/* ---------- schema ---------- */
const T = (label, extra = {}) => ({ type: "text", label, ...extra });
const SECTIONS = [
  { id: "profile", label: "Profile & Hero", node: { type: "object", fields: [
    { key: "name", ...T("Full name") },
    { key: "logo", ...T("Logo letters (top-left corner)") },
    { key: "title", ...T("Job title") },
    { key: "location", ...T("Location") },
    { key: "available", type: "bool", label: "Show “available” badge" },
    { key: "statusText", ...T("Badge text") },
    { key: "heroLines", type: "list", label: "Hero heading lines", hint: "Put *stars* around words to highlight them in green.", item: { type: "text" }, blank: "New line" },
    { key: "intro", type: "textarea", label: "Intro paragraph", hint: "Use **double stars** for bold." },
    { key: "photo", type: "image", label: "Your photo" },
  ] } },
  { id: "marquee", label: "Scrolling ticker", node: { type: "list", label: "Words in the moving ticker", item: { type: "text" }, blank: "New word" } },
  { id: "about", label: "About", node: { type: "object", fields: [
    { key: "lead", type: "textarea", label: "Big opening line", hint: "*stars* highlight a word." },
    { key: "paragraphs", type: "list", label: "Paragraphs", item: { type: "textarea" }, blank: "New paragraph" },
  ] } },
  { id: "stats", label: "Numbers", node: { type: "list", label: "Stat boxes", blank: { value: 1, suffix: "+", label: "New stat" },
    itemLabel: (s) => `${s.value ?? ""}${s.suffix ?? ""} ${s.label ?? ""}`,
    item: { type: "object", fields: [
      { key: "value", type: "number", label: "Number" }, { key: "suffix", ...T("After number (e.g. +)") }, { key: "label", ...T("Label") } ] } } },
  { id: "skills", label: "Skills", node: { type: "list", label: "Skill groups", blank: { group: "New group", items: [] },
    itemLabel: (g) => g.group || "Group",
    item: { type: "object", fields: [
      { key: "group", ...T("Group name") },
      { key: "items", type: "list", label: "Skills", item: { type: "text" }, blank: "New skill" } ] } } },
  { id: "projects", label: "Projects", node: { type: "list", label: "Projects (top to bottom order)",
    blank: { title: "New project", description: "", role: "", category: "web", tags: [], hue: 150, mock: "web", image: "", link: "" },
    itemLabel: (p) => p.title || "Project",
    item: { type: "object", fields: [
      { key: "title", ...T("Title") },
      { key: "description", type: "textarea", label: "Short description" },
      { key: "role", ...T("Your role") },
      { key: "category", ...T("Category (used for filter buttons, e.g. web, mobile, dashboard)") },
      { key: "tags", type: "list", label: "Small tags", item: { type: "text" }, blank: "Tag" },
      { key: "image", type: "image", label: "Project screenshot (optional)" },
      { key: "link", ...T("Link when clicked (optional, https://…)") },
      { key: "mock", type: "select", label: "Placeholder drawing (used when no screenshot)", options: ["dash", "web", "phone"] },
      { key: "hue", type: "number", label: "Placeholder color (0–360)" },
    ] } } },
  { id: "process", label: "How I work", node: { type: "list", label: "Steps", blank: { title: "New step", text: "" },
    itemLabel: (s) => s.title || "Step",
    item: { type: "object", fields: [{ key: "title", ...T("Title") }, { key: "text", type: "textarea", label: "Text" }] } } },
  { id: "experience", label: "Experience", node: { type: "list", label: "Jobs / education (newest first)",
    blank: { date: "2026 — Present", role: "Role", company: "Company", text: "" },
    itemLabel: (j) => `${j.role || "Role"} — ${j.company || ""}`,
    item: { type: "object", fields: [
      { key: "date", ...T("Dates") }, { key: "role", ...T("Role / degree") }, { key: "company", ...T("Company / school") },
      { key: "text", type: "textarea", label: "Description" } ] } } },
  { id: "contact", label: "Contact", node: { type: "object", fields: [
    { key: "kicker", ...T("Small line above heading") },
    { key: "headingLines", type: "list", label: "Big heading lines", item: { type: "text" }, blank: "Line" },
    { key: "email", ...T("Email") },
    { key: "whatsapp", ...T("WhatsApp number (with country code, e.g. +8801XXXXXXXXX)") },
    { key: "socials", type: "list", label: "Social links", blank: { label: "Site", url: "https://" },
      itemLabel: (s) => s.label || "Link",
      item: { type: "object", fields: [{ key: "label", ...T("Name") }, { key: "url", ...T("URL") }] } },
  ] } },
  { id: "footer", label: "Footer", node: { type: "object", fields: [{ key: "note", ...T("Footer text") }] } },
];

/* ---------- form builder ---------- */
function iconBtn(text, title, fn, disabled = false, extra = "") {
  return h("button", { type: "button", class: "btn small " + extra, title, disabled, onclick: (e) => { e.preventDefault(); e.stopPropagation(); fn(); } }, text);
}

function build(node, parent, key) {
  const wrap = h("div", { class: "field f-" + node.type });
  if (node.label && node.type !== "bool") wrap.append(h("label", { class: "lbl" }, node.label));
  if (node.hint) wrap.append(h("p", { class: "hint" }, node.hint));
  const set = (v) => { parent[key] = v; markDirty(); };

  switch (node.type) {
    case "text": {
      const i = h("input", { type: "text", value: parent[key] ?? "" });
      i.value = parent[key] ?? "";
      i.oninput = () => set(i.value);
      wrap.append(i); break;
    }
    case "textarea": {
      const t = h("textarea", { rows: 4 });
      t.value = parent[key] ?? "";
      t.oninput = () => set(t.value);
      wrap.append(t); break;
    }
    case "number": {
      const i = h("input", { type: "number" });
      i.value = parent[key] ?? 0;
      i.oninput = () => set(i.value === "" ? 0 : Number(i.value));
      wrap.append(i); break;
    }
    case "bool": {
      const c = h("input", { type: "checkbox" });
      c.checked = !!parent[key];
      c.onchange = () => set(c.checked);
      wrap.append(h("label", { class: "check" }, c, node.label)); break;
    }
    case "select": {
      const s = h("select", {}, node.options.map((o) => h("option", { value: o }, o)));
      s.value = parent[key] ?? node.options[0];
      s.onchange = () => set(s.value);
      wrap.append(s); break;
    }
    case "image": {
      const prev = h("img", { class: "thumb", alt: "" });
      const txt = h("input", { type: "text", placeholder: "assets/uploads/…" });
      const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif" });
      const refresh = () => {
        const v = parent[key];
        prev.style.display = v ? "" : "none";
        if (v) prev.src = localPreviews[v] || "/" + String(v).replace(/^\//, "") + "?t=" + Date.now();
        txt.value = v || "";
      };
      txt.oninput = () => { parent[key] = txt.value; markDirty(); };
      txt.onchange = refresh;
      file.onchange = async () => {
        const picked = file.files[0];
        if (!picked) return;
        try {
          const f = await prepareImage(picked);
          const r = await fetch("/api/upload?name=" + encodeURIComponent(f.name), { method: "POST", headers: hdr({ "Content-Type": "application/octet-stream" }), body: f.blob });
          if (r.status === 401) throw new Error("Session expired — reload and log in again");
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || r.status);
          localPreviews[j.path] = URL.createObjectURL(f.blob);
          set(j.path); refresh(); toast(isLive ? "Image uploaded — live in ~1 min" : "Image uploaded");
        } catch (e) { toast("Upload failed: " + e.message, true); }
        file.value = "";
      };
      wrap.append(prev, h("div", { class: "imgrow" }, file, txt, iconBtn("Remove", "Remove image", () => { set(""); refresh(); }, false, "danger")));
      refresh(); break;
    }
    case "object": {
      if (parent[key] == null) parent[key] = {};
      const box = h("div", { class: "obj" });
      node.fields.forEach((f) => box.append(build(f, parent[key], f.key)));
      wrap.append(box); break;
    }
    case "list": {
      if (!Array.isArray(parent[key])) parent[key] = [];
      const arr = parent[key];
      const box = h("div", { class: "list" });
      const isObj = node.item.type === "object";
      const labelOf = (it, i) => (node.itemLabel ? node.itemLabel(it, i) : `Item ${i + 1}`) || `Item ${i + 1}`;
      const move = (i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; markDirty(); draw(); };
      const del = (i) => { if (confirm("Delete this item?")) { arr.splice(i, 1); markDirty(); draw(); } };
      const draw = (openLast = false) => {
        box.replaceChildren();
        arr.forEach((it, i) => {
          const tools = h("div", { class: "tools" },
            iconBtn("↑", "Move up", () => move(i, -1), i === 0),
            iconBtn("↓", "Move down", () => move(i, 1), i === arr.length - 1),
            iconBtn("✕", "Delete", () => del(i), false, "danger"));
          const body = build({ ...node.item, label: undefined }, arr, i);
          if (isObj) {
            const d = h("details", { class: "card", open: openLast && i === arr.length - 1 || arr.length <= 2 },
              h("summary", {}, h("span", { class: "sum" }, labelOf(it, i)), tools),
              h("div", { class: "body" }, body));
            box.append(d);
          } else {
            box.append(h("div", { class: "row" }, body, tools));
          }
        });
        box.append(h("button", { type: "button", class: "btn small add", onclick: () => { arr.push(clone(node.blank ?? "")); markDirty(); draw(true); } }, "+ Add"));
      };
      if (isObj) box.addEventListener("input", () => {
        box.querySelectorAll(":scope > details > summary .sum").forEach((s, i) => (s.textContent = labelOf(arr[i], i)));
      });
      draw();
      wrap.append(box); break;
    }
  }
  return wrap;
}

/* ---------- page ---------- */
function mount() {
  const form = $("#form"), side = $("#side");
  form.replaceChildren(); side.replaceChildren();
  SECTIONS.forEach((s) => {
    side.append(h("a", { href: "#sec-" + s.id }, s.label));
    const sec = h("section", { id: "sec-" + s.id }, h("h2", {}, s.label));
    sec.append(build({ ...s.node, label: s.node.type === "list" ? s.node.label : undefined }, data, s.id));
    form.append(sec);
  });
}

async function save() {
  try {
    const r = await fetch("/api/content", { method: "POST", headers: hdr({ "Content-Type": "application/json", ...(baseSha ? { "X-Base-Sha": baseSha } : {}) }), body: JSON.stringify(data) });
    if (r.status === 401) throw new Error("Session expired — copy your edits, then reload and log in again");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.status);
    isLive = j.mode === "github";
    if (j.sha) baseSha = j.sha;
    dirty = false;
    const s = $("#state"); s.textContent = "Saved ✓"; s.classList.remove("dirty");
    toast(isLive ? "Saved — the live site updates in about a minute" : "Saved");
    if (!isLive) try { $("#preview").contentWindow.location.reload(); } catch {}
  } catch (e) { toast("Save failed: " + e.message, true); }
}

$("#save").onclick = save;
$("#togglePreview").onclick = () => $("#layout").classList.toggle("show-preview");
document.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } });
window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

let isLive = false;

/* Shrink big photos in the browser (keeps uploads small and fast). GIFs are left untouched. */
async function prepareImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return { blob: file, name: file.name };
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await new Promise((res) => c.toBlob(res, type, 0.88));
    if (!blob || blob.size >= file.size && scale === 1) return { blob: file, name: file.name };
    const ext = { "image/jpeg": ".jpg", "image/webp": ".webp", "image/png": ".png" }[blob.type] || ".png";
    return { blob, name: file.name.replace(/\.[^.]+$/, "") + ext };
  } catch { return { blob: file, name: file.name }; }
}

function askLogin(message = "") {
  return new Promise((resolve) => {
    const err = h("p", { class: "login-err" }, message);
    const pw = h("input", { type: "password", placeholder: "Admin password", autocomplete: "current-password", autofocus: true });
    const form = h("form", { class: "login-box" },
      h("h2", {}, "Admin login"), pw, err,
      h("button", { class: "btn primary", type: "submit" }, "Log in"));
    const overlay = h("div", { class: "login" }, form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      err.textContent = "";
      try {
        const r = await fetch("/api/login", { method: "POST", headers: hdr({ "Content-Type": "application/json" }), body: JSON.stringify({ password: pw.value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { err.textContent = j.error || "Login failed"; pw.select(); return; }
        overlay.remove(); resolve();
      } catch { err.textContent = "Could not reach the server"; }
    };
    document.body.append(overlay);
    pw.focus();
  });
}

async function loadContent() {
  const r = await fetch("/api/content", { cache: "no-store", headers: hdr() });
  if (r.status === 401) { await askLogin(); return loadContent(); }
  const ct = r.headers.get("content-type") || "";
  if (!ct.includes("json")) throw new Error("This host has no admin backend. Run python3 server.py locally, or deploy on Vercel with the api/ folder.");
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error " + r.status);
  baseSha = r.headers.get("X-Content-Sha") || "";
  isLive = !!baseSha;
  return r.json();
}

$("#logout").onclick = async () => {
  if (dirty && !confirm("You have unsaved changes. Log out anyway?")) return;
  dirty = false;
  await fetch("/api/logout", { method: "POST", headers: hdr() }).catch(() => {});
  location.reload();
};

(async () => {
  try {
    data = await loadContent();
    mount();
    $("#logout").hidden = !isLive;
    if (innerWidth > 1200) $("#layout").classList.add("show-preview");
  } catch (e) {
    $("#layout").replaceChildren(h("div", { class: "fatal" }, h("h2", {}, "Admin can't start"), h("p", {}, e.message)));
    $("#save").disabled = true;
  }
})();
