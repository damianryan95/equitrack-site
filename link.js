// Shared by the pages our emails link to: reset.html, confirm.html and invite.html (EquiTrack T128, T129). Normally a phone opens EquiTrack
// itself and these pages are never seen; some mail apps open the page instead, and it hands over to the app.
// The one-time token comes after the "#", which browsers never send to this website. Opening a page does not use it
// up. Nothing is stored. The key below is the app's public one.
// `app`: where the app takes over with a code. Left out when the page does the whole job itself.
window.EmailLink = function (type, page, app) {
  'use strict'
  var URL_ = 'https://tmiyqqvyndngoejmsehq.supabase.co', KEY = 'sb_publishable_AFm2ji9mlU_IfTa5ETgPBg_cKSToP2e'
  var $ = function (id) { return document.getElementById(id) }
  var m = /^#token_hash=([A-Za-z0-9_-]{20,200})(?:&type=invite)?$/.exec(location.hash)
  var me = { $: $, appLink: appLink, token: m && m[1], busy: false, send: send, show: show, finish: finish }

  function show(id) {
    ['info', 'open', 'form', 'done', 'bad'].forEach(function (x) { if ($(x)) $(x).hidden = x !== id })
  }
  function finish(id) {
    me.token = null
    history.replaceState(null, '', location.pathname)
    show(id)
    $('title').focus()
  }
  function send(method, path, body, access) {
    var headers = { apikey: KEY, 'Content-Type': 'application/json' }
    if (access) headers.Authorization = 'Bearer ' + access
    return fetch(URL_ + '/auth/v1/' + path, { method: method, headers: headers, body: body && JSON.stringify(body), referrerPolicy: 'no-referrer' })
      .then(function (r) { return r.json().catch(function () { return {} }).then(function (b) { return { ok: r.ok, status: r.status, body: b } }) })
  }
  function appLink(to) {
    return /Android/i.test(navigator.userAgent) ? 'intent' + to.slice(to.indexOf(':')) + '#Intent;scheme=app.equitrack.android;package=app.equitrack.android;end' : to
  }
  // The app gets a code that only the app that asked for the email can use, never the token: another app could claim
  // our address. Android is told which app to open; iPhone has no such way.
  function openApp(e) {
    if ($('go').getAttribute('href') !== '#') return // a second tap: the link itself opens the app
    e.preventDefault()
    if (me.busy) return
    me.busy = true
    $('open-error').textContent = ''
    fetch(URL_ + '/auth/v1/verify?type=' + type + '&token=' + me.token + '&redirect_to=' + encodeURIComponent(location.origin + page), { referrerPolicy: 'no-referrer' }).then(function (r) {
      var code = r.redirected && new URL(r.url).searchParams.get('code')
      if (!code) { if (r.status === 429 || r.status >= 500) throw new Error('busy'); return finish('bad') }
      me.token = null
      history.replaceState(null, '', location.pathname)
      $('go').href = appLink(app + '?code=' + encodeURIComponent(code))
      $('here').hidden = true
      $('how').textContent = $('how').getAttribute('data-after')
      location.href = $('go').href
    }).catch(function () {
      $('open-error').textContent = "Couldn't reach EquiTrack. Check your internet connection and try again, or ask for a new email."
    }).then(function () { me.busy = false })
  }

  if (app) {
    $('go').addEventListener('click', openApp)
    $('here').addEventListener('click', function () { if (!me.busy) { show('form'); $('title').focus() } })
  }
  // A newer link opened in the same tab.
  window.addEventListener('hashchange', function () { if (location.hash) location.reload() })
  // An iPad calls itself a Mac, but has a touch screen. Only a request made in the app ("pkce_") can go back to it.
  var phone = /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  // Not inside another site's page, where someone could lay their own buttons over it.
  me.phone = phone
  show(!me.token || window.top !== window.self ? 'bad' : app && phone && /^pkce_/.test(me.token) ? 'open' : 'form')
  return me
}
