// Dashboard extras for the iPhone app only: card icons, a blue welcome area,
// and three progress tiles (Math, Reading & Writing, Practice tests) from the user's own saved results.
// Does nothing on the website.
(function () {
  if (!window.IS_APP) return;

  const icons = {
    math: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11"/><line x1="12" y1="11" x2="12" y2="11"/><line x1="16" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="8" y2="15"/><line x1="12" y1="15" x2="12" y2="15"/><line x1="16" y1="15" x2="16" y2="18"/><line x1="8" y1="18" x2="12" y2="18"/></svg>',
    rw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>',
    test: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>',
    hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
  };

  function decorate() {
    const page = document.getElementById("dashboardContent");
    if (!page || page.dataset.refreshed) return;
    page.dataset.refreshed = "1";

    // Icons on the four cards
    const cards = page.querySelectorAll(".dashboardGrid .appCard");
    ["math", "rw", "test", "hist"].forEach((k, i) => {
      const card = cards[i];
      const title = card && card.querySelector(".cardTitle");
      if (!title) return;
      card.classList.add("c-" + k);
      const head = document.createElement("div");
      head.className = "cardHead";
      head.innerHTML = '<div class="cardIcon">' + icons[k] + "</div>";
      title.parentNode.insertBefore(head, title);
      head.appendChild(title);
    });

    // Blue welcome area with progress tiles
    const title = page.querySelector(".appTitle");
    const sub = page.querySelector(".appSubtitle");
    if (!title || !sub) return;
    const hero = document.createElement("div");
    hero.className = "dash-hero";
    page.insertBefore(hero, title);
    hero.appendChild(title);
    sub.textContent = "Keep going — every question gets you closer.";
    hero.appendChild(sub);
    const stats = document.createElement("div");
    stats.className = "dash-stats";
    const tile = (id, label, of) =>
      '<div class="dash-stat" id="' + id + '"><div class="l top">' + label + '</div>' +
      '<div class="n"><span class="v">0</span><span class="of">' + of + '</span></div>' +
      '<div class="bar"><span></span></div><div class="l sub">&nbsp;</div></div>';
    stats.innerHTML =
      tile("statMath", "Math", "") +
      tile("statRW", "Reading &amp; Writing", "") +
      tile("statTests", "Practice tests", " / 2");
    hero.appendChild(stats);
  }

  // Question totals come from the question files themselves, so they stay right when questions change.
  async function bankIds(file) {
    try {
      const data = await (await fetch(file)).json();
      const list = Array.isArray(data) ? data : (data.questions || []);
      return new Set(list.map((q) => q && q.id).filter(Boolean));
    } catch (e) { return null; }
  }

  function setTile(id, done, total, subText) {
    const el = document.getElementById(id);
    if (!el) return;
    el.querySelector(".v").textContent = String(done);
    if (total) el.querySelector(".of").textContent = " / " + total;
    el.querySelector(".bar span").style.width = (total ? Math.min(100, Math.round((done / total) * 100)) : 0) + "%";
    el.querySelector(".sub").textContent = subText || "\u00a0";
  }

  async function loadStats() {
    const client = window.supabaseClient;
    if (!client) return;
    const { data: auth } = await client.auth.getUser();
    const user = auth && auth.user;
    if (!user) return;

    // Row Level Security means these only ever return this user's own rows.
    const [practice, tests, mathIds, rwIds] = await Promise.all([
      client.from("practice_sessions").select("set_id,subject,answers,correct_count,total_count").eq("user_id", user.id),
      client.from("test_sessions").select("module_file,attempt_id").eq("user_id", user.id).eq("status", "completed"),
      bankIds("practice.json"),
      bankIds("verbal-practice.json"),
    ]);

    // Different questions answered in each bank (a question redone later still counts once).
    const seen = { math: new Set(), verbal: new Set() };
    const score = { math: { c: 0, t: 0 }, verbal: { c: 0, t: 0 } };
    (practice.data || []).forEach((r) => {
      const subj = r.set_id === "verbal_practice_bank" ? "verbal"
        : r.set_id === "digital_sat_practice" ? "math"
        : r.subject === "verbal" ? "verbal" : r.subject === "math" ? "math" : null;
      if (!subj) return;
      Object.keys(r.answers || {}).forEach((qid) => seen[subj].add(qid));
      // Finished practice sessions hold the scores for that subject's accuracy.
      if (r.set_id === "session_snapshot") { score[subj].c += r.correct_count || 0; score[subj].t += r.total_count || 0; }
    });
    const doneIn = (subj, ids) => ids ? [...seen[subj]].filter((q) => ids.has(q)).length : seen[subj].size;
    // Accuracy only after 10 answers, so a handful of questions can't give a misleading number.
    const acc = (subj) => score[subj].t >= 10 ? Math.round((score[subj].c / score[subj].t) * 100) + "% correct" : "";

    setTile("statMath", doneIn("math", mathIds), mathIds ? mathIds.size : 0, acc("math"));
    setTile("statRW", doneIn("verbal", rwIds), rwIds ? rwIds.size : 0, acc("verbal"));

    // A practice test counts once it's finished (its last module, Math Module 2, is completed);
    // retaking the same test doesn't count twice.
    const finished = new Set();
    (tests.data || []).forEach((r) => {
      const m = /MathT(\d+)-Mod2/i.exec(r.module_file || "");
      if (m && (m[1] === "1" || m[1] === "2")) finished.add(m[1]);
    });
    setTile("statTests", finished.size, 2, finished.size === 2 ? "Both finished" : "");
  }

  // Tell RevenueCat who this is, and offer Apple's subscription settings to Apple subscribers.
  async function setUpPurchases() {
    if (!window.Purchases2x || !window.Purchases2x.available()) return;
    const { data: auth } = await window.supabaseClient.auth.getUser();
    const user = auth && auth.user;
    if (!user) return;
    await window.Purchases2x.ready(user.id);
  }

  // In the app, the top bar gets a gear (Account & settings) instead of "Log Out".
  function addGear() {
    const links = document.querySelector(".navLinks");
    if (!links || document.getElementById("accountGear")) return;
    const out = document.getElementById("dashboardLogoutBtn");
    if (out) out.style.display = "none";
    const a = document.createElement("a");
    a.href = "account.html"; a.id = "accountGear"; a.setAttribute("aria-label", "Account and settings");
    a.style.cssText = "display:inline-flex;align-items:center;";
    a.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
    links.appendChild(a);
  }

  // First-visit tour: 3 tips, each lighting up one part of Home. Shown once per phone.
  const TOUR = [
    { sel: ".c-math", title: "Practice",
      text: "Pick Math or Reading & Writing, then choose a topic and difficulty. Every question has an explanation." },
    { sel: ".c-test", title: "Practice tests",
      text: "Full timed tests that work like the real digital SAT. You can leave and resume anytime." },
    { sel: ".dash-stats", title: "Your progress",
      text: "See how much of each question bank you've done, and how many practice tests you've finished. Tap ⚙ at the top for your account." },
  ];

  function tourSeen() { try { return localStorage.getItem("homeTourSeen") === "1"; } catch (e) { return true; } }

  function startTour() {
    if (tourSeen() || document.getElementById("tourLayer")) return;
    const steps = TOUR.filter((s) => document.querySelector(s.sel));
    if (!steps.length) return;

    const layer = document.createElement("div");
    layer.id = "tourLayer";
    layer.innerHTML =
      '<div class="tour-spot"></div>' +
      '<div class="tour-card" role="dialog" aria-live="polite">' +
      '<div class="tour-step"></div><h3 class="tour-title"></h3><p class="tour-text"></p>' +
      '<div class="tour-btns"><button type="button" class="tour-skip">Skip</button>' +
      '<button type="button" class="tour-next">Next</button></div></div>';
    document.body.appendChild(layer);
    document.documentElement.classList.add("tour-on");

    const spot = layer.querySelector(".tour-spot");
    const card = layer.querySelector(".tour-card");
    let i = 0;

    function place() {
      const el = document.querySelector(steps[i].sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const pad = 8;
      Object.assign(spot.style, {
        top: r.top - pad + "px", left: r.left - pad + "px",
        width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px",
      });
      // Card below the highlighted area if it fits, otherwise above.
      const ch = card.offsetHeight, vh = window.innerHeight;
      const below = r.bottom + pad + 14;
      card.style.top = (below + ch < vh - 16 ? below : Math.max(16, r.top - pad - 14 - ch)) + "px";
    }

    function show() {
      const s = steps[i];
      layer.querySelector(".tour-step").textContent = (i + 1) + " of " + steps.length;
      layer.querySelector(".tour-title").textContent = s.title;
      layer.querySelector(".tour-text").textContent = s.text;
      layer.querySelector(".tour-next").textContent = i === steps.length - 1 ? "Got it" : "Next";
      layer.querySelector(".tour-skip").style.visibility = i === steps.length - 1 ? "hidden" : "visible";
      const el = document.querySelector(s.sel);
      const r = el.getBoundingClientRect();
      const fits = r.top >= 70 && r.bottom <= window.innerHeight - 200;
      if (!fits) {
        // Scroll so the area sits near the top, leaving room for the card underneath.
        window.scrollTo(0, window.scrollY + r.top - 90);
        setTimeout(place, 60);
      }
      place();
    }

    function end() {
      try { localStorage.setItem("homeTourSeen", "1"); } catch (e) {}
      layer.remove();
      document.documentElement.classList.remove("tour-on");
      window.removeEventListener("resize", place);
      window.scrollTo(0, 0);
    }

    layer.querySelector(".tour-next").addEventListener("click", () => {
      if (i < steps.length - 1) { i++; show(); } else end();
    });
    layer.querySelector(".tour-skip").addEventListener("click", end);
    window.addEventListener("resize", place);
    show();
  }

  // Home stays hidden until the login check finishes; start the tour once it's showing.
  function tourWhenReady(tries) {
    if (tourSeen()) return;
    const page = document.getElementById("dashboardContent");
    if (page && page.offsetParent !== null) { setTimeout(startTour, 500); return; }
    if (tries < 60) setTimeout(() => tourWhenReady(tries + 1), 250);
  }

  decorate();
  addGear();
  tourWhenReady(0);
  loadStats().catch((err) => console.warn("Dashboard stats unavailable:", err));
  setUpPurchases().catch((err) => console.warn("Purchases setup unavailable:", err));
})();
