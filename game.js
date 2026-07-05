const guideCanvas = document.querySelector("#guideCanvas");
const drawCanvas = document.querySelector("#drawCanvas");
const guide = guideCanvas.getContext("2d");
const draw = drawCanvas.getContext("2d");
const levelInput = document.querySelector("#levelInput");
const levelLabel = document.querySelector("#levelLabel");
const scoreLabel = document.querySelector("#scoreLabel");
const timerLabel = document.querySelector("#timerLabel");
const streakLabel = document.querySelector("#streakLabel");
const modeLabel = document.querySelector("#modeLabel");
const promptLabel = document.querySelector("#promptLabel");
const targetLabel = document.querySelector("#targetLabel");
const ruleLabel = document.querySelector("#ruleLabel");
const blinkOverlay = document.querySelector("#blinkOverlay");
const voteBoard = document.querySelector("#voteBoard");
const notebookBoard = document.querySelector("#notebookBoard");
const voteTemplate = document.querySelector("#voteTemplate");
const notebookTemplate = document.querySelector("#notebookTemplate");
const focusLength = document.querySelector("#focusLength");
const focusLengthLabel = document.querySelector("#focusLengthLabel");
const tournamentLabel = document.querySelector("#tournamentLabel");
const resultDialog = document.querySelector("#resultDialog");
const resultImage = document.querySelector("#resultImage");
const resultTitle = document.querySelector("#resultTitle");
const resultText = document.querySelector("#resultText");
const resultScore = document.querySelector("#resultScore");
const resultAccuracy = document.querySelector("#resultAccuracy");
const resultLevel = document.querySelector("#resultLevel");

const doodleNames = ["ghost", "star", "flower", "rainbow", "mug", "rocket", "envelope", "egg", "bunny", "cloud"];
const tournamentNames = ["Cute doodle cup", "Notebook stars", "Focus break league", "Family vote board", "Tiny monster jam"];
const voteStorageKey = "doodleVotesHonest";
const notebookStorageKey = "doodleNotebookHonest";

const state = {
  level: 1,
  difficulty: "calm",
  mode: "trace",
  color: "#212121",
  brush: 8,
  drawing: false,
  paths: [],
  currentPath: [],
  guidePoints: [],
  guideNames: [],
  score: 0,
  accuracy: 0,
  coverage: 0,
  streak: Number(localStorage.getItem("doodleStreak") || 0),
  seconds: 120,
  remaining: 120,
  timer: null,
  tournament: 0,
  lastResult: null,
  submissions: JSON.parse(localStorage.getItem(voteStorageKey) || "[]"),
  notebook: JSON.parse(localStorage.getItem(notebookStorageKey) || "[]")
};

function seeded(level) {
  let seed = level * 104729 + 97;
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

function levelConfig(level) {
  const rand = seeded(level);
  const baseCount = 1 + Math.floor((level - 1) / 12);
  const difficultyBoost = state.difficulty === "boss" ? 2 : state.difficulty === "tricky" ? 1 : 0;
  const count = Math.min(10, baseCount + difficultyBoost);
  const tolerance = state.difficulty === "boss" ? 22 : state.difficulty === "tricky" ? 31 : 43;
  const memoryTime = Math.max(1800, 5000 - level * 12);
  const names = [];
  for (let i = 0; i < count; i += 1) {
    names.push(doodleNames[(level + i * 3 + Math.floor(rand() * doodleNames.length)) % doodleNames.length]);
  }
  return { count, tolerance, memoryTime, names, rand };
}

function layoutSlots(count) {
  if (count === 1) return [[450, 315, 2.25]];
  if (count === 2) return [[300, 315, 1.65], [610, 315, 1.65]];
  if (count <= 4) return [[265, 215, 1.28], [635, 215, 1.28], [270, 440, 1.28], [635, 440, 1.28]].slice(0, count);
  if (count <= 6) return [[185, 190, 1.05], [450, 180, 1.05], [715, 190, 1.05], [205, 430, 1.05], [455, 445, 1.05], [705, 430, 1.05]].slice(0, count);
  const slots = [];
  for (let i = 0; i < count; i += 1) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    slots.push([105 + col * 172, 185 + row * 245, 0.82]);
  }
  return slots;
}

