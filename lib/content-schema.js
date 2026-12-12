// Validates content.json before it is committed, so a bad save can't break the public site.
// Matches the structure the site (script.js) and admin form (admin.js) already use.
// Unknown extra keys are allowed (forward compatible); known keys must have the right shape.
const MAX_STR = 5000;
const URL_OK = /^(https?:\/\/|mailto:|#|assets\/|\/(?!\/))/i; // same rule as safeUrl() in script.js, minus "//host"

function validateContent(d) {
  const errs = [];
  const bad = (path, msg) => { if (errs.length < 10) errs.push(`${path}: ${msg}`); };
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

  const str = (v, path, { required = false, url = false } = {}) => {
    if (v === undefined || v === null || v === "") { if (required) bad(path, "required"); return; }
    if (typeof v !== "string") return bad(path, "must be text");
    if (v.length > MAX_STR) return bad(path, `too long (max ${MAX_STR})`);
    if (url && !URL_OK.test(v)) bad(path, "must start with https://, http://, mailto:, # or assets/");
  };
  const arr = (v, path, each, { max = 200 } = {}) => {
    if (v === undefined) return;
    if (!Array.isArray(v)) return bad(path, "must be a list");
    if (v.length > max) return bad(path, `too many items (max ${max})`);
    v.forEach((x, i) => each(x, `${path}[${i}]`));
  };
  const obj = (v, path, fn, { required = true } = {}) => {
    if (v === undefined) { if (required) bad(path, "missing"); return; }
    if (!isObj(v)) return bad(path, "must be an object");
    fn(v);
  };
  const strList = (v, path) => arr(v, path, (x, p) => str(x, p));
  const bool = (v, path) => { if (v !== undefined && typeof v !== "boolean") bad(path, "must be true/false"); };
  const num = (v, path) => { if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) bad(path, "must be a number"); };

  if (!isObj(d)) return ["content must be an object"];

  obj(d.profile, "profile", (p) => {
    ["name", "logo", "title", "location", "statusText", "intro"].forEach((k) => str(p[k], `profile.${k}`));
    str(p.name, "profile.name", { required: true });
    bool(p.available, "profile.available");
    strList(p.heroLines, "profile.heroLines");
    str(p.photo, "profile.photo", { url: true });
  });
  strList(d.marquee, "marquee");
  obj(d.about, "about", (a) => { str(a.lead, "about.lead"); strList(a.paragraphs, "about.paragraphs"); });
  arr(d.stats, "stats", (s, p) => obj(s, p, () => { num(s.value, `${p}.value`); str(s.suffix, `${p}.suffix`); str(s.label, `${p}.label`); }));
  arr(d.skills, "skills", (g, p) => obj(g, p, () => { str(g.group, `${p}.group`); strList(g.items, `${p}.items`); }));
  arr(d.projects, "projects", (x, p) => obj(x, p, () => {
    ["title", "description", "role", "category"].forEach((k) => str(x[k], `${p}.${k}`));
    str(x.title, `${p}.title`, { required: true });
    strList(x.tags, `${p}.tags`);
    str(x.image, `${p}.image`, { url: true });
    str(x.link, `${p}.link`, { url: true });
    str(x.mock, `${p}.mock`);
    num(x.hue, `${p}.hue`);
  }));
  arr(d.process, "process", (s, p) => obj(s, p, () => { str(s.title, `${p}.title`); str(s.text, `${p}.text`); }));
  arr(d.experience, "experience", (j, p) => obj(j, p, () => ["date", "role", "company", "text"].forEach((k) => str(j[k], `${p}.${k}`))));
  obj(d.contact, "contact", (c) => {
    ["kicker", "email", "whatsapp"].forEach((k) => str(c[k], `contact.${k}`));
    strList(c.headingLines, "contact.headingLines");
    arr(c.socials, "contact.socials", (s, p) => obj(s, p, () => { str(s.label, `${p}.label`); str(s.url, `${p}.url`, { url: true }); }));
  });
  obj(d.footer, "footer", (f) => str(f.note, "footer.note"));
  return errs;
}

module.exports = { validateContent };
