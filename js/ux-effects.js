/*!
 * køde UX effects — 10 efeitos de interface, JS puro, sem dependências.
 *
 * Uso: <script src="/js/ux-effects.js" defer></script>  (ou caminho relativo)
 * Tudo é opt-in por atributo, exceto rolagem suave, voltar ao topo e cursor.
 *
 *  1. Botão magnético ...... data-magnetic            (opcional data-magnetic="0.35")
 *  2. Spotlight do cursor .. automático + data-glow   (borda do card acende perto do mouse)
 *  3. Tilt card ............ data-tilt                (opcional data-tilt="8" graus)
 *  4. Scroll reveal ........ data-reveal              (opcional data-reveal-delay="120")
 *  5. Sticky nav ........... data-sticky              (encolhe + vidro fosco após rolar)
 *  6. Hover feedback ....... data-hover               (sobe no hover, afunda no clique)
 *  7. Menu drop-down ....... data-dropdown > [data-dropdown-toggle] + [data-dropdown-menu]
 *  8. Cursor personalizado . automático (desliga em touch e em reduced motion)
 *  9. Rolagem suave ........ automático (âncoras e scroll-behavior)
 * 10. Voltar ao topo ....... automático (botão após 600px)
 *
 * Cor de destaque: defina --fx-accent no :root (padrão #4B7BFF).
 * Desligar algo: window.KODE_UX = { cursor:false, spotlight:false, toTop:false } antes do script.
 */
