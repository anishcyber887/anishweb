/* ==========================================================
   main.js: mobile menu, active nav link, scroll animations,
   footer year. Plain JavaScript, no libraries.
   Every feature fails safely: if something breaks, the page
   content and navigation stay visible and usable.
   ========================================================== */
(function () {
  "use strict";

  /* ---------- 1. Mobile navigation ---------- */
  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");

  if (header && toggle && nav) {
    function isOpen() {
      return toggle.getAttribute("aria-expanded") === "true";
    }

    function setMenu(open) {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    }

    // Open or close with the menu button (works with Enter and Space too,
    // because it is a real <button>)
    toggle.addEventListener("click", function () {
      setMenu(!isOpen());
    });

    // Close the menu after choosing a link
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });

    // Escape closes the menu and returns focus to the button.
    // Does nothing if the menu is already closed.
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && isOpen()) {
        setMenu(false);
        toggle.focus();
      }
    });

    // Click or tap outside the header closes the menu
    document.addEventListener("click", function (e) {
      if (isOpen() && !e.target.closest(".site-header")) setMenu(false);
    });

    // Tabbing out of the header (keyboard) closes the menu
    header.addEventListener("focusout", function (e) {
      if (isOpen() && e.relatedTarget && !header.contains(e.relatedTarget)) {
        setMenu(false);
      }
    });

    // Resizing to desktop width resets the menu state
    var desktop = window.matchMedia("(min-width: 901px)");
    function onResize(e) { if (e.matches) setMenu(false); }
    if (desktop.addEventListener) {
      desktop.addEventListener("change", onResize);
    } else if (desktop.addListener) {
      desktop.addListener(onResize); // older Safari
    }

    // Turn on the collapsible menu ONLY after everything above is wired up.
    // Until then (or if anything failed), the menu stays visible.
    document.documentElement.classList.add("js");
  }

  /* ---------- 2. Active navigation link ---------- */
  // Cloudflare Pages may serve "/about.html" as "/about", so both the
  // current path and each link are normalised before comparing.
  function normalise(path) {
    path = path.replace(/index\.html$/, "");              // "/index.html" -> "/"
    path = path.replace(/\.html$/, "");                   // "/about.html" -> "/about"
    if (path.length > 1) path = path.replace(/\/$/, "");  // drop trailing slash
    return path || "/";
  }

  var current = normalise(window.location.pathname);
  var links = document.querySelectorAll(".nav-list a");
  for (var i = 0; i < links.length; i++) {
    var target = normalise(new URL(links[i].href, window.location.origin).pathname);
    if (target === current) links[i].setAttribute("aria-current", "page");
  }

  /* ---------- 3. Scroll reveal animation (fail-safe) ---------- */
  // Content is only hidden when the "reveal-ready" class is added below.
  // Any problem -> the class is not added (or any hidden items are shown).
  var revealItems = document.querySelectorAll(".reveal");

  function showAll() {
    for (var j = 0; j < revealItems.length; j++) {
      revealItems[j].classList.add("is-visible");
    }
  }

  if (revealItems.length) {
    var reduceMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if ("IntersectionObserver" in window && !reduceMotion) {
      try {
        var observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.15 });

        // Hide-then-reveal is enabled only now, after the observer exists
        document.documentElement.classList.add("reveal-ready");
        for (var k = 0; k < revealItems.length; k++) {
          observer.observe(revealItems[k]);
        }
      } catch (err) {
        document.documentElement.classList.remove("reveal-ready");
        showAll();
      }
    } else {
      // No IntersectionObserver, or the visitor prefers reduced motion
      showAll();
    }
  }

  /* ---------- 4. Footer year ---------- */
  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
