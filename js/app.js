/* Pub Quiz runner. No dependencies, no build step. */
(function () {
  "use strict";

  // ---------------------------------------------------------------- data ---

  var DEFAULT_SETTINGS = {
    discussionSeconds: 60,
    warningBeforeEndSeconds: 10,
    answerWritingSeconds: 10
  };

  var data = null;       // the quiz (rounds, questions...)
  var settings = null;   // merged settings
  var state = null;      // { pos, slots }
  var flow = [];         // linear list of screens

  function validate(d) {
    if (!d || typeof d !== "object") throw new Error("The file is not a quiz object.");
    if (!Array.isArray(d.rounds) || d.rounds.length === 0) throw new Error("“rounds” must be a non-empty list.");
    d.rounds.forEach(function (r, ri) {
      if (!Array.isArray(r.questions) || r.questions.length === 0) {
        throw new Error("Round " + (ri + 1) + " has no “questions”.");
      }
      r.spares = Array.isArray(r.spares) ? r.spares : [];
      r.questions.concat(r.spares).forEach(function (q, qi) {
        if (!q || (!q.text && !q.image && !q.handout)) {
          throw new Error("Round " + (ri + 1) + ", question " + (qi + 1) + " has no text.");
        }
        if (q.answer === undefined || q.answer === null || q.answer === "") {
          throw new Error("Round " + (ri + 1) + ", question " + (qi + 1) + " has no answer.");
        }
      });
    });
    return d;
  }

  function storageKey() {
    var ids = [];
    data.rounds.forEach(function (r) {
      r.questions.concat(r.spares).forEach(function (q) { ids.push(q.id || q.text.slice(0, 20)); });
    });
    return "pubquiz:" + (data.title || "") + ":" + ids.join("|");
  }

  function saveState() {
    try { localStorage.setItem(storageKey(), JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function loadState() {
    try {
      var s = JSON.parse(localStorage.getItem(storageKey()));
      if (s && Array.isArray(s.slots) && s.slots.length === data.rounds.length) {
        var ok = s.slots.every(function (slots, r) { return slots.length === data.rounds[r].questions.length; });
        if (ok) return s;
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function freshState() {
    return {
      pos: 0,
      slots: data.rounds.map(function (r) {
        return r.questions.map(function (_, i) { return { kind: "main", index: i }; });
      })
    };
  }

  // The question-selection format: a flat pool of questions
  // ({id, en:{question, answer, accept, comment}, source:{questionUrl}, media})
  // plus rounds that list question ids. Convert it to the app's own format.
  function fromPool(d) {
    var byId = {};
    d.questions.forEach(function (q) { byId[q.id] = q; });
    function conv(id) {
      var q = byId[id];
      if (!q) throw new Error("Unknown question id “" + id + "” in rounds.");
      var en = q.en || {};
      var out = {
        id: q.id,
        text: en.question,
        answer: en.answer,
        accept: en.accept,
        comment: en.comment,
        hostNote: en.hostNote,
        source: q.source && (q.source.questionUrl || q.source.packUrl)
      };
      var m = q.media;
      if (typeof m === "string") out.image = m;
      else if (m && typeof m === "object") {
        out.image = m.image || m.url || m.src;
        out.handout = m.handout || m.text;
        out.answerImage = m.answerImage;
        out.answerImageCredit = m.answerImageCredit;
      }
      return out;
    }
    var rounds = (d.rounds || []).filter(function (r) { return r.questions && r.questions.length; });
    if (!rounds.length) {
      // Nothing picked yet: show the whole pool as one round to preview it.
      rounds = [{ title: "All candidates", questions: d.questions.map(function (q) { return q.id; }), spares: [] }];
    }
    var settingsIn = d.settings || {};
    var st = Object.assign({}, settingsIn);
    if (settingsIn.graceAfterEndSeconds !== undefined) st.answerWritingSeconds = settingsIn.graceAfterEndSeconds;
    return {
      title: d.quizTitle || (d.rounds && d.rounds.length ? d.title : "Pub Quiz"),
      subtitle: d.subtitle || (d.rounds && d.rounds.length ? "" : "Candidate questions preview"),
      settings: st,
      rounds: rounds.map(function (r) {
        return {
          title: r.title,
          subtitle: r.subtitle,
          tiebreaker: !!r.tiebreaker,
          questions: r.questions.map(conv),
          spares: (r.spares || []).map(conv)
        };
      })
    };
  }

  function useData(d, keepPosition) {
    if (d && Array.isArray(d.questions) && !(d.rounds || []).some(function (r) { return r.questions && typeof r.questions[0] === "object"; })) {
      d = fromPool(d);
    }
    data = validate(d);
    settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
    document.title = data.title || "Pub Quiz";
    state = (keepPosition && loadState()) || freshState();
    buildFlow();
    if (state.pos >= flow.length) state.pos = 0;
    render();
  }

  function buildFlow() {
    flow = [{ type: "title" }];
    data.rounds.forEach(function (r, ri) {
      flow.push({ type: "round", round: ri });
      r.questions.forEach(function (_, si) {
        flow.push({ type: "question", round: ri, slot: si });
        flow.push({ type: "answer", round: ri, slot: si });
      });
      // A tiebreaker is only played when needed, so it gets no "End of round" screen.
      if (!r.tiebreaker) flow.push({ type: "roundEnd", round: ri });
    });
    flow.push({ type: "end" });
  }

  function questionFor(round, slot) {
    var s = state.slots[round][slot];
    var r = data.rounds[round];
    return s.kind === "spare" ? r.spares[s.index] : r.questions[s.index];
  }

  // --------------------------------------------------------------- sound ---

  var audio = null;
  var soundOn = true;

  function ctx() {
    if (!audio) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio = new AC();
    }
    if (audio.state === "suspended") audio.resume();
    return audio;
  }

  function tone(freq, start, dur, opts) {
    var ac = ctx();
    if (!ac || !soundOn) return;
    opts = opts || {};
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = opts.type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    var vol = opts.volume || 0.35;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    if (opts.sustain) {
      gain.gain.setValueAtTime(vol, t0 + dur - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    } else {
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    }
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  var signals = {
    // 10 seconds left: two short beeps
    warning: function () {
      tone(880, 0, 0.18, { sustain: true, volume: 0.25 });
      tone(880, 0.3, 0.18, { sustain: true, volume: 0.25 });
    },
    // discussion over: a gong-like chord
    end: function () {
      [523.25, 659.25, 783.99].forEach(function (f, i) {
        tone(f, i * 0.12, 2.2, { volume: 0.3 });
      });
      tone(261.63, 0, 2.6, { volume: 0.25 });
    },
    // answers must be handed in: a long buzzer, twice
    final: function () {
      tone(220, 0, 0.7, { type: "square", sustain: true, volume: 0.12 });
      tone(220, 0.9, 0.7, { type: "square", sustain: true, volume: 0.12 });
    }
  };

  // --------------------------------------------------------------- timer ---

  var timer = { phase: "idle", startedAt: 0, pausedAt: 0, pausedTotal: 0, fired: {}, raf: 0 };

  function now() { return performance.now(); }

  function timerElapsed() {
    if (timer.phase === "idle") return 0;
    var end = timer.pausedAt || now();
    return (end - timer.startedAt - timer.pausedTotal) / 1000;
  }

  function timerStart() {
    timer = { phase: "running", startedAt: now(), pausedAt: 0, pausedTotal: 0, fired: {}, raf: 0 };
    loop();
  }

  function timerStop() {
    cancelAnimationFrame(timer.raf);
    timer = { phase: "idle", startedAt: 0, pausedAt: 0, pausedTotal: 0, fired: {}, raf: 0 };
  }

  function timerTogglePause() {
    if (timer.phase === "idle" || timer.phase === "done") return;
    if (timer.pausedAt) {
      timer.pausedTotal += now() - timer.pausedAt;
      timer.pausedAt = 0;
      loop();
    } else {
      timer.pausedAt = now();
      cancelAnimationFrame(timer.raf);
      drawTimer();
    }
  }

  function loop() {
    cancelAnimationFrame(timer.raf);
    var D = settings.discussionSeconds;
    var W = settings.warningBeforeEndSeconds;
    var A = settings.answerWritingSeconds;
    var t = timerElapsed();

    if (W > 0 && t >= D - W && !timer.fired.warning) { timer.fired.warning = true; signals.warning(); }
    if (t >= D && !timer.fired.end) { timer.fired.end = true; signals.end(); }
    if (t >= D + A && !timer.fired.final) {
      timer.fired.final = true;
      if (A > 0) signals.final();
      timer.phase = "done";
    }
    drawTimer();
    if (timer.phase !== "done" && !timer.pausedAt) timer.raf = requestAnimationFrame(loop);
  }

  function fmt(sec) {
    sec = Math.max(0, Math.ceil(sec - 1e-6));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function drawTimer() {
    var el = document.querySelector(".timer");
    if (!el) return;
    var D = settings.discussionSeconds;
    var W = settings.warningBeforeEndSeconds;
    var A = settings.answerWritingSeconds;
    var t = timerElapsed();
    var cls, clock, label, frac;

    if (timer.phase === "idle") {
      cls = "idle"; clock = fmt(D); frac = 1;
      label = "Press Space to start the minute";
    } else if (t < D) {
      cls = t >= D - W ? "warning" : "running";
      clock = fmt(D - t); frac = (D - t) / D;
      label = t >= D - W ? W + " seconds left" : "Discussion";
    } else if (t < D + A) {
      cls = "writing"; clock = fmt(D + A - t); frac = (D + A - t) / Math.max(A, 1);
      label = "Time! Write down your answers";
    } else {
      cls = "done"; clock = "0:00"; frac = 0;
      label = "Hand in your answers";
    }
    el.className = "timer " + cls + (timer.pausedAt ? " paused" : "");
    el.querySelector(".clock").textContent = clock;
    el.querySelector(".bar > div").style.transform = "scaleX(" + Math.max(0, Math.min(1, frac)) + ")";
    el.querySelector(".label").textContent = timer.pausedAt ? "Paused (press P to resume)" : label;
  }

  // -------------------------------------------------------------- render ---

  var stage = document.getElementById("stage");

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function roundTitle(ri) {
    return data.rounds[ri].title || "Round " + (ri + 1);
  }

  function header(screen, extra) {
    var r = data.rounds[screen.round];
    return '<div class="q-head"><span>' + esc(roundTitle(screen.round)) + "</span>" +
      '<span class="num">Question ' + (screen.slot + 1) + '<span style="opacity:.5;font-size:.6em"> / ' +
      r.questions.length + "</span></span>" + (extra || "<span></span>") + "</div>";
  }

  function questionBody(q) {
    var hasText = !!q.text;
    var parts = [];
    if (q.handout) parts.push('<div class="handout">' + esc(q.handout) + "</div>");
    if (q.image) parts.push('<img class="q-image" src="' + esc(q.image) + '" alt="">');
    var html = '<div class="q-body' + (hasText ? "" : " image-only") + '">';
    if (hasText) html += '<div class="q-text">' + esc(q.text) + "</div>";
    if (parts.length) html += '<div class="q-side">' + parts.join("") + "</div>";
    return html + "</div>";
  }

  function render() {
    timerStop();
    var screen = flow[state.pos];
    var html = "";

    switch (screen.type) {
      case "title":
        html = '<h1 class="big-title">' + esc(data.title || "Pub Quiz") + "</h1>" +
          (data.subtitle ? '<div class="subtitle">' + esc(data.subtitle) + "</div>" : "") +
          '<div class="press-space">Space — start · Q — questions &amp; keys</div>';
        break;

      case "round":
        var r = data.rounds[screen.round];
        html = '<h1 class="big-title">' + esc(roundTitle(screen.round)) + "</h1>" +
          '<div class="subtitle">' + (r.subtitle ? esc(r.subtitle) : r.questions.length + " questions") + "</div>" +
          '<div class="press-space">Space — first question</div>';
        break;

      case "question":
        var q = questionFor(screen.round, screen.slot);
        html = header(screen) + questionBody(q) +
          '<div class="timer idle" title="Click or press Space to start">' +
          '<div class="clock"></div><div class="bar"><div></div></div><div class="label"></div></div>';
        break;

      case "answer":
        var qa = questionFor(screen.round, screen.slot);
        var accept = Array.isArray(qa.accept) ? qa.accept : (qa.accept ? [qa.accept] : []);
        var answerText = '<div class="answer-label">Answer</div>' +
          '<div class="answer">' + esc(qa.answer) + "</div>" +
          (accept.length ? '<div class="accept">Also accepted: ' + accept.map(esc).join(", ") + "</div>" : "") +
          (qa.comment ? '<div class="comment">' + esc(qa.comment) + "</div>" : "");
        if (qa.answerImage) {
          // Picture on the left, answer and comment on the right. If the picture can't load
          // (no internet at the venue), its figure hides and the text takes the whole screen.
          html = header(screen) +
            '<div class="answer-layout"><figure class="answer-figure">' +
            '<img class="answer-image" src="' + esc(qa.answerImage) + '" alt="" onerror="this.parentNode.hidden=true">' +
            (qa.answerImageCredit ? '<figcaption>' + esc(qa.answerImageCredit) + '</figcaption>' : "") +
            '</figure><div class="answer-text">' + answerText + '</div></div>' + meta(qa);
        } else {
          html = header(screen) + answerText + meta(qa);
        }
        break;

      case "roundEnd":
        var last = !data.rounds.slice(screen.round + 1).some(function (r) { return !r.tiebreaker; });
        html = '<h1 class="big-title">End of ' + esc(roundTitle(screen.round)) + "</h1>" +
          '<div class="subtitle">' + (last ? "Thank you for playing!" : "Short break") + "</div>" +
          '<div class="press-space">Space — continue</div>';
        break;

      case "end":
        html = '<h1 class="big-title">Thank you!</h1>' +
          '<div class="subtitle">' + esc(data.title || "Pub Quiz") + "</div>";
        break;
    }

    stage.innerHTML = html;
    stage.className = "screen-" + screen.type;
    if (screen.type === "question") {
      drawTimer();
      stage.querySelector(".timer").addEventListener("click", onSpace);
      fitText();
      stage.querySelectorAll("img").forEach(function (img) { img.addEventListener("load", fitText); });
    }
    if (screen.type === "answer") fitText();
    updateStatus();
    saveState();
    if (!overlay.hidden) renderOverview();
  }

  function meta(q) {
    var bits = [];
    if (q.author) bits.push("Author: " + esc(q.author));
    if (q.source) {
      var src = Array.isArray(q.source) ? q.source : [q.source];
      bits.push("Source: " + src.map(function (s) {
        return /^https?:\/\//.test(s) ? '<a href="' + esc(s) + '" target="_blank" rel="noopener">' + esc(s) + "</a>" : esc(s);
      }).join(", "));
    }
    return bits.length ? '<div class="meta">' + bits.join(" · ") + "</div>" : "";
  }

  // Shrink long question texts until everything fits on the screen.
  function fitText() {
    var el = stage.querySelector(".q-text, .comment");
    if (!el) return;
    el.style.removeProperty("--q-size");
    el.style.fontSize = "";
    var size = parseFloat(getComputedStyle(el).fontSize);
    var guard = 40;
    while (stage.scrollHeight > stage.clientHeight + 2 && size > 14 && guard--) {
      size *= 0.93;
      el.style.fontSize = size + "px";
    }
  }

  var statusLeft = document.getElementById("status-left");
  var statusRight = document.getElementById("status-right");

  function updateStatus() {
    var screen = flow[state.pos];
    var where = "";
    if (screen.round !== undefined) where = roundTitle(screen.round);
    if (screen.slot !== undefined) {
      where += " · Question " + (screen.slot + 1) + " · " + (screen.type === "answer" ? "answer" : "question");
      var s = state.slots[screen.round][screen.slot];
      if (s.kind === "spare") where += " (spare " + (s.index + 1) + ")";
    }
    statusLeft.textContent = where;
    statusRight.textContent = (soundOn ? "Sound on" : "Sound OFF") + " · Q — questions & keys";
  }

  // ------------------------------------------------------------ overview ---

  var overlay = document.getElementById("overlay");
  var overview = document.getElementById("overview");

  function renderOverview() {
    var cur = flow[state.pos];
    var html = "";
    data.rounds.forEach(function (r, ri) {
      html += '<div class="ov-round"><h3>' + esc(roundTitle(ri)) + "</h3>";
      state.slots[ri].forEach(function (s, si) {
        var q = questionFor(ri, si);
        var isCur = cur.round === ri && cur.slot === si;
        html += '<div class="ov-item' + (isCur ? " current" : "") + '" data-jump="' + ri + ":" + si + '"' +
          (q.hostNote ? ' title="Host note: ' + esc(q.hostNote) + '"' : "") + ">" +
          '<span class="n">' + (si + 1) + (s.kind === "spare" ? "*" : "") + "</span>" +
          '<span class="t">' + esc(q.text || q.handout || "(image)") + "</span>" +
          '<span class="a">' + esc(q.answer) + "</span></div>";
      });
      r.spares.forEach(function (q, xi) {
        var used = state.slots[ri].some(function (s) { return s.kind === "spare" && s.index === xi; });
        html += '<div class="ov-item spare' + (used ? " replaced" : "") + '" data-spare="' + ri + ":" + xi + '">' +
          '<span class="n">Spare ' + (xi + 1) + "</span>" +
          '<span class="t">' + esc(q.text || q.handout || "(image)") + "</span>" +
          '<span class="a">' + esc(q.answer) + "</span></div>";
      });
      html += "</div>";
    });
    overview.innerHTML = html;
  }

  overview.addEventListener("click", function (e) {
    var item = e.target.closest(".ov-item");
    if (!item) return;
    if (item.dataset.jump) {
      var p = item.dataset.jump.split(":").map(Number);
      goTo(flowIndex("question", p[0], p[1]));
      toggleOverlay(false);
    } else if (item.dataset.spare) {
      var sp = item.dataset.spare.split(":").map(Number);
      var cur = flow[state.pos];
      var target = cur.round === sp[0] && cur.slot !== undefined ? cur.slot : null;
      if (target === null) {
        alertInOverview("Go to a question of " + roundTitle(sp[0]) + " first, then click the spare to put it in its place.");
        return;
      }
      state.slots[sp[0]][target] = { kind: "spare", index: sp[1] };
      goTo(flowIndex("question", sp[0], target));
      toggleOverlay(false);
    }
  });

  function alertInOverview(msg) {
    var hint = overlay.querySelector("header .hint");
    hint.textContent = msg;
    hint.style.color = "var(--warn)";
  }

  function toggleOverlay(show) {
    if (show === undefined) show = overlay.hidden;
    if (show) {
      renderOverview();
      var hint = overlay.querySelector("header .hint");
      hint.style.color = "";
      hint.textContent = "Click a question to jump to it. Click a spare to put it in place of the current question.";
    }
    overlay.hidden = !show;
  }

  overlay.addEventListener("click", function (e) { if (e.target === overlay) toggleOverlay(false); });

  // ---------------------------------------------------------- navigation ---

  function flowIndex(type, round, slot) {
    for (var i = 0; i < flow.length; i++) {
      var s = flow[i];
      if (s.type === type && s.round === round && s.slot === slot) return i;
    }
    return 0;
  }

  function goTo(i) {
    state.pos = Math.max(0, Math.min(flow.length - 1, i));
    render();
  }

  function onSpace() {
    ctx(); // unlock audio on the first user gesture
    var screen = flow[state.pos];
    if (screen.type === "question") {
      if (timer.phase === "idle") { timerStart(); return; }
      if (timer.pausedAt) { timerTogglePause(); return; }
    }
    goTo(state.pos + 1);
  }

  // ---------------------------------------------------------------- theme ---
  // Light is the default (bright rooms); dark suits a dim venue or a projector.
  var themeButton = document.getElementById("theme-toggle");
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("pubquiz-theme", t); } catch (e) { /* ignore */ }
    if (themeButton) themeButton.textContent = t === "light" ? "Dark" : "Light";
  }
  function toggleTheme() {
    setTheme(document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light");
  }
  setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  if (themeButton) themeButton.addEventListener("click", function () { toggleTheme(); themeButton.blur(); });

  // Start over: back to the title screen. Asks for a second click so a stray click mid-game does no harm.
  var restartButton = document.getElementById("restart"), restartTimer = null;
  function startOver() { state.pos = 0; render(); }
  if (restartButton) restartButton.addEventListener("click", function () {
    restartButton.blur();
    if (restartButton.classList.contains("confirm") || state.pos === 0) {
      clearTimeout(restartTimer); restartButton.classList.remove("confirm"); restartButton.textContent = "Start over";
      startOver(); return;
    }
    restartButton.classList.add("confirm"); restartButton.textContent = "Click again to start over";
    restartTimer = setTimeout(function () { restartButton.classList.remove("confirm"); restartButton.textContent = "Start over"; }, 3000);
  });

  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (!overlay.hidden && k !== "Escape" && k !== "q" && k !== "Q") return;
    switch (k) {
      case " ":
      case "Spacebar":
        e.preventDefault();
        if (!e.repeat) onSpace();
        break;
      case "ArrowRight":
      case "PageDown":
        e.preventDefault(); goTo(state.pos + 1); break;
      case "ArrowLeft":
      case "PageUp":
      case "Backspace":
        e.preventDefault(); goTo(state.pos - 1); break;
      case "p": case "P":
        timerTogglePause(); break;
      case "r": case "R":
        if (flow[state.pos].type === "question") { timerStop(); drawTimer(); }
        break;
      case "m": case "M":
        soundOn = !soundOn; updateStatus(); break;
      case "l": case "L":
        toggleTheme(); break;
      case "t": case "T":
        ctx();
        signals.warning();
        setTimeout(signals.end, 900);
        setTimeout(signals.final, 3600);
        break;
      case "f": case "F":
        if (document.fullscreenElement) document.exitFullscreen();
        else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
        break;
      case "q": case "Q":
        toggleOverlay(); break;
      case "Escape":
        toggleOverlay(false); break;
      case "Home":
        goTo(0); break;
    }
  });

  window.addEventListener("resize", function () {
    var t = flow[state.pos] && flow[state.pos].type;
    if (t === "question" || t === "answer") fitText();
  });

  // ------------------------------------------------- drop a JSON to load ---

  var dropzone = document.getElementById("dropzone");
  var dragDepth = 0;
  document.addEventListener("dragenter", function (e) { e.preventDefault(); dragDepth++; dropzone.hidden = false; });
  document.addEventListener("dragleave", function () { if (--dragDepth <= 0) { dragDepth = 0; dropzone.hidden = true; } });
  document.addEventListener("dragover", function (e) { e.preventDefault(); });
  document.addEventListener("drop", function (e) {
    e.preventDefault();
    dragDepth = 0;
    dropzone.hidden = true;
    var file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    file.text().then(function (txt) {
      // Accept both plain JSON and the questions.js wrapper.
      var json = txt.replace(/^[\s\S]*?window\.QUIZ_DATA\s*=\s*/, "").replace(/;\s*$/, "");
      useData(JSON.parse(json), false);
    }).catch(showError);
  });

  function showError(err) {
    stage.innerHTML = '<div class="error">Could not load the questions: ' + esc(err.message || err) + "</div>";
  }

  // ---------------------------------------------------------------- boot ---

  try {
    if (!window.QUIZ_DATA) throw new Error("questions.js was not found or is empty.");
    useData(window.QUIZ_DATA, true);
  } catch (err) {
    showError(err);
  }
})();
