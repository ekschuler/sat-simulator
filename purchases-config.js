// RevenueCat settings for the iPhone app's Apple in-app purchases.
// The appl_ key is RevenueCat's PUBLIC app key: it is designed to be shipped inside the app,
// like the Supabase publishable key. Never put a RevenueCat SECRET key (sk_...) here.
window.PURCHASES_CONFIG = {
  revenueCatAppleKey: "appl_bzVsMPVZaUDdpiSxCpKGipStbmb",
  entitlement: "full_access",            // RevenueCat entitlement that unlocks everything
  offering: "default",                   // RevenueCat offering shown on the purchase screen
  productId: "com.twoxsat.app.fullaccess.monthly", // Apple product ID ($9.99/month)
};
