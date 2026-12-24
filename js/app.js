// Snake on a 15 by 15 plate. The first swipe or arrow starts the run, and the snake is drawn as the blocks of the category picture.
(() => {
  "use strict";
  const STORAGE_KEY = "snake_v2", SIZE = 15, GOALS = [5, 10, 20, 35, 50, 75, 100, 130, 160, 200];
  const STEP = { slow: 215, normal: 155, fast: 112 }, WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const $ = id => document.getElementById(id), root = document.documentElement;
  const i18n = window.i18n, t = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), i18n.t(key));

  const snakeStages = new Set();
  function trackSnakeStage(name) {
    if (snakeStages.has(name) || typeof gtag !== "function") return;
    snakeStages.add(name);
    gtag("event", name, { event_category: "snake" });
  }

  const load = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch (_) { return {}; } };
  const saved = { mode: "walls", speed: "normal", sound: false, best: {}, ...load() };
  if (!["walls", "open", "blocks"].includes(saved.mode)) saved.mode = "walls";
  if (!STEP[saved.speed]) saved.speed = "normal";
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (_) { /* storage is off */ } };
  const bestKey = () => `${saved.mode}-${saved.speed}`;

  // The rules. Everything counts in steps, so a pause never eats into the time of a golden apple.
  const same = (a, b) => a.x === b.x && a.y === b.y;
  let game;
  function newGame() {
    const snake = [7, 6, 5].map(x => ({ x, y: 3 }));
    game = { phase: "ready", snake, before: snake, way: WAYS.right, turns: [], apple: { x: 11, y: 3 }, gold: null, scissors: null, blocks: [], bumps: [], cut: [], score: 0, apples: 0, moves: 0, cuts: 0, nextCut: 15, clock: 0, held: false, reason: "", record: false };
    render();
  }
  function freeCell(fits = () => true) {
    const taken = [...game.snake, game.apple, game.gold, game.scissors, ...game.blocks].filter(Boolean), free = [];
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (!taken.some(item => same(item, { x, y })) && fits(x, y)) free.push({ x, y });
    return free[Math.floor(Math.random() * free.length)] || null;
  }
  function addBlock() {
    const head = game.snake[0];
    // Two free squares around every block, so blocks can never close off a part of the plate.
    const spot = freeCell((x, y) => x > 0 && y > 0 && x < SIZE - 1 && y < SIZE - 1 && Math.abs(x - head.x) + Math.abs(y - head.y) > 4 && game.blocks.every(block => Math.max(Math.abs(block.x - x), Math.abs(block.y - y)) > 2));
    if (spot) game.blocks.push(spot);
  }
  const stepTime = () => STEP[saved.speed] * (1 - Math.min(game.apples, 60) * 0.005);

  function crash(cell) {
    if (saved.mode !== "open" && (cell.x < 0 || cell.y < 0 || cell.x >= SIZE || cell.y >= SIZE)) return "wall";
    if (game.blocks.some(block => same(block, cell))) return "block";
    const grows = same(cell, game.apple) || (game.gold && same(cell, game.gold));
    return (grows ? game.snake : game.snake.slice(0, -1)).some(part => same(part, cell)) ? "tail" : "";
  }
  function step() {
    const next = way => {
      const cell = { x: game.snake[0].x + way[0], y: game.snake[0].y + way[1] };
      return saved.mode === "open" ? { x: (cell.x + SIZE) % SIZE, y: (cell.y + SIZE) % SIZE } : cell;
    };
    if (game.turns.length) game.way = game.turns.shift();
    const cell = next(game.way), hit = crash(cell);
    if (hit) {
      // One extra beat before a crash leaves room for a late turn.
      if (!game.held) { game.held = true; return; }
      finish(hit);
      return;
    }
    game.held = false;
    game.before = game.snake;
    game.snake = [cell, ...game.snake];
    game.moves++;
    if (game.moves === 1) trackSnakeStage("snake_progress");
    game.bumps = game.bumps.map(place => place + 1).filter(place => place < game.snake.length);
    const gold = game.gold && same(cell, game.gold);
    if (gold || same(cell, game.apple)) {
      game.score += gold ? 3 : 1;
      game.apples++;
      game.bumps.push(0);
      sound(gold ? 880 : 620);
      if (gold) game.gold = null;
      else game.apple = freeCell();
      if (!game.apple) { finish("full"); return; }
      if (game.apples % 5 === 0 && !game.gold) { game.gold = freeCell(); if (game.gold) game.gold.left = 45; }
      // Scissors come after 15, 35, 60, 90 apples and so on, so the snake still gets longer over a run.
      if (game.apples === game.nextCut) { game.cuts++; game.nextCut += 15 + 5 * game.cuts; game.scissors = freeCell(); if (game.scissors) game.scissors.left = 60; }
      if (saved.mode === "blocks" && game.apples % 4 === 0) addBlock();
    } else game.snake.pop();
    if (game.scissors && same(cell, game.scissors)) {
      const keep = Math.max(3, Math.ceil(game.snake.length / 2));
      game.cut = game.snake.slice(keep).map(part => ({ ...part, left: 1 }));
      game.snake = game.snake.slice(0, keep);
      game.scissors = null;
      sound(330);
    }
    for (const name of ["gold", "scissors"]) if (game[name] && --game[name].left <= 0) game[name] = null;
    status();
  }
  function finish(reason) {
    game.phase = "over";
    game.reason = reason;
    game.record = game.score > (saved.best[bestKey()] || 0);
    if (game.record) saved.best[bestKey()] = game.score;
    save();
    sound(150, 0.28);
    navigator.vibrate?.(60);
    render();
    trackSnakeStage("snake_complete");
  }

  function turn(name) {
    const way = WAYS[name];
    if (game.phase === "ready") {
      if (name === "left") game.snake = game.before = [...game.snake].reverse();
      game.way = way;
      game.phase = "running";
      lastFrame = 0;
      trackSnakeStage("snake_start");
      render();
      return;
    }
    if (game.phase === "paused") setPause(false);
    if (game.phase !== "running" || game.turns.length > 1) return;
    const last = game.turns.at(-1) || game.way;
    if (way[0] === last[0] && way[1] === last[1] || way[0] === -last[0] && way[1] === -last[1]) return;
    game.turns.push(way);
  }
  function setPause(on) {
    if (game.phase !== (on ? "running" : "paused")) return;
    game.phase = on ? "paused" : "running";
    lastFrame = 0;
    render();
  }

  let audio;
  function sound(pitch, length = 0.09) {
    if (!saved.sound) return;
    try {
      audio = audio || new AudioContext();
      const tone = audio.createOscillator(), volume = audio.createGain();
      tone.type = "triangle";
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.12, audio.currentTime);
      volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
      tone.connect(volume).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + length);
    } catch (_) { /* no sound on this device */ }
  }

  // Drawing: every piece is a block with a lit top and a darker front.
  const canvas = $("game-canvas"), pen = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  let cell = 20, lastFrame = 0;
  function resize() {
    const width = canvas.clientWidth, ratio = Math.min(devicePixelRatio || 1, 3);
    if (!width) return;
    canvas.width = canvas.height = Math.round(width * ratio);
    cell = canvas.width / SIZE;
  }
  function block(x, y, top, front, size = 1) {
    const side = cell * 0.9 * size, left = x * cell + (cell - side) / 2, up = y * cell + (cell - side) / 2, deep = side * 0.24, round = side * 0.2;
    pen.fillStyle = front;
    pen.beginPath(); pen.roundRect(left, up, side, side, round); pen.fill();
    pen.fillStyle = top;
    pen.beginPath(); pen.roundRect(left, up, side, side - deep, round); pen.fill();
  }
  function draw() {
    const dark = root.dataset.theme === "dark", part = game.phase === "ready" ? 1 : Math.min(1, game.clock / stepTime());
    pen.fillStyle = dark ? "#1D2B36" : "#FFFFFF";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = dark ? "#24343F" : "#EDF3F7";
    for (let y = 0; y < SIZE; y++) for (let x = y % 2; x < SIZE; x += 2) pen.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
    for (const item of game.blocks) block(item.x, item.y, "#8FA2AF", "#566874");
    const beat = calm.matches ? 1 : 1 + Math.sin(performance.now() / 190) * 0.05;
    if (game.apple) fruit(game.apple, "#FF6B52", "#B8301B", 0.86 * beat);
    if (game.gold && (game.gold.left > 12 || game.gold.left % 2)) fruit(game.gold, "#FFD54A", "#B98700", 0.98 * beat, true);
    if (game.scissors && (game.scissors.left > 12 || game.scissors.left % 2)) {
      block(game.scissors.x, game.scissors.y, "#D9E8FF", "#6C8FC4", 1);
      pen.font = `${cell * 0.56}px sans-serif`;
      pen.textAlign = "center"; pen.textBaseline = "middle";
      pen.fillStyle = "#14233A";
      pen.fillText("✂\uFE0F", (game.scissors.x + 0.5) * cell, (game.scissors.y + 0.46) * cell);
    }
    for (const item of game.cut) { pen.globalAlpha = item.left; block(item.x, item.y, "#7ED9A4", "#1E9E5A", item.left); }
    pen.globalAlpha = 1;
    // Between two steps every part slides from its last square to the new one.
    for (let index = game.snake.length - 1; index >= 0; index--) {
      const to = game.snake[index], from = game.before[index] || game.before.at(-1) || to, jump = Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > 1;
      const x = jump ? to.x : from.x + (to.x - from.x) * part, y = jump ? to.y : from.y + (to.y - from.y) * part;
      const size = game.bumps.includes(index) ? 1.1 : index === game.snake.length - 1 ? 0.8 : 1;
      if (index) block(x, y, index % 2 ? "#FFD95E" : "#5CCB8B", index % 2 ? "#C79300" : "#1A8A4E", size);
      else head(x, y);
    }
  }
  function fruit(place, top, front, size, shine) {
    block(place.x, place.y, top, front, size);
    const x = (place.x + 0.5) * cell, y = (place.y + 0.12) * cell;
    pen.fillStyle = shine ? "#FFFFFF" : "#1E9E5A";
    pen.beginPath(); pen.ellipse(x + cell * 0.1, y, cell * 0.17, cell * 0.08, -0.5, 0, Math.PI * 2); pen.fill();
  }
  function head(x, y) {
    const [dx, dy] = game.way, middleX = (x + 0.5) * cell, middleY = (y + 0.44) * cell, over = game.phase === "over" && game.reason !== "full";
    pen.fillStyle = "#E2442B";
    if (game.moves % 6 < 2 && !over) pen.fillRect(middleX + dx * cell * 0.52 - cell * 0.05, middleY + dy * cell * 0.52 - cell * 0.05, cell * (0.1 + Math.abs(dx) * 0.14), cell * (0.1 + Math.abs(dy) * 0.14));
    block(x, y, "#2FB36B", "#12703E", 1.12);
    for (const side of [-1, 1]) {
      const eyeX = middleX + dx * cell * 0.14 + dy * side * cell * 0.23, eyeY = middleY + dy * cell * 0.14 + dx * side * cell * 0.23;
      pen.fillStyle = "#FFFFFF";
      pen.beginPath(); pen.arc(eyeX, eyeY, cell * 0.17, 0, Math.PI * 2); pen.fill();
      pen.fillStyle = pen.strokeStyle = "#14233A";
      if (over) {
        pen.lineWidth = cell * 0.06;
        const arm = cell * 0.09;
        pen.beginPath(); pen.moveTo(eyeX - arm, eyeY - arm); pen.lineTo(eyeX + arm, eyeY + arm); pen.moveTo(eyeX + arm, eyeY - arm); pen.lineTo(eyeX - arm, eyeY + arm); pen.stroke();
      } else { pen.beginPath(); pen.arc(eyeX + dx * cell * 0.06, eyeY + dy * cell * 0.06, cell * 0.09, 0, Math.PI * 2); pen.fill(); }
    }
  }
  function frame(now) {
    const passed = lastFrame ? Math.min(now - lastFrame, 100) : 0;
    lastFrame = now;
    if (game.phase === "running") {
      game.clock += passed;
      while (game.phase === "running" && game.clock >= stepTime()) { game.clock -= stepTime(); step(); }
    }
    game.cut = game.cut.map(item => ({ ...item, left: item.left - passed / 500 })).filter(item => item.left > 0);
    if (game.held) { const clock = game.clock; game.clock = Infinity; draw(); game.clock = clock; } else draw();
    requestAnimationFrame(frame);
  }

  // Words and buttons around the plate.
  const nextGoal = () => GOALS.find(goal => goal > game.score) || (Math.floor(game.score / 50) + 1) * 50;
  function status() {
    const goal = nextGoal();
    $("hud-score").textContent = game.score;
    $("goal").textContent = t("play.goal", { n: goal });
    $("goalBar").style.width = `${Math.min(100, game.score / goal * 100)}%`;
    $("bestScore").textContent = t("play.best", { n: Math.max(saved.best[bestKey()] || 0, game.score) });
  }
  function render() {
    const over = game.phase === "over", ready = game.phase === "ready", paused = game.phase === "paused";
    status();
    document.querySelectorAll("#modes button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === saved.mode)));
    document.querySelectorAll("#speeds button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.speed === saved.speed)));
    $("ready").hidden = !ready;
    $("startText").textContent = t(matchMedia("(pointer: coarse)").matches ? "play.touch" : "play.keys");
    $("ruleText").textContent = `${t("rule.aim")}\n${t(`rule.${saved.mode}`)}`;
    $("paused").hidden = !paused;
    $("result").hidden = !over;
    $("stage").classList.toggle("over", over);
    $("btn-pause").disabled = ready || over;
    $("btn-pause").textContent = paused ? "▶" : "❚❚";
    $("btn-pause").setAttribute("aria-label", t(paused ? "play.resume" : "play.pause"));
    $("soundBtn").textContent = saved.sound ? "🔊" : "🔇";
    $("soundBtn").setAttribute("aria-pressed", String(saved.sound));
    if (!over) return;
    const goal = nextGoal();
    $("resultTitle").textContent = t(`end.${game.reason}`);
    $("resultScore").textContent = t("end.score", { n: game.score });
    $("resultNote").textContent = game.record ? t("end.record") : !game.score ? t("play.goal", { n: goal }) : t("end.toGoal", { n: goal - game.score, g: goal });
    $("resultTip").textContent = game.reason === "full" ? "" : t(`tip.${game.reason}`);
    $("share-status").textContent = "";
    $("after").hidden = false;
  }

  async function shareScore() {
    const url = `https://dopabrain.com/snake-game/?lang=${i18n.currentLang}`, text = t("share.text", { n: game.score });
    const native = async () => { if (!navigator.share) return false; await navigator.share({ title: t("app.title"), text, url }); return true; };
    const copy = async () => { try { await navigator.clipboard.writeText(`${text}\n${url}`); $("share-status").textContent = t("share.copied"); return true; } catch (_) { return false; } };
    try {
      const done = matchMedia("(pointer: coarse)").matches ? await native() || await copy() : await copy() || await native();
      if (done) trackSnakeStage("snake_share"); else $("share-status").textContent = t("share.error");
    } catch (error) {
      if (error.name !== "AbortError") $("share-status").textContent = t("share.error");
    }
  }

  const themeIcon = () => { $("themeToggle").textContent = root.dataset.theme === "light" ? "🌙" : "☀️"; };
  try { root.dataset.theme = localStorage.getItem("theme") || root.dataset.theme; } catch (_) { /* storage is off */ }
  themeIcon();
  $("themeToggle").addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (_) { /* storage is off */ }
    themeIcon();
  });
  const menu = $("langMenu");
  const openMenu = show => { menu.hidden = !show; $("langBtn").setAttribute("aria-expanded", String(show)); if (show) setPause(true); };
  $("langBtn").addEventListener("click", () => openMenu(menu.hidden));
  document.addEventListener("click", event => { if (!event.target.closest(".sn-lang")) openMenu(false); });
  function syncLanguage() {
    document.querySelectorAll(".related-card").forEach(link => { link.href = `${link.pathname}?lang=${i18n.currentLang}`; });
    render();
  }
  menu.querySelectorAll("button").forEach(button => button.addEventListener("click", async () => {
    await i18n.setLanguage(button.dataset.lang);
    openMenu(false);
    $("langBtn").focus();
    syncLanguage();
  }));

  const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !menu.hidden) { openMenu(false); $("langBtn").focus(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || !menu.hidden) return;
    const way = KEYS[event.code];
    if (way && game.phase !== "over") { event.preventDefault(); if (!event.repeat) turn(way); }
    else if (event.code === "Space" && !event.target.closest("a, button") && game.phase !== "ready") {
      event.preventDefault();
      if (game.phase === "over") newGame(); else setPause(game.phase === "running");
    }
  });
  const stage = $("stage");
  let touch = null;
  stage.addEventListener("pointerdown", event => { touch = { x: event.clientX, y: event.clientY, id: event.pointerId }; });
  stage.addEventListener("pointermove", event => {
    if (!touch || touch.id !== event.pointerId || game.phase === "over") return;
    const dx = event.clientX - touch.x, dy = event.clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    touch.x = event.clientX;
    touch.y = event.clientY;
    turn(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up");
  });
  addEventListener("pointerup", () => { touch = null; });
  addEventListener("pointercancel", () => { touch = null; });
  $("pad").addEventListener("pointerdown", event => { const button = event.target.closest("button"); if (button) turn(button.dataset.way); });
  // Screen readers and switches click without a pointer.
  $("pad").addEventListener("click", event => { const button = event.target.closest("button"); if (button && event.detail === 0) turn(button.dataset.way); });
  $("modes").addEventListener("click", event => { const button = event.target.closest("button"); if (button) { saved.mode = button.dataset.mode; save(); newGame(); } });
  $("speeds").addEventListener("click", event => { const button = event.target.closest("button"); if (button) { saved.speed = button.dataset.speed; save(); render(); } });
  $("btn-pause").addEventListener("click", () => setPause(game.phase === "running"));
  $("btn-resume").addEventListener("click", () => { setPause(false); $("stage").focus({ preventScroll: true }); });
  // The pressed button disappears, so the plate takes the focus and Space keeps working.
  $("btn-retry").addEventListener("click", () => { newGame(); $("stage").focus({ preventScroll: true }); });
  $("sendBtn").addEventListener("click", shareScore);
  $("soundBtn").addEventListener("click", () => { saved.sound = !saved.sound; save(); render(); sound(620); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) setPause(true); });
  document.addEventListener("click", event => { if (event.target.closest(".related-card")) trackSnakeStage("snake_related_click"); });
  new ResizeObserver(resize).observe(canvas);
  window.game = { get state() { return game; }, get score() { return game.score; }, get phase() { return game.phase; }, step };

  i18n.init().then(() => {
    newGame();
    syncLanguage();
    resize();
    requestAnimationFrame(frame);
    trackSnakeStage("snake_view");
  }).finally(() => $("app-loader").remove());
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