function clearCanvas(ctx) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function clearDrawing() {
  state.paths = [];
  state.currentPath = [];
  state.score = 0;
  state.accuracy = 0;
  state.coverage = 0;
  clearCanvas(draw);
  updateScoreLabels();
}

function changeLevel(level) {
  state.level = Math.max(1, Math.min(500, level));
  clearInterval(state.timer);
  state.remaining = state.seconds;
  blinkOverlay.classList.add("hidden");
  clearDrawing();
  syncControls();
  renderGuide();
}

function renderGuide() {
  const config = levelConfig(state.level);
  const slots = layoutSlots(config.count);
  state.guidePoints = [];
  state.guideNames = config.names;
  clearCanvas(guide);

  guide.lineCap = "round";
  guide.lineJoin = "round";
  guide.strokeStyle = state.mode === "free" ? "rgba(32, 33, 36, 0.2)" : "rgba(32, 33, 36, 0.82)";
  guide.fillStyle = "rgba(255, 255, 255, 0.75)";
  guide.lineWidth = state.difficulty === "boss" ? 6 : 8;

  slots.forEach((slot, index) => {
    const drawFn = doodles[config.names[index]];
    drawFn(guide, slot[0], slot[1], slot[2], state.guidePoints, state.mode === "free");
  });

  if (state.mode !== "free") {
    guide.setLineDash([2, 15]);
    guide.strokeStyle = "rgba(93, 124, 230, 0.38)";
    guide.lineWidth = state.difficulty === "boss" ? 3 : 4;
    slots.forEach((slot, index) => doodles[config.names[index]](guide, slot[0], slot[1], slot[2], [], true));
    guide.setLineDash([]);
  }

  levelLabel.textContent = `Level ${state.level}`;
  modeLabel.textContent = modeName(state.mode);
  promptLabel.textContent = promptFor(config);
  targetLabel.textContent = `${config.count} doodle${config.count === 1 ? "" : "s"}`;
  ruleLabel.textContent = ruleForMode(config);
}

function promptFor(config) {
  if (state.mode === "free") return "Fill the page with your own cute doodles.";
  if (config.count === 1) return `Trace the ${config.names[0]}.`;
  if (config.count < 5) return `Trace ${config.count} cute doodles.`;
  return "Trace the whole doodle page.";
}

function ruleForMode(config) {
  if (state.mode === "memory") return `Guide hides after ${(config.memoryTime / 1000).toFixed(1)}s`;
  if (state.mode === "mirror") return "Your pen mirrors left and right";
  if (state.mode === "free") return "No tracing, just make art";
  return "Stay close to the black lines";
}

function line(ctx, pts, store, close = false) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
  ctx.stroke();
  for (let i = 1; i < pts.length; i += 1) sampleLine(pts[i - 1], pts[i], store);
  if (close) sampleLine(pts[pts.length - 1], pts[0], store);
}

function quad(ctx, a, b, c, store) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]);
  ctx.stroke();
  let prev = a;
  for (let i = 1; i <= 22; i += 1) {
    const t = i / 22;
    const x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0];
    const y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1];
    sampleLine(prev, [x, y], store);
    prev = [x, y];
  }
}

function ellipse(ctx, x, y, rx, ry, store, start = 0, end = Math.PI * 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, start, end);
  ctx.stroke();
  let prev = [x + Math.cos(start) * rx, y + Math.sin(start) * ry];
  const steps = 48;
  for (let i = 1; i <= steps; i += 1) {
    const t = start + (end - start) * (i / steps);
    const next = [x + Math.cos(t) * rx, y + Math.sin(t) * ry];
    sampleLine(prev, next, store);
    prev = next;
  }
}

