/* Tripcrew Fresh: sedikit JavaScript untuk interaksi.
   Dimuat selepas app.js. Tak ubah logik app: hanya tambah kesan visual
   dan ikut kandungan yang dirender dinamik. Hormati prefers-reduced-motion. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Gaya tambahan (ripple, reveal, meter) */
  var css = [
    '.ripple{position:absolute;border-radius:50%;background:currentColor;opacity:.25;transform:scale(0);pointer-events:none;animation:rip .55s ease-out forwards}',
    '@keyframes rip{to{transform:scale(3);opacity:0}}',
    '.btn,.ib,.chip,.bnav button,.qchip{position:relative;overflow:hidden}',
    '.js-reveal{opacity:0;transform:translateY(10px);transition:opacity .4s ease,transform .4s ease}',
    '.js-reveal.in{opacity:1;transform:none}',
    '.meter i.js-grow{width:0 !important}',
    '.tl li.js-flash{animation:flash .6s ease-out}',
    '@keyframes flash{from{background:var(--amber-soft)}to{background:transparent}}'
  ].join('');
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  /* 2. Ripple pada tekan butang */
  document.addEventListener('pointerdown', function (e) {
    if (reduce) return;
    var el = e.target.closest && e.target.closest('.btn,.ib,.chip,.bnav button,.qchip');
    if (!el || el.disabled) return;
    var r = el.getBoundingClientRect();
    var size = Math.max(r.width, r.height);
    var s = document.createElement('span');
    s.className = 'ripple';
    s.style.width = s.style.height = size + 'px';
    s.style.left = (e.clientX - r.left - size / 2) + 'px';
    s.style.top = (e.clientY - r.top - size / 2) + 'px';
    el.appendChild(s);
    setTimeout(function () { s.remove(); }, 600);
  }, { passive: true });

  /* 3. Getar ringan bila tick ditanda (jika peranti menyokong) */
  document.addEventListener('change', function (e) {
    if (e.target.matches && e.target.matches('.tick') && e.target.checked && navigator.vibrate) {
      navigator.vibrate(12);
    }
  });

  /* 4. Kira naik untuk nombor hero dan statistik */
  function countUp(el) {
    var txt = el.textContent.trim();
    if (!/^\d[\d,]*$/.test(txt) || el.dataset.anim === '1' || el.dataset.v === txt) return;
    el.dataset.v = txt;
    if (reduce) return;
    var target = parseInt(txt.replace(/,/g, ''), 10), t0 = null, dur = 700;
    el.dataset.anim = '1';
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(step);
      else { el.textContent = txt; el.dataset.anim = '0'; }
    }
    requestAnimationFrame(step);
  }

  /* 5. Meter tangki bergerak dari kosong ke nilai sebenar */
  function growMeters(root) {
    root.querySelectorAll('.meter i').forEach(function (i) {
      if (i.dataset.g) return;
      i.dataset.g = '1';
      var w = i.style.width;
      if (!w || reduce) return;
      i.classList.add('js-grow');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { i.classList.remove('js-grow'); i.style.width = w; });
      });
    });
  }

  /* 6. Panel muncul perlahan bila masuk skrin */
  var io = ('IntersectionObserver' in window) && !reduce ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.08 }) : null;

  function reveal(root) {
    root.querySelectorAll('.panel, .stat, .member, .idcard').forEach(function (el) {
      if (el.dataset.r) return;
      el.dataset.r = '1';
      if (!io) return;
      el.classList.add('js-reveal');
      io.observe(el);
    });
  }

  /* 7. Kemas kini bila app render semula kandungan */
  var pending = false;
  function enhanceAll() {
    pending = false;
    var main = document.getElementById('main');
    if (!main) return;
    main.querySelectorAll('.hero .count, .stat b').forEach(countUp);
    growMeters(main);
    reveal(main);
    var hdr = document.querySelector('.hero');
    if (hdr) countUp(hdr.querySelector('.count') || hdr);
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(enhanceAll);
  }

  function start() {
    var main = document.getElementById('main');
    if (!main) return;
    /* countUp guard (data-anim/data-v) stops our own writes from looping */
    new MutationObserver(schedule).observe(main, { childList: true, subtree: true });
    schedule();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
