/* Playback is shared by the three openings and survives page navigation. */
const motionSetting = "sujet-motion";
let manuallyPaused = false;
try {
  manuallyPaused = sessionStorage.getItem(motionSetting) === "off";
} catch {}
let motionOn;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const prefersStill = () => !motionOn || reducedMotion.matches;
const playbackButtons = document.querySelectorAll("[data-motion]");
function updateMotion() {
  motionOn = !manuallyPaused && !reducedMotion.matches;
  document.documentElement.toggleAttribute("data-halted", !motionOn);
  playbackButtons.forEach((button) => {
    button.disabled = reducedMotion.matches;
    showPlaybackState(button, !motionOn, "движение");
    if (reducedMotion.matches)
      button.setAttribute(
        "aria-label",
        "Движение отключено в настройках устройства",
      );
    button.setAttribute("aria-pressed", String(!motionOn));
  });
  document.dispatchEvent(new Event("sujetmotion"));
}
playbackButtons.forEach((button) =>
  button.addEventListener("click", () => {
    manuallyPaused = !manuallyPaused;
    try {
      sessionStorage.setItem(motionSetting, manuallyPaused ? "off" : "on");
    } catch {}
    updateMotion();
  }),
);
reducedMotion.addEventListener("change", updateMotion);
updateMotion();
document.documentElement.dataset.playbackReady = "";

function stageClock(stage, onFrame, fps = 60, needsFrame = () => true) {
  let inView = false,
    request = 0,
    last = 0,
    elapsed = 0;
  function step(now) {
    request = requestAnimationFrame(step);
    if (!last) last = now;
    const delta = now - last;
    if (delta < 1000 / fps - 1) return;
    last = now;
    elapsed += Math.min(delta, 80);
    onFrame(elapsed * 0.001, Math.min(delta, 80) * 0.001);
  }
  function sync() {
    cancelAnimationFrame(request);
    last = 0;
    const active =
      motionOn &&
      inView &&
      !document.hidden &&
      !document.querySelector("dialog[open]");
    stage.classList.toggle("offstage", !active);
    if (active && needsFrame()) request = requestAnimationFrame(step);
  }
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  }).observe(stage);
  ["sujetmotion", "visibilitychange", "trailerchange"].forEach((event) =>
    document.addEventListener(event, sync),
  );
  return sync;
}

function setupLetter() {
  const opener = document.querySelector("[data-letter]");
  const dialog = document.querySelector(".letter-dialog");
  if (!opener || !dialog) return;
  opener.addEventListener("click", () => {
    if (!dialog.showModal) {
      location.href = "guest.html";
      return;
    }
    dialog.showModal();
    dialog.querySelector("[data-letter-close]").focus();
    document.dispatchEvent(new Event("trailerchange"));
  });
  dialog
    .querySelector("[data-letter-close]")
    .addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    opener.focus({ preventScroll: true });
    document.dispatchEvent(new Event("trailerchange"));
  });
}