function sampleLine(a, b, store) {
  if (!store) return;
  const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const steps = Math.max(2, Math.ceil(distance / 8));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    store.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
}

function point(x, y, cx, cy, s) {
  return [cx + x * s, cy + y * s];
}

function localPts(cx, cy, s, pts) {
  return pts.map(([x, y]) => point(x, y, cx, cy, s));
}

const doodles = {
  ghost(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    quad(ctx, point(-42, 45, cx, cy, s), point(-58, -52, cx, cy, s), point(0, -64, cx, cy, s), store);
    quad(ctx, point(0, -64, cx, cy, s), point(58, -52, cx, cy, s), point(42, 45, cx, cy, s), store);
    line(ctx, localPts(cx, cy, s, [[42, 45], [25, 34], [10, 48], [-6, 35], [-23, 48], [-42, 45]]), store);
    ellipse(ctx, cx - 18 * s, cy - 18 * s, 5 * s, 10 * s, store);
    ellipse(ctx, cx + 18 * s, cy - 18 * s, 5 * s, 10 * s, store);
    quad(ctx, point(-15, 12, cx, cy, s), point(0, 24, cx, cy, s), point(15, 12, cx, cy, s), store);
    ctx.globalAlpha = 1;
  },
  star(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    const pts = [];
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 ? 24 : 58;
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / 10;
      pts.push([cx + Math.cos(a) * r * s, cy + Math.sin(a) * r * s]);
    }
    line(ctx, pts, store, true);
    quad(ctx, point(-16, -4, cx, cy, s), point(-6, 6, cx, cy, s), point(3, -4, cx, cy, s), store);
    quad(ctx, point(12, -4, cx, cy, s), point(21, 6, cx, cy, s), point(30, -4, cx, cy, s), store);
    ctx.globalAlpha = 1;
  },
  flower(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    for (let i = 0; i < 8; i += 1) {
      const a = (Math.PI * 2 * i) / 8;
      ellipse(ctx, cx + Math.cos(a) * 34 * s, cy + Math.sin(a) * 34 * s, 14 * s, 28 * s, store, a - 1.2, a + 1.2);
    }
    ellipse(ctx, cx, cy, 18 * s, 18 * s, store);
    line(ctx, localPts(cx, cy, s, [[0, 18], [0, 80]]), store);
    quad(ctx, point(0, 50, cx, cy, s), point(-36, 42, cx, cy, s), point(-34, 68, cx, cy, s), store);
    ctx.globalAlpha = 1;
  },
  rainbow(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    for (let i = 0; i < 4; i += 1) {
      ellipse(ctx, cx, cy + 48 * s, (82 - i * 15) * s, (70 - i * 12) * s, store, Math.PI, Math.PI * 2);
    }
    doodles.cloud(ctx, cx - 82 * s, cy + 48 * s, s * 0.55, store, faint);
    doodles.cloud(ctx, cx + 82 * s, cy + 48 * s, s * 0.55, store, faint);
    ctx.globalAlpha = 1;
  },
  mug(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    line(ctx, localPts(cx, cy, s, [[-45, -45], [30, -45], [30, 45], [-34, 45], [-45, -45]]), store);
    ellipse(ctx, cx - 7 * s, cy - 45 * s, 38 * s, 12 * s, store, 0, Math.PI * 2);
    ellipse(ctx, cx + 45 * s, cy - 4 * s, 17 * s, 24 * s, store, -Math.PI / 2, Math.PI / 2);
    line(ctx, localPts(cx, cy, s, [[-12, 2], [0, 18], [18, -2]]), store);
    ctx.globalAlpha = 1;
  },
  rocket(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    line(ctx, localPts(cx, cy, s, [[-18, 42], [-34, 65], [-24, 24], [-45, 5], [-22, -2], [-8, -56], [12, -70], [28, -52], [34, 2], [56, 9], [34, 25], [26, 65], [8, 42]]), store, true);
    ellipse(ctx, cx + 6 * s, cy - 25 * s, 12 * s, 12 * s, store);
    line(ctx, localPts(cx, cy, s, [[-5, 45], [0, 76], [12, 45]]), store);
    ctx.globalAlpha = 1;
  },
  envelope(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    line(ctx, localPts(cx, cy, s, [[-70, -38], [70, -38], [70, 42], [-70, 42], [-70, -38]]), store);
    line(ctx, localPts(cx, cy, s, [[-70, -38], [0, 14], [70, -38]]), store);
    line(ctx, localPts(cx, cy, s, [[-70, 42], [-16, 0], [0, 14], [16, 0], [70, 42]]), store);
    ellipse(ctx, cx, cy + 8 * s, 16 * s, 14 * s, store);
    ctx.globalAlpha = 1;
  },
  egg(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    ellipse(ctx, cx, cy, 54 * s, 70 * s, store);
    line(ctx, localPts(cx, cy, s, [[-43, 10], [-22, -5], [0, 14], [23, -6], [44, 12]]), store);
    ellipse(ctx, cx - 16 * s, cy - 24 * s, 5 * s, 8 * s, store);
    ellipse(ctx, cx + 16 * s, cy - 24 * s, 5 * s, 8 * s, store);
    ctx.globalAlpha = 1;
  },
  bunny(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    ellipse(ctx, cx - 28 * s, cy - 50 * s, 15 * s, 50 * s, store, -0.2, Math.PI * 1.25);
    ellipse(ctx, cx + 18 * s, cy - 54 * s, 13 * s, 54 * s, store, -0.05, Math.PI * 1.15);
    ellipse(ctx, cx, cy + 8 * s, 58 * s, 42 * s, store);
    ellipse(ctx, cx - 18 * s, cy, 4 * s, 7 * s, store);
    ellipse(ctx, cx + 18 * s, cy, 4 * s, 7 * s, store);
    quad(ctx, point(-8, 14, cx, cy, s), point(0, 22, cx, cy, s), point(8, 14, cx, cy, s), store);
    line(ctx, localPts(cx, cy, s, [[-45, 18], [-72, 10], [-45, 26], [45, 18], [72, 10], [45, 26]]), store);
    ctx.globalAlpha = 1;
  },
  cloud(ctx, cx, cy, s, store, faint) {
    ctx.globalAlpha = faint ? 0.45 : 1;
    quad(ctx, point(-70, 20, cx, cy, s), point(-72, -16, cx, cy, s), point(-36, -16, cx, cy, s), store);
    quad(ctx, point(-36, -16, cx, cy, s), point(-20, -58, cx, cy, s), point(18, -25, cx, cy, s), store);
    quad(ctx, point(18, -25, cx, cy, s), point(45, -48, cx, cy, s), point(58, -12, cx, cy, s), store);
    quad(ctx, point(58, -12, cx, cy, s), point(86, 0, cx, cy, s), point(64, 25, cx, cy, s), store);
    line(ctx, localPts(cx, cy, s, [[64, 25], [-70, 20]]), store);
    ellipse(ctx, cx - 20 * s, cy + 2 * s, 4 * s, 7 * s, store);
    ellipse(ctx, cx + 18 * s, cy + 2 * s, 4 * s, 7 * s, store);
    quad(ctx, point(-12, 18, cx, cy, s), point(0, 28, cx, cy, s), point(14, 18, cx, cy, s), store);
    ctx.globalAlpha = 1;
  }
};

