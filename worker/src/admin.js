const safe = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

const when = (iso) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

const many = (number, one, more) => `${number} ${number === 1 ? one : more}`;
const known = ({ name, given }) => (given ? `${given} (${name.toLowerCase() === "guest" ? "guest" : name})` : name);

export function adminPage(invites, { list, seen, saved, problems = [], repeats }) {
  const everyone = invites.flatMap((invite) => invite.people);
  const tally = (answer) => everyone.filter((person) => person.answer === answer).length;
  const some = (invite, answer) => invite.people.some((person) => person.answer === answer);

  const line = (person) =>
    ({
      yes: `<li class="in"><b aria-hidden="true">✓</b> ${safe(known(person))} <i>coming</i></li>`,
      no: `<li class="out"><b aria-hidden="true">✕</b> ${safe(known(person))} <i>not coming</i></li>`,
      waiting: `<li>${safe(known(person))} <i>no answer yet</i></li>`,
    })[person.answer];
  const item = ({ code, shown, link, name, people, replied, diet, note, replied_at }) => `
    <li>
      <div>
        <h3>${safe(name)}</h3>
        ${replied ? `<ul class="people">${people.map(line).join("")}</ul>` : people.length > 1 ? `<p class="quiet">${people.length} people</p>` : ""}
      </div>
      <div>
        ${diet ? `<p><b>Food:</b> ${safe(diet)}</p>` : ""}
        ${note ? `<p class="note">${safe(note)}</p>` : ""}
        <p>Code <b class="code">${safe(shown)}</b></p>
        <p class="link">${safe(link)}</p>
        ${replied ? `<p class="quiet">Last updated ${safe(when(replied_at))}</p>
        <details><summary>Delete this reply</summary>
          <form method="post" action="/admin/replies/delete"><input type="hidden" name="code" value="${safe(code)}"><button class="red">Delete reply, keep invitation</button></form>
        </details>` : ""}
      </div>
    </li>`;
  const group = (title, list) =>
    list.length ? `<section><h2>${title} <span>${list.length}</span></h2><ul>${list.map(item).join("")}</ul></section>` : "";

  const told = saved && ([
    saved.added && `${many(saved.added, "invitation", "invitations")} added`,
    saved.changed && `${saved.changed} changed`,
    saved.removed && `${saved.removed} removed`,
  ].filter(Boolean).join(", ") || "nothing needed changing");

  return shell(`
<header><h1>Wedding RSVPs</h1>${invites.length ? `<a class="get" href="/admin/rsvps.csv">Download spreadsheet</a>` : ""}</header>
${told ? `<p class="told" role="status">List saved: ${told}.</p>` : ""}
${invites.length ? `<p class="sum"><b>${many(tally("yes"), "person", "people")} coming.</b> ${tally("no")} can't come, and ${tally("waiting")} of the ${everyone.length} invited haven't answered yet.</p>` : ""}
${repeats.length ? `<p class="warn">On more than one invitation: ${repeats.map(safe).join(", ")}. If that's the same person, remove them from one.</p>` : ""}
<details class="edit"${invites.length && !problems.length ? "" : " open"}>
  <summary>Edit guest list</summary>
  ${problems.length ? `<div class="warn" role="alert"><p>Nothing was saved yet. Please fix:</p><ul>${problems.map((problem) => `<li>${safe(problem)}</li>`).join("")}</ul></div>` : ""}
  <ul class="how">
    <li>Each line is one invitation. Put commas between people.</li>
    <li>To change groups, move a name to another line. Delete a line to remove that invitation.</li>
    <li>Leave the [codes] where they are. New lines get a code when you save.</li>
    <li>Use +1 for a partner whose name you don't know. Lines starting with # are headings only you see.</li>
  </ul>
  <form method="post" action="/admin/list">
    <input type="hidden" name="seen" value="${safe(seen ?? invites.map((invite) => invite.code).join(" "))}">
    <textarea name="list" aria-label="Guest list" rows="24" spellcheck="false" placeholder="# Family&#10;Amy Lee, Ben Lee, Cal Lee&#10;Dee Park, +1">${"\n" + safe(list)}</textarea>
    <button>Save guest list</button>
  </form>
</details>
${group("Coming", invites.filter((invite) => some(invite, "yes")))}
${group("Can't come", invites.filter((invite) => !some(invite, "yes") && !some(invite, "waiting")))}
${group("Haven't replied", invites.filter((invite) => !some(invite, "yes") && some(invite, "waiting")))}`);
}

// Shown before anything is removed.
export function confirmPage({ list, seen, gone, goneCodes }) {
  return shell(`
<h1>Remove ${many(gone.length, "invitation", "invitations")}?</h1>
<p class="sum">${gone.length === 1 ? "This one isn't" : "These aren't"} on your edited list. Their ${gone.length === 1 ? "code" : "codes"} will stop working, and any reply will be deleted.</p>
<ul class="gone">${gone.map((invite) => `<li><b>${safe(invite.name)}</b> ${safe(invite.shown)}${invite.replied ? ` <strong>has replied</strong>` : ""}</li>`).join("")}</ul>
<form method="post" action="/admin/list">
  <input type="hidden" name="seen" value="${safe(seen)}">
  <input type="hidden" name="confirm" value="${safe(goneCodes)}">
  <textarea name="list" hidden>${"\n" + safe(list)}</textarea>
  <button class="red">Remove and save the list</button>
</form>
<p class="quiet">To keep ${gone.length === 1 ? "it" : "them"}, use your browser's back button. Nothing has been saved yet.</p>`);
}

const shell = (content) => `<!doctype html>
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
  .link { user-select: all; color: #52665a; font-size: .9375rem; }
  .warn { margin: 1rem 0; padding: 1rem 1.25rem; background: #fdeedb; color: #6b3500; }
  .warn ul, .how { list-style: disc; padding-left: 1.25rem; }
  .how { margin: .5rem 0 1rem; }
  .edit > summary { font-weight: 600; font-size: 1.1875rem; }
  form { display: grid; gap: 1rem; justify-items: start; }
  textarea { font: .9375rem/1.7 Consolas, Menlo, monospace; color: inherit; padding: .75rem; border: 1px solid #6c8072; background: #fff; width: 100%; }
  .gone { margin: 1rem 0 1.5rem; }
  .gone li { padding: .35rem 0; }
  .gone strong { color: #a3271b; }
  :focus-visible { outline: 3px solid #6f9a3d; outline-offset: 3px; }
  @media (min-width: 720px) { section > ul > li { grid-template-columns: 1fr 1fr; } textarea { white-space: pre; overflow-x: auto; } }
</style>
</head>
<body>${content}
</body>
</html>`;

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
      const answer = { yes: "Yes", no: "No", waiting: "No reply yet" }[person.answer];
      const once = index || !replied ? ["", "", ""] : [diet, note, when(replied_at)];
      rows.push([known(person), answer, name, shown, link, ...once]);
    });
  }
  return "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
