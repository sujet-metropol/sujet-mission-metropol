const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionIcon = (paused) =>
  paused
    ? '<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>'
    : '<path d="M9 5v14m6-14v14"/>';

function showPlaybackState(button, paused, subject) {
  button.querySelector("svg").innerHTML = motionIcon(paused);
  button.setAttribute(
    "aria-label",
    (paused ? "Возобновить " : "Приостановить ") + subject,
  );
}

function setupMenu() {
  const button = document.querySelector(".menu-button");
  const menu = document.getElementById("mobile-nav");
  function closeMenu() {
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Открыть меню");
  }
  button.addEventListener("click", () => {
    if (!menu.hidden) return closeMenu();
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    button.setAttribute("aria-label", "Закрыть меню");
  });
  menu.addEventListener("click", closeMenu);
  document.addEventListener("click", (event) => {
    if (!menu.hidden && !event.target.closest(".mast")) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      closeMenu();
      button.focus();
    }
  });
  window.matchMedia("(max-width: 760px)").addEventListener("change", closeMenu);
}

function setupTrailer() {
  const dialog = document.querySelector(".trailer-dialog");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const film = dialog.querySelector("video");
  const close = dialog.querySelector("[data-close]");
  const errorMessage = document.createElement("p");
  errorMessage.className = "film-error";
  errorMessage.hidden = true;
  errorMessage.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Повторить";
  errorMessage.append("Не удалось загрузить тизер. ", retry);
  film.after(errorMessage);
  film.addEventListener("error", () => {
    errorMessage.hidden = false;
  });
  film.addEventListener("loadeddata", () => {
    errorMessage.hidden = true;
  });
  retry.addEventListener("click", () => {
    errorMessage.hidden = true;
    film.load();
    film.play().catch(() => {
      if (film.error) errorMessage.hidden = false;
    });
  });
  document.querySelectorAll("[data-trailer]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const handset = link
        .querySelector(".field-phone")
        ?.getBoundingClientRect();
      dialog.showModal();
      if (
        handset &&
        !reducedMotion.matches &&
        !document.documentElement.hasAttribute("data-halted")
      ) {
        const screen = dialog.getBoundingClientRect();
        const dx = handset.x + handset.width / 2 - screen.x - screen.width / 2;
        const dy =
          handset.y + handset.height / 2 - screen.y - screen.height / 2;
        dialog.animate(
          [
            {
              transform:
                "translate(" +
                dx +
                "px," +
                dy +
                "px) scale(" +
                handset.width / screen.width +
                ") rotate(-10deg)",
              opacity: 0.7,
            },
            { transform: "none", opacity: 1 },
          ],
          { duration: 390, easing: "cubic-bezier(.16,.76,.22,1)" },
        );
      }
      close.focus();
      film.play().catch(() => {
        /* Native controls allow manual playback. */
      });
      document.dispatchEvent(new Event("trailerchange"));
    });
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    film.pause();
    document.dispatchEvent(new Event("trailerchange"));
  });
}

function setupProgramme() {
  const filters = [...document.querySelectorAll("[data-filter]")];
  const events = [...document.querySelectorAll(".event")];
  filters.forEach((button) =>
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      const before = new Map(
        events
          .filter((row) => !row.hidden)
          .map((row) => [row, row.getBoundingClientRect().top]),
      );
      filters.forEach((filter) =>
        filter.setAttribute("aria-pressed", String(filter === button)),
      );
      events.forEach((event) => {
        event.hidden =
          button.dataset.filter !== "all" &&
          event.dataset.period !== button.dataset.filter;
      });
      if (
        reducedMotion.matches ||
        document.documentElement.hasAttribute("data-halted")
      )
        return;
      events
        .filter((row) => !row.hidden)
        .forEach((row, i) => {
          row.getAnimations().forEach((animation) => animation.cancel());
          const from = before.has(row)
            ? before.get(row) - row.getBoundingClientRect().top
            : 14;
          row.animate(
            [
              {
                transform:
                  "translateY(" + Math.max(-35, Math.min(35, from)) + "px)",
                opacity: 0.4,
              },
              { transform: "translateY(0)", opacity: 1 },
            ],
            {
              duration: 220,
              delay: Math.min(i, 4) * 30,
              easing: "cubic-bezier(.16,1,.3,1)",
              fill: "backwards",
            },
          );
        });
    }),
  );
}

document.querySelectorAll(".film-player video").forEach((player) => {
  player.addEventListener("play", () => {
    document.querySelectorAll(".film-player video").forEach((other) => {
      if (other !== player) other.pause();
    });
  });
});
setupMenu();
setupTrailer();

setupProgramme();
