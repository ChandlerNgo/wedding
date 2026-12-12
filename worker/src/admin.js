import { writePerson } from "./people.js";

const safe = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const when = (iso) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

const many = (number, one, more) => `${number} ${number === 1 ? one : more}`;
const known = ({ name, given }) => (given ? `${given} (${name.toLowerCase() === "guest" ? "guest" : name})` : name);

export function adminPage(invites, { added, skipped }) {
  const everyone = invites.flatMap((invite) => invite.people.map((person) => ({ ...person, replied: invite.replied })));
  const coming = everyone.filter((person) => person.coming).length;
  const declined = everyone.filter((person) => person.replied && !person.coming).length;
  const silent = everyone.length - coming - declined;

  const button = (action, code, label) =>
    `<form method="post" action="${action}"><input type="hidden" name="code" value="${safe(code)}"><button class="red">${label}</button></form>`;

  const item = ({ code, shown, link, name, people, replied, diet, note, replied_at }) => `
    <li>
      <div>
        <h3>${safe(name)}</h3>
        <ul class="people">${people
          .map((person) =>
            !replied ? `<li>${safe(known(person))}</li>`
            : person.coming ? `<li class="in"><b aria-hidden="true">✓</b> ${safe(known(person))} <i>coming</i></li>`
            : `<li class="out"><b aria-hidden="true">✕</b> ${safe(known(person))} <i>not coming</i></li>`
          )
          .join("")}</ul>
      </div>
      <div>
        ${diet ? `<p><b>Food:</b> ${safe(diet)}</p>` : ""}
        ${note ? `<p class="note">${safe(note)}</p>` : ""}
        <p>Code <b class="code">${safe(shown)}</b></p>
        ${replied ? `<p class="quiet">Last updated ${safe(when(replied_at))}</p>` : ""}
      </div>
      <details>
        <summary>Link and changes</summary>
        <p>Send them this link. It fills in the code.</p>
        <p class="link">${safe(link)}</p>
        <form method="post" action="/admin/invites/edit" class="edit">
          <input type="hidden" name="code" value="${safe(code)}">
          <label>Greeting<input name="name" value="${safe(name)}" maxlength="300"></label>
          <label>People, one on each line. Use +1 for a guest without a name.
            <textarea name="people" rows="${people.length + 1}" required>${safe(people.map(writePerson).join("\n"))}</textarea></label>
          <button>Save changes</button>
        </form>
        <div class="buttons">
          ${replied ? button("/admin/replies/delete", code, "Delete this reply") : ""}
          ${button("/admin/invites/delete", code, replied ? "Delete invitation and reply" : "Delete invitation")}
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
  h3 { font-size: 1.1875rem; line-height: 1.35; margin-bottom: .25rem; }
  header { display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: center; justify-content: space-between; }
  .sum { margin: 1.5rem 0; padding: 1.25rem; background: #edf3df; font-size: 1.1875rem; }
  .told { margin: 1.5rem 0 0; font-weight: 600; }
  button, .get { display: inline-block; font: inherit; font-weight: 600; padding: .7rem 1.2rem; border: 0; background: #1b3324; color: #fff; text-decoration: none; cursor: pointer; }
  .red { background: #a3271b; }
  ul { list-style: none; }
  section > ul > li { display: grid; gap: .5rem 2rem; padding: 1.1rem 0; border-bottom: 1px solid #cfdac4; overflow-wrap: anywhere; }
  .people i { font-style: normal; color: #52665a; font-size: .9375rem; }
  .people b { display: inline-block; width: 1.1em; }
  .in b { color: #2f6b1f; }
  .out b { color: #a3271b; }
  .code { font: 600 1.1875rem/1 Consolas, Menlo, monospace; letter-spacing: .05em; white-space: nowrap; }
  .note { white-space: pre-line; }
  .quiet { color: #52665a; font-size: .9375rem; }
  summary { cursor: pointer; padding: .4rem 0; width: max-content; max-width: 100%; }
  li summary { color: #52665a; }
  li details { grid-column: 1 / -1; }
  li details[open] { padding-bottom: .75rem; }
  .link { user-select: all; padding: .6rem .8rem; margin: .4rem 0 1.25rem; background: #edf3df; }
  .edit { display: grid; gap: .9rem; justify-items: start; max-width: 34rem; margin-bottom: 1.5rem; }
  .buttons { display: flex; flex-wrap: wrap; gap: .75rem; }
  label { display: grid; gap: .25rem; width: 100%; font-weight: 600; }
  input, textarea { font: inherit; font-weight: 400; color: inherit; padding: .6rem .75rem; border: 1px solid #6c8072; background: #fff; width: 100%; max-width: 100%; }
  .add > summary { font-weight: 600; font-size: 1.1875rem; }
  .add form { display: grid; gap: 1rem; justify-items: start; padding: .5rem 0 1rem; }
  .add label { font-weight: 400; gap: .6rem; }
  :focus-visible { outline: 3px solid #6f9a3d; outline-offset: 3px; }
  @media (min-width: 720px) { section > ul > li { grid-template-columns: 1fr 1fr; } }
</style>
</head>
<body>
<header><h1>Wedding RSVPs</h1>${invites.length ? `<a class="get" href="/admin/rsvps.csv">Download spreadsheet</a>` : ""}</header>
${added || skipped ? `<p class="told" role="status">${added ? `Added ${many(added, "invitation", "invitations")}.` : ""} ${skipped ? `Skipped ${many(skipped, "invitation", "invitations")} already on the list.` : ""}</p>` : ""}
<p class="sum">${
    invites.length
      ? `<b>${many(coming, "person", "people")} coming.</b> ${declined} can't come, and ${silent} of the ${everyone.length} invited haven't replied yet.`
      : "Add your first invitations below. Each one gets its own code."
  }</p>
<details class="add"${invites.length ? "" : " open"}>
  <summary>Add invitations</summary>
  <form method="post" action="/admin/invites">
    <label>Put each household on its own line, with commas between people. Use +1 for a partner whose name you don't know. You can paste a whole list.
      <textarea name="list" rows="8" required placeholder="Amy Lee, Ben Lee, Cal Lee&#10;Dee Park, +1&#10;Uncle Bob"></textarea>
    </label>
    <button>Add and create codes</button>
  </form>
</details>
${group("Coming", invites.filter((invite) => invite.people.some((person) => person.coming)))}
${group("Can't come", invites.filter((invite) => invite.replied && !invite.people.some((person) => person.coming)))}
${group("Haven't replied", invites.filter((invite) => !invite.replied))}
</body>
</html>`;
}

// One row for each person invited, which is handy for seating charts and meal counts.
export function csv(invites) {
  const cell = (value) => {
    let words = String(value ?? "");
    if (/^\s*[=+\-@]/.test(words)) words = "'" + words; // stops spreadsheets running a reply as a formula
    return `"${words.replace(/"/g, '""')}"`;
  };
  const rows = [["Person", "Coming", "Invitation", "Code", "Link", "Food needs (whole invitation)", "Note", "Last updated"]];
  for (const { name, shown, link, people, replied, diet, note, replied_at } of invites) {
    people.forEach((person, index) => {
      const answer = !replied ? "No reply yet" : person.coming ? "Yes" : "No";
      const once = index || !replied ? ["", "", ""] : [diet, note, when(replied_at)];
      rows.push([known(person), answer, name, shown, link, ...once]);
    });
  }
  return "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
