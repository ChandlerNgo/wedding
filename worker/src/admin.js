const safe = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const when = (iso) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

const sameName = (name) => name.toLowerCase().replace(/\s+/g, " ");

export function adminPage(replies) {
  const yes = replies.filter((reply) => reply.attending);
  const no = replies.filter((reply) => !reply.attending);
  const people = yes.reduce((total, reply) => total + 1 + reply.guests.length, 0);
  const counts = {};
  for (const reply of replies) counts[sameName(reply.name)] = (counts[sameName(reply.name)] || 0) + 1;

  const item = (reply) => `
    <li>
      <div class="who">
        <h3>${safe(reply.name)}</h3>
        ${reply.guests.length ? `<p>with ${reply.guests.map(safe).join(", ")}</p>` : ""}
        ${counts[sameName(reply.name)] > 1 ? `<p class="twice">Replied more than once. Keep the newest and delete the others.</p>` : ""}
      </div>
      <div class="said">
        ${reply.diet ? `<p><b>Food:</b> ${safe(reply.diet)}</p>` : ""}
        ${reply.note ? `<p class="note">${safe(reply.note)}</p>` : ""}
        <p class="quiet">${safe(when(reply.created_at))}</p>
      </div>
      <details>
        <summary>Delete</summary>
        <form method="post" action="/admin/delete">
          <input type="hidden" name="id" value="${safe(reply.id)}">
          <button>Delete for good</button>
        </form>
      </details>
    </li>`;
  const group = (title, list) =>
    list.length ? `<section><h2>${title}</h2><ul>${list.map(item).join("")}</ul></section>` : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Wedding RSVPs</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0 auto; max-width: 1000px; padding: 2rem 20px 4rem; background: #fff; color: #1b3324; font: 1.0625rem/1.5 "Segoe UI", system-ui, sans-serif; }
  h1, h2, h3, p, ul { margin: 0; padding: 0; }
  h1, h2 { font-family: "Palatino Linotype", Palatino, Georgia, serif; font-weight: 400; line-height: 1.15; }
  h1 { font-size: 2.5rem; }
  h2 { font-size: 1.75rem; margin: 2.5rem 0 .5rem; }
  h3 { font-size: 1.1875rem; }
  header { display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: center; justify-content: space-between; }
  .sum { margin: 1.5rem 0 0; padding: 1.25rem; background: #edf3df; font-size: 1.1875rem; }
  .get { display: inline-block; padding: .75rem 1.25rem; background: #1b3324; color: #fff; font-weight: 600; text-decoration: none; }
  ul { list-style: none; }
  li { display: grid; gap: .5rem 2rem; padding: 1.1rem 0; border-bottom: 1px solid #cfdac4; overflow-wrap: anywhere; }
  .note { white-space: pre-line; }
  .quiet { color: #52665a; font-size: .9375rem; }
  .twice { color: #8a4300; font-weight: 600; }
  summary { cursor: pointer; padding: .4rem 0; color: #52665a; width: max-content; }
  button { font: inherit; font-weight: 600; padding: .6rem 1rem; border: 0; background: #a3271b; color: #fff; cursor: pointer; }
  :focus-visible { outline: 3px solid #6f9a3d; outline-offset: 3px; }
  @media (min-width: 720px) { li { grid-template-columns: 1fr 1.3fr 9.5rem; } }
</style>
</head>
<body>
<header><h1>Wedding RSVPs</h1>${replies.length ? `<a class="get" href="/admin/rsvps.csv">Download spreadsheet</a>` : ""}</header>
<p class="sum">${
    replies.length
      ? `<b>${people} ${people === 1 ? "person" : "people"} coming</b>, from ${yes.length} yes ${yes.length === 1 ? "reply" : "replies"}. ${no.length} said no.`
      : "No replies yet. They'll show up here as guests send them."
  }</p>
${group("Coming", yes)}
${group("Can't come", no)}
</body>
</html>`;
}

// One row for each person, which is handy for seating charts and meal counts.
export function csv(replies) {
  const cell = (value) => {
    let words = String(value);
    if (/^\s*[=+\-@]/.test(words)) words = "'" + words; // stops spreadsheets running a reply as a formula
    return `"${words.replace(/"/g, '""')}"`;
  };
  const rows = [["Person", "Coming", "Reply sent by", "Food needs (whole group)", "Note", "Sent"]];
  for (const reply of replies) {
    [reply.name, ...reply.guests].forEach((person, index) => {
      rows.push([
        person,
        reply.attending ? "Yes" : "No",
        reply.name,
        index ? "" : reply.diet,
        index ? "" : reply.note,
        when(reply.created_at),
      ]);
    });
  }
  return "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
