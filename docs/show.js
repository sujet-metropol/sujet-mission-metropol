/* Each set has a stable address so the running order and cast folio can open one another. */
function setupRunningOrder(sheet) {
  const rows = [...sheet.querySelectorAll("details.event")];
  const clock = sheet.querySelector("[data-cue-time]");
  const track = sheet.querySelector(".brass-track");
  const ball = track.querySelector("i");
  let active;
  const minutesAfterOpening = (time) => {
    const [hour, minute] = time.split(":").map(Number);
    return ((hour + 24 - 19) % 24) * 60 + minute;
  };
  const fullRun = minutesAfterOpening(
    rows.at(-1).querySelector("time").textContent,
  );
  function positionBall() {
    if (!active) return;
    const time = active.querySelector("time").textContent;
    ball.style.transform =
      "translate(" +
      ((track.clientWidth * minutesAfterOpening(time)) / fullRun -
        ball.offsetWidth / 2) +
      "px, -50%)";
  }
  function showTime(row) {
    if (!row || row === active) return;
    active = row;
    const time = row.querySelector("time").textContent;
    const previous = clock.getAttribute("aria-label") || "";
    const digits = [...time].map((value, i) => {
      const span = document.createElement("span");
      span.textContent = value;
      span.setAttribute("aria-hidden", "true");
      if (previous && previous[i] !== value && !prefersStill()) {
        span.animate(
          [
            { transform: "translateY(50%)", opacity: 0.15 },
            { transform: "translateY(0)", opacity: 1 },
          ],
          {
            duration: 250,
            delay: i * 22,
            easing: "cubic-bezier(.16,1,.3,1)",
            fill: "backwards",
          },
        );
      }
      return span;
    });
    clock.replaceChildren(...digits);
    clock.setAttribute("aria-label", time);
    positionBall();
  }
  rows.forEach((row) =>
    row.addEventListener("toggle", () => {
      if (row.open && !row.hidden) showTime(row);
    }),
  );
  sheet.querySelectorAll("[data-filter]").forEach((button) =>
    button.addEventListener("click", () => {
      const visible = rows.filter((row) => !row.hidden);
      showTime(visible.find((row) => row.open) || visible[0]);
    }),
  );
  function revealLinkedCue() {
    const linked = rows.find((row) => "#" + row.id === location.hash);
    if (!linked) return;
    if (linked.hidden) sheet.querySelector('[data-filter="all"]').click();
    linked.open = true;
    showTime(linked);
  }
  showTime(rows[0]);
  revealLinkedCue();
  new ResizeObserver(positionBall).observe(track);
  window.addEventListener("hashchange", revealLinkedCue);
  window.addEventListener("pageshow", revealLinkedCue);
}

/* Engines without nested view transitions finish the same ball movement on the new page. */
function receiveWheelBall() {
  let release;
  try {
    release = JSON.parse(sessionStorage.getItem("sujet-ball-release"));
    sessionStorage.removeItem("sujet-ball-release");
  } catch {
    return;
  }
  if (
    !release ||
    location.hash !== "#ouverture" ||
    prefersStill() ||
    Date.now() - release.at > 6000
  )
    return;
  const marker = document.querySelector(".cue-ink");
  const rect = marker.getBoundingClientRect();
  const dx = release.x * innerWidth - rect.left - rect.width / 2;
  const dy = release.y * innerHeight - rect.top - rect.height / 2;
  const trace = marker.animate(
    [
      {
        transform:
          "translate(" +
          dx +
          "px," +
          dy +
          "px) scale(" +
          release.size / rect.width +
          ")",
        backgroundColor: "#efdab5",
      },
      { transform: "none", backgroundColor: "#800d24" },
    ],
    { duration: 430, easing: "cubic-bezier(.16,1,.3,1)" },
  );
  const stop = () => {
    if (prefersStill()) trace.finish();
  };
  document.addEventListener("sujetmotion", stop);
  const detach = () => document.removeEventListener("sujetmotion", stop);
  trace.finished.then(detach, detach);
}

