// Apple in-app purchases via RevenueCat — iPhone app only.
// Talks to the native RevenueCat plugin through Capacitor's bridge (no build step needed).
// Paid access itself is still decided by Supabase (profiles.access_status), which RevenueCat
// updates through the revenuecat-webhook Edge Function a few seconds after a purchase.
(function () {
  const cfg = window.PURCHASES_CONFIG || {};

  function available() {
    const C = window.Capacitor;
    return !!(window.IS_APP && C && C.nativePromise && (!C.isPluginAvailable || C.isPluginAvailable("Purchases")));
  }

  // ---- Diagnostics (temporary, for troubleshooting purchases; remove before App Store submission) ----
  // Turned on from the purchase screen (tap the title 5 times). While on, RevenueCat's own log
  // lines and any errors are kept (last 150) on this phone only, so they can be shown and copied.
  const LOG_KEY = "rcDiagLog";
  function diagOn() { try { return localStorage.getItem("rcDiag") === "1"; } catch (e) { return false; } }
  function diagLog(line) {
    if (!diagOn()) return;
    try {
      const lines = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
      lines.push(new Date().toISOString().slice(11, 19) + " " + line);
      while (lines.length > 150) lines.shift();
      localStorage.setItem(LOG_KEY, JSON.stringify(lines));
    } catch (e) { /* storage unavailable — skip */ }
  }

  function call(method, options) {
    return window.Capacitor.nativePromise("Purchases", method, options || {}).catch((err) => {
      diagLog("ERROR in " + method + ": code=" + (err && err.code) + " " + (err && err.message) +
        (err && err.data ? " " + JSON.stringify(err.data).slice(0, 600) : ""));
      throw err;
    });
  }

  if (diagOn() && available()) {
    call("setLogLevel", { level: "DEBUG" }).catch(() => {});
    try {
      window.Capacitor.nativeCallback("Purchases", "setLogHandler", {}, (log, err) => {
        if (log) diagLog("[" + (log.logLevel || "LOG") + "] " + (log.message || JSON.stringify(log)).slice(0, 800));
        if (err) diagLog("log handler error: " + JSON.stringify(err).slice(0, 300));
      });
    } catch (e) { diagLog("could not attach log handler: " + e.message); }
  }

  // Make sure RevenueCat knows which Supabase user is using the app.
  async function ready(userId) {
    if (!available()) throw new Error("In-app purchases are only available in the iPhone app.");
    const { isConfigured } = await call("isConfigured");
    if (!isConfigured) {
      diagLog("configure as " + userId);
      await call("configure", { apiKey: cfg.revenueCatAppleKey, appUserID: userId });
    } else {
      const { appUserID } = await call("getAppUserID");
      if (appUserID !== userId) {
        diagLog("logIn: RevenueCat was " + appUserID + ", switching to " + userId);
        await call("logIn", { appUserID: userId });
      }
    }
    // Safety check: never let a purchase happen under an anonymous or different RevenueCat id,
    // because the webhook could not tell which Supabase account to unlock.
    const { appUserID: now } = await call("getAppUserID");
    diagLog("RevenueCat app user id is now " + now);
    if (now !== userId) {
      throw new Error("Couldn't link purchases to your account (RevenueCat id " + now + "). Please close and reopen the app, then try again.");
    }
  }

  // The $9.99/month package from the "default" offering (price text comes from Apple, in the
  // user's own currency).
  async function getMonthlyPackage() {
    const offerings = await call("getOfferings");
    const offering = (offerings.all && offerings.all[cfg.offering]) || offerings.current;
    if (!offering) return null;
    return offering.monthly ||
      (offering.availablePackages || []).find((p) => p.product && p.product.identifier === cfg.productId) ||
      (offering.availablePackages || [])[0] || null;
  }

  function hasFullAccess(customerInfo) {
    const active = customerInfo && customerInfo.entitlements && customerInfo.entitlements.active;
    return !!(active && active[cfg.entitlement]);
  }

  // Tapping "Cancel" on Apple's payment sheet is not an error worth showing.
  function isCancel(err) {
    if (!err) return false;
    const data = err.data || {};
    return String(err.code) === "1" || data.userCancelled === true ||
      /cancel/i.test(String(err.message || "")) || data.readableErrorCode === "PurchaseCancelledError";
  }

  async function buy(pkg) {
    const result = await call("purchasePackage", { aPackage: pkg });
    return result.customerInfo;
  }

  async function customerInfo() {
    const result = await call("getCustomerInfo");
    return result.customerInfo;
  }

  // Ask Supabase to check this user's subscription directly with RevenueCat's servers
  // (backs up the webhook). Returns { apple_active, apple_expires_at } or throws.
  async function syncAccess() {
    const { data, error } = await window.supabaseClient.functions.invoke("sync-apple-access", { body: {} });
    if (error) { diagLog("sync-apple-access failed: " + (error.message || error)); throw error; }
    diagLog("sync-apple-access: " + JSON.stringify(data));
    return data;
  }

  async function restore() {
    const result = await call("restorePurchases");
    return result.customerInfo;
  }

  async function logOut() {
    if (!available()) return;
    try {
      const { isConfigured } = await call("isConfigured");
      if (isConfigured) await call("logOut");
    } catch (e) { /* already logged out of RevenueCat — fine */ }
  }

  // Apple's own subscription settings (cancel, change). Capacitor opens apps.apple.com outside the app.
  function manageSubscriptions() {
    window.location.href = "https://apps.apple.com/account/subscriptions";
  }

  // Everything we know, as text, for the diagnostics panel.
  async function diagnostics(userId, profile) {
    const out = { time: new Date().toISOString(), supabaseUserId: userId, profile: profile || null,
                  pluginAvailable: available() };
    const step = async (name, fn) => { try { out[name] = await fn(); } catch (e) { out[name] = "ERROR " + (e && e.code) + ": " + (e && e.message); } };
    await step("isConfigured", () => call("isConfigured"));
    await step("appUserID", () => call("getAppUserID"));
    await step("customerInfo", async () => {
      const { customerInfo: ci } = await call("getCustomerInfo");
      const ent = (ci.entitlements && ci.entitlements.all) || {};
      return {
        originalAppUserId: ci.originalAppUserId, requestDate: ci.requestDate, firstSeen: ci.firstSeen,
        activeEntitlements: Object.keys((ci.entitlements && ci.entitlements.active) || {}),
        entitlementVerification: ci.entitlements && ci.entitlements.verification,
        fullAccess: ent[cfg.entitlement] ? (({ isActive, willRenew, store, isSandbox, productIdentifier, latestPurchaseDate,
          expirationDate, verification, ownershipType }) => ({ isActive, willRenew, store, isSandbox, productIdentifier,
          latestPurchaseDate, expirationDate, verification, ownershipType }))(ent[cfg.entitlement]) : null,
        activeSubscriptions: ci.activeSubscriptions, allPurchasedProductIdentifiers: ci.allPurchasedProductIdentifiers,
        allExpirationDates: ci.allExpirationDates, managementURL: ci.managementURL,
      };
    });
    await step("offering", async () => {
      const pkg = await getMonthlyPackage();
      return pkg ? { package: pkg.identifier, product: pkg.product && pkg.product.identifier, price: pkg.product && pkg.product.priceString } : null;
    });
    let log = [];
    try { log = JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (e) {}
    return JSON.stringify(out, null, 2) + "\n\n--- RevenueCat log (newest last) ---\n" + log.join("\n");
  }
  function setDiagnostics(on) {
    try {
      if (on) localStorage.setItem("rcDiag", "1");
      else { localStorage.removeItem("rcDiag"); localStorage.removeItem(LOG_KEY); }
    } catch (e) {}
  }

  window.Purchases2x = { available, ready, getMonthlyPackage, hasFullAccess, isCancel, buy, restore, logOut,
                         customerInfo, syncAccess,
                         manageSubscriptions, diagnostics, diagOn, setDiagnostics };
})();
