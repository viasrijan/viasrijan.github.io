/* ==========================================================================
   Juniper & Rye — app behaviour
   Vanilla JS only: theme, mobile nav, menu filter, open/closed status,
   install prompt, service worker registration, footer year.
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var $ = function (selector, scope) { return (scope || document).querySelector(selector); };
  var $$ = function (selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); };

  /* ---------- Theme ---------- */
  var themeToggle = $('#theme-toggle');
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function currentTheme() {
    return root.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function syncThemeToggle() {
    if (!themeToggle) return;
    var isDark = currentTheme() === 'dark';
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
  }

  function saveTheme(theme) {
    try { localStorage.setItem('jr-theme', theme); } catch (e) { /* ignore */ }
  }

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      saveTheme(next);
      syncThemeToggle();
    });
    syncThemeToggle();
  }

  if (darkQuery && darkQuery.addEventListener) {
    darkQuery.addEventListener('change', function (event) {
      var saved = null;
      try { saved = localStorage.getItem('jr-theme'); } catch (e) { /* ignore */ }
      if (!saved) {
        root.dataset.theme = event.matches ? 'dark' : 'light';
        syncThemeToggle();
      }
    });
  }

  /* ---------- Mobile navigation ---------- */
  var nav = $('#site-nav');
  var navToggle = $('#nav-toggle');
  var header = $('.site-header');

  function setNav(open) {
    if (!nav || !navToggle) return;
    nav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  }

  if (nav && navToggle) {
    navToggle.addEventListener('click', function () {
      setNav(navToggle.getAttribute('aria-expanded') !== 'true');
    });

    $$('a', nav).forEach(function (link) {
      link.addEventListener('click', function () { setNav(false); });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setNav(false);
        navToggle.focus();
      }
    });

    document.addEventListener('click', function (event) {
      if (nav.classList.contains('is-open') && header && !header.contains(event.target)) {
        setNav(false);
      }
    });

    var wide = window.matchMedia ? window.matchMedia('(min-width: 861px)') : null;
    if (wide && wide.addEventListener) {
      wide.addEventListener('change', function (event) {
        if (event.matches) setNav(false);
      });
    }
  }

  /* ---------- Menu filter ---------- */
  var chips = $$('.chip[data-filter]');
  var menuItems = $$('.menu-item');
  var menuGroups = $$('.menu-group');
  var menuCount = $('#menu-count');

  function applyFilter(filter) {
    var shown = 0;

    menuItems.forEach(function (item) {
      var visible = filter === 'all' || item.dataset.cat === filter;
      item.hidden = !visible;
      if (visible) shown += 1;
    });

    menuGroups.forEach(function (group) {
      var hasVisible = $$('.menu-item', group).some(function (item) { return !item.hidden; });
      group.hidden = !hasVisible;
    });

    if (menuCount) {
      menuCount.textContent = shown + (shown === 1 ? ' item' : ' items');
    }

    chips.forEach(function (chip) {
      chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter));
    });
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () { applyFilter(chip.dataset.filter); });
  });

  /* ---------- Open / closed status ---------- */
  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function toMinutes(value) {
    var parts = String(value).split(':');
    return Number(parts[0]) * 60 + Number(parts[1] || 0);
  }

  function formatTime(minutes) {
    var m = ((minutes % 1440) + 1440) % 1440;
    var hours24 = Math.floor(m / 60);
    var mins = m % 60;
    var suffix = hours24 >= 12 ? 'PM' : 'AM';
    var hours12 = hours24 % 12 || 12;
    return hours12 + ':' + (mins < 10 ? '0' : '') + mins + ' ' + suffix;
  }

  function readHours() {
    var byDay = {};
    $$('.hours-row').forEach(function (row) {
      var day = Number(row.dataset.day);
      if (!row.dataset.open || !row.dataset.close) {
        byDay[day] = null;
        return;
      }
      byDay[day] = { open: toMinutes(row.dataset.open), close: toMinutes(row.dataset.close), el: row };
    });
    return byDay;
  }

  function getStatus(now) {
    var hours = readHours();
    var day = now.getDay();
    var mins = now.getHours() * 60 + now.getMinutes();
    var today = hours[day];

    if (today && mins >= today.open && mins < today.close) {
      return { open: true, label: 'Open now · until ' + formatTime(today.close) };
    }
    /* Overnight hours: a shift that started yesterday and ends after midnight. */
    var yesterday = hours[(day + 6) % 7];
    if (yesterday && yesterday.close < yesterday.open && mins < yesterday.close) {
      return { open: true, label: 'Open now · until ' + formatTime(yesterday.close) };
    }

    if (today && mins < today.open) {
      return { open: false, label: 'Closed · opens ' + formatTime(today.open) };
    }

    for (var i = 1; i <= 7; i += 1) {
      var next = hours[(day + i) % 7];
      if (next) {
        var when = i === 1 ? 'tomorrow' : DAY_NAMES[(day + i) % 7];
        return { open: false, label: 'Closed · opens ' + when + ' ' + formatTime(next.open) };
      }
    }
    return { open: false, label: 'Closed' };
  }

  function updateStatus() {
    var now = new Date();
    var status = getStatus(now);
    $$('[data-open-status]').forEach(function (el) {
      el.textContent = status.label;
      el.dataset.state = status.open ? 'open' : 'closed';
    });
    $$('.hours-row').forEach(function (row) {
      row.classList.toggle('is-today', Number(row.dataset.day) === now.getDay());
    });
  }

  if ($$('[data-open-status]').length) {
    updateStatus();
    window.setInterval(updateStatus, 60000);
  }

  /* ---------- Install prompt ---------- */
  var installBtn = $('#install-btn');
  var deferredPrompt = null;

  function hideInstall() { if (installBtn) installBtn.hidden = true; }

  if (installBtn) {
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
      hideInstall();
    }
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
      installBtn.hidden = false;
    });
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        hideInstall();
      });
    });
    window.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      hideInstall();
    });
  }

  /* ---------- Footer year ---------- */
  $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ---------- Service worker ---------- */
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function (error) {
        console.warn('Service worker registration failed:', error);
      });
    });
  }
})();
