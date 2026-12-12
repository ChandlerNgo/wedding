import { adminPage, csv } from "./admin.js";

const MAX_GUESTS = 6; // people in one reply, including the person replying

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === "/rsvp") return await rsvp(request, env);
      if (pathname === "/admin" || pathname.startsWith("/admin/")) return await admin(request, env, pathname);
      return new Response("Not found", { status: 404 });
    } catch (problem) {
      console.error(problem);
      const headers = pathname === "/rsvp" ? cors(request, env) : {};
      return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500, headers });
    }
  },
};

// ---------- guests sending replies ----------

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

async function rsvp(request, env) {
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
  } catch {
    return refuse(400, "The form couldn't be read.");
  }
  if (!data || typeof data !== "object") return refuse(400, "The form couldn't be read.");

  // A field people can't see. Only bots fill it in, so pretend it worked.
  if (data.website) return Response.json({ saved: true }, { headers });

  const id = text(data.id, 36);
  const name = text(data.name, 120);
  const coming = data.attending === "yes";
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return refuse(400, "The form couldn't be read. Refresh the page and try again.");
  if (!name) return refuse(400, "Please enter your name.");
  if (!coming && data.attending !== "no") return refuse(400, "Please choose yes or no.");

  const others = coming && Array.isArray(data.others) ? data.others.map((other) => text(other, 120)) : [];
  if (others.length > MAX_GUESTS - 1) return refuse(400, `Please send up to ${MAX_GUESTS} people in one reply.`);
  if (others.some((other) => !other)) return refuse(400, "Please enter a name for each guest.");

  // The same id again means a retry, maybe with corrections, so it replaces the first try.
  await env.DB.prepare(
    `INSERT INTO rsvps (id, created_at, name, attending, guests, diet, note) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET created_at = excluded.created_at, name = excluded.name, attending = excluded.attending,
       guests = excluded.guests, diet = excluded.diet, note = excluded.note`
  )
    .bind(
      id,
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

// Trims, removes control characters and limits the length. Notes keep their line breaks.
function text(value, limit, lines = false) {
  if (typeof value !== "string") return "";
  const clean = lines
    ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    : value.replace(/[\u0000-\u001f\u007f]+/g, " ");
  return clean.trim().slice(0, limit);
}

const visitor = (request) => request.headers.get("CF-Connecting-IP") || "unknown";

// ---------- the private page ----------

async function admin(request, env, pathname) {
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
  if (!(await passwordMatches(sent, env.ADMIN_PASSWORD))) {
    const { success } = await env.LOGIN_LIMIT.limit({ key: visitor(request) });
    return success ? say(401, "That password isn't right.", ask) : say(429, "Too many tries. Wait a minute and try again.");
  }

  if (pathname === "/admin/delete" && request.method === "POST") {
    // Only accept the button on this page, not a form on some other website.
    if (request.headers.get("Origin") !== new URL(request.url).origin) return say(403, "Not allowed.");
    const id = (await request.formData()).get("id");
    if (typeof id !== "string") return say(400, "Nothing to delete.");
    await env.DB.prepare("DELETE FROM rsvps WHERE id = ?").bind(id).run();
    return new Response(null, { status: 303, headers: { ...secure, Location: "/admin" } });
  }
  if (request.method !== "GET") return say(405, "Not allowed.");
  if (pathname !== "/admin" && pathname !== "/admin/rsvps.csv") return say(404, "Not found");

  const { results } = await env.DB.prepare("SELECT * FROM rsvps ORDER BY created_at DESC").all();
  const replies = results.map((row) => ({ ...row, guests: JSON.parse(row.guests) }));

  if (pathname === "/admin/rsvps.csv") {
    return new Response(csv(replies), {
      headers: {
        ...secure,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="wedding-rsvps.csv"',
      },
    });
  }
  return new Response(adminPage(replies), { headers: { ...secure, "Content-Type": "text/html; charset=utf-8" } });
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
