const stage = document.querySelector(".study");
const opening = stage.querySelector(".first");
const plate = stage.querySelector(".plate");
const programme = stage.querySelector(".running");
const trigger = stage.querySelector(".open");
const ball = stage.querySelector(".ball");
const mark = stage.querySelector(".ink");
const replay = document.querySelector(".replay");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let showingProgramme = false;
let moving = [];

function stop() {
  moving.forEach((effect) => effect.cancel());
  moving = [];
}

function finish() {
  if (!showingProgramme) return;
  stop();
  opening.hidden = true;
  plate.hidden = true;
  ball.hidden = true;
  programme.hidden = false;
  replay.hidden = false;
  programme.querySelector("h2").focus({ preventScroll: true });
}

function showProgramme(event) {
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey ||
    event.button > 0
  )
    return;
  event.preventDefault();
  if (showingProgramme) return;
  showingProgramme = true;
  programme.hidden = false;
  if (reduceMotion.matches || typeof ball.animate !== "function") {
    finish();
    return;
  }

  const from = ball.getBoundingClientRect();
  const to = mark.getBoundingClientRect();
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const dx = to.left - from.left;
  const dy = to.top - from.top;
  const translate = (x, y) => "translate(" + x + "px," + y + "px)";
  const flight = ball.animate(
    [
      { transform: "translate(0,0)", offset: 0 },
      { transform: translate(width * 0.108, height * 0.035), offset: 0.19 },
      { transform: translate(width * 0.15, height * 0.13), offset: 0.37 },
      { transform: translate(width * 0.112, height * 0.235), offset: 0.5 },
      { transform: translate(width * 0.036, height * 0.25), offset: 0.59 },
      { transform: translate(dx, dy), offset: 1 },
    ],
    { duration: 730, easing: "cubic-bezier(.36,.03,.19,1)", fill: "both" },
  );
  const paper = programme.animate(
    [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
    {
      duration: 330,
      delay: 300,
      easing: "cubic-bezier(.22,1,.36,1)",
      fill: "both",
    },
  );
  moving = [flight, paper];
  flight.onfinish = finish;
}

function reset() {
  stop();
  showingProgramme = false;
  programme.hidden = true;
  opening.hidden = false;
  plate.hidden = false;
  ball.hidden = false;
  replay.hidden = true;
  trigger.focus({ preventScroll: true });
}

trigger.addEventListener("click", showProgramme);
replay.addEventListener("click", reset);
reduceMotion.addEventListener("change", () => {
  if (reduceMotion.matches && moving.length) finish();
});
window.addEventListener("resize", () => {
  if (moving.length) finish();
});
