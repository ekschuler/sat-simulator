// Dashboard extras for the iPhone app only: card icons, a blue welcome area,
// and three progress tiles calculated from the user's own saved results.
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
    stats.innerHTML =
      '<div class="dash-stat"><div class="n" id="statWeek">–</div><div class="l">questions this week</div></div>' +
      '<div class="dash-stat"><div class="n" id="statAcc">–</div><div class="l">accuracy</div></div>' +
      '<div class="dash-stat"><div class="n" id="statTests">–</div><div class="l">practice tests done</div></div>';
    hero.appendChild(stats);
  }

  async function loadStats() {
    const client = window.supabaseClient;
    if (!client) return;
    const { data: auth } = await client.auth.getUser();
    const user = auth && auth.user;
    if (!user) return;

    // Row Level Security means these only ever return this user's own rows.
    const [practice, tests] = await Promise.all([
      client.from("practice_sessions").select("correct_count,total_count,created_at")
        .eq("user_id", user.id).eq("set_id", "session_snapshot").eq("status", "completed"),
      client.from("test_sessions").select("correct_count,total_count,created_at,module_file,attempt_id")
        .eq("user_id", user.id).eq("status", "completed"),
    ]);
    const rows = [...(practice.data || []), ...(tests.data || [])];

    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let week = 0, correct = 0, total = 0;
    rows.forEach((r) => {
      const n = r.total_count || 0;
      total += n;
      correct += r.correct_count || 0;
      if (r.created_at && new Date(r.created_at).getTime() >= weekAgo) week += n;
    });

    // A full practice test is finished when its last module (Math Module 2) is completed.
    const finished = new Set(
      (tests.data || [])
        .filter((r) => r.attempt_id && /Math/i.test(r.module_file || "") && /Mod2/i.test(r.module_file || ""))
        .map((r) => r.attempt_id)
    );

    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set("statWeek", String(week));
    set("statAcc", total ? Math.round((correct / total) * 100) + "%" : "–");
    set("statTests", String(finished.size));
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
      text: "Questions this week, accuracy and tests completed show up here. Tap ⚙ at the top for your account." },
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
