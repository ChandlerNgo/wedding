import { adminPage, csv } from "./admin.js";

const MAX_SEATS = 12;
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

// Trims, removes control characters and limits the length. Notes keep their line breaks.
function text(value, limit, lines = false) {
  if (typeof value !== "string") return "";
  const clean = lines
    ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    : value.replace(/[\u0000-\u001f\u007f]+/g, " ");
  return clean.trim().slice(0, limit);
}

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
    (await env.DB.prepare("SELECT code, name, seats FROM invites WHERE code = ?").bind(code).first());
  if (!invite) return refuse(404, "We couldn't find that code. Please check it and try again.");

  if (pathname === "/invite") {
    const saved = await env.DB.prepare("SELECT name, attending, guests, diet, note FROM rsvps WHERE id = ?").bind(code).first();
    const reply = saved && { ...saved, attending: Boolean(saved.attending), others: JSON.parse(saved.guests), guests: undefined };
    return Response.json({ code, name: invite.name, seats: invite.seats, reply }, { headers });
  }

  const name = text(data.name, 120);
  const coming = data.attending === "yes";
  if (!name) return refuse(400, "Please enter your name.");
  if (!coming && data.attending !== "no") return refuse(400, "Please choose yes or no.");
  const others = coming && Array.isArray(data.others) ? data.others.map((other) => text(other, 120)) : [];
  if (others.length + 1 > invite.seats) {
    return refuse(400, `This invitation is for ${invite.seats === 1 ? "1 person" : `up to ${invite.seats} people`}.`);
  }
  if (others.some((other) => !other)) return refuse(400, "Please enter a name for each guest.");

  await env.DB.prepare(
    `INSERT INTO rsvps (id, created_at, name, attending, guests, diet, note) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET created_at = excluded.created_at, name = excluded.name, attending = excluded.attending,
       guests = excluded.guests, diet = excluded.diet, note = excluded.note`
  )
    .bind(
      code,
      new Date().toISOString(),
      name,
      coming ? 1 : 0,
      JSON.stringify(others),
      coming ? text(data.diet, 300) : "",
      text(data.note, 1000, true)
    )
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
    const id = text(form.get("id"), 36);
    let after = "/admin";
    if (pathname === "/admin/invites") {
      const { added, skipped } = await addInvites(form.get("list"), env);
      after = `/admin?added=${added}&skipped=${skipped}`;
    } else if (pathname === "/admin/invites/edit") {
      const name = text(form.get("name"), 120);
      if (name) await env.DB.prepare("UPDATE invites SET name = ?, seats = ? WHERE code = ?").bind(name, seatCount(form.get("seats")), id).run();
    } else if (pathname === "/admin/invites/delete") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM rsvps WHERE id = ?").bind(id),
        env.DB.prepare("DELETE FROM invites WHERE code = ?").bind(id),
      ]);
    } else if (pathname === "/admin/delete") {
      await env.DB.prepare("DELETE FROM rsvps WHERE id = ?").bind(id).run();
    } else {
      return say(404, "Not found");
    }
    return new Response(null, { status: 303, headers: { ...secure, Location: after } });
  }
  if (request.method !== "GET") return say(405, "Not allowed.");
  if (pathname !== "/admin" && pathname !== "/admin/rsvps.csv") return say(404, "Not found");

  const [invites, rsvps] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM invites ORDER BY name COLLATE NOCASE"),
    env.DB.prepare("SELECT * FROM rsvps ORDER BY created_at DESC"),
  ]);
  const replies = new Map(rsvps.results.map((row) => [row.id, { ...row, guests: JSON.parse(row.guests) }]));
  const list = invites.results.map((invite) => ({
    ...invite,
    shown: `${invite.code.slice(0, 3)}-${invite.code.slice(3)}`,
    link: `${env.SITE_URL}?code=${invite.code}`,
    reply: replies.get(invite.code),
  }));
  // Replies sent before codes existed have no invitation.
  for (const { code } of invites.results) replies.delete(code);
  const loose = [...replies.values()].map((reply) => ({ name: reply.name, reply }));

  if (pathname === "/admin/rsvps.csv") {
    return new Response(csv([...list, ...loose]), {
      headers: {
        ...secure,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="wedding-rsvps.csv"',
      },
    });
  }
  const count = (key) => Math.max(0, parseInt(url.searchParams.get(key), 10) || 0);
  const page = adminPage([...list, ...loose], { added: count("added"), skipped: count("skipped"), maxSeats: MAX_SEATS });
  return new Response(page, { headers: { ...secure, "Content-Type": "text/html; charset=utf-8" } });
}

const seatCount = (value) => Math.min(MAX_SEATS, Math.max(1, parseInt(value, 10) || 1));

// One invitation per line: "The Lee Family, 4". Without a number it is for one person.
// Names already on the list are skipped, so pasting the whole list again is safe.
async function addInvites(list, env) {
  const { results } = await env.DB.prepare("SELECT code, name FROM invites").all();
  const codes = new Set(results.map((row) => row.code));
  const names = new Set(results.map((row) => row.name.toLowerCase()));
  const fresh = [];
  let skipped = 0;
  for (const line of String(list ?? "").slice(0, 50000).split(/\r?\n/)) {
    const [, rawName, seats] = line.match(/^(.*?)(?:[,\t]\s*(\d+)\s*)?$/) || [];
    const name = text(rawName, 120);
    if (!name) continue;
    if (names.has(name.toLowerCase())) {
      skipped++;
      continue;
    }
    let code;
    do code = newCode(); while (codes.has(code));
    codes.add(code);
    names.add(name.toLowerCase());
    fresh.push({ code, name, seats: seatCount(seats) });
  }
  if (fresh.length) {
    await env.DB.prepare(
      `INSERT INTO invites (code, name, seats, created_at)
       SELECT value ->> 'code', value ->> 'name', value ->> 'seats', ? FROM json_each(?)`
    ).bind(new Date().toISOString(), JSON.stringify(fresh)).run();
  }
  return { added: fresh.length, skipped };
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
