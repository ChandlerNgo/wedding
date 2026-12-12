// Movement while scrolling. The page works the same without it, and it stays off
// for guests whose phone or computer is set to reduce motion.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  const all = (selector) => [...document.querySelectorAll(selector)];
  const clamp = (value) => Math.min(1, Math.max(0, value));

  // 1. Things that arrive once, when they come into view.
  const arrivals = [
    ...all("main h2, .welcome p, .where > div, .dance p, .extra div, #rsvp-by, .draft").map((element) => [element, "rise"]),
    ...all(".schedule li").map((element) => [element, "step"]),
    ...all(".spaces figure, .photos .row").map((element) => [element, "unveil"]),
  ];
  const watcher = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach(({ target }, order) => {
      target.style.setProperty("--wait", `${order * 140}ms`);
      target.classList.add("in");
      watcher.unobserve(target);
    });
  }, { rootMargin: "0px 0px -12% 0px" });
  for (const [element, kind] of arrivals) {
    if (element.hidden || element.getBoundingClientRect().bottom < 0) continue;
    element.classList.add(kind);
    watcher.observe(element);
  }

  // 2. Things that follow the scroll. Each eases toward its target, so mouse wheels feel smooth too.
  const hero = document.querySelector(".hero");
  const heroPhoto = hero.querySelector("img");
  const heroWords = [hero.querySelector(".intro"), hero.querySelector("h1")];
  const outside = document.querySelector(".outside img");
  const dance = document.querySelector(".twirl");
  const photos = [...dance.children];

  // How far a box has travelled up the screen: 0 as it enters at the bottom, 1 as it leaves at the top.
  const travel = (element) => {
    const box = element.getBoundingClientRect();
    return clamp((innerHeight - box.top) / (innerHeight + box.height));
  };
  const followers = [
    {
      target: () => clamp(scrollY / hero.offsetHeight),
      draw(p) {
        heroPhoto.style.transform = `translateY(${p * 24}%)`;
        for (const words of heroWords) {
          words.style.transform = `translateY(${p * -90}px)`;
          words.style.opacity = clamp(1.15 - p * 2.6);
        }
      },
    },
    {
      target: () => travel(outside.parentElement),
      draw(p) { outside.style.transform = `translateY(${(p - 0.5) * 7}%) scale(${1.2 - p * 0.1})`; },
    },
    {
      target: () => clamp((travel(dance) - 0.2) / 0.58),
      draw(p) {
        // Each photo fades in over the one before it, exactly as far as guests have scrolled.
        const place = clamp(p) * (photos.length - 1);
        photos.forEach((photo, number) => {
          if (number) photo.style.opacity = clamp(place - number + 1);
        });
      },
    },
  ];
  for (const follower of followers) follower.draw((follower.now = follower.target()));

  let last = 0;
  let running = false;
  const tick = (time) => {
    const ease = 1 - Math.exp(-(last ? Math.min(50, time - last) : 16) / 90);
    last = time;
    let moving = false;
    for (const follower of followers) {
      const gap = follower.target() - follower.now;
      if (Math.abs(gap) < 0.0005) continue;
      follower.now += gap * ease;
      follower.draw(follower.now);
      moving = true;
    }
    running = moving;
    if (moving) requestAnimationFrame(tick);
  };
  const wake = () => {
    if (running) return;
    running = true;
    last = 0;
    requestAnimationFrame(tick);
  };
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", wake);
})();
