// Reading and writing the simple list format used on the private page.
// One invitation per line:   Amy Lee, Ben Lee
// A partner without a name:  Cal Park, +1          or   Cal Park, +Cal's girlfriend
// Your own greeting:         The Lee Family: Amy Lee, Ben Lee
// Saved invitations end with their code:   Amy Lee, Ben Lee  [K5Q-F9C]
// Lines starting with # are headings, and blank lines are kept.

export const MAX_PEOPLE = 12;

// Trims, removes control characters and limits the length. Notes keep their line breaks.
export function text(value, limit, lines = false) {
  if (typeof value !== "string") return "";
  const clean = lines
    ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    : value.replace(/[\u0000-\u001f\u007f]+/g, " ");
  return clean.trim().replace(/ {2,}/g, " ").slice(0, limit);
}

const newId = () => [...crypto.getRandomValues(new Uint8Array(4))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

// "Amy Lee, +1" becomes a list of people.
export function readPeople(words) {
  return String(words)
    .split(/[,\t\n]/)
    .map((part) => text(part, 120))
    .filter(Boolean)
    .flatMap((part) => {
      if (!part.startsWith("+")) return [{ id: newId(), name: part, guest: false }];
      const name = part.slice(1).trim();
      if (!/^\d*$/.test(name)) return [{ id: newId(), name, guest: true }];
      // +1 is one guest, +2 is two
      return Array.from({ length: Math.min(20, Number(name || 1)) }, () => ({ id: newId(), name: "Guest", guest: true }));
    });
}

export const writePerson = ({ name, guest }) => (!guest ? name : name === "Guest" ? "+1" : `+${name}`);

// "The Lee Family: Amy, Ben" or just "Amy Lee, Ben Lee". Returns null for an empty line.
export function readInvite(line) {
  const [, greeting, rest] = line.match(/^([^:]*):(.*)$/) || [null, "", line];
  const people = readPeople(rest);
  return people.length ? { name: text(greeting, 120) || greetingFor(people), people } : null;
}

// Amy Lee, Ben Lee -> "Amy & Ben Lee".  Cal Park, +1 -> "Cal Park & guest".
export function greetingFor(people) {
  let names = people.map(({ name, guest }) => (guest && name === "Guest" ? "guest" : name));
  const known = people.filter((person) => !person.guest).map((person) => person.name.split(" "));
  const last = known[0]?.at(-1).toLowerCase();
  if (known.length > 1 && known.length === people.length && known.every((words) => words.length > 1 && words.at(-1).toLowerCase() === last)) {
    names = known.map((words, index) => (index === known.length - 1 ? words : words.slice(0, -1)).join(" "));
  }
  return (names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names[0]).slice(0, 300);
}

const same = (a, b) => writePerson(a).toLowerCase() === writePerson(b).toLowerCase();
const isTitle = (word) => /^(uncle|aunt|auntie|grandma|grandpa|mr|mrs|ms|dr|the)\.?$/.test(word);

// Is this the same person with their name fixed or filled in, like "Ben Lee" to "Benjamin Lee"?
function renamed(before, after) {
  if (before.guest) return true;
  const [a, b] = [before, after].map((person) => person.name.toLowerCase().split(" ")[0]);
  return !isTitle(a) && (a === b || (Math.min(a.length, b.length) > 2 && (a.startsWith(b) || b.startsWith(a))));
}

// People who are still on an invitation keep their id, so their answer still counts.
// Anyone who moved here from another invitation, or is new, starts without an answer.
export function keepIds(before, after, movedIn = () => false, movedOut = () => false) {
  const left = [...before];
  const kept = after.map((person) => {
    const index = left.findIndex((old) => same(old, person));
    return index < 0 ? null : left.splice(index, 1)[0].id;
  });
  return after.map((person, position) => {
    if (kept[position]) return { ...person, id: kept[position] };
    const index = movedIn(person) ? -1 : left.findIndex((old) => !movedOut(old) && renamed(old, person));
    return index < 0 ? person : { ...person, id: left.splice(index, 1)[0].id };
  });
}

export const showCode = (code) => `${code.slice(0, 3)}-${code.slice(3)}`;

const writeInvite = ({ code, name, people }) =>
  `${name === greetingFor(people) ? "" : `${name}: `}${people.map(writePerson).join(", ")}  [${showCode(code)}]`;

// The whole guest list as text. The layout remembers the order, headings and blank lines.
export function writeList(invites, layout) {
  const left = new Map(invites.map((invite) => [invite.code, invite]));
  const lines = [];
  for (const line of layout) {
    if (line.text !== undefined) lines.push(line.text);
    else if (left.has(line.code)) {
      lines.push(writeInvite(left.get(line.code)));
      left.delete(line.code);
    }
  }
  return [...lines, ...[...left.values()].map(writeInvite)].join("\n");
}

// Reads the edited text back. New lines get a code from makeCode.
export function readList(words, invites, makeCode) {
  const current = new Map(invites.map((invite) => [invite.code, invite]));
  const problems = [];
  const layout = [];
  const rows = [];
  const used = new Set();
  String(words).replace(/\r/g, "").split("\n").forEach((line, index) => {
    if (!line.trim() || line.trim().startsWith("#")) {
      layout.push({ text: text(line, 300) });
      return;
    }
    const [, rest, bracket] = line.match(/^(.*?)\s*\[([^\]]*)\]\s*$/) || [null, line, ""];
    let code = bracket.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const where = `Line ${index + 1} (${text(rest, 60) || "no names"})`;
    if (code && !current.has(code)) problems.push(`${where}: the code [${text(bracket, 20)}] isn't on your list. Remove it to make a new one.`);
    else if (code && used.has(code)) problems.push(`${where}: the code [${text(bracket, 20)}] is on two lines. Remove it from one of them.`);
    const invite = readInvite(rest);
    if (invite?.people.length > MAX_PEOPLE) problems.push(`${where}: an invitation can have up to ${MAX_PEOPLE} people.`);
    if (!invite) {
      problems.push(`${where}: add at least one name, or delete the whole line.`);
      return;
    }
    const isNew = !code;
    if (isNew) code = makeCode();
    used.add(code);
    layout.push({ code });
    rows.push({ code, isNew, ...invite });
  });

  const lines = (list) => {
    const places = new Map();
    for (const { code, people } of list) {
      for (const person of people) {
        if (person.guest) continue;
        const key = person.name.toLowerCase();
        places.set(key, (places.get(key) || new Set()).add(code));
      }
    }
    return (person, code) => !person.guest && [...(places.get(person.name.toLowerCase()) || [])].some((other) => other !== code);
  };
  const wasElsewhere = lines(invites);
  const isElsewhere = lines(rows);
  for (const row of rows) {
    if (!row.isNew && current.has(row.code)) {
      row.people = keepIds(current.get(row.code).people, row.people, (person) => wasElsewhere(person, row.code), (person) => isElsewhere(person, row.code));
    }
  }
  return { rows, layout, problems };
}

// Names that are on more than one invitation, which usually means someone was moved but not removed.
export function repeated(invites) {
  const seen = new Map();
  for (const { people } of invites) {
    for (const { name, guest } of people) if (!guest) seen.set(name.toLowerCase(), [...(seen.get(name.toLowerCase()) || []), name]);
  }
  return [...seen.values()].filter((names) => names.length > 1).map((names) => names[0]);
}
