// The address of the Cloudflare Worker that saves RSVPs.
const BACKEND = location.hostname === "localhost" ? "http://localhost:8787" : "https://wedding-rsvp.chandlerngo00.workers.dev";

const $ = (id) => document.getElementById(id);

// Menu: clear over the opening photo, solid white as soon as guests start scrolling.
const bar = $("bar");
const paintBar = () => bar.classList.toggle("solid", scrollY > 90);
addEventListener("scroll", paintBar, { passive: true });
paintBar();

// RSVP: guests enter their code, then fill in the form, then see a thank-you.
const codeForm = $("code-form");
const form = $("rsvp-form");
const others = $("others");
const steps = [codeForm, form, $("thanks")];
let invite;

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
    button.textContent = usual;
  }
}

// Show a name box for each extra guest, and hide guest questions for people who can't come.
// Boxes that aren't showing are turned off so they can't block the form.
function showGuestQuestions() {
  const coming = !$("no").checked;
  const extra = Number($("guests").value || 1) - 1;
  $("if-coming").hidden = !coming;
  others.hidden = !extra;
  while (others.children.length < extra) {
    const number = others.children.length + 2;
    const field = document.createElement("div");
    field.className = "field";
    field.innerHTML = `<label for="guest-${number}">Guest ${number}'s name</label>
      <input id="guest-${number}" type="text" maxlength="120" autocomplete="off" required>`;
    others.append(field);
  }
  [...others.children].forEach((field, index) => {
    field.hidden = index >= extra;
    field.querySelector("input").disabled = !coming || index >= extra;
  });
}
form.addEventListener("change", showGuestQuestions);

// Fill the form in for this invitation, with their earlier reply if they sent one.
function openInvite(found) {
  invite = found;
  const { name, seats, reply } = found;
  form.reset();
  others.replaceChildren();
  $("hello").textContent = `Hello, ${name}!`;
  $("seats").textContent = reply
    ? "You've already replied. You can change your answer below."
    : seats === 1 ? "We've saved a seat for you." : `We've saved ${seats} seats for you.`;
  $("guests").replaceChildren(...Array.from({ length: seats }, (_, index) => new Option(index + 1)));
  $("party").hidden = seats === 1;
  if (reply) {
    $("name").value = reply.name;
    $(reply.attending ? "yes" : "no").checked = true;
    $("guests").value = Math.min(seats, reply.others.length + 1);
    $("diet").value = reply.diet;
    $("note").value = reply.note;
  } else if (seats === 1) {
    $("name").value = name;
  }
  showGuestQuestions();
  if (reply) [...others.querySelectorAll("input")].forEach((box, index) => { box.value = reply.others[index] || ""; });
  showError("form-error", "");
  showStep(form);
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
  const guestBoxes = [...others.querySelectorAll("input:enabled")];
  const blank = [$("name"), ...guestBoxes].find((box) => !box.value.trim());
  if (blank) {
    showError("form-error", "Please enter a name for everyone.");
    blank.focus();
    return;
  }
  const coming = $("yes").checked;
  const name = $("name").value.trim();
  whileBusy(form.querySelector("[type=submit]"), "Sending…", async () => {
    try {
      await ask("/rsvp", {
        code: invite.code,
        name,
        attending: coming ? "yes" : "no",
        others: guestBoxes.map((box) => box.value.trim()),
        diet: $("diet").value,
        note: $("note").value,
      });
      $("thanks-title").textContent = coming ? `See you there, ${name}!` : `We'll miss you, ${name}.`;
      showStep($("thanks"));
      $("thanks").focus({ preventScroll: true });
      $("rsvp").scrollIntoView();
    } catch (problem) {
      showError("form-error", problem.message);
    }
  });
});

$("change").addEventListener("click", () => {
  $("seats").textContent = "You've already replied. You can change your answer below.";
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