(function () {
  'use strict';
  var cfg = Object.assign({ cursor: true, spotlight: true, toTop: true, smooth: true }, window.KODE_UX || {});
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  var root = document.documentElement;
  root.classList.add('fx-js');

  /* ---------- CSS injetado ---------- */
  var css = [
    ':where(:root){--fx-accent:#4B7BFF;--fx-nav-bg:rgba(10,10,14,.72)}',
    // 9 rolagem suave
    cfg.smooth && !reduce ? 'html{scroll-behavior:smooth}' : '',
    // 4 reveal
    '.fx-js [data-reveal]{opacity:0;transform:translateY(28px);transition:opacity .7s cubic-bezier(.2,.7,.2,1),transform .7s cubic-bezier(.2,.7,.2,1);transition-delay:var(--fx-d,0ms)}',
    '.fx-js [data-reveal].fx-in{opacity:1;transform:none}',
    reduce ? '.fx-js [data-reveal]{opacity:1;transform:none;transition:none}' : '',
    // 1 magnético / 3 tilt: transição suave na volta
    '[data-magnetic],[data-tilt]{will-change:transform}',
    '[data-magnetic].fx-leave,[data-tilt].fx-leave{transition:transform .5s cubic-bezier(.2,.8,.2,1)}',
    // 2 glow na borda
    '[data-glow]{position:relative}',
    '[data-glow]::after{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;opacity:0;transition:opacity .3s;',
    'background:radial-gradient(220px circle at var(--mx,50%) var(--my,50%),var(--fx-accent),transparent 65%);',
    '-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}',
    '[data-glow]:hover::after{opacity:1}',
    '.fx-spot{position:fixed;left:0;top:0;width:520px;height:520px;margin:-260px 0 0 -260px;border-radius:50%;pointer-events:none;z-index:2;opacity:0;transition:opacity .4s;',
    'background:radial-gradient(circle,color-mix(in srgb,var(--fx-accent) 16%,transparent),transparent 65%);mix-blend-mode:screen}',
    '.fx-spot.on{opacity:1}',
    // 5 sticky nav
    '[data-sticky]{position:sticky;top:0;z-index:50;transition:background .3s,box-shadow .3s,backdrop-filter .3s}',
    '[data-sticky] .nav,[data-sticky] .nav-inner{transition:height .3s,padding .3s}',
    '[data-sticky].is-stuck{background:var(--fx-nav-bg);-webkit-backdrop-filter:blur(16px) saturate(160%);backdrop-filter:blur(16px) saturate(160%);box-shadow:0 10px 30px -18px rgba(0,0,0,.8)}',
    '[data-sticky].is-stuck .nav,[data-sticky].is-stuck .nav-inner{height:60px}',
    // 6 hover feedback
    '[data-hover]{transition:transform .2s ease,box-shadow .2s ease,filter .2s ease}',
    '[data-hover]:hover{transform:translateY(-2px);filter:brightness(1.08)}',
    '[data-hover]:active{transform:translateY(0) scale(.97)}',
    // 7 dropdown
    '[data-dropdown]{position:relative}',
    '[data-dropdown-menu]{position:absolute;left:0;top:calc(100% + 8px);min-width:220px;padding:8px;border-radius:14px;z-index:60;',
    'background:var(--fx-nav-bg);-webkit-backdrop-filter:blur(16px) saturate(160%);backdrop-filter:blur(16px) saturate(160%);',
    'border:1px solid rgba(255,255,255,.1);box-shadow:0 24px 50px -20px rgba(0,0,0,.9);',
    'opacity:0;visibility:hidden;transform:translateY(-6px);transition:opacity .2s,transform .2s,visibility .2s}',
    '[data-dropdown].open [data-dropdown-menu]{opacity:1;visibility:visible;transform:none}',
    '[data-dropdown-menu] a{display:block;padding:10px 14px;border-radius:10px;font-size:.9rem;white-space:nowrap}',
    '[data-dropdown-menu] a:hover,[data-dropdown-menu] a:focus-visible{background:rgba(255,255,255,.08)}',
    // 8 cursor
    '.fx-cursor-on,.fx-cursor-on a,.fx-cursor-on button,.fx-cursor-on [role=button],.fx-cursor-on label,.fx-cursor-on summary{cursor:none!important}',
    '.fx-cursor-on input,.fx-cursor-on textarea,.fx-cursor-on select{cursor:text!important}',
    '.fx-dot,.fx-ring{position:fixed;left:0;top:0;pointer-events:none;z-index:99999;border-radius:50%;opacity:0;transition:opacity .25s,width .25s,height .25s,margin .25s,background .25s,border-color .25s}',
    '.fx-dot{width:6px;height:6px;margin:-3px 0 0 -3px;background:var(--fx-accent)}',
    '.fx-ring{width:34px;height:34px;margin:-17px 0 0 -17px;border:1.5px solid color-mix(in srgb,var(--fx-accent) 70%,transparent)}',
    '.fx-ring.big{width:58px;height:58px;margin:-29px 0 0 -29px;background:color-mix(in srgb,var(--fx-accent) 14%,transparent);border-color:var(--fx-accent)}',
    '.fx-dot.on,.fx-ring.on{opacity:1}',
    // 10 topo
    '.fx-top{position:fixed;right:22px;bottom:22px;width:46px;height:46px;border-radius:50%;z-index:90;display:grid;place-items:center;color:#fff;',
    'background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);',
    'opacity:0;visibility:hidden;transform:translateY(12px);transition:opacity .3s,transform .3s,visibility .3s,background .2s;cursor:pointer}',
    '.fx-top.show{opacity:1;visibility:visible;transform:none}',
    '.fx-top:hover{background:color-mix(in srgb,var(--fx-accent) 40%,transparent)}',
    '.fx-top svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}'
  ].join('\n');
  var st = document.createElement('style');
  st.setAttribute('data-fx', '');
  st.textContent = css;
  document.head.appendChild(st);

  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    /* 4 — scroll reveal (uma vez só) */
    var rev = $$('[data-reveal]');
    if (rev.length) {
      if ('IntersectionObserver' in window && !reduce) {
        var io = new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            if (e.isIntersecting) { e.target.classList.add('fx-in'); io.unobserve(e.target); }
          });
        }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
        rev.forEach(function (el) {
          var d = el.getAttribute('data-reveal-delay');
          if (d) el.style.setProperty('--fx-d', d + 'ms');
          io.observe(el);
        });
      } else rev.forEach(function (el) { el.classList.add('fx-in'); });
    }

    /* 5 — sticky nav */
    var navs = $$('[data-sticky]');
    if (navs.length) {
      var onS = function () { navs.forEach(function (n) { n.classList.toggle('is-stuck', window.scrollY > 24); }); };
      window.addEventListener('scroll', onS, { passive: true }); onS();
      // compensa a altura do menu nas âncoras
      var h = navs[0].offsetHeight;
      if (h && !getComputedStyle(root).scrollPaddingTop.match(/\d/)) root.style.scrollPaddingTop = (h + 16) + 'px';
    }

    /* 7 — dropdown */
    $$('[data-dropdown]').forEach(function (dd) {
      var tg = dd.querySelector('[data-dropdown-toggle]');
      var set = function (o) { dd.classList.toggle('open', o); if (tg) tg.setAttribute('aria-expanded', String(o)); };
      if (tg) { tg.setAttribute('aria-haspopup', 'true'); tg.setAttribute('aria-expanded', 'false'); }
      if (fine) { dd.addEventListener('mouseenter', function () { set(true); }); dd.addEventListener('mouseleave', function () { set(false); }); }
      if (tg) tg.addEventListener('click', function (e) { e.preventDefault(); set(!dd.classList.contains('open')); });
      dd.addEventListener('keydown', function (e) { if (e.key === 'Escape') { set(false); if (tg) tg.focus(); } });
      document.addEventListener('click', function (e) { if (!dd.contains(e.target)) set(false); });
      $$('[data-dropdown-menu] a', dd).forEach(function (a) { a.addEventListener('click', function () { set(false); }); });
    });

    /* 10 — voltar ao topo */
    if (cfg.toTop) {
      var tb = document.createElement('button');
      tb.className = 'fx-top'; tb.type = 'button'; tb.setAttribute('aria-label', 'Voltar ao topo');
      tb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
      tb.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
      document.body.appendChild(tb);
      var onT = function () { tb.classList.toggle('show', window.scrollY > 600); };
      window.addEventListener('scroll', onT, { passive: true }); onT();
    }

    /* 9 — âncoras suaves (garante também quando o CSS é sobrescrito) */
    if (cfg.smooth && !reduce) {
      document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href^="#"]');
        if (!a || a.getAttribute('href') === '#') return;
        var t = document.querySelector(a.getAttribute('href'));
        if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); history.pushState(null, '', a.getAttribute('href')); }
      });
    }

    if (!fine || reduce) return; // abaixo: só ponteiro fino e sem reduced motion

    /* 1 — botão magnético */
    $$('[data-magnetic]').forEach(function (el) {
      var k = parseFloat(el.getAttribute('data-magnetic')) || 0.35, R = 90;
      document.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = e.clientX - cx, dy = e.clientY - cy;
        var near = Math.abs(dx) < r.width / 2 + R && Math.abs(dy) < r.height / 2 + R;
        if (near) { el.classList.remove('fx-leave'); el.style.transform = 'translate(' + (dx * k) + 'px,' + (dy * k) + 'px)'; }
        else if (el.style.transform) { el.classList.add('fx-leave'); el.style.transform = ''; }
      }, { passive: true });
    });

    /* 3 — tilt card */
    $$('[data-tilt]').forEach(function (el) {
      var max = parseFloat(el.getAttribute('data-tilt')) || 8;
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        el.classList.remove('fx-leave');
        el.style.transform = 'perspective(800px) rotateX(' + (-py * max) + 'deg) rotateY(' + (px * max) + 'deg) translateZ(0)';
      });
      el.addEventListener('mouseleave', function () { el.classList.add('fx-leave'); el.style.transform = ''; });
    });

    /* 2 — spotlight global + glow nas bordas */
    var spot = null;
    if (cfg.spotlight) { spot = document.createElement('div'); spot.className = 'fx-spot'; document.body.appendChild(spot); }
    var glows = $$('[data-glow]');
    document.addEventListener('mousemove', function (e) {
      if (spot) { spot.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; spot.classList.add('on'); }
      glows.forEach(function (g) {
        var r = g.getBoundingClientRect();
        g.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        g.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    }, { passive: true });
    document.addEventListener('mouseleave', function () { if (spot) spot.classList.remove('on'); });

    /* 8 — cursor personalizado */
    if (cfg.cursor) {
      var dot = document.createElement('div'), ring = document.createElement('div');
      dot.className = 'fx-dot'; ring.className = 'fx-ring';
      document.body.appendChild(dot); document.body.appendChild(ring);
      root.classList.add('fx-cursor-on');
      var mx = 0, my = 0, rx = 0, ry = 0, raf = null;
      var loop = function () {
        rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
        ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px)';
        raf = (Math.abs(mx - rx) + Math.abs(my - ry) > 0.1) ? requestAnimationFrame(loop) : null;
      };
      document.addEventListener('mousemove', function (e) {
        mx = e.clientX; my = e.clientY;
        dot.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
        dot.classList.add('on'); ring.classList.add('on');
        var hot = e.target.closest && e.target.closest('a,button,[role=button],[data-magnetic],[data-hover],summary,label');
        ring.classList.toggle('big', !!hot);
        if (!raf) raf = requestAnimationFrame(loop);
      }, { passive: true });
      document.addEventListener('mouseleave', function () { dot.classList.remove('on'); ring.classList.remove('on'); });
    }
  });
})();
