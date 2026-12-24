// Email accounts: create, change password, delete.

const MIN = 8;
const byId = (id) => document.getElementById(id);
const list = byId("accounts");
const search = byId("search");
const createForm = byId("create");
const ready = byId("ready");
let accounts = [];
let open = null; // the row being changed: { id, mode: "password" | "delete" }

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== "string") el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.filter(Boolean));
  return el;
}

const say = (text) => { byId("said").textContent = text; };

async function api(method, path = "", body) {
  let response;
  try {
    response = await fetch(`/api/accounts${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  if (response.status === 401) {
    location.assign("/");
    return new Promise(() => {});
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;
  if (Array.isArray(data.detail)) {
    throw new Error(data.detail.some((d) => d.loc.includes("password"))
      ? `Use a password of ${MIN} to 128 characters.` : "That isn't a valid email address.");
  }
  throw new Error(data.detail || "Something went wrong. Try again in a moment.");
}

// 16 characters, without the ones that are easy to mix up, such as l, 1, O and 0.
function generate() {
  const letters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const limit = 256 - (256 % letters.length);
  let out = "";
  while (out.length < 16) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) out += letters[byte % letters.length];
  }
  return out;
}

function passwordField(id, label) {
  const input = h("input", { id, type: "password", autocomplete: "new-password", maxlength: "128", "aria-describedby": `${id}-hint` });
  const reveal = h("button", { type: "button", onclick: () => show(input.type === "password") }, "Show");
  const show = (visible) => {
    input.type = visible ? "text" : "password";
    reveal.textContent = visible ? "Hide" : "Show";
    reveal.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  };
  show(false);
  const el = h("div", {},
    h("label", { for: id }, label),
    h("div", { class: "secret" }, h("div", { class: "password" }, input, reveal),
      h("button", { class: "secondary", type: "button", onclick: () => { input.value = generate(); show(true); input.focus(); } }, "Generate")),
    h("p", { class: "hint", id: `${id}-hint` }, `At least ${MIN} characters.`));
  return { el, input, show };
}

function showDetails(title, email, password) {
  const copy = h("button", { class: "secondary", type: "button", onclick: async () => {
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nPassword: ${password}`);
      copy.textContent = "Copied";
      say("Sign-in details copied.");
    } catch {
      copy.textContent = "Couldn't copy";
    }
    setTimeout(() => { copy.textContent = "Copy details"; }, 2000);
  } }, "Copy details");
  ready.replaceChildren(
    h("div", {}, h("strong", {}, title), h("p", {}, "Password: ", h("code", {}, password)), h("p", {}, "Copy it now. It won't be shown again.")),
    h("div", { class: "actions", style: "flex:none;min-width:0" }, copy,
      h("button", { class: "secondary", type: "button", onclick: hideDetails }, "Done")));
  ready.dataset.email = email;
  ready.hidden = false;
  say(title);
}
function hideDetails() {
  ready.hidden = true;
  ready.replaceChildren();
}

const fail = (box, text, field) => {
  box.textContent = text;
  box.hidden = !text;
  if (text) field?.focus();
};
const date = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// Rows

function toggle(id, mode) {
  open = open?.id === id && open.mode === mode ? null : { id, mode };
  draw();
  if (open) list.querySelector(".panel input, .panel .danger")?.focus();
  else focusRow(id, mode);
}
const focusRow = (id, mode) => list.querySelector(`[data-id="${id}"] [data-mode="${mode}"]`)?.focus();

function passwordPanel(account) {
  const field = passwordField("new-password", `New password for ${account.email}`);
  const error = h("p", { class: "error", role: "alert", hidden: true });
  const save = h("button", { class: "primary", type: "submit" }, "Change password");
  return h("form", { class: "panel", novalidate: "", onsubmit: async (e) => {
    e.preventDefault();
    const password = field.input.value;
    if (password.length < MIN) return fail(error, `Use at least ${MIN} characters.`, field.input);
    save.disabled = true;
    try {
      const saved = await api("PUT", `/${account.id}/password`, { password });
      accounts = accounts.map((a) => (a.id === saved.id ? saved : a));
      open = null;
      draw();
      showDetails(`Password changed for ${account.email}`, account.email, password);
      ready.scrollIntoView({ block: "nearest" });
      ready.querySelector("button").focus();
    } catch (problem) {
      save.disabled = false;
      fail(error, problem.message, field.input);
    }
  } }, field.el, error, h("div", { class: "actions" }, save,
    h("button", { class: "secondary", type: "button", onclick: () => toggle(account.id, "password") }, "Cancel")));
}

