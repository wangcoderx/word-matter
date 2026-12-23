(function () {
  "use strict";

  const words = window.WORD_MATTER_DATA;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STORAGE_KEY = "wordmatter.memory.v1";
  const DAY = 24 * 60 * 60 * 1000;
  /* 间隔重复：第 n 级记忆在多少天后重新到期 */
  const INTERVALS = [0, 1, 3, 7, 15, 30];
  const SESSION_SIZE = 6;

  const elements = {
    stage: document.querySelector("#experiment-stage"),
    input: document.querySelector("#word-input"),
    letterTrack: document.querySelector("#letter-track"),
    checkButton: document.querySelector("#check-button"),
    nextButton: document.querySelector("#next-button"),
    nextButtonLabel: document.querySelector("#next-button span"),
    restartButton: document.querySelector("#restart-button"),
    soundToggle: document.querySelector("#sound-toggle"),
    speakButton: document.querySelector("#speak-button"),
    successSpeakButton: document.querySelector("#success-speak-button"),
    promptTitle: document.querySelector("#prompt-title"),
    promptExample: document.querySelector("#prompt-example"),
    partOfSpeech: document.querySelector("#part-of-speech"),
    phoneticHint: document.querySelector("#phonetic-hint"),
    specimenNumber: document.querySelector("#specimen-number"),
    difficultyCopy: document.querySelector("#difficulty-copy"),
    inputEyebrow: document.querySelector("#input-eyebrow"),
    progressFill: document.querySelector("#progress-fill"),
    progressCopy: document.querySelector("#progress-copy"),
    streakCount: document.querySelector("#streak-count"),
    feedbackRail: document.querySelector("#feedback-rail"),
    feedbackTitle: document.querySelector("#feedback-title"),
    feedbackCopy: document.querySelector("#feedback-copy"),
    successCard: document.querySelector("#success-card"),
    successWord: document.querySelector("#success-word"),
    successNote: document.querySelector("#success-note"),
    contrastNote: document.querySelector("#contrast-note"),
    kintsugiNote: document.querySelector("#kintsugi-note"),
    nearmissRail: document.querySelector("#nearmiss-rail"),
    nearmissList: document.querySelector("#nearmiss-list"),
    learnedCount: document.querySelector("#learned-count"),
    stabilityCopy: document.querySelector("#stability-copy"),
    stabilityFill: document.querySelector("#stability-fill"),
    memoryStatus: document.querySelector("#memory-status"),
    debrisCount: document.querySelector("#debris-count"),
    debrisList: document.querySelector("#debris-list"),
    lexiconList: document.querySelector("#lexicon-list"),
    lexiconSubtitle: document.querySelector("#lexicon-subtitle"),
    planetEmpty: document.querySelector("#planet-empty"),
    planetStage: document.querySelector(".planet-stage"),
    completionScreen: document.querySelector("#completion-screen"),
    completionSummary: document.querySelector("#completion-summary"),
    completionWords: document.querySelector("#completion-words"),
    againButton: document.querySelector("#again-button"),
    screenFlash: document.querySelector("#screen-flash"),
    srStatus: document.querySelector("#sr-status"),
  };

  const state = {
    queue: [],
    index: 0,
    input: "",
    phase: "typing",
    attemptsForWord: 0,
    totalAttempts: 0,
    streak: 0,
    sound: true,
    lastInputAction: "none",
    runId: 0,
    focusPositions: [],
    repairedPositions: [],
    swapPositions: [],
    sessionPositions: {},
    sessionResults: [],
  };

  const matterField = new window.MatterField(document.querySelector("#matter-canvas"));
  const memoryPlanet = new window.MemoryPlanet(document.querySelector("#planet-canvas"));
  const completionField = new window.MatterField(document.querySelector("#completion-canvas"));

  /* ---------- 记忆存储 ---------- */

  function clampInt(value, min, max, fallback) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
  }

  function normalizePositions(value) {
    if (!Array.isArray(value)) return [];
    return value
      .map((item) => Math.round(Number(item)))
      .filter((item, index, list) => Number.isInteger(item) && item >= 0 && list.indexOf(item) === index)
      .slice(0, 8);
  }

  function normalizeEntry(raw) {
    const entry = raw && typeof raw === "object" ? raw : {};
    return {
      level: clampInt(entry.level, 0, INTERVALS.length - 1, 0),
      due: Number(entry.due) || 0,
      lastSeen: Number(entry.lastSeen) || 0,
      seen: clampInt(entry.seen, 0, 9999, 0),
      correct: clampInt(entry.correct, 0, 9999, 0),
      wrong: clampInt(entry.wrong, 0, 9999, 0),
      repairs: clampInt(entry.repairs, 0, 9999, 0),
      errorsSinceRepair: clampInt(entry.errorsSinceRepair, 0, 9999, 0),
      lapsed: Boolean(entry.lapsed),
      lastWrongPositions: normalizePositions(entry.lastWrongPositions),
    };
  }

  function blankStore() {
    return { version: 1, words: {}, order: [], debris: [] };
  }

  function loadStore() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return blankStore();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1) return blankStore();
      const known = new Set(words.map((item) => item.word));
      const store = blankStore();
      Object.keys(parsed.words || {}).forEach((word) => {
        if (known.has(word)) store.words[word] = normalizeEntry(parsed.words[word]);
      });
      store.order = (Array.isArray(parsed.order) ? parsed.order : []).filter(
        (word, index, list) => store.words[word] && list.indexOf(word) === index,
      );
      Object.keys(store.words).forEach((word) => {
        if (!store.order.includes(word)) store.order.push(word);
      });
      store.debris = (Array.isArray(parsed.debris) ? parsed.debris : [])
        .filter((node) => node && known.has(node.word))
        .map((node) => ({
          word: node.word,
          remaining: clampInt(node.remaining, 0, 9, 3),
          positions: normalizePositions(node.positions),
        }));
      return store;
    } catch (error) {
      return blankStore();
    }
  }

  function saveStore() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryStore));
    } catch (error) {
      /* 隐私模式或存储已满时静默降级为本轮内存记忆 */
    }
  }

  const memoryStore = loadStore();

  function entryFor(word) {
    return memoryStore.words[word] || null;
  }

  function ensureEntry(word) {
    if (!memoryStore.words[word]) {
      memoryStore.words[word] = normalizeEntry(null);
      if (!memoryStore.order.includes(word)) memoryStore.order.push(word);
    }
    return memoryStore.words[word];
  }

  /* 0 ~ 1 之间的当前记忆保持率；掉到 0 级的词视为刚刚遗忘 */
  function retention(entry) {
    if (!entry || !entry.seen) return 0;
    if (entry.lapsed || entry.level === 0) return 0.25;
    const now = Date.now();
    if (entry.due > now) return 1;
    const span = INTERVALS[entry.level] * DAY;
    return Math.max(0.25, 1 - (now - entry.due) / (span * 2));
  }

  function averageStability() {
    if (!words.length) return 0;
    const total = words.reduce((sum, item) => sum + retention(entryFor(item.word)), 0);
    return total / words.length;
  }

  function dueWords() {
    const now = Date.now();
    return words
      .filter((item) => {
        const entry = entryFor(item.word);
        return entry && entry.due <= now;
      })
      .map((item) => item.word);
  }

  function makeQueueItem(word) {
    const debris = memoryStore.debris.find((node) => node.word === word);
    return {
      word,
      review: Boolean(debris),
      positions: debris ? debris.positions.slice() : [],
    };
  }

  /* 到期词 → 残骸带 → 新词 → 最弱的旧词 */
  function buildQueue(limit) {
    const now = Date.now();
    const known = words.map((item) => item.word);
    const due = known
      .filter((word) => entryFor(word) && entryFor(word).due <= now)
      .sort((a, b) => entryFor(a).due - entryFor(b).due);
    const debris = memoryStore.debris.map((node) => node.word).filter((word) => known.includes(word));
    const fresh = known.filter((word) => !entryFor(word));
    const rest = known
      .filter((word) => entryFor(word) && entryFor(word).due > now)
      .sort((a, b) => retention(entryFor(a)) - retention(entryFor(b)));

    const ordered = [];
    [...debris, ...due, ...fresh, ...rest].forEach((word) => {
      if (!ordered.includes(word)) ordered.push(word);
    });
    return ordered.slice(0, limit).map(makeQueueItem);
  }

  function queueContainsAhead(word) {
    return state.queue.slice(state.index + 1).some((item) => item.word === word);
  }

  function removeDebris(word) {
    memoryStore.debris = memoryStore.debris.filter((node) => node.word !== word);
  }

  /* 每答对一个词，残骸带的倒计时减一；归零后插回后面的轨道 */
  function advanceDebris(current) {
    memoryStore.debris.forEach((node) => {
      if (node.word === current) return;
      node.remaining = Math.max(0, node.remaining - 1);
    });

    memoryStore.debris
      .filter((node) => node.remaining <= 0 && !queueContainsAhead(node.word))
      .forEach((node) => {
        const insertAt = Math.min(state.index + 2, state.queue.length);
        state.queue.splice(insertAt, 0, {
          word: node.word,
          review: true,
          positions: node.positions.slice(),
        });
      });
  }

  /* ---------- 声音 ---------- */

  function clamp01(value, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(1, Math.max(0, number));
  }

  function physicsOf(item) {
    const source = (item && item.physics) || {};
    return {
      mass: clamp01(source.mass, 0.45),
      heat: clamp01(source.heat, 0.2),
      elasticity: clamp01(source.elasticity, 0.35),
      luminance: clamp01(source.luminance, 0.55),
    };
  }

  class SoundMatter {
    constructor() {
      this.context = null;
      this.master = null;
      this.noise = null;
    }

    ensure() {
      if (!state.sound) return null;
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = 0.85;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === "suspended") this.context.resume();
      return this.context;
    }

    noiseBuffer(context) {
      if (!this.noise) {
        const length = Math.ceil(context.sampleRate * 0.5);
        const buffer = context.createBuffer(1, length, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
        this.noise = buffer;
      }
      return this.noise;
    }

    tone(frequency, duration, options) {
      const context = this.ensure();
      if (!context) return;
      const settings = options || {};
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime + (settings.delay || 0);
      oscillator.type = settings.type || "sine";
      oscillator.frequency.setValueAtTime(frequency, now);
      if (settings.to) oscillator.frequency.exponentialRampToValueAtTime(settings.to, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(settings.volume || 0.035, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain).connect(this.master);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.03);
    }

    noiseBurst(options) {
      const context = this.ensure();
      if (!context) return;
      const settings = options || {};
      const duration = settings.duration || 0.18;
      const source = context.createBufferSource();
      source.buffer = this.noiseBuffer(context);
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = settings.type || "bandpass";
      filter.frequency.setValueAtTime(settings.frequency || 1400, context.currentTime);
      filter.Q.value = settings.q || 1;
      const gain = context.createGain();
      const now = context.currentTime + (settings.delay || 0);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(settings.volume || 0.01, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(now);
      source.stop(now + duration + 0.03);
    }

    /* 输入层：音高跟随词的质量与亮度，字母逐个变成音阶 */
    type(profile, index) {
      const p = profile || {};
      const mass = p.mass == null ? 0.45 : p.mass;
      const luminance = p.luminance == null ? 0.55 : p.luminance;
      const elasticity = p.elasticity == null ? 0.35 : p.elasticity;
      const scale = [1, 1.125, 1.25, 1.5, 1.6875, 2];
      const base = 238 + (1 - mass) * 176;
      const frequency = base * scale[(index || 0) % scale.length];
      this.tone(frequency, 0.06, {
        type: luminance > 0.62 ? "triangle" : "sine",
        volume: 0.009,
        to: frequency * (1 - elasticity * 0.18),
      });
    }

    erase(profile) {
      const p = profile || {};
      const mass = p.mass == null ? 0.45 : p.mass;
      this.tone(190 - mass * 42, 0.05, { type: "sine", volume: 0.008, to: 118 });
    }

    lock() {
      this.tone(620, 0.07, { type: "triangle", volume: 0.01, to: 320 });
      this.noiseBurst({ frequency: 2400, q: 2.4, volume: 0.004, duration: 0.05 });
    }

    /* 判定层：四类拼写故障各有自己的声学指纹 */
    wrong(kind, item, nearItem) {
      const profile = physicsOf(item);
      const floor = 132 - profile.mass * 38;

      if (kind === "missing") {
        this.tone(floor * 0.86, 0.26, { type: "sine", volume: 0.022, to: floor * 0.52 });
        this.noiseBurst({ frequency: 420, q: 0.8, volume: 0.007, duration: 0.2 });
        return;
      }

      if (kind === "extra") {
        this.tone(168, 0.16, { type: "square", volume: 0.014, to: 92 });
        this.noiseBurst({ frequency: 2000, q: 1.6, volume: 0.011, duration: 0.11 });
        return;
      }

      if (kind === "swap") {
        this.tone(312, 0.26, { type: "triangle", volume: 0.016, to: 246 });
        this.tone(246, 0.26, { type: "triangle", volume: 0.016, to: 312, delay: 0.03 });
        return;
      }

      if (kind === "capture" && nearItem) {
        const near = physicsOf(nearItem);
        const base = 232 + (1 - near.mass) * 200;
        this.tone(base, 0.3, { type: "sine", volume: 0.014, to: base * 0.88 });
        this.tone(base * 1.5, 0.24, { type: "sine", volume: 0.009, to: base * 1.36, delay: 0.07 });
        this.noiseBurst({ frequency: 1800 + near.luminance * 1600, q: 2, volume: 0.006, duration: 0.22 });
        return;
      }

      this.tone(floor, 0.32, { type: "sawtooth", volume: 0.022, to: floor * 0.64 });
      this.tone(floor * 1.06, 0.26, { type: "triangle", volume: 0.015, to: floor * 0.72, delay: 0.03 });
      this.noiseBurst({ frequency: 900, q: 1, volume: 0.006, duration: 0.16 });
    }

    kintsugi() {
      this.tone(1046.5, 0.5, { type: "sine", volume: 0.016, to: 1049 });
      this.tone(1567.98, 0.62, { type: "sine", volume: 0.011, delay: 0.07, to: 1570 });
    }

    /* 答对：和声由物理属性推导，不再按 effect 手写音阶 */
    correct(item, options) {
      const profile = physicsOf(item);
      const settings = options || {};
      const base = 196 + (1 - profile.mass) * 176;
      const intervals = settings.review ? [1, 1.5, 2] : [1, 1.25, 1.5];

      intervals.forEach((ratio, index) => {
        const frequency = base * ratio;
        this.tone(frequency, 0.55 + index * 0.12, {
          type: profile.heat > 0.62 ? "sawtooth" : index === 0 ? "triangle" : "sine",
          volume: 0.022 - index * 0.004,
          delay: index * 0.085,
          to: frequency * (1.004 + profile.elasticity * 0.012),
        });
      });

      if (profile.heat > 0.6) {
        this.noiseBurst({
          frequency: 500 + profile.luminance * 1400,
          q: 0.9,
          volume: 0.009,
          duration: 0.5,
          delay: 0.02,
        });
      }

      if (settings.review) {
        this.tone(base * 0.5, 0.6, { type: "sine", volume: 0.012, to: base * 0.49, delay: 0.05 });
      }
    }

    /* 词着陆星球时的低频回落 */
    land(profile) {
      const mass = profile ? profile.mass : 0.5;
      this.tone(64 + mass * 34, 0.55, { type: "sine", volume: 0.028, to: 42 });
      this.noiseBurst({ frequency: 220, q: 0.7, volume: 0.008, duration: 0.4 });
    }
  }

  const soundMatter = new SoundMatter();

  /* ---------- 基础工具 ---------- */

  function currentQueueItem() {
    return state.queue[state.index] || { word: words[0].word, review: false, positions: [] };
  }

  function currentWord() {
    const queueItem = currentQueueItem();
    return words.find((item) => item.word === queueItem.word) || words[0];
  }

  function sanitize(value) {
    return value.toLowerCase().replace(/[^a-z]/g, "").slice(0, 18);
  }

  function pad(number) {
    return String(number).padStart(2, "0");
  }

  function setStatus(message) {
    elements.srStatus.textContent = "";
    window.setTimeout(() => {
      elements.srStatus.textContent = message;
    }, 20);
  }

  function focusInput() {
    if (state.phase !== "typing" && state.phase !== "wrong") return;
    elements.input.focus({ preventScroll: true });
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      const current = [i];
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      }
      previous = current;
    }
    return previous[b.length];
  }

  function mismatchPositions(input, target) {
    const positions = [];
    const length = Math.max(input.length, target.length);
    for (let index = 0; index < length; index += 1) {
      if (input[index] !== target[index]) positions.push(index);
    }
    return positions;
  }

  function reviewCopy(queueItem) {
    const positions = queueItem.positions || [];
    if (!positions.length) return "残骸回收";
    return `回收 · 第 ${positions.slice(0, 2).map((index) => index + 1).join("、")} 位`;
  }

  /* ---------- 渲染 ---------- */

  function renderPrompt() {
    const item = currentWord();
    const queueItem = currentQueueItem();
    state.runId += 1;
    state.input = "";
    state.phase = "typing";
    state.attemptsForWord = 0;
    state.lastInputAction = "none";
    state.focusPositions = queueItem.review ? queueItem.positions.slice() : [];
    state.repairedPositions = [];
    state.swapPositions = [];

    elements.input.value = "";
    elements.promptTitle.textContent = item.meaning;
    elements.partOfSpeech.textContent = item.part.toUpperCase();
    elements.promptExample.innerHTML = item.example.replace("_____", "<mark>______</mark>");
    elements.phoneticHint.textContent = `${item.word.length} LETTERS`;
    elements.specimenNumber.textContent = pad(state.index + 1);
    elements.difficultyCopy.textContent = queueItem.review ? reviewCopy(queueItem) : "正在校准";
    elements.inputEyebrow.textContent = queueItem.review ? "定点修复 · 键入英文单词" : "键入英文单词";
    elements.stage.dataset.state = "typing";
    elements.stage.dataset.effect = item.effect;
    elements.stage.dataset.fault = "none";
    elements.stage.classList.remove("is-glitching");
    elements.letterTrack.dataset.repaired = "false";
    elements.successCard.classList.remove("is-visible");
    elements.feedbackRail.classList.remove("is-visible");
    elements.kintsugiNote.hidden = true;
    elements.kintsugiNote.textContent = "";
    elements.contrastNote.textContent = "";
    elements.checkButton.disabled = true;
    elements.nextButtonLabel.textContent = state.index === state.queue.length - 1 ? "完成本轮" : "下一个词";
    renderLetters();
    renderNearMiss();
    renderProgress();
    window.setTimeout(focusInput, 120);
  }

  function renderProgress() {
    const total = state.queue.length || words.length;
    const completeFraction = (state.index + (state.phase === "correct" ? 1 : 0)) / total;
    elements.progressFill.style.width = `${completeFraction * 100}%`;
    elements.progressCopy.textContent = `${pad(state.index + 1)} / ${pad(total)}`;
    elements.streakCount.textContent = state.streak;
  }

  function renderLetters() {
    const item = currentWord();
    const target = item.word;
    const value = state.phase === "correct" ? target : state.input;
    const count = Math.max(target.length, value.length);
    const seams = state.phase === "correct" ? state.repairedPositions : state.focusPositions;
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < count; index += 1) {
      const typed = value[index] || "";
      const expected = target[index] || "";
      const cell = document.createElement("span");
      const glyph = document.createElement("span");
      const ghost = document.createElement("span");

      cell.className = "letter-cell";
      cell.style.setProperty("--i", index);
      glyph.className = "letter-glyph";
      glyph.textContent = typed;
      ghost.className = "ghost-glyph";
      ghost.textContent = expected || "移除";
      cell.append(glyph, ghost);

      if (typed) cell.classList.add("filled");
      else cell.classList.add("empty");

      if (seams && seams.includes(index)) {
        const seam = document.createElement("i");
        seam.className = "seam";
        seam.setAttribute("aria-hidden", "true");
        cell.append(seam);
        cell.classList.add("has-seam");
        cell.classList.add(state.phase === "correct" ? "seam-closed" : "focus-seam");
      }

      if (
        state.lastInputAction === "add" &&
        state.phase === "typing" &&
        index === state.input.length - 1
      ) {
        cell.classList.add("new");
      }

      if (
        state.phase === "typing" &&
        !typed &&
        index === state.input.length &&
        state.input.length < target.length
      ) {
        cell.classList.add("active-empty");
      }

      if (state.phase === "wrong") {
        if (index >= target.length) {
          cell.classList.add("fault", "extra");
        } else if (!typed) {
          cell.classList.add("fault", "missing");
        } else if (typed === expected) {
          cell.classList.add("stable");
        } else {
          cell.classList.add("fault");
        }

        if (state.swapPositions.includes(index)) {
          cell.classList.add(state.swapPositions.indexOf(index) === 0 ? "swap-a" : "swap-b");
        }
      }

      fragment.append(cell);
    }

    elements.letterTrack.replaceChildren(fragment);
    state.lastInputAction = "none";
  }

  function nearMissList() {
    const item = currentWord();
    return Array.isArray(item.nearMiss) ? item.nearMiss : [];
  }

  function nearestNearMiss(input) {
    const list = nearMissList();
    if (!list.length) return null;
    const targetDistance = levenshtein(input, currentWord().word);
    let best = null;
    list.forEach((candidate) => {
      const distance = levenshtein(input, candidate.word);
      if (!best || distance < best.distance) best = { ...candidate, distance };
    });
    if (!best) return null;
    return { ...best, targetDistance };
  }

  function renderNearMiss() {
    const list = nearMissList();
    if (!list.length) {
      elements.nearmissList.replaceChildren();
      elements.nearmissRail.classList.remove("is-visible");
      return;
    }
    elements.nearmissRail.classList.add("is-visible");

    let bestIndex = 0;
    let bestDistance = Infinity;
    list.forEach((candidate, index) => {
      const distance = levenshtein(state.input, candidate.word);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    const targetDistance = levenshtein(state.input, currentWord().word);
    const near = state.phase !== "correct" && state.input.length >= 2 && bestDistance <= 2;
    const captured = state.phase === "wrong" && bestDistance <= 2 && bestDistance < targetDistance;

    const fragment = document.createDocumentFragment();
    list.forEach((candidate, index) => {
      const chip = document.createElement("span");
      chip.className = "nearmiss-chip";
      const label = document.createElement("span");
      label.textContent = candidate.word;
      chip.append(label);

      if (captured && index === bestIndex) {
        chip.classList.add("is-captured");
        const mark = document.createElement("i");
        mark.textContent = "捕获";
        chip.append(mark);
      } else if (near && index === bestIndex) {
        chip.classList.add("is-near");
      }

      fragment.append(chip);
    });
    elements.nearmissList.replaceChildren(fragment);
  }

  function updateTypingReadout() {
    const targetLength = currentWord().word.length;
    const captured = Math.min(state.input.length, targetLength);
    const queueItem = currentQueueItem();
    elements.difficultyCopy.textContent = state.input
      ? `已捕捉 ${captured} / ${targetLength}`
      : queueItem.review
        ? reviewCopy(queueItem)
        : "正在校准";
    elements.checkButton.disabled = state.input.length === 0;
  }

  function renderMemory(pulse) {
    const entries = memoryStore.order
      .filter((word) => memoryStore.words[word])
      .map((word) => ({ word, entry: memoryStore.words[word] }));

    elements.learnedCount.textContent = entries.length;
    const stability = Math.round(averageStability() * 100);
    elements.stabilityCopy.textContent = `${stability}%`;
    elements.stabilityFill.style.width = `${stability}%`;
    elements.lexiconSubtitle.textContent = `${entries.length} / ${words.length} 已沉积`;
    elements.planetEmpty.classList.toggle("is-hidden", entries.length > 0);

    const due = dueWords().length;
    if (!entries.length) {
      elements.memoryStatus.textContent = "记忆尚未沉积";
    } else if (due) {
      elements.memoryStatus.textContent = `${entries.length} 个词已沉积 · ${due} 个正在褪色`;
    } else {
      elements.memoryStatus.textContent = `${entries.length} 个词已沉积 · 全部稳定`;
    }

    if (!entries.length) {
      const placeholder = document.createElement("p");
      placeholder.className = "lexicon-placeholder";
      placeholder.textContent = "这里会保留你亲手唤醒的每一个词。";
      elements.lexiconList.replaceChildren(placeholder);
    } else {
      const fragment = document.createDocumentFragment();
      entries.forEach(({ word, entry }, index) => {
        const node = document.createElement("span");
        const isDue = entry.due <= Date.now();
        node.className = "lexicon-word";
        node.style.animationDelay = `${index * 35}ms`;
        node.textContent = word;
        if (entry.repairs > 0) node.classList.add("is-repaired");
        if (isDue) node.classList.add("is-due");
        else if (retention(entry) < 0.72) node.classList.add("is-fading");

        if (entry.repairs > 0) {
          const badge = document.createElement("small");
          badge.textContent = `金缮 ${entry.repairs}`;
          node.append(badge);
        }

        node.title = [
          word,
          entry.repairs > 0 ? `已修复 ${entry.repairs} 次` : "",
          isDue ? "等待复习" : "记忆稳定",
        ]
          .filter(Boolean)
          .join(" · ");
        fragment.append(node);
      });
      elements.lexiconList.replaceChildren(fragment);
    }

    memoryPlanet.setWords(
      entries.slice(-6).map(({ word, entry }) => ({
        word,
        retention: retention(entry),
        repaired: entry.repairs > 0,
      })),
      pulse,
    );
    memoryPlanet.setDebris(memoryStore.debris.length);
  }

  function renderDebris() {
    const debris = memoryStore.debris;
    elements.debrisCount.textContent = `${debris.length} 个词`;

    if (!debris.length) {
      const placeholder = document.createElement("p");
      placeholder.className = "debris-placeholder";
      placeholder.textContent = "拼错的词会坠落在这里，三个词之后自动回收。";
      elements.debrisList.replaceChildren(placeholder);
      return;
    }

    const fragment = document.createDocumentFragment();
    debris.forEach((node) => {
      const chip = document.createElement("span");
      chip.className = "debris-word";
      chip.textContent = node.word;
      const count = document.createElement("small");
      count.textContent = node.remaining > 0 ? `${node.remaining} 词后` : "即将回收";
      chip.append(count);
      chip.title =
        node.remaining > 0
          ? `再经过 ${node.remaining} 个词后重新进入轨道`
          : "下一个词之后重新进入轨道";
      fragment.append(chip);
    });
    elements.debrisList.replaceChildren(fragment);
  }

  /* ---------- 交互 ---------- */

  function handleInput(event) {
    if (state.phase === "correct") {
      event.target.value = state.input;
      return;
    }

    const nextValue = sanitize(event.target.value);
    if (nextValue.length > state.input.length) {
      state.lastInputAction = "add";
      soundMatter.type(physicsOf(currentWord()), nextValue.length - 1);
    } else if (nextValue.length < state.input.length) {
      state.lastInputAction = "remove";
      soundMatter.erase(physicsOf(currentWord()));
    }

    state.input = nextValue;
    state.phase = "typing";
    elements.stage.dataset.state = "typing";
    elements.inputEyebrow.textContent = currentQueueItem().review
      ? "定点修复 · 键入英文单词"
      : "键入英文单词";
    elements.feedbackRail.classList.remove("is-visible");
    renderLetters();
    updateTypingReadout();
    renderNearMiss();
  }

  function faultAnalysis(input, target) {
    if (input.length < target.length) {
      const amount = target.length - input.length;
      return {
        title: "发现字母幽灵",
        copy: `轨道中少了 ${amount} 个字母。虚影已经标出它应该出现的位置。`,
      };
    }

    if (input.length > target.length) {
      const amount = input.length - target.length;
      return {
        title: "有字母挤出了轨道",
        copy: `多出的 ${amount} 个字母正在失去重力。用 Backspace 把它收回来。`,
      };
    }

    const mismatches = [];
    for (let index = 0; index < target.length; index += 1) {
      if (input[index] !== target[index]) mismatches.push(index);
    }

    if (
      mismatches.length === 2 &&
      input[mismatches[0]] === target[mismatches[1]] &&
      input[mismatches[1]] === target[mismatches[0]]
    ) {
      return {
        title: "两个字母交换了轨道",
        copy: `第 ${mismatches[0] + 1}、${mismatches[1] + 1} 个字母正在争抢位置。重新输入，让它们归位。`,
      };
    }

    return {
      title: "拼写结构失去稳定",
      copy: `${mismatches.length} 处字母没有对准轨道。上方虚影给出了修复方向。`,
    };
  }

  function faultKind(input, target) {
    if (input.length < target.length) return "missing";
    if (input.length > target.length) return "extra";
    const positions = mismatchPositions(input, target);
    if (
      positions.length === 2 &&
      input[positions[0]] === target[positions[1]] &&
      input[positions[1]] === target[positions[0]]
    ) {
      return "swap";
    }
    return "structure";
  }

  function analyzeFault(item) {
    const near = nearestNearMiss(state.input);
    if (near) {
      const nearItem = words.find((candidate) => candidate.word === near.word);
      if (near.distance === 0) {
        return {
          kind: "capture",
          nearItem,
          title: `引力捕获：你拼出了 ${near.word}`,
          copy: `${near.tip} 这里需要的是 ${item.word}。`,
        };
      }
      if (near.distance <= 2 && near.distance < near.targetDistance) {
        return {
          kind: "capture",
          nearItem,
          title: `正在靠近 ${near.word}`,
          copy: `你的拼写离 ${near.word} 只差 ${near.distance} 个字母。${near.tip}`,
        };
      }
    }
    return {
      ...faultAnalysis(state.input, item.word),
      kind: faultKind(state.input, item.word),
      nearItem: null,
    };
  }

  function contrastCopy(item) {
    const list = Array.isArray(item.nearMiss) ? item.nearMiss : [];
    if (!list.length) return "";
    return `词界对照 · ${list[0].tip}`;
  }

  function flash(type) {
    elements.screenFlash.className = "screen-flash";
    void elements.screenFlash.offsetWidth;
    elements.screenFlash.classList.add(type === "error" ? "is-error" : "is-active");
  }

  function submitWord() {
    if (!state.input || state.phase === "correct") return;
    const item = currentWord();
    state.totalAttempts += 1;

    if (state.input === item.word) {
      handleCorrect(item);
    } else {
      handleWrong(item);
    }
  }

  function handleWrong(item) {
    state.phase = "wrong";
    state.attemptsForWord += 1;
    state.streak = 0;

    const positions = mismatchPositions(state.input, item.word).slice(0, 6);
    const entry = ensureEntry(item.word);
    entry.wrong += 1;
    entry.errorsSinceRepair += 1;
    entry.level = Math.max(0, entry.level - 1);
    entry.lapsed = true;
    entry.lastSeen = Date.now();
    entry.due = entry.lastSeen;
    entry.lastWrongPositions = positions;
    state.sessionPositions[item.word] = positions;

    const debris = memoryStore.debris.find((node) => node.word === item.word);
    if (debris) {
      debris.remaining = 3;
      debris.positions = positions;
    } else {
      memoryStore.debris.push({ word: item.word, remaining: 3, positions });
    }
    saveStore();

    const analysis = analyzeFault(item);
    state.swapPositions =
      analysis.kind === "swap" ? mismatchPositions(state.input, item.word).slice(0, 2) : [];

    elements.stage.dataset.state = "wrong";
    elements.stage.dataset.fault = analysis.kind;
    elements.inputEyebrow.textContent = "检测到拼写故障";
    elements.difficultyCopy.textContent = `故障记录 ${pad(state.attemptsForWord)}`;
    elements.feedbackTitle.textContent = analysis.title;
    elements.feedbackCopy.textContent = analysis.copy;
    elements.feedbackRail.classList.add("is-visible");
    renderLetters();
    renderNearMiss();
    renderProgress();
    renderDebris();
    matterField.pulse("error");
    soundMatter.wrong(analysis.kind, item, analysis.nearItem);
    elements.stage.classList.remove("is-glitching");
    void elements.stage.offsetWidth;
    elements.stage.classList.add("is-glitching");
    window.setTimeout(() => elements.stage.classList.remove("is-glitching"), 420);
    setStatus(`拼写错误。${analysis.title}。${analysis.copy}`);
    window.setTimeout(focusInput, 240);
  }

  function handleCorrect(item) {
    const runId = state.runId;
    const entry = ensureEntry(item.word);
    const profile = physicsOf(item);
    const queueItem = currentQueueItem();
    const repaired = entry.errorsSinceRepair > 0;
    const repairedPositions = repaired
      ? (state.sessionPositions[item.word] || entry.lastWrongPositions || [])
          .filter((index) => index < item.word.length)
          .slice(0, 4)
      : [];

    state.phase = "correct";
    state.streak += 1;
    entry.correct += 1;
    entry.seen += 1;
    entry.level = Math.min(INTERVALS.length - 1, entry.level + 1);
    entry.lapsed = false;
    entry.lastSeen = Date.now();
    entry.due = entry.lastSeen + INTERVALS[entry.level] * DAY;
    if (repaired) {
      entry.repairs += 1;
      entry.errorsSinceRepair = 0;
    }
    state.repairedPositions = [];
    state.focusPositions = [];
    state.swapPositions = [];
    state.sessionResults.push({ word: item.word, repaired });

    /* 只有作为残骸回收时答对，才算真正离开残骸带；首次修复仍需后续回收复测 */
    if (queueItem.review) removeDebris(item.word);
    advanceDebris(item.word);
    saveStore();

    /* 第一段：字母先咬合锁定，材质反应稍后才开始 */
    elements.stage.dataset.state = "settling";
    elements.stage.dataset.fault = "none";
    elements.stage.classList.remove("is-glitching");
    elements.inputEyebrow.textContent = repaired ? `${item.effectLabel} · 金缮修复` : item.effectLabel;
    elements.difficultyCopy.textContent = "物质化稳定";
    elements.feedbackRail.classList.remove("is-visible");
    elements.checkButton.disabled = true;
    elements.successWord.textContent = item.word;
    elements.successNote.textContent = item.success;
    elements.contrastNote.textContent = contrastCopy(item);
    elements.kintsugiNote.hidden = true;
    elements.kintsugiNote.textContent = "";
    elements.letterTrack.dataset.repaired = "false";
    renderLetters();
    renderProgress();
    renderDebris();
    soundMatter.lock();
    setStatus(
      `正确。${item.word}，${item.meaning}。${item.success}${repaired ? " 这个词已经被金线缝合。" : ""}`,
    );

    const settleDelay = reducedMotion ? 20 : 300;
    const cardDelay = settleDelay + (reducedMotion ? 20 : 420);
    const cometDelay = settleDelay + (reducedMotion ? 40 : 620);

    /* 第二段：材质爆发，金缮缝隙与成功卡片在反应之后出现 */
    window.setTimeout(() => {
      if (state.runId !== runId || state.phase !== "correct") return;
      elements.stage.dataset.state = "correct";
      state.repairedPositions = repairedPositions;
      elements.letterTrack.dataset.repaired = repaired ? "true" : "false";
      if (repaired) {
        elements.kintsugiNote.hidden = false;
        elements.kintsugiNote.textContent = repairedPositions.length
          ? `第 ${entry.repairs} 道金线缝合了 ${repairedPositions.length} 处断裂。这个词现在比完好时更结实。`
          : `第 ${entry.repairs} 道金线穿过整个词。这个词现在比完好时更结实。`;
      }
      renderLetters();
      matterField.pulse(item.effect, undefined, profile);
      soundMatter.correct(item, { repaired, review: queueItem.review });
      flash("success");
    }, settleDelay);

    window.setTimeout(() => {
      if (state.runId !== runId || state.phase !== "correct") return;
      elements.successCard.classList.add("is-visible");
      if (repaired) soundMatter.kintsugi();
    }, cardDelay);

    window.setTimeout(() => {
      if (state.runId !== runId || state.phase !== "correct") return;
      launchWordToPlanet(item.word, profile);
    }, cometDelay);
  }

  function launchWordToPlanet(word, profile) {
    const source = elements.letterTrack.getBoundingClientRect();
    const target = elements.planetStage.getBoundingClientRect();
    const comet = document.createElement("div");
    const startX = source.left + source.width / 2;
    const startY = source.top + source.height / 2;
    const endX = target.left + target.width / 2;
    const endY = target.top + target.height / 2;
    const dx = endX - startX;
    const dy = endY - startY;

    comet.className = "word-comet";
    comet.textContent = word;
    comet.style.left = `${startX}px`;
    comet.style.top = `${startY}px`;
    document.body.append(comet);

    const duration = reducedMotion ? 20 : 980;
    const animation = comet.animate(
      [
        { transform: "translate(-50%, -50%) scale(1)", opacity: 0 },
        { transform: "translate(-50%, -50%) scale(1.05)", opacity: 1, offset: 0.12 },
        {
          transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.25 - 88}px)) scale(.82) rotate(-5deg)`,
          opacity: 1,
          offset: 0.56,
        },
        {
          transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.25) rotate(8deg)`,
          opacity: 0,
        },
      ],
      { duration, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "forwards" },
    );

    animation.onfinish = () => {
      comet.remove();
      soundMatter.land(profile);
      renderMemory(true);
    };
  }

  function nextWord() {
    if (state.phase !== "correct") return;
    if (state.index >= state.queue.length - 1) {
      showCompletion();
      return;
    }
    state.index += 1;
    renderPrompt();
  }

  function speakCurrent() {
    if (!state.sound || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentWord().word);
    utterance.lang = "en-US";
    utterance.rate = 0.78;
    utterance.pitch = 0.92;
    window.speechSynthesis.speak(utterance);
  }

  function showCompletion() {
    const uniqueResults = [];
    state.sessionResults.forEach((result) => {
      const existing = uniqueResults.find((item) => item.word === result.word);
      if (existing) existing.repaired = existing.repaired || result.repaired;
      else uniqueResults.push({ ...result });
    });
    const repaired = uniqueResults.filter((result) => result.repaired).length;
    const due = dueWords().length;

    elements.completionWords.replaceChildren(
      ...uniqueResults.map((result) => {
        const node = document.createElement("span");
        node.textContent = result.word;
        if (result.repaired) node.classList.add("is-repaired");
        return node;
      }),
    );
    elements.completionSummary.textContent = due
      ? `${uniqueResults.length} 个词写入了记忆${repaired ? `，其中 ${repaired} 个被金线缝合` : ""}。还有 ${due} 个词正在褪色，下次进来它们会重新坠入轨道。`
      : `${uniqueResults.length} 个词写入了记忆${repaired ? `，其中 ${repaired} 个被金线缝合` : ""}。记忆星球暂时稳定，明天回来它们仍会记得你。`;
    elements.completionScreen.classList.add("is-visible");
    elements.completionScreen.setAttribute("aria-hidden", "false");
    completionField.pulse("bloom", { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    window.setTimeout(() => completionField.pulse("glass"), 280);
    window.setTimeout(() => completionField.pulse("gravity"), 520);
    setStatus("本轮学习完成。你的记忆星球已经更新。");
    elements.againButton.focus({ preventScroll: true });
  }

  function startSession() {
    state.queue = buildQueue(SESSION_SIZE);
    state.index = 0;
    state.input = "";
    state.phase = "typing";
    state.attemptsForWord = 0;
    state.totalAttempts = 0;
    state.repairedPositions = [];
    state.focusPositions = [];
    state.sessionPositions = {};
    state.sessionResults = [];
    state.streak = 0;
    state.runId += 1;

    elements.completionScreen.classList.remove("is-visible");
    elements.completionScreen.setAttribute("aria-hidden", "true");
    renderMemory(false);
    renderDebris();
    renderPrompt();
  }

  function restart() {
    startSession();
    setStatus("新一轮实验开始。之前的记忆仍保留在星球上。");
  }

  function toggleSound() {
    state.sound = !state.sound;
    elements.soundToggle.setAttribute("aria-pressed", String(state.sound));
    elements.soundToggle.setAttribute("aria-label", state.sound ? "关闭声音" : "开启声音");
    if (!state.sound && "speechSynthesis" in window) window.speechSynthesis.cancel();
    if (state.sound) soundMatter.tone(392, 0.11, { type: "sine", volume: 0.02, to: 440 });
  }

  function handleGlobalKeydown(event) {
    if (elements.completionScreen.classList.contains("is-visible")) {
      if (event.key === "Enter") restart();
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (state.phase === "correct") nextWord();
      else submitWord();
      return;
    }

    if (state.phase === "correct" || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.activeElement === elements.input) return;

    if (/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      focusInput();
      const next = sanitize(state.input + event.key);
      elements.input.value = next;
      elements.input.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (event.key === "Backspace" && state.input) {
      event.preventDefault();
      focusInput();
      elements.input.value = state.input.slice(0, -1);
      elements.input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  elements.input.addEventListener("input", handleInput);
  elements.input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (state.phase === "correct") nextWord();
      else submitWord();
    }
  });
  elements.stage.addEventListener("pointerdown", (event) => {
    if (!event.target.closest("button")) focusInput();
  });
  elements.checkButton.addEventListener("click", submitWord);
  elements.nextButton.addEventListener("click", nextWord);
  elements.restartButton.addEventListener("click", restart);
  elements.againButton.addEventListener("click", restart);
  elements.soundToggle.addEventListener("click", toggleSound);
  elements.speakButton.addEventListener("click", speakCurrent);
  elements.successSpeakButton.addEventListener("click", speakCurrent);
  document.addEventListener("keydown", handleGlobalKeydown);
  window.addEventListener("focus", () => window.setTimeout(focusInput, 80));

  renderMemory(false);
  renderDebris();
  state.queue = buildQueue(SESSION_SIZE);
  renderPrompt();
})();