function redrawUserPaths() {
  clearCanvas(draw);
  state.paths.forEach((path) => {
    draw.strokeStyle = path.color;
    draw.lineWidth = path.brush;
    draw.lineCap = "round";
    draw.lineJoin = "round";
    line(draw, path.points, null);
  });
}

function modeName(mode) {
  return {
    trace: "Trace Quest",
    memory: "Memory Blink",
    mirror: "Mirror Move",
    free: "Best Doodle"
  }[mode];
}

function pointerPos(event) {
  const rect = drawCanvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * drawCanvas.width;
  const y = ((event.clientY - rect.top) / rect.height) * drawCanvas.height;
  if (state.mode === "mirror") return [drawCanvas.width - x, y];
  return [x, y];
}

function startDraw(event) {
  state.drawing = true;
  state.currentPath = [pointerPos(event)];
  drawCanvas.setPointerCapture(event.pointerId);
}

function moveDraw(event) {
  if (!state.drawing) return;
  const point = pointerPos(event);
  state.currentPath.push(point);
  draw.strokeStyle = state.color;
  draw.lineWidth = state.brush;
  draw.lineCap = "round";
  draw.lineJoin = "round";
  const points = state.currentPath;
  draw.beginPath();
  draw.moveTo(points[points.length - 2][0], points[points.length - 2][1]);
  draw.lineTo(point[0], point[1]);
  draw.stroke();
}

