// The confirm your email page (EquiTrack T128). It only confirms: nobody is signed in by the link. See link.js.
(function () {
  'use strict'
  var link = window.EmailLink('signup', '/confirm')
  var $ = link.$
  $('go').href = link.appLink('app.equitrack.android://auth/login')
  $('go').hidden = !link.phone
  $('form').addEventListener('submit', function (e) {
    e.preventDefault()
    if (link.busy) return
    link.busy = $('save').disabled = true
    $('error').textContent = ''
    link.send('POST', 'verify', { type: 'signup', token_hash: link.token }).then(function (r) {
      if (r.ok) {
        $('who').textContent = r.body.user && r.body.user.email ? ' for ' + r.body.user.email : ''
        link.finish('done')
        // This page's own sign-in is not needed. It ends by itself if this fails.
        if (r.body.access_token) return link.send('POST', 'logout?scope=local', null, r.body.access_token).catch(function () {})
        return
      }
      if (r.status === 429 || r.status >= 500) throw new Error('busy')
      link.finish('bad')
    }).catch(function () {
      $('error').textContent = "Couldn't reach EquiTrack. Check your internet connection and try again."
    }).then(function () { link.busy = $('save').disabled = false })
  })
})()