/* Displace the crimson fabric and sweep light across the warm metal in the actual plate. */
function setupLivePlate(stage) {
  const image = stage.querySelector(".ruby-plate, .cue-plate");
  const frame = stage.querySelector(".ruby-camera, .cue-camera");
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!gl || location.protocol === "file:") return;
  const vertex =
    "attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
  const fragment = `precision mediump float;
    uniform sampler2D plate; uniform vec2 screen; uniform float plateRatio; uniform vec2 focus; uniform float t; uniform vec2 gaze;
    varying vec2 uv;
    void main(){
      vec2 pos=vec2(uv.x,1.-uv.y);
      float ratio=screen.x/screen.y;
      vec2 cover=vec2(min(1.,ratio/plateRatio),min(1.,plateRatio/ratio));
      vec2 coords=(pos-.5)*cover*.95+mix(focus,vec2(.5),cover);
      coords+=gaze*.012+vec2(.004*sin(t*.4),.004*cos(t*.27));
      vec3 base=texture2D(plate,coords).rgb;
      float cloth=smoothstep(.15,.55,base.r-base.g);
      coords+=cloth*vec2(sin(coords.y*12.+t*.74)*.0026,cos(coords.x*15.+t*.6)*.0019);
      vec3 col=texture2D(plate,coords).rgb;
      float brass=smoothstep(.16,.66,col.g)*smoothstep(.055,.36,col.r-col.b);
      float lane=fract(t*.095+.19+gaze.x*.12)*2.-.42;
      float gleam=exp(-19.*abs(coords.x-(coords.y*.23+lane)));
      col+=brass*gleam*vec3(.31,.22,.11);
      col.r+=cloth*.035*sin(t*.41+coords.x*7.+coords.y*4.);
      gl_FragColor=vec4(col,1.);
    }`;
  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  const vs = shader(gl.VERTEX_SHADER, vertex),
    fs = shader(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const p = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE);
  for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, param, gl.LINEAR);
  const size = gl.getUniformLocation(program, "screen"),
    plateRatio = gl.getUniformLocation(program, "plateRatio"),
    focus = gl.getUniformLocation(program, "focus"),
    clock = gl.getUniformLocation(program, "t"),
    gaze = gl.getUniformLocation(program, "gaze");
  let x = 0,
    y = 0,
    tx = 0,
    ty = 0;
  stage.addEventListener("pointermove", (e) => {
    if (!finePointer.matches || prefersStill()) return;
    const r = stage.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5;
    ty = (e.clientY - r.top) / r.height - 0.5;
  });
  stage.addEventListener("pointerleave", () => {
    tx = 0;
    ty = 0;
  });
  function ready() {
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    } catch {
      return;
    }
    canvas.className = "living-plate";
    canvas.setAttribute("aria-hidden", "true");
    frame.append(canvas);
    function draw(time) {
      if (gl.isContextLost()) return;
      x += (tx - x) * 0.12;
      y += (ty - y) * 0.12;
      gl.uniform2f(size, canvas.width, canvas.height);
      gl.uniform1f(clock, time);
      gl.uniform2f(gaze, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    function resize() {
      const r = frame.getBoundingClientRect(),
        scale = Math.min(1.25, 1440 / r.width, 990 / r.height);
      canvas.width = Math.max(1, Math.round(r.width * scale));
      canvas.height = Math.max(1, Math.round(r.height * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const position = getComputedStyle(image).objectPosition.split(" ");
      const fractions = position.map((part) => Number.parseFloat(part) / 100);
      gl.uniform1f(plateRatio, image.naturalWidth / image.naturalHeight);
      gl.uniform2f(
        focus,
        Number.isFinite(fractions[0]) ? fractions[0] : 0.5,
        Number.isFinite(fractions[1]) ? fractions[1] : 0.5,
      );
      draw(0);
    }
    resize();
    new ResizeObserver(resize).observe(frame);
    canvas.addEventListener("webglcontextlost", () => canvas.remove());
    stageClock(stage, draw, 40);
  }
  if (image.complete && image.naturalWidth) ready();
  else image.addEventListener("load", ready, { once: true });
}

/* A fixed outer race, a hinged numbered face and a usable compartment beneath it. */
function setupWheel(stage) {
  const button = stage.querySelector(".wheel-action");
  const label = button.querySelector("[data-wheel-label]");
  const well = stage.querySelector(".wheel-well");
  const bowl = stage.querySelector(".wheel-bowl");
  const lid = stage.querySelector(".wheel-lid");
  const track = stage.querySelector(".wheel-track");
  const rotor = stage.querySelector(".wheel-rotor");
  const watch = well.querySelector(".pocket-watch");
  const portrait = stage.querySelector(".wheel-base");
  const skip = stage.querySelector(".overture-skip");
  const root = document.documentElement;
  const returning =
    performance.getEntriesByType("navigation")[0]?.type === "back_forward";
  let introActive = !location.hash && !returning;
  let spins = [];
  let spinGuard;
  const openHash = "#inside";
  let cameraMove;
  let roll;
  let exitTimer;
  let leaving = false;
  let bearing = 22;
  let open = false;
  let closingHistory = false;
  button.hidden = false;

  const syncWheelClock = stageClock(
    stage,
    (seconds) => {
      bearing = 22 + Math.sin(seconds * 0.65) * 3;
      track.style.transform = "rotate(" + bearing + "deg)";
      rotor.style.transform = "rotate(" + ((seconds * 4.2) % 360) + "deg)";
    },
    24,
    () => !introActive && !open && !leaving,
  );

  function cancelDeparture() {
    clearTimeout(exitTimer);
    roll?.cancel();
    leaving = false;
    stage.classList.remove("wheel-leaving");
  }

  function display(next, animate = true) {
    if (next === open) return;
    const before = bowl.getBoundingClientRect();
    delete root.dataset.wheelIntro;
    stage.toggleAttribute("data-snap", !animate);
    cameraMove?.cancel();
    ball.getAnimations().forEach((a) => a.cancel());
    cancelDeparture();
    open = next;
    syncWheelClock();
    well.inert = !open;
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute(
      "aria-label",
      open ? "Закрыть рулетку" : "Открыть рулетку",
    );
    label.textContent = open ? "Закрыть" : "Открыть рулетку";
    button.querySelector("i").textContent = open ? "×" : "↗";
    stage.classList.toggle("wheel-open", open);
    const moving = animate && !prefersStill();
    stage.classList.toggle("wheel-closing", !open && moving);
    if (!moving) {
      // Commit the final lid pose before re-enabling transitions for the next press.
      if (!animate) lid.getBoundingClientRect();
      stage.removeAttribute("data-snap");
      return;
    }
    // Measure both compositions once. Only the transform runs during the camera move.
    const after = bowl.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    cameraMove = bowl.animate(
      [
        {
          transform:
            "translate(" +
            dx +
            "px," +
            dy +
            "px) scale(" +
            before.width / after.width +
            ")",
        },
        { transform: "none" },
      ],
      { duration: open ? 780 : 560, easing: "cubic-bezier(.22,.74,.19,1)" },
    );
  }
  lid.addEventListener("transitionend", (event) => {
    if (!open && event.target === lid) stage.classList.remove("wheel-closing");
  });

  function clearIntro() {
    introActive = false;
    clearTimeout(spinGuard);
    spins.forEach((effect) => effect.cancel());
    spins = [];
  }

  function revealSite(animate) {
    if (!introActive) return;
    const moveFocus = document.activeElement === skip;
    clearIntro();
    // An automatic reveal belongs to the current entry. Back still leaves the site.
    history.replaceState({ ...history.state, sujetWheelView: "open" }, "");
    if (animate) document.body.classList.add("wheel-arrived");
    display(true, animate);
    enhanceWheel();
    if (moveFocus) watch.focus({ preventScroll: true });
  }

  // On this photograph the middle of the red 16 lies 196.7° clockwise from noon.
  // Bring it under the fixed brass index. The ball's track starts at nine o'clock.
  const finalRotor = 360 - 196.7;
  const finalTrack = 90;
  const duration = 3650;
  const ball = track.querySelector(".wheel-ball");
  const result = stage.querySelector(".wheel-result");

  function spinFrames(start, travel, stop) {
    const pose = (part) => "rotate(" + (start + travel * part) + "deg)";
    return [
      { transform: pose(0), offset: 0 },
      {
        transform: pose(0.52),
        offset: stop * 0.28,
        easing: "cubic-bezier(.21,.41,.62,.94)",
      },
      { transform: pose(0.955), offset: stop * 0.76, easing: "ease-out" },
      { transform: pose(1), offset: stop },
      { transform: pose(1), offset: 1 },
    ];
  }
  function playIntro() {
    if (!introActive) return;
    clearTimeout(spinGuard);
    if (prefersStill() || !root.dataset.wheelIntro || !rotor.animate)
      return revealSite(false);
    if (document.hidden) {
      spins.forEach((effect) => effect.pause());
      return;
    }
    if (!portrait.complete) {
      root.dataset.wheelIntro = "loading";
      spinGuard = setTimeout(() => revealSite(false), 3500);
      return;
    }
    if (!portrait.naturalWidth) return revealSite(false);
    if (!spins.length) {
      const timing = { duration, fill: "both" };
      // The first digit starts at the printed number, then takes its place in the dateline.
      const day = result.querySelector(".winning-day");
      const suffix = result.querySelector(".winning-date");
      const wheel = bowl.getBoundingClientRect();
      const bounds = day.getBoundingClientRect();
      const dx =
        wheel.left + wheel.width * 0.5 - bounds.left - bounds.width / 2;
      const dy =
        wheel.top + wheel.height * 0.172 - bounds.top - bounds.height / 2;
      const pocket = "translate(" + dx + "px," + dy + "px) scale(.32)";
      root.dataset.wheelIntro = "playing";
      spins = [
        rotor.animate(spinFrames(0, 1800 + finalRotor, 0.52), timing),
        track.animate(
          spinFrames(bearing, finalTrack - bearing - 1080, 0.56),
          timing,
        ),
        ball.animate(
          [
            { transform: "none", offset: 0 },
            { transform: "none", offset: 0.36, easing: "ease-out" },
            { transform: "translateX(485%) scale(.78)", offset: 0.56 },
            { transform: "translateX(485%) scale(.78)" },
          ],
          timing,
        ),
        day.animate(
          [
            { opacity: 0, transform: pocket, offset: 0 },
            { opacity: 0, transform: pocket, offset: 0.565 },
            {
              opacity: 1,
              transform: pocket,
              offset: 0.635,
              easing: "cubic-bezier(.16,1,.3,1)",
            },
            { opacity: 1, transform: "none", offset: 0.78 },
            { opacity: 1, transform: "none" },
          ],
          timing,
        ),
        suffix.animate(
          [
            { opacity: 0, transform: "translateX(-.18em)", offset: 0 },
            { opacity: 0, transform: "translateX(-.18em)", offset: 0.765 },
            { opacity: 1, transform: "none", offset: 0.86 },
            { opacity: 1, transform: "none" },
          ],
          timing,
        ),
        result
          .querySelector(".date-ground")
          .animate(
            [
              { opacity: 0, offset: 0 },
              { opacity: 0, offset: 0.64 },
              { opacity: 1, offset: 0.76 },
              { opacity: 1 },
            ],
            timing,
          ),
      ];
      spins[0].onfinish = finishIntro;
    } else {
      spins.forEach((effect) => effect.play());
    }
    spinGuard = setTimeout(
      finishIntro,
      duration - Number(spins[0].currentTime) + 180,
    );
  }
  function finishIntro() {
    if (!introActive) return;
    bearing = finalTrack;
    rotor.style.transform = "rotate(" + finalRotor + "deg)";
    track.style.transform = "rotate(" + finalTrack + "deg)";
    revealSite(true);
    ball.animate(
      [{ transform: "translateX(485%) scale(.78)" }, { transform: "none" }],
      { duration: 560, easing: "ease-out" },
    );
  }
  stage.querySelector(".wheel-face").addEventListener("click", () => {
    if (!introActive && !open) button.click();
  });
  skip.addEventListener("click", () => revealSite(false));
  portrait.addEventListener("load", playIntro);
  portrait.addEventListener("error", playIntro);
  document.addEventListener("visibilitychange", playIntro);

  function closeWheel() {
    if (!open || closingHistory) return;
    if (history.state?.sujetWheel) {
      closingHistory = true;
      history.back();
    } else {
      history.replaceState(
        { ...history.state, sujetWheelView: "closed" },
        "",
        location.pathname + location.search,
      );
      display(false);
    }
    button.focus({ preventScroll: true });
  }
  button.addEventListener("click", () => {
    if (open) return closeWheel();
    if (introActive) return revealSite(false);
    history.pushState({ ...history.state, sujetWheel: true }, "", openHash);
    display(true);
    // A landscape phone can open the lid from a scrolled, taller closed poster.
    const bottom = stage.getBoundingClientRect().bottom;
    if (bottom < innerHeight) {
      window.scrollBy({ top: bottom - innerHeight, behavior: "instant" });
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && introActive) return revealSite(false);
    if (
      event.key === "Escape" &&
      open &&
      !document.querySelector("dialog[open]")
    ) {
      closeWheel();
    }
  });
  function readLocation(animate = true) {
    clearIntro();
    delete root.dataset.wheelIntro;
    closingHistory = false;
    const wasInside = well.contains(document.activeElement);
    const automatic =
      !location.hash && history.state?.sujetWheelView === "open";
    display(location.hash === openHash || automatic, animate);
    if (!open && wasInside) button.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", () => readLocation());
  window.addEventListener("popstate", () => readLocation());
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      cancelDeparture();
      readLocation(false);
    }
  });
  function enhanceWheel() {
    if (
      introActive ||
      !matchMedia("(min-width: 800px)").matches ||
      navigator.connection?.saveData
    )
      return;
    portrait.src = rotor.src = "assets/roulette-overhead.webp";
  }
  matchMedia("(min-width: 800px)").addEventListener("change", enhanceWheel);
  if (introActive) playIntro();
  else {
    readLocation(false);
    enhanceWheel();
  }

  function depart() {
    if (!leaving) return;
    clearTimeout(exitTimer);
    leaving = false;
    if (!prefersStill() && !CSS.supports("view-transition-group: contain")) {
      const ball = track.querySelector(".wheel-ball").getBoundingClientRect();
      try {
        sessionStorage.setItem(
          "sujet-ball-release",
          JSON.stringify({
            x: (ball.left + ball.width / 2) / innerWidth,
            y: (ball.top + ball.height / 2) / innerHeight,
            size: ball.width,
            at: Date.now(),
          }),
        );
      } catch {}
    }
    location.assign(watch.href);
  }
  watch.addEventListener("click", (event) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.ctrlKey ||
      prefersStill()
    )
      return;
    event.preventDefault();
    if (leaving) return;
    leaving = true;
    stage.classList.add("wheel-leaving");
    roll = track.animate(
      [
        { transform: "rotate(" + bearing + "deg)" },
        { transform: "rotate(-52deg)" },
      ],
      { duration: 360, easing: "cubic-bezier(.2,.68,.26,1)", fill: "forwards" },
    );
    roll.onfinish = depart;
    exitTimer = setTimeout(depart, 430);
  });
  document.addEventListener(
    "click",
    (event) => {
      if (leaving && !watch.contains(event.target)) cancelDeparture();
    },
    true,
  );
  document.addEventListener("sujetmotion", () => {
    if (prefersStill()) {
      if (introActive) revealSite(false);
      cameraMove?.cancel();
      ball.getAnimations().forEach((a) => a.cancel());
      stage.classList.remove("wheel-closing");
      depart();
    }
  });
  window.addEventListener("pagehide", () => {
    clearTimeout(exitTimer);
    clearIntro();
    delete root.dataset.wheelIntro;
  });
}
function setupEdit(stage) {
  const range = stage.querySelector("input[type=range]");
  const frames = [...stage.querySelectorAll("[data-frame]")];
  const cues = [...stage.querySelectorAll("[data-cue]")];
  const time = stage.querySelector("[data-time]");
  const names = ["Пролог", "Игра", "Полночь"];
  const poster = stage.querySelector(".print-stage");
  const heading = poster.querySelector("h1");
  const original = document.createElement("span");
  original.className = "poster-original";
  original.append(...heading.childNodes);
  const slice = original.cloneNode(true);
  slice.className = "poster-slice";
  slice.setAttribute("aria-hidden", "true");
  heading.replaceChildren(original, slice);
  let titleLeft = 0;
  let posterWidth = 0;
  function measureSplice() {
    const bounds = poster.getBoundingClientRect();
    titleLeft = heading.getBoundingClientRect().left - bounds.left;
    posterWidth = bounds.width;
    seek(position);
  }
  const credit = stage.querySelector(".poster-credit");
  const cast = [
    ["19:00", "DIKINS", "dikins"],
    ["21:00", "Risk Agents", "risk-agents"],
    ["00:00", "AIWASKA", "aiwaska"],
  ];
  const resume = stage.querySelector("[data-edit-resume]");
  let manualCut = false;
  function chooseCut(value) {
    manualCut = true;
    resume.hidden = false;
    seek(value);
  }
  resume.addEventListener("click", () => {
    manualCut = false;
    cues[current].focus({ preventScroll: true });
    resume.hidden = true;
  });
  let position = 0,
    current = -1,
    scrubbing = false;
  function seek(value) {
    position = Math.max(0, Math.min(100, value));
    range.value = String(position);
    const index = position < 35 ? 0 : position < 70 ? 1 : 2;
    if (index !== current) {
      frames.forEach((f, i) => f.classList.toggle("current", i === index));
      cues.forEach((b, i) =>
        b.setAttribute("aria-pressed", String(i === index)),
      );
      current = index;
      const [setTime, artist, id] = cast[index];
      credit.querySelector("time").textContent = setTime;
      credit.querySelector("strong").textContent = artist;
      credit.href = "artists.html#" + id;
    }
    const sec = Math.floor(position * 0.18);
    time.textContent = "00:" + String(sec).padStart(2, "0");
    range.setAttribute(
      "aria-valuetext",
      names[index] + ", " + time.textContent,
    );
    const splice = 3 + position * 0.94;
    stage.style.setProperty("--splice", splice + "%");
    heading.style.setProperty(
      "--cut-in-title",
      (posterWidth * splice) / 100 - titleLeft + "px",
    );
    const local = (position - [0, 35, 70][index]) / (index === 2 ? 30 : 35);
    const video = frames[index].querySelector("video");
    if (video && Number.isFinite(video.duration)) {
      const t = Math.min(
        video.duration - 0.04,
        Math.max(0, local * video.duration),
      );
      if (!video.seeking && Math.abs(video.currentTime - t) > 0.1)
        video.currentTime = t;
    }
  }
  range.addEventListener("input", () => chooseCut(Number(range.value)));
  range.addEventListener("pointerdown", () => {
    scrubbing = true;
  });
  window.addEventListener("pointerup", () => {
    scrubbing = false;
  });
  window.addEventListener("pointercancel", () => {
    scrubbing = false;
  });
  cues.forEach((b) =>
    b.addEventListener("click", () => chooseCut(Number(b.dataset.cue))),
  );
  frames.forEach((frame) =>
    frame
      .querySelector("video")
      ?.addEventListener("loadedmetadata", () => seek(position)),
  );
  new ResizeObserver(measureSplice).observe(poster);
  document.fonts.ready.then(measureSplice);
  measureSplice();
  stageClock(
    stage,
    (_time, delta) => {
      if (
        !manualCut &&
        !scrubbing &&
        document.activeElement !== range &&
        document.activeElement !== credit &&
        !(finePointer.matches && credit.matches(":hover"))
      )
        seek((position + delta * (100 / 18)) % 100);
    },
    24,
  );
}