function endDraw() {
  if (!state.drawing) return;
  state.drawing = false;
  if (state.currentPath.length > 1) {
    state.paths.push({ points: state.currentPath, color: state.color, brush: state.brush });
  }
  state.currentPath = [];
  updateScore();
}

function updateScore() {
  const userPoints = state.paths.flatMap((path) => path.points);
  if (state.mode === "free") {
    state.accuracy = Math.min(100, Math.round(userPoints.length / 12));
    state.coverage = state.accuracy;
    state.score = state.accuracy;
  } else if (!userPoints.length) {
    state.score = 0;
    state.accuracy = 0;
    state.coverage = 0;
  } else {
    const tolerance = levelConfig(state.level).tolerance;
    let hits = 0;
    userPoints.forEach((point) => {
      if (nearestDistance(point, state.guidePoints) < tolerance) hits += 1;
    });
    const neatness = hits / userPoints.length;
    const coverage = coveredGuidePoints(userPoints, tolerance);
    state.accuracy = Math.round(neatness * 100);
    state.coverage = Math.round(coverage * 100);
    state.score = Math.round(neatness * 30 + coverage * 70);
  }
  updateScoreLabels();
}

function updateScoreLabels() {
  scoreLabel.textContent = `${Math.round(state.score)} pts`;
}