function simpleClick(event) {
  return (
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}
function setupCast(book) {
  const leaves = [...book.querySelectorAll("[data-performer]")];
  const links = [...book.querySelectorAll("[data-artist-link]")];
  const select = book.querySelector("[data-select-artist]");
  const live = document.createElement("span");
  live.className = "sr";
  live.setAttribute("role", "status");
  book.append(live);
  const preferred = leaves.findIndex((page) => page.id === "aiwaska");
  let current = -1;
  function show(index, { animate = false, write = false, direction = 1 } = {}) {
    if (index < 0 || index >= leaves.length || current === index) return;
    current = index;
    const selected = leaves[index];
    leaves.forEach((page) => {
      page.hidden = page !== selected;
      page.getAnimations().forEach((a) => a.cancel());
    });
    links.forEach((link, i) => {
      if (i === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    select.value = selected.id;
    if (write) history.pushState(null, "", "#" + selected.id);
    if (animate) {
      live.textContent = selected.querySelector("h2").textContent;
      if (!prefersStill()) {
        selected.animate(
          [
            {
              transform:
                "rotateY(" +
                -direction * 13 +
                "deg) translateX(" +
                direction * 1.6 +
                "%)",
              opacity: 0.55,
            },
            { transform: "rotateY(0deg) translateX(0)", opacity: 1 },
          ],
          { duration: 350, easing: "cubic-bezier(.16,1,.3,1)" },
        );
      }
    }
  }
  function readHash() {
    const index = leaves.findIndex((page) => "#" + page.id === location.hash);
    show(index < 0 ? preferred : index);
  }
  links.forEach((link, i) =>
    link.addEventListener("click", (event) => {
      if (!simpleClick(event)) return;
      event.preventDefault();
      show(i, {
        animate: true,
        write: true,
        direction: Math.sign(i - current),
      });
    }),
  );
  select.addEventListener("change", () => {
    const next = leaves.findIndex((page) => page.id === select.value);
    show(next, {
      animate: true,
      write: true,
      direction: Math.sign(next - current),
    });
  });
  book.querySelectorAll("[data-turn]").forEach((button) =>
    button.addEventListener("click", () => {
      const direction = Number(button.dataset.turn);
      show((current + direction + leaves.length) % leaves.length, {
        direction,
        animate: true,
        write: true,
      });
    }),
  );
  book.classList.add("has-cast");
  book.querySelector(".cast-turn").hidden = false;
  book.querySelector(".pocket-index").hidden = false;
  readHash();
  window.addEventListener("hashchange", readHash);
  window.addEventListener("popstate", readHash);
}
function setupVenue(spread) {
  const links = [...spread.querySelectorAll("[data-proof]")];
  const proofs = [...spread.querySelectorAll("figure")];
  function display(id, animate = false) {
    const next = proofs.find((proof) => proof.id === id) || proofs[0];
    proofs.forEach((proof) => {
      proof.hidden = proof !== next;
    });
    links.forEach((link) => {
      if (link.dataset.proof === next.id)
        link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    if (animate && !prefersStill()) {
      next.getAnimations().forEach((a) => a.cancel());
      next.animate(
        [
          { clipPath: "inset(0 0 0 12%)", opacity: 0.4 },
          { clipPath: "inset(0)", opacity: 1 },
        ],
        { duration: 350, easing: "cubic-bezier(.16,1,.3,1)" },
      );
    }
  }
  spread.classList.add("has-proofs");
  display(location.hash.slice(1));
  links.forEach((link) =>
    link.addEventListener("click", (event) => {
      if (!simpleClick(event)) return;
      event.preventDefault();
      if (link.getAttribute("aria-current")) return;
      history.pushState(null, "", link.hash);
      display(link.dataset.proof, true);
    }),
  );
  window.addEventListener("hashchange", () => display(location.hash.slice(1)));
  window.addEventListener("popstate", () => display(location.hash.slice(1)));
}

/* Transport the visible photograph, or the performer and their time, through a real navigation. */
function setupHandoffs() {
  const storageKey = "sujet-scene-cut";
  let outgoing = [];
  function mark(element, name, marked) {
    if (!element) return;
    element.style.viewTransitionName = name;
    marked.push(element);
  }
  function markCredit(entity, id, marked) {
    mark(entity.querySelector("time"), "sujet-set-time", marked);
    // The opening cue names the red carpet, while the cast credit names DIKINS.
    if (id !== "dikins")
      mark(entity.querySelector("h2"), "sujet-artist", marked);
  }
  const clear = (elements) =>
    elements.forEach((el) => el.style.removeProperty("view-transition-name"));
  document.addEventListener("click", (event) => {
    if (!simpleClick(event) || event.defaultPrevented || prefersStill()) return;
    const link = event.target.closest("a");
    if (!link) return;
    const portal = link.matches("[data-portal]");
    const credit = link.closest(".cue-description, .folio-bottom");
    if (!portal && !credit) return;
    clear(outgoing);
    outgoing = [];
    const id = link.hash.slice(1).replace(/^set-/, "");
    const kind = portal ? "set" : "credit";
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ href: link.href, kind, id, time: Date.now() }),
      );
      if (portal) mark(link.querySelector("img"), "sujet-set", outgoing);
      else markCredit(link.closest(".event, [data-performer]"), id, outgoing);
    } catch {
      clear(outgoing);
    }
  });
  // A fast second navigation can interrupt a pending snapshot on either document.
  function afterCut(transition, elements) {
    if (!transition) return;
    const cleanup = () => clear(elements);
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch(() => {});
    transition.finished.then(cleanup, cleanup);
  }
  window.addEventListener("pageswap", (event) => {
    afterCut(event.viewTransition, outgoing);
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      clear(outgoing);
      outgoing = [];
    }
  });
  window.addEventListener("pagereveal", (event) => {
    const incoming = [];
    afterCut(event.viewTransition, incoming);
    let cut;
    try {
      cut = JSON.parse(sessionStorage.getItem(storageKey));
      sessionStorage.removeItem(storageKey);
    } catch {
      return;
    }
    if (
      !event.viewTransition ||
      prefersStill() ||
      cut?.href !== location.href ||
      Date.now() - cut.time > 12000
    )
      return;
    if (cut.kind === "set")
      mark(
        document.querySelector(
          ".cue-camera, .wheel-bowl, .cue-insert, .cast-cover",
        ),
        "sujet-set",
        incoming,
      );
    else {
      const entity = document.getElementById(location.hash.slice(1));
      if (entity?.matches(".event, [data-performer]"))
        markCredit(entity, cut.id, incoming);
    }
  });
}
const order = document.querySelector(".score");
const cast = document.querySelector(".cast");
const venue = document.querySelector(".venue-proofs");
const cueScene = document.querySelector("[data-cue-scene]");
if (order) {
  setupRunningOrder(order);
  receiveWheelBall();
}
if (cast) setupCast(cast);
if (venue) setupVenue(venue);
if (cueScene) setupLivePlate(cueScene);
setupHandoffs();
