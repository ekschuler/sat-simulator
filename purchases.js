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

  // (The temporary purchase diagnostics were removed before App Store submission.)
  function diagLog() {}
  try { localStorage.removeItem("rcDiag"); localStorage.removeItem("rcDiagLog"); } catch (e) {}

  function call(method, options) {
    return window.Capacitor.nativePromise("Purchases", method, options || {});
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

  window.Purchases2x = { available, ready, getMonthlyPackage, hasFullAccess, isCancel, buy, restore, logOut,
                         customerInfo, syncAccess,
                         manageSubscriptions };
})();