function nearestDistance(point, points) {
  let best = Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const dx = point[0] - points[i][0];
    const dy = point[1] - points[i][1];
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

function coveredGuidePoints(userPoints, tolerance) {
  let covered = 0;
  for (let i = 0; i < state.guidePoints.length; i += 5) {
    if (nearestDistance(state.guidePoints[i], userPoints) < tolerance) covered += 1;
  }
  return covered / Math.ceil(state.guidePoints.length / 5);
}

function startChallenge() {
  clearInterval(state.timer);
  state.remaining = state.seconds;
  clearDrawing();
  renderGuide();

  if (state.mode === "memory") {
    const memoryTime = levelConfig(state.level).memoryTime;
    blinkOverlay.classList.remove("hidden");
    setTimeout(() => {
      blinkOverlay.classList.add("hidden");
      clearCanvas(guide);
    }, memoryTime);
  } else {
    blinkOverlay.classList.add("hidden");
  }

  tickTimer();
  state.timer = setInterval(() => {
    state.remaining -= 1;
    tickTimer();
    if (state.remaining <= 0) finishRound();
  }, 1000);
}

function tickTimer() {
  const minutes = String(Math.floor(state.remaining / 60)).padStart(2, "0");
  const seconds = String(state.remaining % 60).padStart(2, "0");
  timerLabel.textContent = `${minutes}:${seconds}`;
}

function finishRound() {
  clearInterval(state.timer);
  updateScore();
  const image = makeResultImage();
  const passed = state.mode === "free" ? state.score >= 60 : state.score >= 75 && state.coverage >= 70;
  state.lastResult = {
    id: Date.now(),
    name: `${modeName(state.mode)} L${state.level}`,
    level: state.level,
    score: Math.round(state.score),
    accuracy: Math.round(state.accuracy),
    coverage: Math.round(state.coverage),
    image
  };

  if (passed) {
    state.streak += 1;
    localStorage.setItem("doodleStreak", String(state.streak));
  } else {
    state.streak = 0;
    localStorage.setItem("doodleStreak", "0");
  }
  syncControls();
  showResult(passed);
}

function showResult(passed) {
  const result = state.lastResult;
  resultImage.src = result.image;
  resultTitle.textContent = passed ? "Level cleared honestly" : "Not finished yet";
  resultText.textContent = passed
    ? "This result shows only your drawing, without the guide lines."
    : "This result shows only what you drew. Trace more of the doodle before submitting for a better score.";
  resultScore.textContent = `${result.score} pts`;
  resultAccuracy.textContent = `${result.accuracy}% line · ${result.coverage}% done`;
  resultLevel.textContent = `Level ${result.level}`;
  if (typeof resultDialog.showModal === "function") {
    resultDialog.showModal();
  } else {
    resultDialog.setAttribute("open", "");
  }
}

function makeResultImage() {
  const merged = document.createElement("canvas");
  merged.width = drawCanvas.width;
  merged.height = drawCanvas.height;
  const ctx = merged.getContext("2d");
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, merged.width, merged.height);
  ctx.drawImage(drawCanvas, 0, 0);
  return merged.toDataURL("image/png");
}

function saveNotebookFromResult() {
  if (!state.lastResult) return;
  const item = { ...state.lastResult, savedAt: new Date().toLocaleDateString() };
  state.notebook.unshift(item);
  state.notebook = state.notebook.slice(0, 24);
  localStorage.setItem(notebookStorageKey, JSON.stringify(state.notebook));
  renderNotebook();
}

function submitDoodle() {
  if (!state.lastResult) {
    updateScore();
    state.lastResult = {
      id: Date.now(),
      name: `${modeName(state.mode)} L${state.level}`,
      level: state.level,
      score: Math.round(state.score),
      accuracy: Math.round(state.accuracy),
      coverage: Math.round(state.coverage),
      image: makeResultImage()
    };
  }
  const item = { ...state.lastResult, id: Date.now(), votes: 0 };
  state.submissions.unshift(item);
  state.submissions = state.submissions.slice(0, 8);
  saveVotes();
  saveNotebookFromResult();
  renderVotes();
}

function saveVotes() {
  localStorage.setItem(voteStorageKey, JSON.stringify(state.submissions));
}

function renderVotes() {
  voteBoard.innerHTML = "";
  const items = state.submissions.length ? state.submissions : starterVotes();
  items.forEach((item) => {
    const card = voteTemplate.content.firstElementChild.cloneNode(true);
    card.querySelector("img").src = item.image;
    card.querySelector("strong").textContent = item.name;
    card.querySelector("span").textContent = `${item.score} pts · ${item.votes} votes`;
    card.querySelector("button").addEventListener("click", () => {
      item.votes += 1;
      if (!state.submissions.find((entry) => entry.id === item.id)) state.submissions.push(item);
      saveVotes();
      renderVotes();
    });
    voteBoard.appendChild(card);
  });
}

function renderNotebook() {
  notebookBoard.innerHTML = "";
  const items = state.notebook.length ? state.notebook : [];
  if (!items.length) {
    notebookBoard.innerHTML = '<p class="empty-note">Finished doodles will appear here.</p>';
    return;
  }
  items.forEach((item) => {
    const card = notebookTemplate.content.firstElementChild.cloneNode(true);
    card.querySelector("img").src = item.image;
    card.querySelector("span").textContent = `L${item.level} · ${item.score} pts · ${item.coverage || 0}% done`;
    notebookBoard.appendChild(card);
  });
}

