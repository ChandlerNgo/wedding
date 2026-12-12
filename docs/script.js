// The address of the Cloudflare Worker that saves RSVPs, ending in /rsvp.
// If this is empty the form only shows a practice message and sends nothing.
const LIVE_RSVP_URL = "https://wedding-rsvp.chandlerngo00.workers.dev/rsvp";
const RSVP_URL = location.hostname === "localhost" ? "http://localhost:8787/rsvp" : LIVE_RSVP_URL;

const $ = (id) => document.getElementById(id);

// Menu: clear over the opening photo, solid white as soon as guests start scrolling.
const bar = $("bar");
const paintBar = () => bar.classList.toggle("solid", scrollY > 90);
addEventListener("scroll", paintBar, { passive: true });
paintBar();

// RSVP form
const form = $("rsvp-form");
const error = $("form-error");
const others = $("others");

// Show a name box for each extra guest, and hide guest questions for people who can't come.
// Boxes that aren't showing are turned off so they can't block the form.
function showGuestQuestions() {
  const coming = !$("no").checked;
  const extra = Number($("guests").value) - 1;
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
addEventListener("pageshow", showGuestQuestions);
showGuestQuestions();

// One random id for this reply, so pressing Send again after a lost connection never saves it twice.
const replyId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");

function showError(message) {
  error.textContent = message;
  error.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.hidden = true;
  const guestBoxes = [...others.querySelectorAll("input:enabled")];
  const blank = [$("name"), ...guestBoxes].find((box) => !box.value.trim());
  if (blank) {
    showError("Please enter a name for everyone.");
    blank.focus();
    return;
  }
  const coming = $("yes").checked;
  const reply = {
    id: replyId,
    name: $("name").value.trim(),
    attending: coming ? "yes" : "no",
    others: guestBoxes.map((box) => box.value.trim()),
    diet: $("diet").value,
    note: $("note").value,
    website: $("website").value,
  };

  const button = form.querySelector("button");
  button.disabled = true;
  button.textContent = "Sending…";
  try {
    if (RSVP_URL) {
      const response = await fetch(RSVP_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reply),
      });
      if (!response.ok) {
        const answer = await response.json().catch(() => ({}));
        throw Object.assign(new Error(`RSVP failed: ${response.status}`), { forGuest: answer.error });
      }
    }
    const [title, detail] = $("thanks").children;
    title.textContent = coming ? `See you there, ${reply.name}!` : `We'll miss you, ${reply.name}.`;
    detail.textContent = RSVP_URL
      ? "Your RSVP is saved. If your plans change, refresh this page and send it again. We'll use your latest one."
      : "This form isn't connected yet, so nothing was sent.";
    form.hidden = true;
    $("thanks").hidden = false;
    $("thanks").focus({ preventScroll: true });
    $("rsvp").scrollIntoView();
  } catch (problem) {
    console.error(problem);
    showError(problem.forGuest || "Your RSVP didn't go through. Check your connection and try again.");
  } finally {
    button.disabled = false;
    button.textContent = "Send RSVP";
  }
});
