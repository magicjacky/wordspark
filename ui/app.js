(() => {
  "use strict";

  const DATA = JSON.parse(document.getElementById("wq-data").textContent);
  const ART = JSON.parse(document.getElementById("wq-art").textContent);
  const AUDIO_MAP = JSON.parse(document.getElementById("wq-audio").textContent);

  const STORE_KEY = "wordquest_v2_state_" + (DATA.id || "default");
  const HEROES = [
    { id: "mia", name: "橘猫小魔导 Mia", role: "自然拼读连击型", perk: "每答对一词额外 +20% 金币，3 连击召唤星辰羽毛雨", ultName: "星辰羽毛风暴" },
    { id: "max", name: "柴犬小骑士 Max", role: "勇者护盾防错型", perk: "每局自带 1 次护盾免伤，答错不丢连击并自动朗读纠错", ultName: "金盾圣光斩" },
    { id: "ollie", name: "猫头鹰博士 Ollie", role: "精听洞察博学型", perk: "拼词提示免费且自带额外暴击伤害，专注精听破关", ultName: "魔法书卷风暴" }
  ];
  const MONSTERS = {
    slime: { id: "slime", name: "迷糊墨水史莱姆", hp: 900, taunt: "咕噜咕噜～拼写小心漏字母！" },
    gremlin: { id: "gremlin", name: "贪吃三明治怪", hp: 1000, taunt: "想抢走我的大三明治？先过听写关！" },
    drake: { id: "drake", name: "拼写小火龙", hp: 1150, taunt: "呼哧！长单词音节你分得清吗？" },
    owl_king: { id: "owl_king", name: "时钟猫头鹰魔王", hp: 1400, taunt: "铃声响起！准备迎接全单元终极考验！" }
  };
  const UNIT_MONSTER = ["slime", "gremlin", "drake", "owl_king"];

  const loadState = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      return {
        hero: raw.hero || "mia",
        accent: raw.accent || "us",
        theme: raw.theme || "sunlit",
        sfx: raw.sfx !== false,
        motion: raw.motion !== false,
        coins: Number(raw.coins || 0),
        mastered: new Set(raw.mastered || []),
        mistakes: new Set(raw.mistakes || []),
        blitzBest: Number(raw.blitzBest || 0)
      };
    } catch {
      return { hero: "mia", accent: "us", theme: "sunlit", sfx: true, motion: true, coins: 0, mastered: new Set(), mistakes: new Set(), blitzBest: 0 };
    }
  };
  const state = loadState();
  const saveState = () => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        hero: state.hero, accent: state.accent, theme: state.theme, sfx: state.sfx, motion: state.motion,
        coins: state.coins, mastered: [...state.mastered], mistakes: [...state.mistakes], blitzBest: state.blitzBest
      }));
    } catch {}
  };

  // Normalize single-book OR multi-book (`books: [...]`) data cleanly
  const BOOKS = Array.isArray(DATA.books) && DATA.books.length
    ? DATA.books
    : [{ id: DATA.id || "book_1", title: DATA.title || "英语词库", units: DATA.units || [] }];

  let curTab = "hub";
  let curBookIdx = 0;
  let curUnitIdx = 0;
  let cardOrder = [];
  let cardPos = 0;
  let cardFlipped = false;

  const $ = (id) => document.getElementById(id);
  const curBook = () => BOOKS[curBookIdx] || BOOKS[0];
  const bookWords = () => curBook().units.flatMap((u, ui) => u.words.map((w) => ({ ...w, _uIdx: ui, _uTitle: u.title })));
  const allWords = () => BOOKS.flatMap((b, bi) => b.units.flatMap((u, ui) => u.words.map((w) => ({ ...w, _bIdx: bi, _uIdx: ui, _uTitle: u.title }))));
  const curUnit = () => curBook().units[curUnitIdx] || curBook().units[0];

  /* Layer-3 Storybook Watercolor Phonics Emblem SVG fallback (never broken, zero generic white boxes!) */
  const EMBLEM_CACHE = {};
  const EMBLEM_PALETTES = [
    ["#FFF4E0", "#FDE2B8", "#C9462B", "#E8985E"],
    ["#E8F4FA", "#CBE6F5", "#1E649B", "#5B9BD5"],
    ["#E9F7F0", "#C8EBD9", "#1A7A55", "#4BA882"],
    ["#F6ECFA", "#E6CEF2", "#7C3E99", "#AE74CC"],
    ["#FFF0F2", "#FAD4DB", "#BE2E4A", "#E36B82"]
  ];
  const makeStorybookEmblem = (wordStr) => {
    const key = String(wordStr || "").toLowerCase();
    if (EMBLEM_CACHE[key]) return EMBLEM_CACHE[key];
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    const [bg1, bg2, fg, acc] = EMBLEM_PALETTES[hash % EMBLEM_PALETTES.length];
    const wObj = allWords().find((x) => x.word.toLowerCase() === key);
    const syl = wObj && Array.isArray(wObj.syllables) && wObj.syllables.length ? wObj.syllables.join(" · ") : wordStr;
    const initial = (wordStr || "W").trim().charAt(0).toUpperCase();
    const pos = (wObj && wObj.pos) ? wObj.pos : "word";
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient>
      </defs>
      <rect width="360" height="360" fill="url(#g)"/>
      <circle cx="52" cy="54" r="36" fill="${acc}" opacity="0.16"/>
      <circle cx="310" cy="306" r="48" fill="${acc}" opacity="0.18"/>
      <rect x="24" y="24" width="312" height="312" rx="28" fill="none" stroke="${acc}" stroke-width="3" stroke-dasharray="8 7" opacity="0.45"/>
      <circle cx="180" cy="148" r="72" fill="#FFFDF8" stroke="${acc}" stroke-width="4"/>
      <text x="180" y="176" text-anchor="middle" font-family="Trebuchet MS,Georgia,sans-serif" font-size="88" font-weight="900" fill="${fg}">${esc(initial)}</text>
      <rect x="136" y="42" width="88" height="28" rx="14" fill="${fg}"/>
      <text x="180" y="61" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="800" fill="#FFFDF8">${esc(pos)}</text>
      <line x1="48" y1="252" x2="312" y2="252" stroke="#DC2626" stroke-width="1.5" opacity="0.35"/>
      <line x1="48" y1="274" x2="312" y2="274" stroke="#2563EB" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.45"/>
      <line x1="48" y1="296" x2="312" y2="296" stroke="#2563EB" stroke-width="1.5" opacity="0.45"/>
      <line x1="48" y1="316" x2="312" y2="316" stroke="#DC2626" stroke-width="1.5" opacity="0.35"/>
      <text x="180" y="294" text-anchor="middle" font-family="Trebuchet MS,sans-serif" font-size="${syl.length > 14 ? 22 : 28}" font-weight="900" fill="${fg}">${esc(syl)}</text>
    </svg>`;
    const uri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    EMBLEM_CACHE[key] = uri;
    return uri;
  };
  const wordImg = (word) => ART.words[String(word || "").toLowerCase()] || makeStorybookEmblem(word);
  const heroMeta = (id) => HEROES.find((h) => h.id === id) || HEROES[0];

  /* ====== TOAST ====== */
  let toastTimer = null;
  const showToast = (msg) => {
    const el = $("toastBanner");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2100);
  };

  /* ====== WEB AUDIO SYNTHESIZED GAME SFX (100% OFFLINE) ====== */
  let actx = null;
  const ensureAudioCtx = () => {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) actx = new AC();
    }
    if (actx && actx.state === "suspended") actx.resume().catch(() => {});
    return actx;
  };
  const playTone = (freq, dur, type = "triangle", vol = 0.14, delay = 0, freqEnd = null) => {
    if (!state.sfx) return;
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  };
  const SFX = {
    click: () => playTone(660, 0.07, "triangle", 0.10, 0, 880),
    tile: (step = 0) => {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
      playTone(scale[step % scale.length], 0.11, "sine", 0.14);
    },
    flip: () => playTone(420, 0.11, "sine", 0.09, 0, 740),
    coin: () => { playTone(987.77, 0.09, "triangle", 0.15, 0); playTone(1318.5, 0.22, "triangle", 0.15, 0.08); },
    hit: () => {
      playTone(220, 0.12, "sawtooth", 0.14, 0, 95);
      playTone(660, 0.14, "triangle", 0.14, 0.03, 990);
      playTone(880, 0.18, "sine", 0.12, 0.08);
    },
    ult: () => {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => playTone(f, 0.22, "triangle", 0.16, i * 0.055));
      playTone(160, 0.32, "sawtooth", 0.16, 0.15, 65);
    },
    wrong: () => { playTone(260, 0.15, "sine", 0.11, 0, 195); playTone(200, 0.18, "sine", 0.10, 0.12, 165); },
    win: () => {
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => playTone(f, i === 5 ? 0.42 : 0.14, "triangle", 0.16, i * 0.11));
    }
  };

  /* ====== OFFLINE NEURAL TTS AUDIO PLAYER ====== */
  let curAudioEl = null;
  const setEqPlaying = (playing) => {
    [$("fcEq"), $("dictEq")].forEach((el) => { if (el) el.classList.toggle("playing", !!playing); });
  };
  const stopAudio = () => {
    if (curAudioEl) {
      try { curAudioEl.pause(); curAudioEl.currentTime = 0; } catch {}
      curAudioEl = null;
    }
    setEqPlaying(false);
  };
  const playClip = (key, rate = 1.0) => new Promise((resolve) => {
    stopAudio();
    const uri = AUDIO_MAP[key];
    if (!uri) {
      // Fallback browser speech synthesis only if clip missing
      try {
        if ("speechSynthesis" in window) {
          const u = new SpeechSynthesisUtterance(key.replace(/^(us|uk|ex|zh):/, ""));
          u.lang = key.startsWith("zh:") ? "zh-CN" : (key.startsWith("uk:") ? "en-GB" : "en-US");
          u.rate = rate;
          u.onend = () => { setEqPlaying(false); resolve(); };
          u.onerror = () => { setEqPlaying(false); resolve(); };
          setEqPlaying(true);
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
          return;
        }
      } catch {}
      resolve();
      return;
    }
    const a = new Audio(uri);
    a.playbackRate = rate;
    curAudioEl = a;
    setEqPlaying(true);
    const done = () => { if (curAudioEl === a) { curAudioEl = null; setEqPlaying(false); } resolve(); };
    a.onended = done;
    a.onerror = done;
    const p = a.play();
    if (p && p.catch) p.catch(done);
  });
  const speakWord = (word, slow = false) => playClip(`${state.accent}:${word.toLowerCase()}`, slow ? 0.75 : 1.0);
  const speakExample = (word) => playClip(`ex:${word.toLowerCase()}`, 1.0);
  const speakZh = (word) => playClip(`zh:${word.toLowerCase()}`, 1.0);

  /* ====== PRELOAD CANVAS IMAGES ====== */
  const IMG_CACHE = {};
  const loadImg = (key, src) => {
    const im = new Image();
    im.src = src;
    IMG_CACHE[key] = im;
  };
  loadImg("arena_day", ART.arenas.day);
  loadImg("arena_night", ART.arenas.night);
  Object.entries(ART.heroes).forEach(([k, poses]) => {
    loadImg(`hero_${k}_idle`, poses.idle);
    loadImg(`hero_${k}_attack`, poses.attack);
  });
  Object.entries(ART.monsters).forEach(([k, src]) => loadImg(`monster_${k}`, src));

  /* ====== HUD & GLOBAL SYNC ====== */
  const applyTheme = (t) => {
    state.theme = t;
    document.documentElement.setAttribute("data-theme", t);
    document.querySelectorAll("[data-theme-set]").forEach((b) => b.classList.toggle("active", b.dataset.themeSet === t));
    saveState();
  };
  const applyAccent = (acc) => {
    state.accent = acc;
    document.querySelectorAll("[data-accent]").forEach((b) => b.classList.toggle("active", b.dataset.accent === acc));
    if ($("fcVoiceBadge")) $("fcVoiceBadge").textContent = acc === "us" ? "美音 US · 离线真人" : "英音 UK · 离线真人";
    saveState();
  };
  const syncHud = () => {
    const total = allWords().length;
    const mCount = state.mastered.size;
    const lvl = Math.min(9, 1 + Math.floor((state.coins + mCount * 20) / 140));
    $("hudHeroImg").src = ART.heroes[state.hero]?.idle || "";
    $("hudLvlPill").textContent = `LV.${lvl}`;
    $("hudCoins").textContent = String(state.coins);
    $("hudMastered").textContent = `${mCount}/${total}`;
    $("navMistakeCount").textContent = String(state.mistakes.size);
    $("navMistakeCount").style.display = state.mistakes.size > 0 ? "inline-flex" : "none";
    $("albumMistakeCnt").textContent = String(state.mistakes.size);
    $("btnSfx").classList.toggle("active", state.sfx);
    $("btnMotion").classList.toggle("active", state.motion);

    const u = curUnit();
    const uMastered = u.words.filter((w) => state.mastered.has(w.word.toLowerCase())).length;
    $("unitProgText").textContent = `${u.title} · 已收服 ${uMastered}/${u.words.length}`;
    $("unitProgFill").style.width = `${Math.round((uMastered / Math.max(1, u.words.length)) * 100)}%`;
  };
  const addCoins = (n) => {
    const mult = state.hero === "mia" ? 1.2 : 1.0;
    state.coins += Math.round(n * mult);
    saveState();
    syncHud();
  };

  /* ====== UNIT STRIP & MULTI-BOOK ROUTING ====== */
  const renderBookSelect = () => {
    const sel = $("bookSelect");
    if (!sel) return;
    if (BOOKS.length <= 1) {
      sel.style.display = "none";
      return;
    }
    sel.style.display = "inline-block";
    sel.innerHTML = "";
    BOOKS.forEach((b, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      const cnt = b.units.reduce((a, u) => a + u.words.length, 0);
      opt.textContent = `${b.title} (${cnt}词)`;
      if (idx === curBookIdx) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.onchange = () => {
      curBookIdx = Number(sel.value) || 0;
      SFX.click();
      selectUnit(0);
    };
  };
  const renderUnitStrip = () => {
    renderBookSelect();
    const wrap = $("unitPills");
    wrap.innerHTML = "";
    curBook().units.forEach((u, idx) => {
      const btn = document.createElement("button");
      btn.className = "unit-chip" + (idx === curUnitIdx ? " active" : "");
      btn.textContent = u.title;
      btn.onclick = () => {
        SFX.click();
        selectUnit(idx);
      };
      wrap.appendChild(btn);
    });
  };
  const selectUnit = (idx) => {
    curUnitIdx = idx;
    cardOrder = curUnit().words.map((_, i) => i);
    cardPos = 0;
    cardFlipped = false;
    renderUnitStrip();
    syncHud();
    renderHubIslands();
    renderCard();
    if (curTab === "battle") startBattle();
    if (curTab === "dictation") { renderAlbum(); renderA4Sheet(); }
  };
  const switchTab = (tab) => {
    stopAudio();
    if (tab !== "blitz") stopBlitzTimer();
    if (tab !== "dictation") stopDictation(false);
    curTab = tab;
    document.querySelectorAll(".nav-pill").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${tab}`));
    if (tab === "cards") renderCard();
    if (tab === "battle") {
      if (!battle.active) startBattle();
      else resizeBattleCanvas();
    }
    if (tab === "blitz") resizeBlitzCanvas();
    if (tab === "dictation") { renderAlbum(); renderA4Sheet(); }
  };

  /* ====== TAB 1: HUB BANNER CANVAS + HERO PICKER + ISLANDS ====== */
  const renderHeroPicker = () => {
    const grid = $("heroPickerGrid");
    grid.innerHTML = "";
    HEROES.forEach((h) => {
      const card = document.createElement("div");
      card.className = "hero-card" + (state.hero === h.id ? " selected" : "");
      card.innerHTML = `
        <img src="${ART.heroes[h.id].idle}" alt="${h.name}">
        <div>
          <div class="hero-card-name">${h.name}</div>
          <span class="hero-card-role">${h.role}</span>
          <div class="hero-card-perk">${h.perk}</div>
        </div>`;
      card.onclick = () => {
        state.hero = h.id;
        saveState();
        SFX.coin();
        syncHud();
        renderHeroPicker();
        showToast(`已切换出战伙伴：${h.name}！`);
        if ($("hudHeroName")) $("hudHeroName").textContent = h.name;
      };
      grid.appendChild(card);
    });
  };
  const renderHubIslands = () => {
    const grid = $("islandGrid");
    grid.innerHTML = "";
    const totalW = allWords().length;
    const artCnt = Object.keys(ART.words || {}).length;
    if ($("hubDesc")) {
      $("hubDesc").textContent = `收录 ${totalW} 个高频核心词（含 ${artCnt} 张原创水彩绘本插画）、3 位动态萌宠伙伴、60 帧怪兽擂台对决与免家长张嘴的自动报听写，发到手机微信断网也能畅玩。`;
    }
    curBook().units.forEach((u, idx) => {
      const mCnt = u.words.filter((w) => state.mastered.has(w.word.toLowerCase())).length;
      const ratio = mCnt / Math.max(1, u.words.length);
      const stars = ratio >= 0.9 ? "★★★" : ratio >= 0.45 ? "★★☆" : ratio > 0 ? "★☆☆" : "☆☆☆";
      const previews = u.words.slice(0, 4).map((w) => `<img src="${wordImg(w.word)}" alt="${w.word}" loading="lazy">`).join("");
      const mon = MONSTERS[UNIT_MONSTER[idx % UNIT_MONSTER.length]];
      const card = document.createElement("div");
      card.className = "island-card" + (idx === curUnitIdx ? " active-island" : "");
      card.innerHTML = `
        <div class="island-fan">${previews}</div>
        <div class="island-title-row">
          <div class="island-title">${u.title}</div>
          <div class="island-stars">${stars}</div>
        </div>
        <div class="island-topic">${u.topic || ""} · 共 ${u.words.length} 词（已收服 ${mCnt} 词）· 守关：${mon.name}</div>
        <div class="island-btns">
          <button class="btn-game btn-primary btn-sm" data-act="cards">翻绘本卡</button>
          <button class="btn-game btn-emerald btn-sm" data-act="battle">挑战怪兽</button>
        </div>`;
      card.querySelector('[data-act="cards"]').onclick = () => { SFX.click(); selectUnit(idx); switchTab("cards"); };
      card.querySelector('[data-act="battle"]').onclick = () => { SFX.click(); selectUnit(idx); switchTab("battle"); startBattle(); };
      grid.appendChild(card);
    });
  };

  /* Ambient Hub Banner Live Loop */
  const hubSparkles = Array.from({ length: 24 }, () => ({
    x: Math.random() * 960, y: Math.random() * 320,
    r: 1.5 + Math.random() * 2.8, vy: -0.25 - Math.random() * 0.45,
    vx: (Math.random() - 0.5) * 0.35, ph: Math.random() * Math.PI * 2
  }));
  const drawHubBanner = (t) => {
    const cv = $("hubBannerCanvas");
    if (!cv || curTab !== "hub") return;
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    const bg = IMG_CACHE[state.theme === "night" ? "arena_night" : "arena_day"];
    ctx.clearRect(0, 0, W, H);
    if (bg && bg.complete) {
      const drift = state.motion ? Math.sin(t * 0.0004) * 14 : 0;
      ctx.drawImage(bg, -18 + drift, -40, W + 36, H + 120);
    }
    // Draw active hero waving on left & friendly monster peeking on right
    const hImg = IMG_CACHE[`hero_${state.hero}_idle`];
    const mImg = IMG_CACHE[`monster_${UNIT_MONSTER[curUnitIdx % UNIT_MONSTER.length]}`];
    const bob = state.motion ? Math.sin(t * 0.0038) * 6 : 0;
    const sqY = state.motion ? 1 + Math.sin(t * 0.0038) * 0.03 : 1;
    if (hImg && hImg.complete) {
      ctx.save();
      ctx.translate(125, 295 + bob);
      ctx.scale(1 / sqY, sqY);
      ctx.fillStyle = "rgba(20,16,8,0.22)";
      ctx.beginPath(); ctx.ellipse(0, 6, 48, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(hImg, -84, -162, 168, 168);
      ctx.restore();
    }
    if (mImg && mImg.complete) {
      ctx.save();
      ctx.translate(835, 295 - bob * 0.8);
      ctx.scale(1 / sqY, sqY);
      ctx.fillStyle = "rgba(20,16,8,0.22)";
      ctx.beginPath(); ctx.ellipse(0, 6, 52, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(mImg, -82, -160, 164, 164);
      ctx.restore();
    }
    if (state.motion) {
      hubSparkles.forEach((p) => {
        p.y += p.vy; p.x += p.vx;
        if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
        const a = 0.35 + 0.55 * Math.sin(t * 0.004 + p.ph);
        ctx.fillStyle = `rgba(255, 240, 175, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      });
    }
  };

  /* ====== TAB 2: 3D ILLUSTRATED FLASHCARDS ====== */
  const curCardWord = () => {
    const words = curUnit().words;
    if (!cardOrder.length) cardOrder = words.map((_, i) => i);
    return words[cardOrder[cardPos] ?? 0] || words[0];
  };
  const spawnArtSparkles = () => {
    const layer = $("fcArtSparkles");
    if (!layer || !state.motion) return;
    layer.innerHTML = "";
    for (let i = 0; i < 12; i++) {
      const d = document.createElement("span");
      d.className = "spark-dot";
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
      const dist = 55 + Math.random() * 55;
      d.style.left = "50%"; d.style.top = "50%";
      d.style.setProperty("--dx", `${Math.cos(ang) * dist}px`);
      d.style.setProperty("--dy", `${Math.sin(ang) * dist}px`);
      layer.appendChild(d);
    }
    const frame = $("fcArtFrame");
    frame.classList.remove("pop");
    void frame.offsetWidth;
    frame.classList.add("pop");
  };
  const renderFilmstrip = () => {
    const strip = $("wordFilmstrip");
    strip.innerHTML = "";
    const words = curUnit().words;
    cardOrder.forEach((wIdx, pos) => {
      const w = words[wIdx];
      const div = document.createElement("div");
      div.className = "film-item" + (pos === cardPos ? " active" : "") + (state.mastered.has(w.word.toLowerCase()) ? " mastered" : "");
      div.innerHTML = `<img src="${wordImg(w.word)}" alt="${w.word}" loading="lazy"><span>${w.word}</span>`;
      div.onclick = () => {
        cardPos = pos; cardFlipped = false; SFX.click(); renderCard();
        if ($("chkAutoPlay").checked) speakWord(curCardWord().word);
      };
      strip.appendChild(div);
    });
  };
  const renderCard = () => {
    const w = curCardWord();
    const u = curUnit();
    const key = w.word.toLowerCase();
    $("cardCounter").textContent = `第 ${cardPos + 1} / ${u.words.length} 词`;
    $("cardTopicLabel").textContent = `${u.title} · ${u.topic}`;
    $("fcPos").textContent = w.pos || "n.";
    $("fcVoiceBadge").textContent = state.accent === "us" ? "美音 US · 离线真人" : "英音 UK · 离线真人";
    $("fcTrickyBadge").style.display = state.mistakes.has(key) ? "inline-block" : "none";
    $("masteredStamp").classList.toggle("show", state.mastered.has(key));
    $("fcArtImg").src = wordImg(w.word);
    $("fcPlainWord").textContent = w.word;
    $("fcIpa").textContent = w.ipa || "";

    const sylWrap = $("fcSyllables");
    sylWrap.innerHTML = "";
    const syls = Array.isArray(w.syllables) && w.syllables.length ? w.syllables : [w.word];
    syls.forEach((s, i) => {
      if (i > 0 && s !== "-" && syls[i - 1] !== "-") {
        const dot = document.createElement("span");
        dot.className = "syl-dot";
        dot.textContent = "·";
        sylWrap.appendChild(dot);
      }
      const chip = document.createElement("span");
      chip.className = `syl-chip syl-c${i % 4}`;
      chip.textContent = s;
      chip.onclick = (e) => {
        e.stopPropagation();
        SFX.tile(i);
        chip.classList.remove("bounce");
        void chip.offsetWidth;
        chip.classList.add("bounce");
        speakWord(w.word, false);
      };
      sylWrap.appendChild(chip);
    });

    $("fcBackImg").src = wordImg(w.word);
    $("fcBackWord").textContent = w.word;
    $("fcBackIpa").textContent = w.ipa || "";
    $("fcBackMeaning").textContent = w.meaning;
    $("fcExEn").textContent = w.example_en || "";
    $("fcExZh").textContent = w.example_zh || "";
    $("fcTipText").textContent = w.tip || "多跟读两遍并结合插画记拼写";
    $("card3d").classList.toggle("is-flipped", cardFlipped);
    renderFilmstrip();
  };

  /* 3D Foil Tilt on Flashcard */
  $("card3dWrap").addEventListener("mousemove", (e) => {
    if (!state.motion || cardFlipped) return;
    const rect = $("card3dWrap").getBoundingClientRect();
    const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -7;
    const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 9;
    $("card3d").style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    $("foilGlare").style.background = `radial-gradient(circle at ${px}% ${py}%, rgba(255,224,130,0.32) 0%, rgba(255,255,255,0) 58%)`;
  });
  $("card3dWrap").addEventListener("mouseleave", () => {
    $("card3d").style.transform = cardFlipped ? "rotateY(180deg)" : "";
  });
  $("card3d").addEventListener("click", (e) => {
    if (e.target.closest("button") || e.target.closest(".syl-chip") || e.target.closest(".art-frame")) return;
    cardFlipped = !cardFlipped;
    SFX.flip();
    $("card3d").style.transform = cardFlipped ? "rotateY(180deg)" : "";
    $("card3d").classList.toggle("is-flipped", cardFlipped);
  });
  $("fcArtFrame").onclick = (e) => { e.stopPropagation(); spawnArtSparkles(); SFX.click(); speakWord(curCardWord().word); };
  $("btnSpeakWord").onclick = (e) => { e.stopPropagation(); spawnArtSparkles(); speakWord(curCardWord().word, false); };
  $("btnSpeakSlow").onclick = (e) => { e.stopPropagation(); speakWord(curCardWord().word, true); };
  $("btnSpeakExample").onclick = (e) => { e.stopPropagation(); speakExample(curCardWord().word); };
  $("btnBackSpeak").onclick = (e) => { e.stopPropagation(); speakWord(curCardWord().word, false); };
  $("btnBackPlayEx").onclick = (e) => { e.stopPropagation(); speakExample(curCardWord().word); };
  $("btnFlipCard").onclick = () => { cardFlipped = !cardFlipped; SFX.flip(); $("card3d").style.transform = cardFlipped ? "rotateY(180deg)" : ""; $("card3d").classList.toggle("is-flipped", cardFlipped); };
  $("btnShuffleCards").onclick = () => {
    SFX.click();
    for (let i = cardOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cardOrder[i], cardOrder[j]] = [cardOrder[j], cardOrder[i]];
    }
    cardPos = 0; cardFlipped = false; renderCard(); showToast("已打乱本岛词序");
  };
  const stepCard = (delta) => {
    const n = cardOrder.length || 1;
    cardPos = (cardPos + delta + n) % n;
    cardFlipped = false;
    $("card3d").style.transform = "";
    renderCard();
    if ($("chkAutoPlay").checked) speakWord(curCardWord().word, false);
  };
  $("btnPrevCard").onclick = () => { SFX.click(); stepCard(-1); };
  $("btnNextCard").onclick = () => { SFX.click(); stepCard(1); };
  $("btnMarkMaster").onclick = () => {
    const key = curCardWord().word.toLowerCase();
    const isNew = !state.mastered.has(key);
    state.mastered.add(key);
    state.mistakes.delete(key);
    if (isNew) addCoins(10); else { saveState(); syncHud(); }
    SFX.coin();
    $("masteredStamp").classList.add("show");
    spawnArtSparkles();
    showToast(isNew ? `★ 成功收服「${curCardWord().word}」+10 金币！` : `继续保持！「${curCardWord().word}」已掌握`);
    setTimeout(() => stepCard(1), 520);
  };
  $("btnMarkMistake").onclick = () => {
    const key = curCardWord().word.toLowerCase();
    state.mistakes.add(key);
    saveState(); syncHud();
    SFX.wrong();
    renderCard();
    showToast(`已将「${curCardWord().word}」收入错词本`);
  };

  /* ====== TAB 3: LIVE 60FPS CANVAS MONSTER BATTLE ARENA ====== */
  const battle = {
    active: false,
    mode: "sniper", // sniper | cannon | boss
    monsterId: "slime",
    bossMaxHp: 1000,
    bossHp: 1000,
    hearts: 3,
    shieldUsed: false,
    combo: 0,
    maxCombo: 0,
    ultCharge: 0,
    round: 0,
    totalRounds: 10,
    correctCount: 0,
    earnedCoins: 0,
    queue: [],
    curWord: null,
    curSubMode: "sniper",
    locked: false,
    // Game-feel animation state (game-feel skill patterns!)
    trauma: 0,
    shakeTime: 0,
    hitStopLeft: 0,
    heroPose: "idle",
    heroAnimT: 0,
    heroLungeX: 0,
    bossFlash: 0,
    bossKnockX: 0,
    bossScaleX: 1,
    bossScaleY: 1,
    ultBannerT: 0,
    ultBannerText: "",
    projectiles: [],
    particles: [],
    popups: [],
    motes: Array.from({ length: 26 }, () => ({
      x: Math.random() * 960, y: Math.random() * 320,
      r: 1.4 + Math.random() * 2.6, vy: -0.22 - Math.random() * 0.4,
      vx: (Math.random() - 0.5) * 0.4, ph: Math.random() * Math.PI * 2
    })),
    // Cannon state
    cannonTarget: "",
    cannonSlots: [],
    cannonPool: []
  };

  const addTrauma = (amt) => { if (state.motion) battle.trauma = Math.min(1, battle.trauma + amt); };
  const triggerHitStop = (sec) => { if (state.motion) battle.hitStopLeft = Math.max(battle.hitStopLeft, sec); };

  const spawnBattleParticles = (x, y, count, palette) => {
    const n = state.motion ? count : Math.min(6, count);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 6.5;
      battle.particles.push({
        x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 2.4,
        g: 0.16, size: 4 + Math.random() * 6, life: 1.0, decay: 0.018 + Math.random() * 0.018,
        color: palette[i % palette.length], star: i % 2 === 0
      });
    }
  };
  const spawnPopup = (x, y, text, color, big = false) => {
    battle.popups.push({ x, y, vy: -1.6, text, color, big, life: 1.0 });
  };

  const fireHeroAttack = (isUlt = false) => {
    const dmg = isUlt ? (state.hero === "ollie" ? 390 : 340) : (120 + battle.combo * 18);
    battle.heroPose = "attack";
    battle.heroAnimT = isUlt ? 0.85 : 0.45;
    battle.heroLungeX = isUlt ? 95 : 58;

    if (isUlt) {
      SFX.ult();
      battle.ultBannerT = 1.25;
      battle.ultBannerText = `✦ ${heroMeta(state.hero).ultName} · 超必杀！ ✦`;
      for (let i = 0; i < 8; i++) {
        battle.projectiles.push({
          x: 240 + Math.random() * 420, y: -25 - i * 28,
          tx: 730 + (Math.random() - 0.5) * 90, ty: 205 + (Math.random() - 0.5) * 50,
          t: 0, dur: 0.34 + i * 0.04, isUlt: true, dmg: i === 7 ? dmg : 0, color: ["#F59E0B", "#EC4899", "#38BDF8", "#34D399"][i % 4]
        });
      }
    } else {
      SFX.hit();
      battle.projectiles.push({
        x: 265, y: 205, tx: 735, ty: 205, t: 0, dur: 0.24, isUlt: false, dmg,
        color: state.hero === "mia" ? "#F59E0B" : state.hero === "max" ? "#EF4444" : "#10B981"
      });
    }
  };

  const onProjectileImpact = (p) => {
    if (p.dmg > 0) {
      battle.bossHp = Math.max(0, battle.bossHp - p.dmg);
      battle.bossFlash = p.isUlt ? 0.28 : 0.16;
      battle.bossKnockX = p.isUlt ? 38 : 22;
      battle.bossScaleX = 0.78;
      battle.bossScaleY = 1.24;
      addTrauma(p.isUlt ? 0.80 : 0.38);
      triggerHitStop(p.isUlt ? 0.11 : 0.045);
      spawnBattleParticles(p.tx, p.ty, p.isUlt ? 42 : 16, ["#FBBF24", "#F97316", "#38BDF8", "#FFFBEB", "#34D399"]);
      spawnPopup(p.tx, p.ty - 55, p.isUlt ? `超必杀 -${p.dmg}!` : `-${p.dmg}`, p.isUlt ? "#FCD34D" : "#FFFDF7", p.isUlt);
      syncBattleHud();
    } else {
      spawnBattleParticles(p.tx, p.ty, 8, ["#FBBF24", "#38BDF8", "#FFF"]);
    }
  };

  const syncBattleHud = () => {
    const hm = heroMeta(state.hero);
    const mon = MONSTERS[battle.monsterId];
    $("hudHeroName").textContent = hm.name;
    $("hudHearts").textContent = "❤️".repeat(Math.max(0, battle.hearts)) + "🤍".repeat(Math.max(0, 3 - battle.hearts));
    $("hudUltText").textContent = `${battle.ultCharge} / 3`;
    $("hudUltFill").style.width = `${Math.min(100, (battle.ultCharge / 3) * 100)}%`;
    const ultReady = battle.ultCharge >= 3 && !battle.locked;
    $("btnCastUlt").disabled = !ultReady;
    $("btnCastUlt").classList.toggle("ready", ultReady);
    $("ultBtnLabel").textContent = ultReady ? `释放${hm.ultName}！` : `必杀蓄力 (${battle.ultCharge}/3)`;

    $("hudBossName").textContent = mon.name;
    $("hudBossHpText").textContent = `${battle.bossHp} / ${battle.bossMaxHp}`;
    $("hudBossHpFill").style.width = `${Math.round((battle.bossHp / Math.max(1, battle.bossMaxHp)) * 100)}%`;
    $("hudBossStatus").textContent = battle.bossHp <= 0 ? "已被击退！" : battle.bossHp < battle.bossMaxHp * 0.35 ? "快撑不住啦！" : mon.taunt;

    $("battleRoundPill").textContent = `第 ${Math.min(battle.round + 1, battle.totalRounds)} / ${battle.totalRounds} 回合`;
    $("battleComboPill").textContent = battle.combo > 0 ? `🔥 ${battle.combo} 连击` : "0 连击";
    $("battleComboPill").classList.toggle("hot", battle.combo >= 3);
  };

  const startBattle = () => {
    const sel = $("selMonster").value;
    battle.monsterId = sel === "auto"
      ? (battle.mode === "boss" ? "owl_king" : UNIT_MONSTER[curUnitIdx % UNIT_MONSTER.length])
      : sel;
    const mon = MONSTERS[battle.monsterId];
    battle.active = true;
    battle.bossMaxHp = mon.hp;
    battle.bossHp = mon.hp;
    battle.hearts = 3;
    battle.shieldUsed = false;
    battle.combo = 0;
    battle.maxCombo = 0;
    battle.ultCharge = 0;
    battle.round = 0;
    battle.correctCount = 0;
    battle.earnedCoins = 0;
    battle.locked = false;
    battle.projectiles = [];
    battle.particles = [];
    battle.popups = [];
    $("battleResultOverlay").style.display = "none";

    const pool = (battle.mode === "boss" ? allWords() : curUnit().words).slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    battle.totalRounds = Math.min(10, pool.length);
    battle.queue = pool.slice(0, battle.totalRounds);
    syncBattleHud();
    loadBattleRound();
  };

  const finishBattle = (won) => {
    battle.locked = true;
    if (won) {
      SFX.win();
      addCoins(40);
      battle.earnedCoins += 40;
      spawnBattleParticles(480, 180, 50, ["#FBBF24", "#F43F5E", "#34D399", "#38BDF8", "#A78BFA"]);
    }
    const mon = MONSTERS[battle.monsterId];
    $("resBadge").textContent = won ? "★ 擂台大捷 · 词岛守护成功 ★" : "💪 差一点就赢了！";
    $("resTitle").textContent = won ? `成功击退「${mon.name}」！` : `被「${mon.name}」逃走啦，再来一局！`;
    $("resDesc").textContent = `本局答对 ${battle.correctCount}/${battle.totalRounds} 题 · 最高 ${battle.maxCombo} 连击 · 获得 +${battle.earnedCoins} 金币`;
    $("battleResultOverlay").style.display = "flex";
  };

  const advanceBattleRound = () => {
    if (battle.bossHp <= 0) { finishBattle(true); return; }
    if (battle.hearts <= 0) { finishBattle(false); return; }
    battle.round++;
    if (battle.round >= battle.totalRounds) { finishBattle(battle.correctCount >= Math.ceil(battle.totalRounds * 0.6)); return; }
    battle.locked = false;
    syncBattleHud();
    loadBattleRound();
  };

  const handleBattleCorrect = (forceUlt = false) => {
    battle.locked = true;
    battle.combo++;
    battle.maxCombo = Math.max(battle.maxCombo, battle.combo);
    battle.correctCount++;
    battle.ultCharge = Math.min(3, battle.ultCharge + 1);
    const useUlt = forceUlt || battle.ultCharge >= 3;
    if (useUlt) battle.ultCharge = 0;

    const w = battle.curWord;
    state.mastered.add(w.word.toLowerCase());
    addCoins(useUlt ? 25 : 12);
    battle.earnedCoins += useUlt ? 25 : 12;

    $("battleFeedback").className = "clue-feedback ok";
    $("battleFeedback").textContent = useUlt
      ? `✨ 3连击超必杀爆发！「${w.word}」(${w.meaning}) 暴击命中！`
      : `✓ 命中！「${w.word}」${w.ipa || ""} — ${w.meaning}`;
    fireHeroAttack(useUlt);
    syncBattleHud();
    setTimeout(advanceBattleRound, useUlt ? 1350 : 950);
  };

  const handleBattleWrong = (detailMsg) => {
    battle.locked = true;
    SFX.wrong();
    const w = battle.curWord;
    state.mistakes.add(w.word.toLowerCase());
    saveState(); syncHud();

    if (state.hero === "max" && !battle.shieldUsed) {
      battle.shieldUsed = true;
      spawnPopup(220, 210, "金盾格挡！", "#60A5FA", true);
      $("battleFeedback").className = "clue-feedback err";
      $("battleFeedback").textContent = `🛡 柴犬小骑士 Max 触发护盾免伤！正确答案：${w.word}（已收入错词本）`;
    } else {
      battle.combo = 0;
      battle.hearts = Math.max(0, battle.hearts - 1);
      addTrauma(0.26);
      $("battleFeedback").className = "clue-feedback err";
      $("battleFeedback").textContent = detailMsg || `✗ 正确答案是「${w.word}」（${w.meaning}），已收入错词本`;
    }
    speakWord(w.word, false);
    syncBattleHud();
    setTimeout(advanceBattleRound, 1500);
  };

  const loadBattleRound = () => {
    const w = battle.queue[battle.round];
    if (!w) { finishBattle(true); return; }
    battle.curWord = w;
    battle.curSubMode = battle.mode === "boss" ? (battle.round % 2 === 0 ? "sniper" : "cannon") : battle.mode;
    $("battleFeedback").textContent = "";
    $("battleFeedback").className = "clue-feedback";

    const showPic = $("chkBattleHintImg").checked;
    $("battleCluePicWrap").style.display = showPic ? "block" : "none";
    $("battleClueImg").src = wordImg(w.word);
    $("battleClueMeaning").textContent = w.meaning;

    if (battle.curSubMode === "sniper") {
      $("battleClueTag").textContent = "🔊 听音看图狙击战 · 击中正确的英文水晶";
      $("sniperGrid").style.display = "grid";
      $("cannonBoard").style.display = "none";
      renderSniperOptions(w);
    } else {
      $("battleClueTag").textContent = "🧱 字母炮弹拼词战 · 点按字母装填发射";
      $("sniperGrid").style.display = "none";
      $("cannonBoard").style.display = "block";
      renderCannonBoard(w);
    }
    speakWord(w.word, false);
  };

  const renderSniperOptions = (target) => {
    const pool = allWords().filter((x) => x.word.toLowerCase() !== target.word.toLowerCase());
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const opts = [target, ...pool.slice(0, 3)];
    for (let i = opts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [opts[i], opts[j]] = [opts[j], opts[i]];
    }
    const grid = $("sniperGrid");
    grid.innerHTML = "";
    const labels = ["A", "B", "C", "D"];
    opts.forEach((o, i) => {
      const btn = document.createElement("button");
      btn.className = "crystal-opt";
      btn.innerHTML = `<span><span class="opt-key">${labels[i]}</span>${o.word}</span><span class="opt-ipa">${o.ipa || ""}</span>`;
      btn.onclick = () => {
        if (battle.locked) return;
        const ok = o.word.toLowerCase() === target.word.toLowerCase();
        if (ok) {
          btn.classList.add("correct");
          handleBattleCorrect(false);
        } else {
          btn.classList.add("wrong");
          grid.querySelectorAll(".crystal-opt").forEach((b) => {
            if (b.textContent.includes(target.word)) b.classList.add("correct");
          });
          handleBattleWrong();
        }
      };
      grid.appendChild(btn);
    });
  };

  const renderCannonBoard = (target) => {
    const raw = target.word;
    battle.cannonTarget = raw;
    battle.cannonSlots = raw.split("").map((ch) => (ch === " " || ch === "-" ? { fixed: ch, val: ch, poolIdx: -1 } : { fixed: null, val: "", poolIdx: -1 }));
    const letters = raw.split("").filter((ch) => ch !== " " && ch !== "-");
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    battle.cannonPool = letters.map((ch, idx) => ({ ch, used: false, idx }));
    paintCannonUI();
  };
  const paintCannonUI = () => {
    const sWrap = $("cannonSlots");
    sWrap.innerHTML = "";
    battle.cannonSlots.forEach((sl, sIdx) => {
      const div = document.createElement("div");
      if (sl.fixed === " ") { div.className = "c-slot space-slot"; }
      else if (sl.fixed === "-") { div.className = "c-slot hyphen-slot"; div.textContent = "-"; }
      else {
        div.className = "c-slot" + (sl.val ? " filled" : "");
        div.textContent = sl.val;
        div.onclick = () => {
          if (battle.locked || !sl.val) return;
          if (sl.poolIdx >= 0) battle.cannonPool[sl.poolIdx].used = false;
          sl.val = ""; sl.poolIdx = -1;
          SFX.click();
          paintCannonUI();
        };
      }
      sWrap.appendChild(div);
    });
    const tWrap = $("cannonTiles");
    tWrap.innerHTML = "";
    battle.cannonPool.forEach((tile) => {
      const btn = document.createElement("button");
      btn.className = "letter-tile";
      btn.textContent = tile.ch;
      btn.disabled = tile.used;
      btn.onclick = () => {
        if (battle.locked || tile.used) return;
        const emptyIdx = battle.cannonSlots.findIndex((s) => !s.fixed && !s.val);
        if (emptyIdx < 0) return;
        tile.used = true;
        battle.cannonSlots[emptyIdx].val = tile.ch;
        battle.cannonSlots[emptyIdx].poolIdx = tile.idx;
        SFX.tile(emptyIdx);
        paintCannonUI();
        if (battle.cannonSlots.every((s) => s.fixed || s.val)) {
          setTimeout(checkCannonFire, 180);
        }
      };
      tWrap.appendChild(btn);
    });
  };
  const checkCannonFire = () => {
    if (battle.locked) return;
    const ans = battle.cannonSlots.map((s) => s.val).join("");
    if (!ans || battle.cannonSlots.some((s) => !s.fixed && !s.val)) {
      showToast("先把空位里的字母填满再发射哦！");
      return;
    }
    if (ans.toLowerCase() === battle.cannonTarget.toLowerCase()) {
      handleBattleCorrect(false);
    } else {
      handleBattleWrong(`✗ 你拼成了「${ans}」，正确拼写是「${battle.cannonTarget}」（已收入错词本）`);
    }
  };

  $("btnCannonUndo").onclick = () => {
    if (battle.locked) return;
    for (let i = battle.cannonSlots.length - 1; i >= 0; i--) {
      const sl = battle.cannonSlots[i];
      if (!sl.fixed && sl.val) {
        if (sl.poolIdx >= 0) battle.cannonPool[sl.poolIdx].used = false;
        sl.val = ""; sl.poolIdx = -1;
        SFX.click(); paintCannonUI(); break;
      }
    }
  };
  $("btnCannonHint").onclick = () => {
    if (battle.locked) return;
    const targetChars = battle.cannonTarget.split("");
    const idx = battle.cannonSlots.findIndex((s, i) => !s.fixed && s.val.toLowerCase() !== targetChars[i].toLowerCase());
    if (idx < 0) return;
    if (battle.cannonSlots[idx].poolIdx >= 0) {
      battle.cannonPool[battle.cannonSlots[idx].poolIdx].used = false;
      battle.cannonSlots[idx].val = ""; battle.cannonSlots[idx].poolIdx = -1;
    }
    const want = targetChars[idx];
    const pTile = battle.cannonPool.find((p) => !p.used && p.ch.toLowerCase() === want.toLowerCase());
    if (pTile) {
      pTile.used = true;
      battle.cannonSlots[idx].val = pTile.ch;
      battle.cannonSlots[idx].poolIdx = pTile.idx;
      SFX.tile(idx); paintCannonUI();
      if (battle.cannonSlots.every((s) => s.fixed || s.val)) setTimeout(checkCannonFire, 220);
    }
  };
  $("btnCannonFire").onclick = checkCannonFire;
  $("btnBattleReplay").onclick = () => battle.curWord && speakWord(battle.curWord.word, false);
  $("btnBattleSlow").onclick = () => battle.curWord && speakWord(battle.curWord.word, true);
  $("btnRestartBattle").onclick = () => { SFX.click(); startBattle(); };
  $("btnPlayAgain").onclick = () => { SFX.click(); startBattle(); };
  $("btnNextBoss").onclick = () => {
    SFX.click();
    const order = ["slime", "gremlin", "drake", "owl_king"];
    const next = order[(order.indexOf(battle.monsterId) + 1) % order.length];
    $("selMonster").value = next;
    startBattle();
  };
  $("btnCastUlt").onclick = () => {
    if (battle.ultCharge >= 3 && !battle.locked) {
      battle.ultCharge = 0;
      fireHeroAttack(true);
      syncBattleHud();
      if (battle.bossHp <= 0) setTimeout(() => finishBattle(true), 1200);
    }
  };
  document.querySelectorAll("[data-bmode]").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll("[data-bmode]").forEach((b) => b.classList.toggle("active", b === btn));
      battle.mode = btn.dataset.bmode;
      SFX.click();
      startBattle();
    };
  });
  $("selMonster").onchange = () => { SFX.click(); startBattle(); };
  $("chkBattleHintImg").onchange = () => { $("battleCluePicWrap").style.display = $("chkBattleHintImg").checked ? "block" : "none"; };

  const resizeBattleCanvas = () => {
    const cv = $("battleCanvas");
    if (!cv) return;
    cv.width = 960; cv.height = 320;
  };

  /* 60FPS BATTLE RENDER LOOP */
  const drawStar = (ctx, x, y, r, color) => {
    ctx.save(); ctx.fillStyle = color; ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  };

  const renderBattleFrame = (dtReal, tNow) => {
    const cv = $("battleCanvas");
    if (!cv || curTab !== "battle") return;
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;

    // Hit-stop uses real time for recovery & shake decay (game-feel skill!)
    let dtSim = dtReal;
    if (battle.hitStopLeft > 0) {
      battle.hitStopLeft = Math.max(0, battle.hitStopLeft - dtReal);
      dtSim = dtReal * 0.06;
    }
    if (battle.trauma > 0) {
      battle.trauma = Math.max(0, battle.trauma - 1.35 * dtReal);
      battle.shakeTime += dtReal * 32;
    }
    const shakeAmt = battle.trauma * battle.trauma;
    const sx = shakeAmt * 14 * Math.sin(battle.shakeTime * 1.7);
    const sy = shakeAmt * 9 * Math.sin(battle.shakeTime * 2.3);

    // Update hero lunge & pose
    if (battle.heroAnimT > 0) {
      battle.heroAnimT = Math.max(0, battle.heroAnimT - dtSim);
      if (battle.heroAnimT === 0) battle.heroPose = "idle";
    }
    battle.heroLungeX += (0 - battle.heroLungeX) * Math.min(1, dtSim * 8);
    battle.bossKnockX += (0 - battle.bossKnockX) * Math.min(1, dtSim * 10);
    battle.bossScaleX += (1 - battle.bossScaleX) * Math.min(1, dtSim * 11);
    battle.bossScaleY += (1 - battle.bossScaleY) * Math.min(1, dtSim * 11);
    if (battle.bossFlash > 0) battle.bossFlash = Math.max(0, battle.bossFlash - dtReal);
    if (battle.ultBannerT > 0) battle.ultBannerT = Math.max(0, battle.ultBannerT - dtReal);

    // Update projectiles
    for (let i = battle.projectiles.length - 1; i >= 0; i--) {
      const p = battle.projectiles[i];
      p.t += dtSim;
      if (p.t >= p.dur) {
        onProjectileImpact(p);
        battle.projectiles.splice(i, 1);
      }
    }
    // Update particles
    for (let i = battle.particles.length - 1; i >= 0; i--) {
      const pt = battle.particles[i];
      pt.x += pt.vx * (dtSim * 60);
      pt.y += pt.vy * (dtSim * 60);
      pt.vy += pt.g * (dtSim * 60);
      pt.life -= pt.decay * (dtSim * 60);
      if (pt.life <= 0) battle.particles.splice(i, 1);
    }
    // Update floating damage popups
    for (let i = battle.popups.length - 1; i >= 0; i--) {
      const pp = battle.popups[i];
      pp.y += pp.vy * (dtReal * 60);
      pp.life -= 0.015 * (dtReal * 60);
      if (pp.life <= 0) battle.popups.splice(i, 1);
    }

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(sx, sy);

    // 1. Arena Backdrop (frame lower sunlit ground cleanly into 960x320 stage)
    const bg = IMG_CACHE[state.theme === "night" ? "arena_night" : "arena_day"];
    if (bg && bg.complete) ctx.drawImage(bg, -18, -150, W + 36, 540);

    // 2. Drifting golden magic motes & fireflies
    if (state.motion) {
      battle.motes.forEach((p) => {
        p.y += p.vy; p.x += p.vx;
        if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
        const a = 0.35 + 0.55 * Math.sin(tNow * 0.0045 + p.ph);
        ctx.fillStyle = state.theme === "night" ? `rgba(253, 224, 130, ${a.toFixed(2)})` : `rgba(255, 246, 195, ${a.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      });
    }

    // 3. Draw Hero (left)
    const hImg = IMG_CACHE[`hero_${state.hero}_${battle.heroPose}`] || IMG_CACHE[`hero_${state.hero}_idle`];
    const hBob = state.motion ? Math.sin(tNow * 0.005) * 4.5 : 0;
    const hSq = state.motion ? 1 + Math.sin(tNow * 0.005) * 0.03 : 1;
    const hx = 215 + battle.heroLungeX;
    const hy = 290 + hBob;
    ctx.fillStyle = "rgba(25, 18, 8, 0.28)";
    ctx.beginPath(); ctx.ellipse(hx, 300, 62, 13, 0, 0, Math.PI * 2); ctx.fill();
    if (battle.ultCharge >= 3 && state.motion) {
      const grd = ctx.createRadialGradient(hx, hy - 72, 10, hx, hy - 72, 100);
      grd.addColorStop(0, "rgba(251, 191, 36, 0.44)");
      grd.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(hx, hy - 72, 100, 0, Math.PI * 2); ctx.fill();
    }
    if (hImg && hImg.complete) {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(1 / hSq, hSq);
      ctx.drawImage(hImg, -96, -182, 192, 192);
      ctx.restore();
    }

    // 4. Draw Monster (right)
    const mImg = IMG_CACHE[`monster_${battle.monsterId}`];
    const mBob = state.motion ? Math.sin(tNow * 0.0044 + 1.4) * 5.5 : 0;
    const mx = 740 + battle.bossKnockX;
    const my = 290 + mBob;
    if (battle.bossHp > 0 || battle.bossFlash > 0) {
      ctx.fillStyle = "rgba(25, 18, 8, 0.28)";
      ctx.beginPath(); ctx.ellipse(mx, 300, 68, 14, 0, 0, Math.PI * 2); ctx.fill();
      if (mImg && mImg.complete) {
        ctx.save();
        ctx.translate(mx, my);
        ctx.scale(battle.bossScaleX, battle.bossScaleY);
        if (battle.bossFlash > 0) ctx.filter = "brightness(2.2) contrast(1.1)";
        ctx.drawImage(mImg, -98, -186, 196, 196);
        ctx.restore();
      }
    }

    // 5. Draw Magic Projectiles
    battle.projectiles.forEach((p) => {
      const k = Math.min(1, p.t / p.dur);
      const ease = 1 - Math.pow(1 - k, 2);
      const px = p.x + (p.tx - p.x) * ease;
      const py = p.y + (p.ty - p.y) * ease - (p.isUlt ? 0 : Math.sin(k * Math.PI) * 55);
      const grd = ctx.createRadialGradient(px, py, 3, px, py, p.isUlt ? 32 : 22);
      grd.addColorStop(0, "#FFFFFF");
      grd.addColorStop(0.45, p.color);
      grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(px, py, p.isUlt ? 32 : 22, 0, Math.PI * 2); ctx.fill();
      drawStar(ctx, px, py, p.isUlt ? 16 : 11, "#FFFBEB");
    });

    // 6. Draw Particles
    battle.particles.forEach((pt) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      if (pt.star) drawStar(ctx, pt.x, pt.y, pt.size, pt.color);
      else {
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * 0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    });

    // 7. Draw Floating Damage Numbers
    battle.popups.forEach((pp) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pp.life);
      ctx.font = `900 ${pp.big ? 36 : 26}px "Trebuchet MS", "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(44, 24, 8, 0.85)";
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
      ctx.restore();
    });

    // 8. Super Ultimate Dramatic Banner
    if (battle.ultBannerT > 0) {
      ctx.save();
      const alpha = Math.min(1, battle.ultBannerT * 2);
      ctx.globalAlpha = alpha;
      const g = ctx.createLinearGradient(0, 72, W, 128);
      g.addColorStop(0, "rgba(180,83,9,0)");
      g.addColorStop(0.25, "rgba(217,119,6,0.92)");
      g.addColorStop(0.75, "rgba(225,29,72,0.92)");
      g.addColorStop(1, "rgba(225,29,72,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 76, W, 50);
      ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = "center";
      ctx.fillStyle = "#FFFDF5";
      ctx.fillText(battle.ultBannerText, W / 2, 109);
      ctx.restore();
    }
    ctx.restore();
  };

  /* ====== TAB 4: 60-SECOND PICTURE-WORD ELECTRIC BLITZ ====== */
  const blitz = {
    running: false,
    timeLeft: 60,
    score: 0,
    combo: 0,
    timerId: null,
    selLeft: null,
    selRight: null,
    activePairs: [],
    arcs: []
  };
  const resizeBlitzCanvas = () => {
    const cv = $("blitzArcCanvas");
    const ar = $("blitzArena");
    if (!cv || !ar) return;
    cv.width = ar.clientWidth || 800;
    cv.height = ar.clientHeight || 430;
  };
  const stopBlitzTimer = () => {
    blitz.running = false;
    clearInterval(blitz.timerId);
    blitz.timerId = null;
    $("blitzArena").classList.remove("fever");
  };
  const fireElectricArc = (elA, elB) => {
    const ar = $("blitzArena").getBoundingClientRect();
    const a = elA.getBoundingClientRect();
    const b = elB.getBoundingClientRect();
    blitz.arcs.push({
      x1: a.right - ar.left - 8, y1: a.top + a.height / 2 - ar.top,
      x2: b.left - ar.left + 8, y2: b.top + b.height / 2 - ar.top,
      life: 1.0
    });
  };
  const renderBlitzArcs = () => {
    const cv = $("blitzArcCanvas");
    if (!cv || curTab !== "blitz") return;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let i = blitz.arcs.length - 1; i >= 0; i--) {
      const arc = blitz.arcs[i];
      arc.life -= 0.045;
      if (arc.life <= 0) { blitz.arcs.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = arc.life;
      ctx.strokeStyle = blitz.combo >= 4 ? "#F59E0B" : "#38BDF8";
      ctx.lineWidth = 6 * arc.life;
      ctx.shadowColor = "#F59E0B";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      const segs = 6;
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const jx = arc.x1 + (arc.x2 - arc.x1) * t;
        const jy = arc.y1 + (arc.y2 - arc.y1) * t + (Math.random() - 0.5) * 26;
        ctx.lineTo(jx, jy);
      }
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
    }
  };
  const refillBlitzBoard = () => {
    const pool = allWords().slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const batch = pool.slice(0, 6);
    blitz.selLeft = null; blitz.selRight = null;
    const leftArr = batch.slice();
    const rightArr = batch.slice().sort(() => Math.random() - 0.5);
    const lCol = $("blitzLeftCol"), rCol = $("blitzRightCol");
    lCol.innerHTML = ""; rCol.innerHTML = "";
    leftArr.forEach((w) => {
      const t = document.createElement("div");
      t.className = "blitz-tile";
      t.dataset.word = w.word.toLowerCase();
      t.innerHTML = `<img src="${wordImg(w.word)}" alt="${w.word}"><span class="bt-zh">${w.meaning}</span>`;
      t.onclick = () => selectBlitzTile("left", t, w);
      lCol.appendChild(t);
    });
    rightArr.forEach((w) => {
      const t = document.createElement("div");
      t.className = "blitz-tile";
      t.dataset.word = w.word.toLowerCase();
      t.innerHTML = `<span class="bt-en">${w.word}</span><span class="bt-spk">🔊</span>`;
      t.onclick = () => { speakWord(w.word, false); selectBlitzTile("right", t, w); };
      rCol.appendChild(t);
    });
  };
  const selectBlitzTile = (side, el, w) => {
    if (!blitz.running || el.classList.contains("matched")) return;
    SFX.click();
    if (side === "left") {
      if (blitz.selLeft) blitz.selLeft.classList.remove("selected");
      blitz.selLeft = el; el.classList.add("selected");
    } else {
      if (blitz.selRight) blitz.selRight.classList.remove("selected");
      blitz.selRight = el; el.classList.add("selected");
    }
    if (blitz.selLeft && blitz.selRight) {
      const a = blitz.selLeft, b = blitz.selRight;
      blitz.selLeft = null; blitz.selRight = null;
      if (a.dataset.word === b.dataset.word) {
        blitz.combo++;
        const pts = 20 * Math.min(5, blitz.combo);
        blitz.score += pts;
        addCoins(4);
        SFX.tile(blitz.combo);
        fireElectricArc(a, b);
        a.classList.remove("selected"); b.classList.remove("selected");
        a.classList.add("matched"); b.classList.add("matched");
        $("blitzScore").textContent = String(blitz.score);
        $("blitzCombo").textContent = `${blitz.combo}x`;
        $("blitzArena").classList.toggle("fever", blitz.combo >= 4);
        const rem = $("blitzLeftCol").querySelectorAll(".blitz-tile:not(.matched)").length;
        if (rem === 0) setTimeout(refillBlitzBoard, 260);
      } else {
        blitz.combo = 0;
        $("blitzCombo").textContent = "0x";
        $("blitzArena").classList.remove("fever");
        SFX.wrong();
        a.classList.remove("selected"); b.classList.remove("selected");
        a.classList.add("shake"); b.classList.add("shake");
        setTimeout(() => { a.classList.remove("shake"); b.classList.remove("shake"); }, 340);
      }
    }
  };
  const startBlitz = () => {
    stopBlitzTimer();
    resizeBlitzCanvas();
    blitz.running = true;
    blitz.timeLeft = 60;
    blitz.score = 0;
    blitz.combo = 0;
    $("blitzScore").textContent = "0";
    $("blitzCombo").textContent = "0x";
    $("blitzTimer").textContent = "60s";
    $("blitzTimerFill").style.width = "100%";
    $("blitzBest").textContent = String(state.blitzBest);
    $("blitzOverlay").style.display = "none";
    refillBlitzBoard();
    SFX.coin();
    blitz.timerId = setInterval(() => {
      blitz.timeLeft--;
      $("blitzTimer").textContent = `${blitz.timeLeft}s`;
      $("blitzTimerFill").style.width = `${(blitz.timeLeft / 60) * 100}%`;
      if (blitz.timeLeft <= 0) {
        stopBlitzTimer();
        if (blitz.score > state.blitzBest) { state.blitzBest = blitz.score; saveState(); }
        $("blitzBest").textContent = String(state.blitzBest);
        SFX.win();
        $("blitzOverBadge").textContent = "⚡ 时间到 · 闪电结算 ⚡";
        $("blitzOverTitle").textContent = `最终得分：${blitz.score} 分！`;
        $("blitzOverDesc").textContent = `历史最高纪录：${state.blitzBest} 分 · 刚才消除的词都已记入成长进度。`;
        $("blitzOverlay").style.display = "flex";
      }
    }, 1000);
  };
  $("btnStartBlitz").onclick = startBlitz;
  $("btnBlitzOverlayGo").onclick = startBlitz;

  /* ====== TAB 5: HANDS-FREE DICTATION + ALBUM + PRINTABLE A4 ====== */
  document.querySelectorAll("[data-sub]").forEach((btn) => {
    btn.onclick = () => {
      SFX.click();
      document.querySelectorAll("[data-sub]").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".subtab-panel").forEach((p) => p.classList.toggle("active", p.id === `sub-${btn.dataset.sub}`));
      if (btn.dataset.sub === "album") renderAlbum();
      if (btn.dataset.sub === "print") renderA4Sheet();
    };
  });

  const dict = { running: false, paused: false, list: [], idx: 0, timer: null, rem: 8, gap: 8, wrongSet: new Set() };
  const getScopedWords = (scope) => {
    if (scope === "all") return bookWords();
    if (scope === "mistakes") {
      const m = allWords().filter((w) => state.mistakes.has(w.word.toLowerCase()));
      return m.length ? m : curUnit().words;
    }
    return curUnit().words;
  };
  const stopDictation = (showSetup = true) => {
    dict.running = false;
    dict.paused = false;
    clearInterval(dict.timer);
    stopAudio();
    if (showSetup) {
      $("dictSetup").style.display = "block";
      $("dictStage").style.display = "none";
      $("dictGrade").style.display = "none";
    }
  };
  const runDictWord = async () => {
    if (!dict.running) return;
    if (dict.idx >= dict.list.length) { showDictGrade(); return; }
    const w = dict.list[dict.idx];
    const pat = $("dictPattern").value;
    const vis = $("dictVisualMode").value;
    $("dictProgress").textContent = `第 ${dict.idx + 1} / ${dict.list.length} 词`;
    $("dictHeroSprite").src = ART.heroes[state.hero].idle;
    $("dictHeroCheer").textContent = ["专心听发音，落笔写端正哦！", "音节拆开拼，绝对不会漏字母！", "太棒了，继续加油！"][dict.idx % 3];
    $("dictPicClueWrap").style.display = vis === "pic" ? "block" : "none";
    $("dictClueImg").src = wordImg(w.word);
    $("dictMeaningHint").textContent = pat === "en2" ? "高阶纯盲听模式" : `中文提示：${w.meaning}`;
    dict.rem = dict.gap;
    $("dictCountdown").textContent = String(dict.rem);
    $("dictRingFg").style.strokeDashoffset = "0";

    const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
    if (pat === "en2_zh1") {
      $("dictPhaseBadge").textContent = "正在播报英文第 1 遍";
      await speakWord(w.word, false); if (!dict.running) return;
      await waitMs(450);
      $("dictPhaseBadge").textContent = "正在播报英文第 2 遍";
      await speakWord(w.word, false); if (!dict.running) return;
      await waitMs(350);
      $("dictPhaseBadge").textContent = "正在播报中文释义";
      await speakZh(w.word); if (!dict.running) return;
    } else if (pat === "en2") {
      $("dictPhaseBadge").textContent = "正在播报英文第 1 遍";
      await speakWord(w.word, false); if (!dict.running) return;
      await waitMs(500);
      $("dictPhaseBadge").textContent = "正在播报英文第 2 遍";
      await speakWord(w.word, false); if (!dict.running) return;
    } else {
      $("dictPhaseBadge").textContent = "正在播报中文释义";
      await speakZh(w.word); if (!dict.running) return;
      await waitMs(350);
      $("dictPhaseBadge").textContent = "正在播报英文读音";
      await speakWord(w.word, false); if (!dict.running) return;
    }

    $("dictPhaseBadge").textContent = "手写倒计时中...";
    clearInterval(dict.timer);
    dict.timer = setInterval(() => {
      if (!dict.running || dict.paused) return;
      dict.rem--;
      $("dictCountdown").textContent = String(Math.max(0, dict.rem));
      $("dictRingFg").style.strokeDashoffset = String(377 * (1 - Math.max(0, dict.rem) / dict.gap));
      if (dict.rem <= 0) {
        clearInterval(dict.timer);
        dict.idx++;
        runDictWord();
      }
    }, 1000);
  };
  const showDictGrade = () => {
    clearInterval(dict.timer);
    dict.running = false;
    stopAudio();
    SFX.win();
    dict.wrongSet.clear();
    $("dictStage").style.display = "none";
    $("dictGrade").style.display = "block";
    const grid = $("gradeGrid");
    grid.innerHTML = "";
    const updateSum = () => { $("gradeSummary").textContent = `共 ${dict.list.length} 词 · 已标错 ${dict.wrongSet.size} 词`; };
    dict.list.forEach((w, i) => {
      const item = document.createElement("div");
      item.className = "grade-item";
      item.innerHTML = `<img src="${wordImg(w.word)}" alt="${w.word}"><div><div class="g-word">${i + 1}. ${w.word}</div><div class="g-zh">${w.meaning}</div></div><span class="g-stamp">点此标错</span>`;
      item.onclick = () => {
        const k = w.word.toLowerCase();
        if (dict.wrongSet.has(k)) { dict.wrongSet.delete(k); item.classList.remove("marked-wrong"); item.querySelector(".g-stamp").textContent = "点此标错"; }
        else { dict.wrongSet.add(k); item.classList.add("marked-wrong"); item.querySelector(".g-stamp").textContent = "✗ 写错了"; }
        SFX.click(); updateSum();
      };
      grid.appendChild(item);
    });
    updateSum();
  };
  $("btnStartDict").onclick = () => {
    dict.list = getScopedWords($("dictRange").value).slice();
    dict.gap = Number($("dictGap").value || 8);
    dict.idx = 0; dict.running = true; dict.paused = false;
    $("dictSetup").style.display = "none";
    $("dictGrade").style.display = "none";
    $("dictStage").style.display = "block";
    $("btnDictPause").textContent = "暂停";
    runDictWord();
  };
  $("btnDictReplay").onclick = () => { clearInterval(dict.timer); runDictWord(); };
  $("btnDictPause").onclick = () => { dict.paused = !dict.paused; $("btnDictPause").textContent = dict.paused ? "继续倒计时" : "暂停"; };
  $("btnDictSkip").onclick = () => { clearInterval(dict.timer); stopAudio(); dict.idx++; runDictWord(); };
  $("btnDictFinish").onclick = showDictGrade;
  $("btnSaveWrongToBook").onclick = () => {
    dict.wrongSet.forEach((k) => state.mistakes.add(k));
    saveState(); syncHud();
    SFX.coin();
    showToast(dict.wrongSet.size ? `已把 ${dict.wrongSet.size} 个红标错词收进错词本！` : "全对太棒了，没有错词！");
  };
  $("btnBackDictSetup").onclick = () => stopDictation(true);

  /* ALBUM GALLERY */
  let albumFilter = "unit";
  const renderAlbum = () => {
    const grid = $("albumGrid");
    const list = getScopedWords(albumFilter);
    const maskEn = $("chkMaskEn").checked;
    const maskZh = $("chkMaskZh").checked;
    grid.innerHTML = "";
    list.forEach((w) => {
      const k = w.word.toLowerCase();
      const isM = state.mastered.has(k);
      const isE = state.mistakes.has(k);
      const card = document.createElement("div");
      card.className = "album-card" + (isM ? " is-mastered" : "") + (isE ? " is-mistake" : "");
      card.innerHTML = `
        <div class="album-badge-row">${isM ? '<span class="ab-star">★已收服</span>' : ""}${isE ? '<span class="ab-err">错词</span>' : ""}</div>
        <img src="${wordImg(w.word)}" alt="${w.word}" loading="lazy">
        <div class="album-word ${maskEn ? "mask-blur" : ""}">${w.word}</div>
        <div class="album-zh ${maskZh ? "mask-blur" : ""}">${w.meaning}</div>`;
      card.onclick = () => {
        card.querySelectorAll(".mask-blur").forEach((el) => el.classList.toggle("revealed"));
        speakWord(w.word, false);
      };
      grid.appendChild(card);
    });
  };
  document.querySelectorAll("[data-afilter]").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll("[data-afilter]").forEach((b) => b.classList.toggle("active", b === btn));
      albumFilter = btn.dataset.afilter;
      SFX.click(); renderAlbum();
    };
  });
  $("chkMaskEn").onchange = renderAlbum;
  $("chkMaskZh").onchange = renderAlbum;

  /* PRINTABLE ILLUSTRATED 4-LINE A4 WORKSHEET */
  const renderA4Sheet = () => {
    const scope = $("printRange").value;
    const style = $("printStyle").value;
    const order = $("printOrder").value;
    const withKey = $("chkPrintKey").checked;
    let list = getScopedWords(scope).slice();
    if (order === "shuffle") list.sort(() => Math.random() - 0.5);
    const titleLabel = scope === "unit" ? `${curBook().title} · ${curUnit().title}` : scope === "mistakes" ? "重点错词强化卷" : curBook().title;
    const modeLabel = style === "pic_zh" ? "看图写单词（带插画四线三格）" : style === "zh_only" ? "看中文默写英文（四线三格）" : "听写编号答题纸（四线三格）";

    const rowsHtml = list.map((w, i) => {
      const picHtml = style === "pic_zh" ? `<img class="a4-pic" src="${wordImg(w.word)}" alt="">` : "";
      const promptHtml = style === "blank_num"
        ? `<div class="a4-prompt" style="min-width:34px;">${i + 1}.</div>`
        : `<div class="a4-prompt">${i + 1}. ${w.meaning}</div>`;
      return `<div class="a4-row">${picHtml}${promptHtml}<div class="a4-fourline"><span class="l1"></span><span class="l2"></span><span class="l3"></span><span class="l4"></span></div></div>`;
    }).join("");

    const keyHtml = withKey ? `
      <div class="a4-key-page">
        <div class="a4-head"><h4>家长 / 老师核对标准答案 · ${titleLabel}</h4></div>
        <div class="a4-key-grid">${list.map((w, i) => `<div><strong>${i + 1}. ${w.word}</strong> · ${w.meaning}</div>`).join("")}</div>
      </div>` : "";

    $("a4Sheet").innerHTML = `
      <div class="a4-head">
        <h4>${DATA.title} · ${titleLabel} · ${modeLabel}</h4>
        <div class="a4-meta"><span>姓名：____________</span><span>日期：____________</span><span>共 ${list.length} 题</span><span>得分：______ / ${list.length}</span></div>
      </div>
      <div class="a4-grid">${rowsHtml}</div>
      ${keyHtml}`;
  };
  ["printRange", "printStyle", "printOrder", "chkPrintKey"].forEach((id) => { $(id).onchange = renderA4Sheet; });
  $("btnRefreshPrint").onclick = () => { $("printOrder").value = "shuffle"; SFX.click(); renderA4Sheet(); };
  $("btnDoPrint").onclick = () => window.print();

  /* ====== WIRE TOP EVENTS ====== */
  document.querySelectorAll(".nav-pill").forEach((b) => { b.onclick = () => { SFX.click(); switchTab(b.dataset.tab); }; });
  document.querySelectorAll("[data-jump]").forEach((b) => { b.onclick = () => { SFX.click(); switchTab(b.dataset.jump); }; });
  document.querySelectorAll("[data-theme-set]").forEach((b) => { b.onclick = () => { SFX.click(); applyTheme(b.dataset.themeSet); }; });
  document.querySelectorAll("[data-accent]").forEach((b) => { b.onclick = () => { SFX.click(); applyAccent(b.dataset.accent); }; });
  $("btnSfx").onclick = () => { state.sfx = !state.sfx; saveState(); syncHud(); if (state.sfx) SFX.click(); };
  $("btnMotion").onclick = () => { state.motion = !state.motion; saveState(); syncHud(); showToast(state.motion ? "已开启全特效动效" : "已切换温和护眼动效"); };
  $("hudHeroBtn").onclick = () => {
    const idx = (HEROES.findIndex((h) => h.id === state.hero) + 1) % HEROES.length;
    state.hero = HEROES[idx].id; saveState(); SFX.coin(); syncHud(); renderHeroPicker();
    showToast(`已切换伙伴：${heroMeta(state.hero).name}`);
  };
  document.addEventListener("keydown", (e) => {
    if (curTab !== "cards") return;
    if (e.code === "Space") { e.preventDefault(); $("btnFlipCard").click(); }
    if (e.code === "ArrowRight") $("btnNextCard").click();
    if (e.code === "ArrowLeft") $("btnPrevCard").click();
  });

  /* ====== MASTER 60FPS ANIMATION LOOP ====== */
  let lastT = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (curTab === "hub") drawHubBanner(now);
    if (curTab === "battle") renderBattleFrame(dt, now);
    if (curTab === "blitz") renderBlitzArcs();
    requestAnimationFrame(tick);
  };

  /* ====== INIT ====== */
  applyTheme(state.theme);
  applyAccent(state.accent);
  $("blitzBest").textContent = String(state.blitzBest);
  renderUnitStrip();
  renderHeroPicker();
  renderHubIslands();
  selectUnit(0);
  renderAlbum();
  renderA4Sheet();
  requestAnimationFrame(tick);
})();
