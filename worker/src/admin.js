const safe = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const when = (iso) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

const many = (number, one, more) => `${number} ${number === 1 ? one : more}`;

// Each entry is an invitation, with its reply if there is one.
// Replies from before codes existed are entries without a code.
export function adminPage(entries, { added, skipped, maxSeats }) {
  const yes = entries.filter((entry) => entry.reply?.attending);
  const no = entries.filter((entry) => entry.reply && !entry.reply.attending);
  const waiting = entries.filter((entry) => !entry.reply);
  const people = yes.reduce((total, { reply }) => total + 1 + reply.guests.length, 0);

  const button = (action, id, label) =>
    `<form method="post" action="${action}"><input type="hidden" name="id" value="${safe(id)}"><button class="red">${label}</button></form>`;

  const item = ({ code, shown, link, name, seats, reply }) => `
    <li>
      <div>
        <h3>${safe(name)}</h3>
        ${reply ? `<p>${[reply.name, ...reply.guests].map(safe).join(", ")}</p>` : ""}
        ${code ? `<p class="quiet">Up to ${many(seats, "person", "people")}</p>` : `<p class="quiet">Sent without a code</p>`}
      </div>
      <div>
        ${reply?.diet ? `<p><b>Food:</b> ${safe(reply.diet)}</p>` : ""}
        ${reply?.note ? `<p class="note">${safe(reply.note)}</p>` : ""}
        ${reply ? `<p class="quiet">Replied ${safe(when(reply.created_at))}</p>` : ""}
        ${code ? `<p>Code <b class="code">${safe(shown)}</b></p>` : ""}
      </div>
      <details>
        <summary>${code ? "Link and changes" : "Delete"}</summary>
        ${
          code
            ? `<p>Send them this link. It fills in the code.</p>
               <p class="link">${safe(link)}</p>
               <form method="post" action="/admin/invites/edit" class="edit">
                 <input type="hidden" name="id" value="${safe(code)}">
                 <label>Name<input name="name" value="${safe(name)}" maxlength="120" required></label>
                 <label>People<input name="seats" type="number" min="1" max="${maxSeats}" value="${seats}" required></label>
                 <button>Save changes</button>
               </form>`
            : ""
        }
        <div class="buttons">
          ${reply ? button("/admin/delete", reply.id, "Delete this reply") : ""}
          ${code ? button("/admin/invites/delete", code, reply ? "Delete invitation and reply" : "Delete invitation") : ""}
        </div>
      </details>
    </li>`;
  const group = (title, list) =>
    list.length ? `<section><h2>${title} <span>${list.length}</span></h2><ul>${list.map(item).join("")}</ul></section>` : "";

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
  h2 span { color: #52665a; }
  h3 { font-size: 1.1875rem; }
  header { display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: center; justify-content: space-between; }
  .sum { margin: 1.5rem 0; padding: 1.25rem; background: #edf3df; font-size: 1.1875rem; }
  .told { margin: 1.5rem 0 0; font-weight: 600; }
  button, .get { display: inline-block; font: inherit; font-weight: 600; padding: .7rem 1.2rem; border: 0; background: #1b3324; color: #fff; text-decoration: none; cursor: pointer; }
  .red { background: #a3271b; }
  ul { list-style: none; }
  li { display: grid; gap: .5rem 2rem; padding: 1.1rem 0; border-bottom: 1px solid #cfdac4; overflow-wrap: anywhere; }
  .code { font: 600 1.1875rem/1 Consolas, Menlo, monospace; letter-spacing: .05em; white-space: nowrap; }
  .note { white-space: pre-line; }
  .quiet { color: #52665a; font-size: .9375rem; }
  summary { cursor: pointer; padding: .4rem 0; width: max-content; max-width: 100%; }
  li summary { color: #52665a; }
  li details { grid-column: 1 / -1; }
  li details[open] { padding-bottom: .75rem; }
  .link { user-select: all; padding: .6rem .8rem; margin: .4rem 0 1.25rem; background: #edf3df; }
  .edit, .buttons { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end; margin-bottom: 1.25rem; }
  label { display: grid; gap: .25rem; font-weight: 600; }
  input, textarea { font: inherit; color: inherit; padding: .6rem .75rem; border: 1px solid #6c8072; background: #fff; width: 100%; max-width: 100%; }
  .edit input[type=number] { width: 6rem; }
  .add > summary { font-weight: 600; font-size: 1.1875rem; }
  .add form { display: grid; gap: 1rem; justify-items: start; padding: .5rem 0 1rem; }
  .add label { width: 100%; font-weight: 400; gap: .6rem; }
  :focus-visible { outline: 3px solid #6f9a3d; outline-offset: 3px; }
  @media (min-width: 720px) { li { grid-template-columns: 1fr 1fr; } }
</style>
</head>
<body>
<header><h1>Wedding RSVPs</h1>${entries.length ? `<a class="get" href="/admin/rsvps.csv">Download spreadsheet</a>` : ""}</header>
${added || skipped ? `<p class="told" role="status">${added ? `Added ${many(added, "invitation", "invitations")}.` : ""} ${skipped ? `Skipped ${many(skipped, "name", "names")} already on the list.` : ""}</p>` : ""}
<p class="sum">${
    entries.length
      ? `<b>${many(people, "person", "people")} coming.</b> ${many(no.length, "invitation", "invitations")} said no, and ${many(waiting.length, "hasn't", "haven't")} replied yet.`
      : "Add your first invitations below. Each one gets its own code."
  }</p>
<details class="add"${entries.length ? "" : " open"}>
  <summary>Add invitations</summary>
  <form method="post" action="/admin/invites">
    <label>Put each invitation on its own line, then a comma and how many people it's for. You can paste a whole list.
      <textarea name="list" rows="6" required placeholder="The Lee Family, 4&#10;Ana Cruz and guest, 2&#10;Uncle Bob"></textarea>
    </label>
    <button>Add and create codes</button>
  </form>
</details>
${group("Coming", yes)}
${group("Can't come", no)}
${group("Haven't replied", waiting)}
</body>
</html>`;
}

// One row for each person who replied, and one for each invitation still waiting.
export function csv(entries) {
  const cell = (value) => {
    let words = String(value ?? "");
    if (/^\s*[=+\-@]/.test(words)) words = "'" + words; // stops spreadsheets running a reply as a formula
    return `"${words.replace(/"/g, '""')}"`;
  };
  const rows = [["Invitation", "Code", "Link", "Up to", "Coming", "Person", "Food needs (whole group)", "Note", "Replied"]];
  for (const { name, shown, link, seats, reply } of entries) {
    const invitation = [name, shown, link, seats];
    if (!reply) rows.push([...invitation, "No reply yet", "", "", "", ""]);
    else {
      [reply.name, ...reply.guests].forEach((person, index) => {
        const once = index ? ["", "", ""] : [reply.diet, reply.note, when(reply.created_at)];
        rows.push([...invitation, reply.attending ? "Yes" : "No", person, ...once]);
      });
    }
  }
  return "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
