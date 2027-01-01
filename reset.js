// The password form of reset.html (EquiTrack T128) and invite.html (T129). The token is used only when a password is
// saved. See link.js. An invited person chooses a first password here, then signs in in the app.
(function () {
  'use strict'
  var invite = document.getElementById('form').getAttribute('data-type') === 'invite'
  if (invite && !/^#token_hash=/.test(location.hash)) return // the page without an invite link: see invite.js
  var link = invite ? window.EmailLink('invite', '/invite') : window.EmailLink('recovery', '/reset', 'app.equitrack.android://auth/reset-password')
  var $ = link.$, send = link.send
  // The same rules as the app and the server (src/utils/passwordRules.ts).
  var RULES = [
    ['At least 10 characters', function (p) { return p.length >= 10 }],
    ['A lowercase letter', function (p) { return /[a-z]/.test(p) }],
    ['An uppercase letter', function (p) { return /[A-Z]/.test(p) }],
    ['A number', function (p) { return /[0-9]/.test(p) }],
    ['A symbol, such as ! ? # or %', function (p) { return /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/.test(p) }],
  ]
  var session = null, busy = false, unsure = null, email = null

  function finish(id) {
    $('pw').value = $('again').value = ''
    session = unsure = null
    link.finish(id)
  }
  function save(password) {
    // Once the token is accepted, keep the session, so a refused password can be corrected and sent again.
    var opened = session ? Promise.resolve(true) : send('POST', 'verify', { type: invite ? 'invite' : 'recovery', token_hash: link.token }).then(function (r) {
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

  if (invite) {
    $('signin').href = link.appLink('app.equitrack.android://auth/login')
    $('signin').hidden = !link.phone
  }
  RULES.forEach(function (r) { var li = document.createElement('li'); li.textContent = r[0]; $('rules').appendChild(li) })
  $('pw').addEventListener('input', function () {
    RULES.forEach(function (r, i) { $('rules').children[i].className = r[1]($('pw').value) ? 'ok' : '' })
  })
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
})()
