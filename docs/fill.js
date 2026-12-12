// Fills the page in from details.js. You shouldn't need to edit this file.
(() => {
  const basics = {};
  const schedule = [];
  const extras = [];
  let section = "basics";
  let scheduleNote = "";

  for (const raw of (window.DETAILS || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const title = line.match(/^\[(.+)\]$/);
    if (title) {
      section = title[1].trim().toLowerCase();
      if (section !== "basics" && section !== "schedule") extras.push({ title: title[1].trim(), lines: [] });
    } else if (section === "basics") {
      const colon = line.indexOf(":");
      if (colon > 0) basics[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
    } else if (section === "schedule" && /^note:/i.test(line)) {
      scheduleNote = line.slice(5).trim();
    } else if (section === "schedule") {
      const [time = "", event = "", ...rest] = line.split("|").map((part) => part.trim());
      schedule.push({ time: /^(tbd|tba|\?*)$/i.test(time) ? "" : time, event, note: rest.join(" | ") });
    } else {
      extras[extras.length - 1].lines.push(line);
    }
  }

  const $ = (id) => document.getElementById(id);
  const add = (parent, tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  };
  // Shows the text, or hides the element when there is none.
  const put = (id, text) => {
    $(id).textContent = text || "";
    $(id).hidden = !text;
  };

  // Date and countdown. The weekday is worked out from the date.
  const date = new Date(basics.date || "");
  if (isNaN(date)) {
    put("when", basics.date);
    put("countdown", "");
  } else {
    put("when", date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }));
    const now = new Date();
    const days = Math.round(
      (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000
    );
    put("countdown", days > 1 ? `${days} days to go` : days === 1 ? "It's tomorrow!" : days === 0 ? "It's today!" : "");
  }

  put("place", [basics.venue, basics.city].filter(Boolean).join(", "));
  put("welcome", basics.welcome);
  put("dance-line", basics["dance line"]);
  put("rsvp-by", basics["rsvp by"] ? `Please reply by ${basics["rsvp by"]}. Your code is on your invitation.` : "Enter the code from your invitation.");

  // Venue
  const address = basics.address || "";
  put("venue-name", basics.venue);
  put("address", address.replace(/,\s*/, "\n"));
  put("travel-note", basics["travel note"]);
  $("map").href = "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent([basics.venue, address].filter(Boolean).join(", "));

  // Schedule
  for (const { time, event, note } of schedule) {
    const item = add($("events"), "li", "");
    if (time) add(item, "p", time).className = "time";
    add(item, "h3", event);
    if (note) add(item, "p", note);
  }
  $("schedule").hidden = !schedule.length;
  document.querySelector('nav a[href="#schedule"]').hidden = !schedule.length;
  const missingTimes = schedule.some((item) => !item.time);
  put("times-note", scheduleNote || (missingTimes ? "We're still setting the times. Check back soon." : ""));

  // Any other [sections]
  for (const { title, lines } of extras) {
    if (!lines.length) continue;
    const block = add($("details"), "div", "");
    block.className = "extra";
    add(block, "h2", title);
    const body = add(block, "div", "");
    for (const line of lines) {
      const paragraph = add(body, "p", "");
      for (const part of line.split(/(https?:\/\/\S+)/)) {
        if (/^https?:\/\//.test(part)) {
          const link = add(paragraph, "a", part.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""));
          link.href = part;
          link.target = "_blank";
          link.rel = "noopener";
        } else {
          paragraph.append(part);
        }
      }
    }
  }
  const noDetails = !$("details").children.length;
  $("details").hidden = noDetails;
  document.querySelector('nav a[href="#details"]').hidden = noDetails;
})();
