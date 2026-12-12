// Reading and writing the simple list format used on the private page.
// One invitation per line:   Amy Lee, Ben Lee
// A partner without a name:  Cal Park, +1          or   Cal Park, +Cal's girlfriend
// Your own greeting:         The Lee Family: Amy Lee, Ben Lee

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
    .slice(0, MAX_PEOPLE)
    .map((part) => {
      const guest = part.startsWith("+");
      const name = guest ? part.slice(1).trim() : part;
      return { id: newId(), name: guest && /^\d*$/.test(name) ? "Guest" : name, guest };
    });
}

export const writePerson = ({ name, guest }) => (guest ? `+${name}` : name);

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

// When an invitation is edited, people who are still on it keep their id, so their reply still counts.
export function keepIds(before, after) {
  const left = [...before];
  const take = (index) => left.splice(index, 1)[0].id;
  const kept = after.map((person) => {
    const index = left.findIndex((old) => writePerson(old).toLowerCase() === writePerson(person).toLowerCase());
    return index < 0 ? null : take(index);
  });
  // Same number of people means the rest were renamed rather than swapped out.
  const renamed = before.length === after.length;
  return after.map((person, index) => ({ ...person, id: kept[index] ?? (renamed ? take(0) : person.id) }));
}