function deletePanel(account) {
  const error = h("p", { class: "error", role: "alert", hidden: true });
  const button = h("button", { class: "danger", type: "button", "aria-describedby": "delete-text", onclick: async () => {
    button.disabled = true;
    try {
      await api("DELETE", `/${account.id}`);
    } catch (problem) {
      button.disabled = false;
      return fail(error, problem.message, button);
    }
    accounts = accounts.filter((a) => a.id !== account.id);
    open = null;
    if (ready.dataset.email === account.email) hideDetails();
    draw();
    say(`${account.email} was deleted.`);
    (search.hidden ? byId("local") : search).focus();
  } }, "Delete account");
  return h("div", { class: "panel" },
    h("p", { id: "delete-text" }, `Delete ${account.email}? This can't be undone.`), error,
    h("div", { class: "actions" }, button,
      h("button", { class: "secondary", type: "button", onclick: () => toggle(account.id, "delete") }, "Keep it")));
}

function row(account) {
  const [local, domain] = account.email.split("@");
  const mode = open?.id === account.id ? open.mode : null;
  const changed = account.password_changed_at !== account.created_at
    && new Date(account.password_changed_at) - new Date(account.created_at) > 1000;
  const button = (name, text) => h("button", { class: "secondary", type: "button", "data-mode": name, "aria-expanded": String(mode === name),
    "aria-label": `${text}: ${account.email}`, onclick: () => toggle(account.id, name) }, text);
  return h("li", { class: "account", "data-id": account.id },
    h("div", { class: "account-row" },
      h("div", {}, h("div", { class: "account-email" }, local, h("span", {}, `@${domain}`)),
        h("small", {}, `Created ${date(account.created_at)}${changed ? `, password changed ${date(account.password_changed_at)}` : ""}`)),
      h("div", { class: "actions" }, button("password", "Change password"), button("delete", "Delete"))),
    mode === "password" && passwordPanel(account), mode === "delete" && deletePanel(account));
}

function draw() {
  const words = search.value.trim().toLowerCase();
  const found = accounts.filter((a) => a.email.includes(words));
  byId("count").textContent = accounts.length || "";
  search.hidden = accounts.length < 6 && !words;
  list.replaceChildren(...found.map(row));
  if (!found.length) {
    list.append(accounts.length
      ? h("li", { class: "empty" }, h("strong", {}, "No address matches."), "Try a shorter search.")
      : h("li", { class: "empty" }, h("strong", {}, "No email accounts yet."), "Create the first one above."));
  }
  const domains = [...new Set(accounts.map((a) => a.email.split("@")[1]))];
  byId("domains").replaceChildren(...domains.map((d) => h("option", { value: d })));
  if (!byId("domain").value && domains.length) byId("domain").value = domains[0];
}

// Creating

const secret = passwordField("password", "Password");
byId("create-password").replaceWith(secret.el);
const local = byId("local");
const domain = byId("domain");

// A whole address typed or pasted in the first box fills both.
local.addEventListener("input", () => {
  const at = local.value.indexOf("@");
  if (at < 0) return;
  const rest = local.value.slice(at + 1).trim();
  local.value = local.value.slice(0, at).trim();
  if (rest) domain.value = rest;
  domain.focus();
});

createForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const error = createForm.querySelector(".error");
  const button = createForm.querySelector(".primary");
  const name = local.value.trim();
  const place = domain.value.trim().replace(/^@/, "");
  const password = secret.input.value;
  if (!name) return fail(error, "Enter the first part of the address.", local);
  if (!place) return fail(error, "Enter the domain, like company.com.", domain);
  if (password.length < MIN) return fail(error, `Use a password of at least ${MIN} characters.`, secret.input);
  fail(error, "");
  button.disabled = true;
  try {
    const account = await api("POST", "", { email: `${name}@${place}`, password });
    accounts.unshift(account);
    search.value = "";
    open = null;
    draw();
    showDetails(`${account.email} is ready`, account.email, password);
    local.value = secret.input.value = "";
    secret.show(false);
    local.focus();
  } catch (problem) {
    fail(error, problem.message, local);
  }
  button.disabled = false;
});

search.addEventListener("input", () => { open = null; draw(); });
list.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && open) toggle(open.id, open.mode);
});

api("GET").then((data) => { accounts = data; draw(); }, (problem) => {
  const alert = document.querySelector(".dash > .alert");
  alert.textContent = problem.message;
  alert.hidden = false;
});
