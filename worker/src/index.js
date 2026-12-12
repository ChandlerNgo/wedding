import { adminPage, csv } from "./admin.js";
import { greetingFor, keepIds, readInvite, readPeople, text } from "./people.js";

// No I, L, O, 0 or 1, because they are easy to mix up.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const forGuests = pathname === "/invite" || pathname === "/rsvp";
    try {
      if (forGuests) return await guest(request, env, pathname);
      if (pathname === "/admin" || pathname.startsWith("/admin/")) return await admin(request, env, pathname);
      return new Response("Not found", { status: 404 });
    } catch (problem) {
      console.error(problem);
      const headers = forGuests ? cors(request, env) : {};
      return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500, headers });
    }
  },
};

const visitor = (request) => request.headers.get("CF-Connecting-IP") || "unknown";

// ---------- guests ----------

function cors(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = env.ALLOWED_ORIGINS.split(",").map((item) => item.trim());
  return allowed.includes(origin)
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        Vary: "Origin",
      }
    : { Vary: "Origin" };
}

// /invite looks up a code. /rsvp saves the reply for a code. Nothing works without a real code.
async function guest(request, env, pathname) {
  const headers = cors(request, env);
  const refuse = (status, error) => Response.json({ error }, { status, headers });

  if (!headers["Access-Control-Allow-Origin"]) return refuse(403, "This website isn't allowed to send RSVPs.");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return refuse(405, "Use the form on the website.");

  const { success } = await env.RSVP_LIMIT.limit({ key: visitor(request) });
  if (!success) return refuse(429, "Too many tries. Please wait a minute and try again.");

  const body = await request.text();
  if (body.length > 10000) return refuse(413, "That's too long to save.");
  let data;
  try {
    data = JSON.parse(body);
  } catch {}
  if (!data || typeof data !== "object") return refuse(400, "The form couldn't be read.");

  const code = typeof data.code === "string" ? data.code.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  const invite = code.length === CODE_LENGTH &&
    (await env.DB.prepare("SELECT name, people FROM invites WHERE code = ?").bind(code).first());
  if (!invite) return refuse(404, "We couldn't find that code. Please check it and try again.");
  const people = JSON.parse(invite.people);

  if (pathname === "/invite") {
    const saved = await env.DB.prepare("SELECT coming, diet, note FROM replies WHERE code = ?").bind(code).first();
    const reply = saved && { ...saved, coming: JSON.parse(saved.coming) };
    return Response.json({ code, name: invite.name, people, reply }, { headers });
  }

  // "coming" holds the id of everyone who was checked. An empty one means nobody can come,
  // and the form has to say so on purpose.
  const asked = data.coming && typeof data.coming === "object" ? data.coming : {};
  const ids = Object.keys(asked);
  if (ids.some((id) => !people.some((person) => person.id === id))) {
    return refuse(409, "This invitation has changed. Please refresh the page and enter your code again.");
  }
  if (!ids.length && data.none !== true) return refuse(400, "Please check who can come, or that nobody can.");
  if (ids.length && data.none === true) return refuse(400, "Please check either who can come, or that nobody can.");
  const coming = {};
  for (const person of people) {
    if (!ids.includes(person.id)) continue;
    coming[person.id] = person.guest ? text(asked[person.id], 120) : "";
    if (person.guest && !coming[person.id]) return refuse(400, "Please enter the name of each guest who is coming.");
  }

  await env.DB.prepare(
    `INSERT INTO replies (code, coming, diet, note, replied_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (code) DO UPDATE SET coming = excluded.coming, diet = excluded.diet, note = excluded.note, replied_at = excluded.replied_at`
  )
    .bind(code, JSON.stringify(coming), ids.length ? text(data.diet, 500) : "", text(data.note, 1000, true), new Date().toISOString())
    .run();
  return Response.json({ saved: true }, { headers });
}

// ---------- the private page ----------