function setupKey(stage) {
  const key = stage.querySelector("[data-key]");
  key.disabled = false;
  const artwork = key.querySelector(".key-swing");
  const flip = key.querySelector(".key-flip");
  const engraving = key.querySelector(".fob-stamp time");
  const actLink = stage.querySelector(".key-programme");
  const ids = ["dikins", "risk-agents", "eka-moon", "aiwaska"];
  const card = stage.querySelector(".time-card");
  const arm = stage.querySelector(".clock-arm i");
  const acts = [
    [
      "19:00",
      "Красная дорожка",
      "Встреча гостей, крупье и перформанс DIKINS.",
      210,
    ],
    [
      "21:00",
      "Risk Agents",
      "Живой вокал, бас-гитара и downtempo открывают концерт.",
      270,
    ],
    [
      "23:00",
      "EKA MOON",
      "Живой вокал и deep house выводят гостей на танцпол.",
      330,
    ],
    ["00:00", "AIWASKA", "Полуночный сет хедлайнера в Шаляпин Баре.", 360],
  ];
  let index = 0,
    angle = -6,
    velocity = 0,
    drag = null,
    suppressClick = false;
  function change(direction) {
    index = (index + direction + acts.length) % acts.length;
    const [time, name, copy, hand] = acts[index];
    const alreadyTurned = flip.classList.contains("reverse-up");
    flip.getAnimations().forEach((a) => a.cancel());
    flip.classList.toggle("reverse-up", index !== 0);
    engraving.textContent = time;
    actLink.href = "programme.html#set-" + ids[index];
    if (!prefersStill()) {
      const end = index === 0 ? 0 : 180;
      const start = alreadyTurned ? 180 : 0;
      const turn = start === end ? 85 * direction : (end - start) / 2;
      flip.classList.add("turning");
      const effect = flip.animate(
        [
          { transform: "rotateY(" + start + "deg)" },
          { transform: "rotateY(" + (start + turn) + "deg)" },
          { transform: "rotateY(" + end + "deg)" },
        ],
        { duration: 440, easing: "cubic-bezier(.22,.7,.25,1)" },
      );
      effect.onfinish = () => flip.classList.remove("turning");
    } else {
      flip.classList.remove("turning");
    }
    stage.querySelector("[data-act-time]").textContent = time;
    stage.querySelector("[data-act-name]").textContent = name;
    stage.querySelector("[data-act-copy]").textContent = copy;
    stage.querySelector("[data-act-index]").textContent =
      "0" + (index + 1) + " / 04";
    arm.style.transform = "rotate(" + hand + "deg)";
    if (!prefersStill()) {
      velocity += direction * 90;
      card.getAnimations().forEach((a) => a.cancel());
      card.animate(
        [
          { transform: "translateY(9%)", opacity: 0.2 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        { duration: 260, easing: "cubic-bezier(.16,1,.3,1)" },
      );
    }
  }
  stage
    .querySelector("[data-act-prev]")
    .addEventListener("click", () => change(-1));
  stage
    .querySelector("[data-act-next]")
    .addEventListener("click", () => change(1));
  key.addEventListener("click", (event) => {
    if (!suppressClick || event.detail === 0) change(1);
    suppressClick = false;
  });
  key.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = false;
    drag = { id: e.pointerId, x: e.clientX, angle, dx: 0 };
    key.setPointerCapture(e.pointerId);
  });
  key.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    drag.dx = e.clientX - drag.x;
    if (prefersStill()) return;
    angle = Math.max(-28, Math.min(28, drag.angle - drag.dx * 0.19));
    velocity = 0;
    artwork.style.transform = "rotate(" + angle + "deg)";
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = drag.dx;
    drag = null;
    if (Math.abs(dx) > 18) {
      suppressClick = e.type === "pointerup";
      if (e.type === "pointerup") change(dx < 0 ? 1 : -1);
    }
  }
  key.addEventListener("pointerup", release);
  key.addEventListener("pointercancel", release);
  key.addEventListener("lostpointercapture", release);
  stageClock(stage, (t, delta) => {
    if (drag || prefersStill()) return;
    const dt = Math.min(0.033, delta),
      target = Math.sin(t * 1.1) * 5.5;
    velocity += ((target - angle) * 100 - velocity * 10) * dt;
    angle += velocity * dt;
    artwork.style.transform = "rotate(" + angle.toFixed(2) + "deg)";
  });
}

