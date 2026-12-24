(function () {
  var button = document.getElementById("copy-email");
  var status = document.getElementById("copy-status");
  if (!button || !status) return;

  var email = button.getAttribute("data-email") || "equitrackadmin@gmail.com";

  function show(message) {
    status.textContent = message;
  }

  function fallbackCopy() {
    var area = document.createElement("textarea");
    area.value = email;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  button.addEventListener("click", function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(
        function () {
          show("Copied " + email);
        },
        function () {
          if (fallbackCopy()) {
            show("Copied " + email);
          } else {
            show("Copy this address: " + email);
          }
        }
      );
      return;
    }
    if (fallbackCopy()) {
      show("Copied " + email);
    } else {
      show("Copy this address: " + email);
    }
  });
})();
