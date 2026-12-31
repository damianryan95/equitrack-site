// The password reset page (EquiTrack T128). The email links here with a one-time token after the "#", which browsers
// never send to this website. The token is used only when a new password is saved, so an email preview or a mail
// app's own browser cannot use it up. Nothing is stored. The key below is the app's public one.
(function () {
  'use strict'
  var APP = 'app.equitrack.android://auth/reset-password'
  var URL_ = 'https://tmiyqqvyndngoejmsehq.supabase.co', KEY = 'sb_publishable_AFm2ji9mlU_IfTa5ETgPBg_cKSToP2e'
  // The same rules as the app and the server (src/utils/passwordRules.ts).
  var RULES = [
    ['At least 10 characters', function (p) { return p.length >= 10 }],
    ['A lowercase letter', function (p) { return /[a-z]/.test(p) }],
    ['An uppercase letter', function (p) { return /[A-Z]/.test(p) }],
    ['A number', function (p) { return /[0-9]/.test(p) }],
    ['A symbol, such as ! ? # or %', function (p) { return /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/.test(p) }],
  ]
  var $ = function (id) { return document.getElementById(id) }
  var token = null, session = null, busy = false, unsure = null, email = null

  function show(id) {
    ['open', 'form', 'done', 'bad'].forEach(function (x) { $(x).hidden = x !== id })
  }
  function start() {
    var m = /^#token_hash=([A-Za-z0-9_-]{20,200})$/.exec(location.hash)
    token = m && m[1]
    session = unsure = null
    // Not inside another site's page, where someone could lay their own buttons over it.
    if (!token || window.top !== window.self) return show('bad')
    // Normally a phone opens EquiTrack itself and this page is never seen. Some mail apps open the page instead.
    // An iPad calls itself a Mac, but has a touch screen. Only a request made in the app ("pkce_") can go back to it.
    var phone = /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    show(phone && /^pkce_/.test(token) ? 'open' : 'form')
  }
  function send(method, path, body, access) {
    var headers = { apikey: KEY, 'Content-Type': 'application/json' }
    if (access) headers.Authorization = 'Bearer ' + access
    return fetch(URL_ + '/auth/v1/' + path, { method: method, headers: headers, body: body && JSON.stringify(body), referrerPolicy: 'no-referrer' })
      .then(function (r) { return r.json().catch(function () { return {} }).then(function (b) { return { ok: r.ok, status: r.status, body: b } }) })
  }
  // The app gets a code that only the phone that asked can use, never the token: another app could claim our address.
  function openApp(e) {
    if ($('go').getAttribute('href') !== '#') return // a second tap: the link itself opens the app
    e.preventDefault()
    if (busy) return
    busy = true
    $('open-error').textContent = ''
    fetch(URL_ + '/auth/v1/verify?type=recovery&token=' + token + '&redirect_to=' + encodeURIComponent(location.origin + '/reset'), { referrerPolicy: 'no-referrer' }).then(function (r) {
      var code = r.redirected && new URL(r.url).searchParams.get('code')
      if (!code) { if (r.status === 429 || r.status >= 500) throw new Error('busy'); return finish('bad') }
      token = null
      history.replaceState(null, '', location.pathname)
      $('go').href = APP + '?code=' + encodeURIComponent(code)
      $('here').hidden = true
      $('how').textContent = "If EquiTrack didn't open, tap the button again. If it still doesn't, ask for a new email and choose the password on this page."
      location.href = $('go').href
    }).catch(function () {
      $('open-error').textContent = "Couldn't reach EquiTrack. Check your internet connection and try again."
    }).then(function () { busy = false })
  }
  function finish(id) {
    $('pw').value = $('again').value = ''
    token = session = unsure = null
    history.replaceState(null, '', location.pathname)
    show(id)
    $('title').focus()
  }
  function save(password) {
    // Once the token is accepted, keep the session, so a refused password can be corrected and sent again.
    var opened = session ? Promise.resolve(true) : send('POST', 'verify', { type: 'recovery', token_hash: token }).then(function (r) {
      if (r.ok && r.body.access_token) { session = r.body.access_token; email = r.body.user && r.body.user.email; return true }
      if (r.status === 429 || r.status >= 500) throw new Error('busy')
      finish('bad')
      return false
    })
    return opened.then(function (ok) {
      if (!ok) return
      // The save can arrive and its answer get lost. Trying the same password again is then refused as the current one.
      return send('PUT', 'user', { password: password }, session).catch(function (e) { unsure = password; throw e }).then(function (r) {
        if (r.ok || (r.body.error_code === 'same_password' && unsure === password)) {
          var access = session
          $('who').textContent = r.body.email || email ? ' for ' + (r.body.email || email) : ''
          finish('done')
          // This page's own sign-in is no longer needed. It ends by itself if this fails.
          return send('POST', 'logout?scope=local', null, access).catch(function () {})
        }
        if (r.status === 401 || r.status === 403) return finish('bad')
        var code = r.body.error_code
        $('error').textContent = code === 'same_password' ? 'That is your current password. Choose a different one.'
          : code === 'weak_password' ? 'That password is too easy to guess. Choose a different one.'
          : "Your password couldn't be saved. Try again in a minute."
      })
    })
  }

  RULES.forEach(function (r) { var li = document.createElement('li'); li.textContent = r[0]; $('rules').appendChild(li) })
  $('pw').addEventListener('input', function () {
    RULES.forEach(function (r, i) { $('rules').children[i].className = r[1]($('pw').value) ? 'ok' : '' })
  })
  $('go').addEventListener('click', openApp)
  $('here').addEventListener('click', function () { if (!busy) { show('form'); $('pw').focus() } })
  $('show').addEventListener('change', function () { $('pw').type = $('again').type = this.checked ? 'text' : 'password' })
  $('form').addEventListener('submit', function (e) {
    e.preventDefault()
    if (busy) return
    var p = $('pw').value
    $('error').textContent = ''
    if (!RULES.every(function (r) { return r[1](p) })) { $('error').textContent = 'Your new password does not meet all the needs listed.'; return }
    if (p !== $('again').value) { $('error').textContent = 'The passwords do not match.'; return }
    busy = $('save').disabled = true
    $('save').textContent = 'Saving…'
    save(p).catch(function () {
      $('error').textContent = "Couldn't reach EquiTrack. Check your internet connection and try again."
    }).then(function () {
      busy = $('save').disabled = false
      $('save').textContent = 'Save password'
    })
  })
  window.addEventListener('hashchange', function () { if (location.hash) start() })
  start()
})()
