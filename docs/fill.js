// Fills the page in from details.js. You shouldn't need to edit this file.
(() => {
  const basics = {};
  const schedule = [];
  const extras = [];
  const colors = {};
  let section = "basics";
  let scheduleNote = "";

  for (const raw of (window.DETAILS || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const title = line.match(/^\[(.+)\]$/);
    if (title) {
      section = title[1].trim().toLowerCase();
      if (!["basics", "colors", "schedule"].includes(section)) extras.push({ title: title[1].trim(), lines: [] });
    } else if (section === "basics" || section === "colors") {
      const colon = line.indexOf(":");
      if (colon > 0) (section === "colors" ? colors : basics)[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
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

  // Colors. Anything that isn't a hex code is ignored and the original color is used.
  const hex = (value, original) => {
    const found = (value || "").match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
    return found ? `#${found[1].length === 3 ? found[1].replace(/./g, "$&$&") : found[1]}`.toLowerCase() : original;
  };
  const parts = (color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const blend = (a, b, amount) =>
    "#" + parts(a).map((part, index) => Math.round(part + (parts(b)[index] - part) * amount).toString(16).padStart(2, "0")).join("");
  const light = (color) => {
    const [r, g, b] = parts(color).map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  // The wanted text color if it can be read on this background, otherwise near-black or white.
  const readable = (wanted, background) =>
    contrast(wanted, background) >= 4.5 ? wanted
    : contrast("#1a1a1a", background) > contrast("#ffffff", background) ? "#1a1a1a" : "#ffffff";

  const dark = hex(colors["dark green"], "#1b3324");
  const pale = hex(colors["light green"], "#edf3df");
  const button = hex(colors["button green"], "#dcebb0");
  const ink = readable(dark, "#ffffff");
  const onPale = readable(ink, pale);
  const onDark = readable("#ffffff", dark);
  for (const [name, color] of Object.entries({
    forest: dark,
    willow: pale,
    button,
    ink,
    soft: blend(ink, "#ffffff", 0.25),
    "on-forest": onDark,
    "on-forest-line": onDark + "59",
    "on-forest-error": onDark === "#ffffff" ? "#ffd9c9" : "#8a1c0a",
    "on-willow": onPale,
    "on-willow-soft": blend(onPale, pale, contrast(blend(onPale, pale, 0.25), pale) >= 4.5 ? 0.25 : 0),
    "on-button": readable(ink, button),
    line: blend(onPale, pale, 0.6),
  })) document.documentElement.style.setProperty(`--${name}`, color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark);

  // Date and countdown. The weekday is worked out from the date.
  const date = new Date((basics.date || "").replace(/(\d)(st|nd|rd|th)\b/i, "$1"));
  const ending = (day) => (day > 10 && day < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th");
  if (isNaN(date)) {
    put("when", basics.date);
    put("countdown", "");
  } else {
    const word = (part) => date.toLocaleDateString("en-US", { [part]: "long" });
    put("when", `${word("weekday")}, ${word("month")} ${date.getDate()}${ending(date.getDate())}, ${date.getFullYear()}`);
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
  const webAddress = /^(https?:\/\/|www\.)\S+$/i;
  const addLink = (parent, url, words) => {
    const link = add(parent, "a", words || url.replace(/^(https?:\/\/)?(www\.)?/i, "").replace(/\/$/, ""));
    link.href = /^https?:/i.test(url) ? url : `https://${url}`;
    link.target = "_blank";
    link.rel = "noopener";
  };
  // "Our colors: #1b3324, Cream #edf3df" becomes a label and a row of circles.
  const readSwatches = (line) => {
    const colon = line.indexOf(":");
    const items = line.slice(colon + 1).split(",").map((item) => item.trim().match(/^(?:([^#|/]*)\s)?(#(?:[0-9a-f]{6}|[0-9a-f]{3}))$/i));
    return colon > 0 && items.every(Boolean) ? { label: line.slice(0, colon).trim(), items } : null;
  };
  for (const { title, lines } of extras) {
    if (!lines.length) continue;
    const block = add($("details"), "div", "");
    block.className = "extra";
    add(block, "h2", title);
    const body = add(block, "div", "");
    for (const line of lines) {
      const swatches = readSwatches(line);
      if (swatches) {
        add(body, "h3", swatches.label);
        const row = add(body, "ul", "");
        row.className = "swatches";
        for (const [, name, color] of swatches.items) {
          const circle = add(row, "li", name?.trim() || "");
          circle.style.setProperty("--swatch", color);
          if (!name?.trim()) {
            circle.setAttribute("role", "img");
            circle.setAttribute("aria-label", `Color ${color}`);
          }
        }
        continue;
      }
      const paragraph = add(body, "p", "");
      // Name | web address | note
      const [name, url = "", ...note] = line.split("|").map((part) => part.trim());
      if (webAddress.test(url)) {
        addLink(paragraph, url, name);
        if (note.length) add(paragraph, "span", note.join(" | "));
        continue;
      }
      // Web addresses inside a sentence, without the full stop or bracket after them
      for (const part of line.split(/((?:https?:\/\/|www\.)\S*[^\s.,;:!?)"'])/i)) {
        if (webAddress.test(part)) addLink(paragraph, part);
        else paragraph.append(part);
      }
    }
  }
  const sections = $("details").children.length;
  const noDetails = !sections;
  $("details").classList.toggle("three", sections === 3);
  $("details").style.setProperty("--columns", sections === 4 ? 2 : Math.min(sections, 3));
  $("details").hidden = noDetails;
  document.querySelector('nav a[href="#details"]').hidden = noDetails;
})();
