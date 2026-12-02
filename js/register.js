// Registration form: validation, conditional fields, live certificate preview, submit.
(function () {
  var form = document.getElementById("regForm");
  if (!form) return;
  var loadedAt = Date.now();
  var $ = function (id) { return document.getElementById(id); };

  // ---- registration closed? ----
  var closedByDate = SITE_CONFIG.REGISTRATION_CLOSES_ISO && Date.now() > new Date(SITE_CONFIG.REGISTRATION_CLOSES_ISO).getTime();
  var previewClosed = /[?&]preview=closed\b/.test(location.search);      // ?preview=closed shows the closed page for checking
  if (!SITE_CONFIG.REGISTRATION_OPEN || closedByDate || previewClosed) {
    $("formWrap").hidden = true;
    $("closedBox").hidden = false;
    var elig = document.querySelector(".notice.eligibility"); if (elig) elig.hidden = true;
    var intro = $("pageIntro"); if (intro) intro.textContent = "Thank you for your interest in the 6th Thai Orthodontic Resident Symposium 2026.";
    // headline figure: total registrations and number of universities with at least one registrant
    function showCount(d) {
      if (!d || !d.registrations) return;
      var box = $("closedCount");
      box.innerHTML = "<b>" + d.registrations + "</b> participants registered" + (d.total ? " \u00b7 <b>" + d.total + "</b> case presentation" + (d.total === 1 ? "" : "s") : "");
      box.hidden = false;
    }
    try { var c = JSON.parse(localStorage.getItem("tors2026-status") || "null"); if (c && c.data) showCount(c.data); } catch (e) {}
    if (SITE_CONFIG.SCRIPT_URL) {
      fetch(SITE_CONFIG.SCRIPT_URL + "?action=status&t=" + Date.now()).then(function (r) { return r.json(); }).then(showCount).catch(function () {});
    }
    return;
  }

  function resolvedUniversity() {
    var u = $("university").value;
    return u === "Other" ? $("university_other").value.trim() : u;
  }
  function clean(s) { return (s || "").trim().replace(/\s+/g, " "); }
  function updatePreview() {}

  // ---- case-presenter status (which universities already have a case, and the total) ----
  var topics = [];
  function countText(n) { return n === 0 ? "not chosen yet" : n === 1 ? "1 presenter" : n + " presenters"; }
  function fallbackTopics() { return (SITE_CONFIG.TOPICS || []).map(function (n) { return { name: n, count: 0 }; }); }
  function renderTopics(list) {
    topics = list || [];
    var sel = $("topic"), keep = sel.value;
    sel.innerHTML = '<option value="">Select a topic…</option>';
    var ul = $("topicList"); ul.innerHTML = "";
    topics.forEach(function (t) {
      var o = document.createElement("option"); o.value = t.name; o.textContent = t.name; sel.appendChild(o);
      var li = document.createElement("li");
      li.innerHTML = '<span class="case-title"></span><span class="badge"></span>';
      li.querySelector(".case-title").textContent = t.name;
      var b = li.querySelector(".badge"); b.textContent = countText(t.count || 0);
      b.className = "badge " + ((t.count || 0) === 0 ? "free" : "taken");
      if (t.others && t.others.length) {                       // specific topics chosen under "Other"
        var sm = document.createElement("small"); sm.className = "others";
        sm.textContent = "Chosen so far: " + t.others.join("; ");
        li.querySelector(".case-title").appendChild(sm);
      }
      li.addEventListener("click", function () { sel.value = t.name; sel.dispatchEvent(new Event("change")); });
      ul.appendChild(li);
    });
    if (keep) sel.value = keep;
    highlightTopic();
  }
  function highlightTopic() {
    var v = $("topic").value;
    $("topicList").querySelectorAll("li").forEach(function (li, i) { li.classList.toggle("selected", topics[i] && topics[i].name === v); });
  }
  $("topic").addEventListener("change", function () {
    highlightTopic(); setError("topic", "");
    var other = this.value === "Other";
    $("otherWrap2").hidden = !other; $("topic_other").required = other;
    if (!other) { $("topic_other").value = ""; setError("topic_other", ""); }
  });
  var STATUS_KEY = "tors2026-status";
  function readStatusCache() { try { var c = JSON.parse(localStorage.getItem(STATUS_KEY) || "null"); return c && c.data && c.data.ok ? c : null; } catch (e) { return null; } }
  function renderStatus(data, stale) {
    var ul = $("caseList"); ul.innerHTML = "";
    if (!data) { $("caseTotal").textContent = "unavailable at the moment"; renderTopics(fallbackTopics()); return; }
    var note = $("statusNote"); if (note) note.hidden = !stale;
    renderTopics(data.topics && data.topics.length ? data.topics : fallbackTopics());
    var n = data.total || 0, all = data.universities || [];
    var presenting = all.filter(function (u) { return !u.not_presenting; }).length;
    $("caseTotal").textContent = n === 0 ? "none yet" : n + " of " + presenting + " universities";
    all.forEach(function (u) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="case-title"></span><span class="badge"></span>';
      li.querySelector(".case-title").textContent = u.name;
      var b = li.querySelector(".badge");
      if (u.not_presenting) { b.textContent = "not presenting this year"; b.className = "badge na"; li.classList.add("na"); }
      else { b.textContent = u.registered ? "case registered" : "open"; b.className = "badge " + (u.registered ? "taken" : "free"); }
      ul.appendChild(li);
    });
  }
  async function loadStatus() {
    // 1) instant: last live status saved on this device (also pre-fetched by other pages), else the built-in list
    var cached = readStatusCache();
    if (cached) renderStatus(cached.data, true);
    else renderStatus({ ok: true, total: 0, topics: fallbackTopics(), universities: (SITE_CONFIG.UNIVERSITIES || []).map(function (n) { return { name: n, registered: false, not_presenting: (SITE_CONFIG.NOT_PRESENTING || []).indexOf(n) > -1 }; }) }, true);
    // 2) then refresh from the backend in the background
    var url = SITE_CONFIG.SCRIPT_URL;
    if (url && url.indexOf("http") === 0) {
      try {
        var res = await fetch(url + (url.indexOf("?") > -1 ? "&" : "?") + "action=status&t=" + Date.now());
        var data = await res.json();
        if (data.ok) {
          try { localStorage.setItem(STATUS_KEY, JSON.stringify({ at: Date.now(), data: data })); } catch (e) {}
          renderStatus(data, false); return;
        }
      } catch (e) { /* keep what is shown */ }
    }
    if (!cached) { var note = $("statusNote"); if (note) { note.textContent = "Live counts are unavailable at the moment; the list above may be out of date."; note.hidden = false; } }
  }
  loadStatus();

  // ---- conditional fields ----
  $("university").addEventListener("change", function () {
    var other = this.value === "Other";
    $("otherWrap").hidden = !other;
    $("university_other").required = other;
    if (!other) $("university_other").value = "";
    updatePreview();
  });
  form.querySelectorAll("input[name=role]").forEach(function (r) {
    r.addEventListener("change", function () {
      var presenting = this.value !== "participant";
      $("titleWrap").hidden = !presenting;
      $("titleWrap2").hidden = !presenting;
      if (!presenting) $("otherWrap2").hidden = true; else if ($("topic").value === "Other") $("otherWrap2").hidden = false;
      $("topic").required = presenting;
      updatePreview();
    });
  });

  // ---- validation helpers ----
  function setError(id, msg) {
    var field = $(id).closest(".field");
    if (!field) return;
    field.classList.toggle("show-error", !!msg);
    $(id).classList.toggle("invalid", !!msg);
    var e = field.querySelector(".field-error");
    if (e && msg) e.textContent = msg;
  }
  function validate() {
    var ok = true;
    var req = { title: "Please choose a title.", first_name: "First name is required.", surname: "Surname is required.",
                email: "A valid email address is required.", phone: "Phone number is required.",
                university: "Please choose your university.", position: "Please choose your position." };
    Object.keys(req).forEach(function (id) {
      var el = $(id), bad = !el.value.trim();
      if (id === "email" && !bad) bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim());
      var msg = bad ? req[id] : "";
      if (!bad && (id === "first_name" || id === "surname") && !/^[A-Za-z\u00C0-\u024F .'\-]+$/.test(el.value.trim())) {
        msg = "Please use English letters only, as it should appear on your certificate.";
      }
      setError(id, msg);
      if (msg) bad = true;
      if (bad) ok = false;
    });
    if ($("university").value === "Other") {
      var bad = !$("university_other").value.trim();
      setError("university_other", bad ? "Please type the name of your university." : "");
      if (bad) ok = false;
    }
    var role = form.querySelector("input[name=role]:checked");
    $("roleError").style.display = role ? "none" : "block";
    if (!role) ok = false;
    if (role && role.value !== "participant") {
      var badT = !$("topic").value;
      setError("topic", badT ? "Please choose the topic of your case." : "");
      if (badT) ok = false;
      if ($("topic").value === "Other") {
        var badO = !$("topic_other").value.trim();
        setError("topic_other", badO ? "Please specify the topic of your case." : "");
        if (badO) ok = false;
      }
    }
    $("consentError").style.display = $("consent").checked ? "none" : "block";
    if (!$("consent").checked) ok = false;
    return ok;
  }

  // ---- submit ----
  function showError(msg) {
    var box = $("formError");
    box.textContent = msg;
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    $("formError").hidden = true;
    if (!validate()) {
      var firstBad = form.querySelector(".show-error, .invalid");
      if (firstBad) firstBad.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!SITE_CONFIG.SCRIPT_URL || SITE_CONFIG.SCRIPT_URL.indexOf("http") !== 0) {
      showError("The registration form is not connected yet (SCRIPT_URL missing in js/config.js).");
      return;
    }
    var role = form.querySelector("input[name=role]:checked").value;
    var payload = {
      title: $("title").value,
      first_name: clean($("first_name").value),
      surname: clean($("surname").value),
      email: $("email").value.trim().toLowerCase(),
      phone: $("phone").value.trim(),
      university: $("university").value,
      university_other: clean($("university_other").value),
      position: $("position").value,
      role: role,
      topic: role === "participant" ? "" : $("topic").value,
      topic_other: role === "participant" || $("topic").value !== "Other" ? "" : $("topic_other").value.trim(),
      presentation_title: role === "participant" ? "" : $("presentation_title").value.trim(),
      dietary: clean($("dietary").value),
      consent: $("consent").checked,
      website: $("website").value,       // honeypot, must stay empty
      loaded_at: loadedAt,
    };
    var btn = $("submitBtn");
    btn.disabled = true; btn.textContent = "Submitting…";
    try {
      var res = await fetch(SITE_CONFIG.SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },   // simple request: no CORS preflight
        body: JSON.stringify(payload),
      });
      var data;
      try { data = await res.json(); } catch (e) { throw new Error("bad-json"); }
      if (data.ok) {
        $("okId").textContent = data.id;
        $("okName").textContent = data.name;
        $("okUni").textContent = data.university;
        $("okRole").textContent = { participant: "Participant", oral: "Case presenter" }[data.role] || data.role;
        var ct = data.case_title || "";
        $("okCase").textContent = ct || "to be added on your presenter page";
        $("okCase").previousElementSibling.hidden = $("okCase").hidden = data.role === "participant";
        $("okTopic").textContent = data.topic || "";
        $("okTopic").previousElementSibling.hidden = $("okTopic").hidden = data.role === "participant";
        if (data.presenter_url) { $("presenterBox").hidden = false; $("presenterLink").href = data.presenter_url; $("presenterLink").textContent = data.presenter_url; }
        $("okEmail").textContent = payload.email;
        $("formWrap").hidden = true;
        $("successBox").hidden = false;
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        showError(data.error || "Registration failed. Please try again.");
      }
    } catch (err) {
      showError("Could not reach the registration server. Please try again in a moment" + (SITE_CONFIG.CONTACT_EMAIL ? ", or email " + SITE_CONFIG.CONTACT_EMAIL : "") + ".");
    } finally {
      btn.disabled = false; btn.textContent = "Submit registration";
    }
  });

})();
