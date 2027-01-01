// The invite page without a one-time token: what people who already have an account are sent (EquiTrack T46).
// With a token, reset.js shows the password form instead (T129).
(function () {
  'use strict'
  if (/^#token_hash=/.test(location.hash)) return
  window.addEventListener('hashchange', function () { if (/^#token_hash=/.test(location.hash)) location.reload() })
  var status = document.getElementById('status'), open = document.getElementById('open-app')
  // An iPad calls itself a Mac, but has a touch screen.
  if (/iPhone|iPad/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
    open.href = 'app.equitrack.android://auth/notifications'
    open.hidden = false
    return
  }
  if (!/Android/i.test(navigator.userAgent)) return
  // Opens the app if it handles https://myequitrack.app/invite; otherwise Chrome loads the
  // fallback, which is this page marked #tried so it does not try again (no reload loop).
  // The query string is passed on unchanged and never sent anywhere else.
  var qs = location.search || ''
  var intent = 'intent://myequitrack.app/invite' + qs + '#Intent;scheme=https;package=app.equitrack.android;' +
    'S.browser_fallback_url=' + encodeURIComponent(location.origin + location.pathname + qs + '#tried') + ';end'
  open.href = intent
  open.hidden = false
  var tried = location.hash === '#tried', again = function () { status.textContent = "If EquiTrack didn't open, use the buttons below." }
  try { tried = tried || sessionStorage.getItem('et-invite-tried') === qs; sessionStorage.setItem('et-invite-tried', qs) } catch (e) {}
  if (tried) return again()
  status.textContent = 'Opening EquiTrack…'
  setTimeout(function () { location.href = intent }, 300)
  setTimeout(again, 2500)
})()
