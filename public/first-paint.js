// The last theme's background, before the app loads. A file and not an inline
// script, because the server's Content-Security-Policy blocks those.
// The build shortens colors, so #fff is as valid as #ffffff.
if (/^#([0-9a-f]{3}){1,2}$/i.test(localStorage.nearBase ?? ""))
  document.body.style.background = localStorage.nearBase;