function setupReveals() {
  const nodes = [
    ...document.querySelectorAll(
      ".evening h2,.frame,.fact-band>div,.edition-card,.film-entry,.guest-photo,.guest-copy dl>div,.key-salon,.event",
    ),
  ];
  const seen = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry, i) => {
        if (!entry.isIntersecting) return;
        seen.unobserve(entry.target);
        if (prefersStill()) return;
        const isPhoto = entry.target.matches(
          ".frame,.guest-photo,.edition-card",
        );
        const from = isPhoto
          ? {
              clipPath: "inset(0 0 15% 0)",
              transform: "translateY(4%)",
              opacity: 0.55,
            }
          : { transform: "translateY(12px)", opacity: 0.4 };
        entry.target.animate(
          [
            from,
            { clipPath: "inset(0)", transform: "translateY(0)", opacity: 1 },
          ],
          {
            duration: isPhoto ? 650 : 380,
            delay: Math.min(i, 4) * 38,
            easing: "cubic-bezier(.16,1,.3,1)",
            fill: "backwards",
          },
        );
      });
    },
    { threshold: 0.12 },
  );
  nodes.forEach((n) => seen.observe(n));
  const crawl = document.querySelector(".casting");
  if (crawl) {
    const obs = new IntersectionObserver(([e]) =>
      crawl.classList.toggle("offstage", !e.isIntersecting),
    );
    obs.observe(crawl);
  }
}
setupLetter();
const stage = document.querySelector("[data-stage]");
if (stage?.dataset.stage === "ruby") setupWheel(stage);
if (stage?.dataset.stage === "print") setupEdit(stage);
if (stage?.dataset.stage === "key") setupKey(stage);
setupReveals();