async function admin(request, env, pathname) {
  const url = new URL(request.url);
  const secure = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  };
  const say = (status, message, extra = {}) =>
    new Response(message, { status, headers: { ...secure, "Content-Type": "text/plain; charset=utf-8", ...extra } });

  if (!env.ADMIN_PASSWORD) return say(503, "No password has been set for this page yet.");

  const ask = { "WWW-Authenticate": 'Basic realm="Wedding RSVPs", charset="UTF-8"' };
  const sent = request.headers.get("Authorization");
  if (!sent) return say(401, "Please enter the password.", ask);
  // Counted before the password is checked, so once the limit is hit even a right guess is turned away.
  const { success } = await env.LOGIN_LIMIT.limit({ key: visitor(request) });
  if (!success) return say(429, "Too many tries. Wait a minute, then refresh this page.");
  if (!(await passwordMatches(sent, env.ADMIN_PASSWORD))) return say(401, "That password isn't right.", ask);

  if (request.method === "POST") {
    // Only accept buttons on this page, not a form on some other website.
    if (request.headers.get("Origin") !== url.origin) return say(403, "Not allowed.");
    const form = await request.formData();
    const code = text(form.get("code"), 12);
    let after = "/admin";
    if (pathname === "/admin/invites") {
      const { added, skipped } = await addInvites(form.get("list"), env);
      after = `/admin?added=${added}&skipped=${skipped}`;
    } else if (pathname === "/admin/invites/edit") {
      await editInvite(code, form, env);
    } else if (pathname === "/admin/invites/delete") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM replies WHERE code = ?").bind(code),
        env.DB.prepare("DELETE FROM invites WHERE code = ?").bind(code),
      ]);
    } else if (pathname === "/admin/replies/delete") {
      await env.DB.prepare("DELETE FROM replies WHERE code = ?").bind(code).run();
    } else {
      return say(404, "Not found");
    }
    return new Response(null, { status: 303, headers: { ...secure, Location: after } });
  }
  if (request.method !== "GET") return say(405, "Not allowed.");
  if (pathname !== "/admin" && pathname !== "/admin/rsvps.csv") return say(404, "Not found");

  const { results } = await env.DB.prepare(
    `SELECT invites.*, coming, diet, note, replied_at FROM invites LEFT JOIN replies ON replies.code = invites.code
     ORDER BY invites.name COLLATE NOCASE`
  ).all();
  const invites = results.map((row) => {
    const coming = row.coming && JSON.parse(row.coming);
    return {
      ...row,
      shown: `${row.code.slice(0, 3)}-${row.code.slice(3)}`,
      link: `${env.SITE_URL}?code=${row.code}`,
      replied: Boolean(coming),
      people: JSON.parse(row.people).map((person) => ({
        ...person,
        coming: Boolean(coming) && person.id in coming,
        given: coming?.[person.id] || "",
      })),
    };
  });

  if (pathname === "/admin/rsvps.csv") {
    return new Response(csv(invites), {
      headers: {
        ...secure,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="wedding-rsvps.csv"',
      },
    });
  }
  const count = (key) => Math.max(0, parseInt(url.searchParams.get(key), 10) || 0);
  const page = adminPage(invites, { added: count("added"), skipped: count("skipped") });
  return new Response(page, { headers: { ...secure, "Content-Type": "text/html; charset=utf-8" } });
}

// Invitations already on the list are skipped, so pasting the whole list again is safe.
async function addInvites(list, env) {
  const { results } = await env.DB.prepare("SELECT code, name FROM invites").all();
  const codes = new Set(results.map((row) => row.code));
  const names = new Set(results.map((row) => row.name.toLowerCase()));
  const fresh = [];
  let skipped = 0;
  for (const line of String(list ?? "").slice(0, 100000).split(/\r?\n/)) {
    const invite = readInvite(line);
    if (!invite) continue;
    if (names.has(invite.name.toLowerCase())) {
      skipped++;
      continue;
    }
    let code;
    do code = newCode(); while (codes.has(code));
    codes.add(code);
    names.add(invite.name.toLowerCase());
    fresh.push({ code, name: invite.name, people: JSON.stringify(invite.people) });
  }
  if (fresh.length) {
    await env.DB.prepare(
      `INSERT INTO invites (code, name, people, created_at)
       SELECT value ->> 'code', value ->> 'name', value ->> 'people', ? FROM json_each(?)`
    ).bind(new Date().toISOString(), JSON.stringify(fresh)).run();
  }
  return { added: fresh.length, skipped };
}

async function editInvite(code, form, env) {
  const row = await env.DB.prepare("SELECT name, people FROM invites WHERE code = ?").bind(code).first();
  const typed = readPeople(String(form.get("people") ?? "").replace(/\r/g, ""));
  if (!row || !typed.length) return;
  const before = JSON.parse(row.people);
  const people = keepIds(before, typed);
  // If the greeting was the automatic one and wasn't touched, keep it in step with the names.
  let name = text(form.get("name"), 300);
  if (!name || (name === row.name && name === greetingFor(before))) name = greetingFor(people);
  await env.DB.prepare("UPDATE invites SET name = ?, people = ? WHERE code = ?").bind(name, JSON.stringify(people), code).run();
}

function newCode() {
  let code = "";
  const limit = 256 - (256 % LETTERS.length); // keeps every letter equally likely
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) code += LETTERS[byte % LETTERS.length];
  }
  return code;
}

// The browser's own sign-in box. Any user name works; only the password counts.
async function passwordMatches(header, password) {
  const [scheme, encoded] = header.split(" ");
  if (scheme?.toLowerCase() !== "basic" || !encoded) return false;
  let given;
  try {
    given = new TextDecoder().decode(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)));
  } catch {
    return false;
  }
  const hash = (value) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  const [a, b] = await Promise.all([hash(given.slice(given.indexOf(":") + 1)), hash(password)]);
  return crypto.subtle.timingSafeEqual(a, b);
}
