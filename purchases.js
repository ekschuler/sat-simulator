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

  function call(method, options) {
    return window.Capacitor.nativePromise("Purchases", method, options || {});
  }

  // Make sure RevenueCat knows which Supabase user is using the app.
  async function ready(userId) {
    if (!available()) throw new Error("In-app purchases are only available in the iPhone app.");
    const { isConfigured } = await call("isConfigured");
    if (!isConfigured) {
      await call("configure", { apiKey: cfg.revenueCatAppleKey, appUserID: userId });
      return;
    }
    const { appUserID } = await call("getAppUserID");
    if (appUserID !== userId) await call("logIn", { appUserID: userId });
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

  window.Purchases2x = { available, ready, getMonthlyPackage, hasFullAccess, isCancel, buy, restore, logOut, manageSubscriptions };
})();
