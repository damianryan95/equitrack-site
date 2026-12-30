(function () {
  var form = document.querySelector(".guide-search");
  if (!form) return;

  var input = document.getElementById("guide-search-q");
  var resultsEl = document.getElementById("guide-search-results");
  var statusEl = document.getElementById("guide-search-status");
  if (!input || !resultsEl || !statusEl) return;

  var MIN_CHARS = 2;
  var MAX_RESULTS = 12;
  var DEBOUNCE_MS = 140;
  var SNIPPET_RADIUS = 72;

  var index = null;
  var indexPromise = null;
  var debounceTimer = 0;
  var activeIndex = -1;
  var currentHits = [];
  var lastQuery = "";

  form.hidden = false;
  form.addEventListener("submit", onSubmit);
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKeydown);
  input.addEventListener("focus", function () {
    ensureIndex();
    if (input.value.trim().length >= MIN_CHARS) renderResults(input.value);
  });
  document.addEventListener("click", function (event) {
    if (!form.contains(event.target)) closeResults();
  });

  var params = new URLSearchParams(window.location.search);
  var landingQuery = (params.get("q") || "").trim();
  if (landingQuery) {
    input.value = landingQuery;
    highlightLanding(landingQuery);
  }

  if (window.requestIdleCallback) {
    window.requestIdleCallback(function () {
      ensureIndex();
    }, { timeout: 1200 });
  } else {
    window.setTimeout(ensureIndex, 250);
  }

  function onSubmit(event) {
    event.preventDefault();
    var q = input.value.trim();
    if (activeIndex >= 0 && currentHits[activeIndex]) {
      window.location.href = currentHits[activeIndex].href;
      return;
    }
    if (currentHits.length) {
      window.location.href = currentHits[0].href;
      return;
    }
    if (q.length >= MIN_CHARS) renderResults(q);
  }

  function onInput() {
    var q = input.value.trim();
    window.clearTimeout(debounceTimer);
    if (!q) {
      closeResults();
      setStatus("");
      return;
    }
    if (q.length < MIN_CHARS) {
      closeResults();
      setStatus("Type at least 2 characters.");
      return;
    }
    setStatus("Searching…");
    debounceTimer = window.setTimeout(function () {
      renderResults(input.value);
    }, DEBOUNCE_MS);
  }

  function onKeydown(event) {
    if (event.key === "Escape") {
      if (!resultsEl.hidden) {
        event.preventDefault();
        closeResults();
      }
      return;
    }
    if (resultsEl.hidden || !currentHits.length) {
      if (event.key === "ArrowDown" && input.value.trim().length >= MIN_CHARS) {
        event.preventDefault();
        renderResults(input.value);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive(activeIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(activeIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(currentHits.length - 1);
    }
  }

  function setActive(next) {
    if (!currentHits.length) return;
    if (next < 0) next = currentHits.length - 1;
    if (next >= currentHits.length) next = 0;
    activeIndex = next;
    var options = resultsEl.querySelectorAll("[role='option']");
    for (var i = 0; i < options.length; i++) {
      var selected = i === activeIndex;
      options[i].setAttribute("aria-selected", selected ? "true" : "false");
      options[i].classList.toggle("is-active", selected);
      if (selected) {
        input.setAttribute("aria-activedescendant", options[i].id);
        if (options[i].scrollIntoView) {
          options[i].scrollIntoView({ block: "nearest" });
        }
      }
    }
  }

  function closeResults() {
    resultsEl.hidden = true;
    resultsEl.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    activeIndex = -1;
    currentHits = [];
  }

  function setStatus(message) {
    statusEl.textContent = message || "";
  }

  function renderResults(raw) {
    var q = (raw || "").trim();
    lastQuery = q;
    if (!q) {
      closeResults();
      setStatus("");
      return;
    }
    if (q.length < MIN_CHARS) {
      closeResults();
      setStatus("Type at least 2 characters.");
      return;
    }

    setStatus("Searching…");
    ensureIndex().then(function (sections) {
      if (input.value.trim() !== q) return;
      var hits = search(sections, q);
      showHits(hits, q);
    }).catch(function () {
      if (input.value.trim() !== q) return;
      closeResults();
      setStatus("Search is unavailable right now.");
    });
  }

  function showHits(hits, q) {
    currentHits = hits;
    activeIndex = hits.length ? 0 : -1;
    resultsEl.innerHTML = "";

    if (!hits.length) {
      resultsEl.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      setStatus("No matching pages for “" + q + "”.");
      return;
    }

    var tokens = tokenize(q);
    for (var i = 0; i < hits.length; i++) {
      var hit = hits[i];
      var item = document.createElement("li");
      item.setAttribute("role", "presentation");
      var link = document.createElement("a");
      link.href = hit.href;
      link.id = "guide-search-opt-" + i;
      link.setAttribute("role", "option");
      link.setAttribute("aria-selected", i === 0 ? "true" : "false");
      if (i === 0) link.classList.add("is-active");
      link.innerHTML =
        '<span class="guide-search-page">' + highlightHtml(hit.pageTitle, tokens) + "</span>" +
        '<span class="guide-search-heading">' + highlightHtml(hit.heading, tokens) + "</span>" +
        '<span class="guide-search-snippet">' + highlightHtml(hit.snippet, tokens) + "</span>";
      item.appendChild(link);
      resultsEl.appendChild(item);
    }

    resultsEl.hidden = false;
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-activedescendant", "guide-search-opt-0");
    setStatus(hits.length === 1 ? "1 result" : hits.length + " results");
  }

  function ensureIndex() {
    if (index) return Promise.resolve(index);
    if (indexPromise) return indexPromise;

    var urls = guidePageUrls();
    indexPromise = Promise.all(urls.map(loadPage)).then(function (pages) {
      var sections = [];
      for (var i = 0; i < pages.length; i++) {
        if (pages[i]) sections = sections.concat(pages[i]);
      }
      index = sections;
      return index;
    });
    return indexPromise;
  }

  function guidePageUrls() {
    var links = document.querySelectorAll('.guide-sidebar a[href$=".html"]');
    var seen = {};
    var urls = [];
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute("href") || "";
      if (!href || href.indexOf("://") !== -1 || href.charAt(0) === "/") continue;
      if (href.indexOf("..") !== -1) continue;
      if (!seen[href]) {
        seen[href] = true;
        urls.push(href);
      }
    }
    var current = currentPageFile();
    if (current && !seen[current]) urls.push(current);
    return urls;
  }

  function currentPageFile() {
    var path = window.location.pathname || "";
    var file = path.split("/").pop();
    if (!file || file.indexOf(".html") === -1) return "index.html";
    return file;
  }

  function loadPage(url) {
    var current = currentPageFile();
    if (url === current || (current === "index.html" && (url === "index.html" || url === "./"))) {
      return Promise.resolve(extractSections(document, url === current ? url : "index.html"));
    }
    return fetch(url, { credentials: "same-origin" }).then(function (response) {
      if (!response.ok) return [];
      return response.text();
    }).then(function (html) {
      if (!html || typeof html !== "string") return html || [];
      var doc = new DOMParser().parseFromString(html, "text/html");
      return extractSections(doc, url);
    }).catch(function () {
      return [];
    });
  }

  function extractSections(doc, url) {
    var main = doc.querySelector(".guide-main");
    if (!main) return [];
    var pageTitleEl = main.querySelector("h1");
    var pageTitle = pageTitleEl ? collapse(pageTitleEl.textContent) : collapse(doc.title || url);
    var sections = [];
    var current = {
      url: url,
      pageTitle: pageTitle,
      heading: pageTitle,
      id: pageTitleEl && pageTitleEl.id ? pageTitleEl.id : "",
      text: ""
    };

    function flush() {
      current.text = collapse(current.text);
      if (current.heading || current.text) sections.push(current);
    }

    function skip(node) {
      if (!node.classList) return false;
      return node.classList.contains("guide-pager") ||
        node.classList.contains("guide-help") ||
        node.classList.contains("guide-crumb") ||
        node.classList.contains("on-this-page");
    }

    function walk(node) {
      if (node.nodeType === 1) {
        if (skip(node)) return;
        var tag = node.tagName;
        if (tag === "H1" || tag === "H2" || tag === "H3") {
          flush();
          current = {
            url: url,
            pageTitle: pageTitle,
            heading: collapse(node.textContent),
            id: node.id || "",
            text: ""
          };
          return;
        }
        for (var i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
        if (tag === "P" || tag === "LI" || tag === "TR" || tag === "BLOCKQUOTE" || tag === "DIV") {
          current.text += " ";
        }
        return;
      }
      if (node.nodeType === 3) current.text += node.nodeValue;
    }

    walk(main);
    flush();
    return sections;
  }

  function search(sections, q) {
    var tokens = tokenize(q);
    if (!tokens.length) return [];
    var hits = [];
    for (var i = 0; i < sections.length; i++) {
      var section = sections[i];
      var heading = section.heading.toLowerCase();
      var text = section.text.toLowerCase();
      var page = section.pageTitle.toLowerCase();
      var haystack = heading + " " + text + " " + page;
      var matched = true;
      var score = 0;
      for (var t = 0; t < tokens.length; t++) {
        var token = tokens[t];
        if (haystack.indexOf(token) === -1) {
          matched = false;
          break;
        }
        if (heading.indexOf(token) !== -1) score += 20;
        if (page.indexOf(token) !== -1) score += 4;
        score += countOccurrences(text, token);
        if (heading === token) score += 16;
        if (heading.indexOf(token) === 0) score += 6;
      }
      if (!matched) continue;
      hits.push({
        href: resultHref(section.url, section.id, q),
        pageTitle: section.pageTitle,
        heading: section.heading,
        snippet: makeSnippet(section.text || section.heading, tokens),
        score: score,
        order: i
      });
    }
    hits.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.order - b.order;
    });
    return hits.slice(0, MAX_RESULTS);
  }

  function resultHref(url, id, q) {
    var href = url + "?q=" + encodeURIComponent(q);
    if (id) href += "#" + id;
    return href;
  }

  function makeSnippet(text, tokens) {
    var source = collapse(text);
    if (!source) return "";
    var lower = source.toLowerCase();
    var at = -1;
    for (var i = 0; i < tokens.length; i++) {
      var found = lower.indexOf(tokens[i]);
      if (found !== -1 && (at === -1 || found < at)) at = found;
    }
    if (at === -1) {
      return source.length > SNIPPET_RADIUS * 2 ? source.slice(0, SNIPPET_RADIUS * 2) + "…" : source;
    }
    var start = Math.max(0, at - SNIPPET_RADIUS);
    var end = Math.min(source.length, at + tokens[0].length + SNIPPET_RADIUS);
    var snippet = source.slice(start, end);
    if (start > 0) snippet = "…" + snippet;
    if (end < source.length) snippet += "…";
    return snippet;
  }

  function tokenize(q) {
    return collapse(q).toLowerCase().split(" ").filter(function (token) {
      return token.length >= MIN_CHARS;
    });
  }

  function countOccurrences(haystack, token) {
    var count = 0;
    var from = 0;
    while (from < haystack.length) {
      var at = haystack.indexOf(token, from);
      if (at === -1) break;
      count += 1;
      from = at + token.length;
    }
    return count;
  }

  function highlightHtml(text, tokens) {
    var source = String(text || "");
    if (!source) return "";
    var ranges = matchRanges(source, tokens);
    if (!ranges.length) return escapeHtml(source);
    var html = "";
    var cursor = 0;
    for (var i = 0; i < ranges.length; i++) {
      html += escapeHtml(source.slice(cursor, ranges[i][0]));
      html += "<mark>" + escapeHtml(source.slice(ranges[i][0], ranges[i][1])) + "</mark>";
      cursor = ranges[i][1];
    }
    html += escapeHtml(source.slice(cursor));
    return html;
  }

  function matchRanges(text, tokens) {
    var lower = text.toLowerCase();
    var ranges = [];
    for (var t = 0; t < tokens.length; t++) {
      var token = tokens[t];
      var from = 0;
      while (from < lower.length) {
        var at = lower.indexOf(token, from);
        if (at === -1) break;
        ranges.push([at, at + token.length]);
        from = at + token.length;
      }
    }
    ranges.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var merged = [];
    for (var i = 0; i < ranges.length; i++) {
      var last = merged[merged.length - 1];
      if (last && ranges[i][0] <= last[1]) {
        if (ranges[i][1] > last[1]) last[1] = ranges[i][1];
      } else {
        merged.push([ranges[i][0], ranges[i][1]]);
      }
    }
    return merged;
  }

  function highlightLanding(q) {
    var tokens = tokenize(q);
    if (!tokens.length) return;
    var main = document.querySelector(".guide-main");
    if (!main) return;

    var walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var parent = node.parentNode;
        if (!parent) return NodeFilter.FILTER_REJECT;
        var tag = parent.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "MARK") return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    var firstMark = null;
    for (var n = 0; n < nodes.length; n++) {
      var node = nodes[n];
      var ranges = matchRanges(node.nodeValue, tokens);
      if (!ranges.length) continue;
      var frag = document.createDocumentFragment();
      var cursor = 0;
      var value = node.nodeValue;
      for (var i = 0; i < ranges.length; i++) {
        if (ranges[i][0] > cursor) {
          frag.appendChild(document.createTextNode(value.slice(cursor, ranges[i][0])));
        }
        var mark = document.createElement("mark");
        mark.className = "guide-hit";
        mark.appendChild(document.createTextNode(value.slice(ranges[i][0], ranges[i][1])));
        frag.appendChild(mark);
        if (!firstMark) firstMark = mark;
        cursor = ranges[i][1];
      }
      if (cursor < value.length) {
        frag.appendChild(document.createTextNode(value.slice(cursor)));
      }
      node.parentNode.replaceChild(frag, node);
    }

    var hash = (window.location.hash || "").replace(/^#/, "");
    var target = hash ? document.getElementById(hash) : null;
    var scopeMark = null;
    if (target) {
      var probe = target.nextElementSibling;
      while (probe && !/^H[1-3]$/.test(probe.tagName)) {
        if (probe.matches && probe.matches("mark.guide-hit")) {
          scopeMark = probe;
          break;
        }
        var nested = probe.querySelector && probe.querySelector("mark.guide-hit");
        if (nested) {
          scopeMark = nested;
          break;
        }
        probe = probe.nextElementSibling;
      }
      if (!scopeMark && target.querySelector) {
        scopeMark = target.querySelector("mark.guide-hit");
      }
    }
    var focusMark = scopeMark || firstMark;
    if (focusMark) {
      focusMark.classList.add("guide-hit-current");
      window.setTimeout(function () {
        if (focusMark.scrollIntoView) {
          focusMark.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }, 0);
    }
  }

  function collapse(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