function starterVotes() {
  return [
    { id: 1, name: "Ghost starter", score: 82, votes: 4, image: miniDoodle("ghost") },
    { id: 2, name: "Rainbow page", score: 74, votes: 3, image: miniDoodle("rainbow") },
    { id: 3, name: "Rocket sprint", score: 91, votes: 7, image: miniDoodle("rocket") }
  ];
}

function miniDoodle(name) {
  const c = document.createElement("canvas");
  c.width = 180;
  c.height = 124;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = "#212121";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  doodles[name](ctx, 90, 64, 0.72, [], false);
  return c.toDataURL("image/png");
}

function syncControls() {
  levelInput.value = state.level;
  levelLabel.textContent = `Level ${state.level}`;
  streakLabel.textContent = state.streak;
  updateScoreLabels();
  focusLengthLabel.textContent = state.seconds < 60 ? `${state.seconds} sec` : `${state.seconds / 60} min`;
  timerLabel.textContent = `${String(Math.floor(state.remaining / 60)).padStart(2, "0")}:${String(state.remaining % 60).padStart(2, "0")}`;
}

document.querySelector("#prevLevel").addEventListener("click", () => changeLevel(state.level - 1));
document.querySelector("#nextLevel").addEventListener("click", () => changeLevel(state.level + 1));
levelInput.addEventListener("input", () => {
  if (levelInput.value) changeLevel(Number(levelInput.value) || 1);
});
levelInput.addEventListener("change", () => changeLevel(Number(levelInput.value) || 1));

document.querySelectorAll("[data-difficulty]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-difficulty]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    state.difficulty = button.dataset.difficulty;
    changeLevel(state.level);
  });
});

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-mode]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    state.mode = button.dataset.mode;
    changeLevel(state.level);
  });
});

document.querySelectorAll("[data-color]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-color]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    state.color = button.dataset.color;
  });
});

document.querySelector("#brushSize").addEventListener("input", (event) => {
  state.brush = Number(event.target.value);
});

focusLength.addEventListener("input", (event) => {
  state.seconds = Number(event.target.value);
  state.remaining = state.seconds;
  syncControls();
});

document.querySelector("#startBtn").addEventListener("click", startChallenge);
document.querySelector("#finishBtn").addEventListener("click", finishRound);
document.querySelector("#finishToolBtn").addEventListener("click", finishRound);
document.querySelector("#submitBtn").addEventListener("click", submitDoodle);
document.querySelector("#undoBtn").addEventListener("click", () => {
  state.paths.pop();
  redrawUserPaths();
  updateScore();
});
document.querySelector("#clearBtn").addEventListener("click", clearDrawing);
document.querySelector("#newTournament").addEventListener("click", () => {
  state.tournament = (state.tournament + 1) % tournamentNames.length;
  tournamentLabel.textContent = tournamentNames[state.tournament];
});
document.querySelector("#saveNotebookBtn").addEventListener("click", saveNotebookFromResult);
document.querySelector("#nextResultBtn").addEventListener("click", () => {
  if (resultDialog.open) resultDialog.close();
  changeLevel(state.level + 1);
});
document.querySelector("#closeResultBtn").addEventListener("click", () => resultDialog.close());
document.querySelector("#clearNotebook").addEventListener("click", () => {
  state.notebook = [];
  localStorage.setItem(notebookStorageKey, "[]");
  renderNotebook();
});

drawCanvas.addEventListener("pointerdown", startDraw);
drawCanvas.addEventListener("pointermove", moveDraw);
drawCanvas.addEventListener("pointerup", endDraw);
drawCanvas.addEventListener("pointercancel", endDraw);
drawCanvas.addEventListener("pointerleave", endDraw);

syncControls();
tournamentLabel.textContent = tournamentNames[state.tournament];
renderGuide();
renderVotes();
renderNotebook();