function setupSupportingMedia() {
  const photo = document.querySelector(".guest-photo");
  if (photo) {
    const print = photo.querySelector("img");
    photo.addEventListener("pointermove", (event) => {
      if (!finePointer.matches || prefersStill()) return;
      const rect = photo.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      print.style.transform =
        "perspective(900px) rotateY(" +
        x * 7 +
        "deg) rotateX(" +
        -y * 5 +
        "deg)";
    });
    const reset = () => print.style.removeProperty("transform");
    photo.addEventListener("pointerleave", reset);
    document.addEventListener("sujetmotion", reset);
  }
  document.querySelectorAll(".film-entry").forEach((entry) => {
    const film = entry.querySelector("video");
    const clock = entry.querySelector(".page-meta");
    const durationLabel = clock.textContent;
    const bar = document.createElement("i");
    bar.className = "film-position";
    bar.setAttribute("aria-hidden", "true");
    entry.querySelector(".film-player").append(bar);
    film.addEventListener("timeupdate", () => {
      const t = Math.floor(film.currentTime);
      const position =
        String(Math.floor(t / 60)).padStart(2, "0") +
        ":" +
        String(t % 60).padStart(2, "0");
      clock.textContent = position + " / " + durationLabel;
      if (Number.isFinite(film.duration))
        bar.style.transform =
          "scaleX(" + film.currentTime / film.duration + ")";
    });
  });
}
setupSupportingMedia();
