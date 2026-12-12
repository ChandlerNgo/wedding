// The address of the Cloudflare Worker that saves RSVPs.
const BACKEND = location.hostname === "localhost" ? "http://localhost:8787" : "https://wedding-rsvp.chandlerngo00.workers.dev";

const $ = (id) => document.getElementById(id);

// Menu: clear over the opening photo, solid white as soon as guests start scrolling.
const bar = $("bar");
const paintBar = () => bar.classList.toggle("solid", scrollY > 90);
addEventListener("scroll", paintBar, { passive: true });
paintBar();

// RSVP: guests enter their code, check who is coming, then see a thank-you.
const codeForm = $("code-form");
const form = $("rsvp-form");
const none = $("none");
const steps = [codeForm, form, $("thanks")];
let invite;
let rows = []; // one for each person: { person, check, nameBox }

const showStep = (step) => steps.forEach((other) => { other.hidden = other !== step; });
const showError = (id, message) => {
  $(id).textContent = message;
  $(id).hidden = !message;
};

async function ask(path, data) {
  let response;
  try {
    response = await fetch(BACKEND + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  } catch {
    throw new Error("That didn't go through. Check your connection and try again.");
  }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(answer.error || "That didn't go through. Please try again.");
  return answer;
}

// Runs something while its button shows that it's busy.
async function whileBusy(button, words, work) {
  const usual = button.textContent;
  button.disabled = true;
  button.textContent = words;
  try {
    await work();
  } finally {
    button.disabled = false;
    if (button.textContent === words) button.textContent = usual;
  }
}

// A checkbox for one person. Guests we don't know by name also get a box for their name.
function addPerson(person, index) {
  const row = document.createElement("div");
  row.innerHTML = `<label class="check"><input type="checkbox"><span></span></label>`;
  const check = row.querySelector("input");
  row.querySelector("span").textContent = person.name;
  let nameBox;
  if (person.guest) {
    const field = document.createElement("div");
    field.className = "field guest-name";
    field.innerHTML = `<label for="guest-${index}"></label><input id="guest-${index}" type="text" maxlength="120" autocomplete="off">`;
    field.querySelector("label").textContent = person.name === "Guest" ? "Your guest's name" : "Their name";
    nameBox = field.querySelector("input");
    row.append(field);
  }
  $("people").append(row);
  return { person, check, nameBox };
}

function tidyForm() {
  for (const { check, nameBox } of rows) if (nameBox) nameBox.parentElement.hidden = !check.checked;
  $("food").hidden = none.checked;
}

// "Nobody can come" and the people's checkboxes cancel each other out.
form.addEventListener("change", (event) => {
  if (event.target === none && none.checked) rows.forEach(({ check }) => { check.checked = false; });
  if (event.target !== none && event.target.type === "checkbox" && event.target.checked) none.checked = false;
  tidyForm();
});

// Fill the form in for this invitation, with their earlier reply if they sent one.
function openInvite(found) {
  invite = found;
  const { name, people, reply } = found;
  form.reset();
  $("people").replaceChildren();
  rows = people.map(addPerson);
  $("hello").textContent = `Hello, ${name}!`;
  $("none-label").textContent = people.length === 1 ? "Sorry, I can't make it" : "Sorry, none of us can make it";
  $("who").textContent = people.length === 1 ? "Can you come?" : "Who can come?";
  $("how").textContent = people.length === 1 ? "Check the box if you'll be there." : "Check the box for everyone who'll be there.";
  if (reply) {
    for (const { person, check, nameBox } of rows) {
      check.checked = person.id in reply.coming;
      if (nameBox) nameBox.value = reply.coming[person.id] || "";
    }
    none.checked = !rows.some(({ check }) => check.checked);
    $("diet").value = reply.diet;
    $("note").value = reply.note;
  }
  markReplied(Boolean(reply));
  tidyForm();
  showError("form-error", "");
  showStep(form);
}

function markReplied(replied) {
  $("replied").hidden = !replied;
  form.querySelector("[type=submit]").textContent = replied ? "Update RSVP" : "Send RSVP";
}

codeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  showError("code-error", "");
  whileBusy(codeForm.querySelector("button"), "Looking…", async () => {
    try {
      openInvite(await ask("/invite", { code: $("code").value }));
      $("hello").focus({ preventScroll: true });
    } catch (problem) {
      showError("code-error", problem.message);
    }
  });
});

$("other-code").addEventListener("click", () => {
  $("code").value = "";
  showStep(codeForm);
  $("code").focus();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  showError("form-error", "");
  const going = rows.filter(({ check }) => check.checked);
  if (!going.length && !none.checked) {
    showError("form-error", invite.people.length === 1
      ? "Please check whether you can come."
      : "Please check who can come, or that none of you can.");
    rows[0].check.focus();
    return;
  }
  const blank = going.find(({ nameBox }) => nameBox && !nameBox.value.trim());
  if (blank) {
    showError("form-error", "Please enter your guest's name.");
    blank.nameBox.focus();
    return;
  }
  whileBusy(form.querySelector("[type=submit]"), "Sending…", async () => {
    try {
      await ask("/rsvp", {
        code: invite.code,
        coming: Object.fromEntries(going.map(({ person, nameBox }) => [person.id, nameBox ? nameBox.value.trim() : ""])),
        none: none.checked,
        diet: $("diet").value,
        note: $("note").value,
      });
      const names = going.map(({ person, nameBox }) => (nameBox ? nameBox.value.trim() : person.name));
      $("thanks-title").textContent = going.length ? "See you there!" : "We'll miss you!";
      $("thanks-who").textContent = going.length ? `Coming: ${names.join(", ")}` : "";
      $("thanks-who").hidden = !going.length;
      showStep($("thanks"));
      $("thanks").focus({ preventScroll: true });
      $("rsvp").scrollIntoView();
    } catch (problem) {
      showError("form-error", problem.message);
    }
  });
});

$("change").addEventListener("click", () => {
  markReplied(true);
  showStep(form);
  $("hello").focus({ preventScroll: true });
  $("rsvp").scrollIntoView();
});

// A link with ?code= in it fills in the code and opens the invitation.
const linkCode = new URLSearchParams(location.search).get("code");
if (linkCode) {
  $("code").value = linkCode;
  codeForm.requestSubmit();
}
