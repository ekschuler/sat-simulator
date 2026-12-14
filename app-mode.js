// Loaded first on every page. Tells the page whether it is running inside
// the iPhone app (Capacitor) or on the website, and sets things up for that.
(function () {
  var C = window.Capacitor;
  window.IS_APP = !!(C && C.isNativePlatform && C.isNativePlatform());
  window.SITE_URL = "https://www.2xmath.com";

  // app-only elements are hidden on the website; web-only elements are hidden in the app.
  var style = document.createElement("style");
  style.textContent =
    "html:not(.is-app) .app-only { display: none !important; }" +
    "html.is-app .web-only { display: none !important; }";
  document.head.appendChild(style);

  if (!window.IS_APP) return;

  document.documentElement.classList.add("is-app");
})();
