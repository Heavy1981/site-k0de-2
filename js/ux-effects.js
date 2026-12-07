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
    // estilos de iluminação: window.KODE_UX = { spotlightStyle: 'glow' | 'lantern' | 'aurora' | 'ember' | 'grid' }
    // lantern: escurece a página ao redor, só o ponto do mouse fica claro
    '.fx-sp-lantern .fx-spot{inset:0;width:100vw;height:100vh;margin:0;border-radius:0;mix-blend-mode:normal;transform:none!important;',
    'background:radial-gradient(circle 320px at var(--sx,50%) var(--sy,50%),transparent 0,transparent 38%,rgba(8,5,3,.36) 100%)}',
    // aurora: duas manchas de cor que giram devagar e seguem o mouse com atraso (usa --fx-accent2)
    '.fx-sp-aurora .fx-spot{width:560px;height:560px;margin:-280px 0 0 -280px;background:none;mix-blend-mode:multiply;filter:blur(26px);transition:transform .7s cubic-bezier(.2,.8,.2,1)}',
    '.fx-sp-aurora .fx-spot::before{content:"";position:absolute;inset:0;border-radius:50%;',
    'background:radial-gradient(circle at 34% 40%,color-mix(in srgb,var(--fx-accent) 52%,transparent),transparent 56%),radial-gradient(circle at 66% 62%,color-mix(in srgb,var(--fx-accent2,var(--fx-accent)) 56%,transparent),transparent 56%);animation:fx-spin 11s linear infinite}',
    '@keyframes fx-spin{to{transform:rotate(360deg)}}',
    // ember: brasa quente que pulsa como fogo
    '.fx-sp-ember .fx-spot{width:460px;height:460px;margin:-230px 0 0 -230px;',
    'background:radial-gradient(circle,rgba(255,170,60,.42),rgba(255,95,15,.16) 46%,transparent 70%);animation:fx-flick 2.6s ease-in-out infinite}',
    '@keyframes fx-flick{0%,100%{filter:brightness(.85) blur(1px)}30%{filter:brightness(1.3) blur(3px)}60%{filter:brightness(.95) blur(2px)}}',
    // grid: malha fixa de linhas finas que só aparece perto do mouse (estilo planta técnica)
    '.fx-sp-grid .fx-spot{width:600px;height:600px;margin:-300px 0 0 -300px;border-radius:0;mix-blend-mode:normal;',
    'background-image:linear-gradient(color-mix(in srgb,var(--fx-accent) 45%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--fx-accent) 45%,transparent) 1px,transparent 1px);',
    'background-size:36px 36px;background-position:calc(300px - var(--sx,0px)) calc(300px - var(--sy,0px));',
    '-webkit-mask-image:radial-gradient(circle,#000 0,transparent 66%);mask-image:radial-gradient(circle,#000 0,transparent 66%)}',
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
    '.fx-top svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    // estilos alternativos de cursor: window.KODE_UX = { cursorStyle: 'ring' | 'blob' | 'cross' | 'trail' }
    '.fx-cs-blob .fx-dot{display:none}',
    '.fx-cs-blob .fx-ring{width:44px;height:44px;margin:-22px 0 0 -22px;border:0;background:color-mix(in srgb,var(--fx-accent) 38%,transparent);mix-blend-mode:multiply}',
    '.fx-cs-blob .fx-ring.big{width:86px;height:86px;margin:-43px 0 0 -43px;border:0;background:color-mix(in srgb,var(--fx-accent) 24%,transparent)}',
    '.fx-cs-cross .fx-ring,.fx-cs-cross .fx-ring.big{width:30px;height:30px;margin:-15px 0 0 -15px;border:0;border-radius:0;background:none}',
    '.fx-cs-cross .fx-ring::before,.fx-cs-cross .fx-ring::after{content:"";position:absolute;background:var(--fx-accent);transition:transform .3s cubic-bezier(.2,.8,.2,1)}',
    '.fx-cs-cross .fx-ring::before{left:0;right:0;top:50%;height:1.5px;margin-top:-.75px}',
    '.fx-cs-cross .fx-ring::after{top:0;bottom:0;left:50%;width:1.5px;margin-left:-.75px}',
    '.fx-cs-cross .fx-ring.big::before,.fx-cs-cross .fx-ring.big::after{transform:rotate(45deg) scale(1.35)}',
    '.fx-cs-trail .fx-ring{display:none}',
    '.fx-trail{position:fixed;left:0;top:0;border-radius:50%;pointer-events:none;z-index:99998;opacity:0;background:var(--fx-accent);transition:opacity .25s}',
    '.fx-trail.on{opacity:var(--o)}',
    // orbit: ponto central com 3 faíscas que orbitam o mouse (abrem mais nos links)
    '.fx-cs-orbit .fx-ring{display:none}',
    '.fx-orb{position:fixed;left:0;top:0;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;background:var(--fx-accent);box-shadow:0 0 9px var(--fx-accent);pointer-events:none;z-index:99998;opacity:0;transition:opacity .25s}',
    '.fx-orb.on{opacity:.9}',
    // blinds: luz entrando por persianas, faixas diagonais que só aparecem perto do mouse
    '.fx-sp-blinds .fx-spot{width:700px;height:700px;margin:-350px 0 0 -350px;border-radius:0;mix-blend-mode:screen;',
    'background-image:repeating-linear-gradient(115deg,color-mix(in srgb,var(--fx-accent) 24%,transparent) 0 16px,transparent 16px 52px);',
    'background-position:calc(350px - var(--sx,0px)) calc(350px - var(--sy,0px));',
    '-webkit-mask-image:radial-gradient(circle,#000 0,transparent 64%);mask-image:radial-gradient(circle,#000 0,transparent 64%)}'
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
    if (cfg.spotlight) {
      spot = document.createElement('div'); spot.className = 'fx-spot'; document.body.appendChild(spot);
      root.classList.add('fx-sp-' + (cfg.spotlightStyle || 'glow'));
    }
    var glows = $$('[data-glow]');
    document.addEventListener('mousemove', function (e) {
      if (spot) {
        spot.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
        spot.style.setProperty('--sx', e.clientX + 'px'); spot.style.setProperty('--sy', e.clientY + 'px');
        spot.classList.add('on');
      }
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
      var style = cfg.cursorStyle || 'ring';
      root.classList.add('fx-cs-' + style);
      var ease = style === 'blob' ? 0.1 : 0.18;
      var trail = [];
      if (style === 'trail') {
        for (var i = 0; i < 9; i++) {
          var s = 11 - i, t = document.createElement('div');
          t.className = 'fx-trail'; t.style.width = t.style.height = s + 'px';
          t.style.margin = (-s / 2) + 'px 0 0 ' + (-s / 2) + 'px';
          t.style.setProperty('--o', (0.7 - i * 0.07).toFixed(2));
          document.body.appendChild(t); trail.push({ el: t, x: 0, y: 0 });
        }
      }
      var orbs = [], angle = 0, active = false, hotNow = false;
      if (style === 'orbit') {
        for (var j = 0; j < 3; j++) { var o = document.createElement('div'); o.className = 'fx-orb'; document.body.appendChild(o); orbs.push(o); }
      }
      var mx = 0, my = 0, rx = 0, ry = 0, raf = null;
      var loop = function () {
        rx += (mx - rx) * ease; ry += (my - ry) * ease;
        ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px)';
        var moving = Math.abs(mx - rx) + Math.abs(my - ry) > 0.1, px = mx, py = my;
        trail.forEach(function (t) {
          t.x += (px - t.x) * 0.34; t.y += (py - t.y) * 0.34;
          t.el.style.transform = 'translate(' + t.x + 'px,' + t.y + 'px)';
          if (Math.abs(px - t.x) + Math.abs(py - t.y) > 0.1) moving = true;
          px = t.x; py = t.y;
        });
        if (orbs.length) {
          angle += 0.055;
          orbs.forEach(function (o, k) {
            var r = (14 + k * 7) * (hotNow ? 1.9 : 1), a = angle * (1 + k * 0.35) + k * 2.1;
            o.style.transform = 'translate(' + (rx + Math.cos(a) * r) + 'px,' + (ry + Math.sin(a) * r) + 'px)';
          });
          if (active) moving = true;
        }
        raf = moving ? requestAnimationFrame(loop) : null;
      };
      document.addEventListener('mousemove', function (e) {
        mx = e.clientX; my = e.clientY;
        dot.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
        dot.classList.add('on'); ring.classList.add('on');
        trail.forEach(function (t) { t.el.classList.add('on'); });
        orbs.forEach(function (o) { o.classList.add('on'); }); active = true;
        var hot = e.target.closest && e.target.closest('a,button,[role=button],[data-magnetic],[data-hover],summary,label');
        ring.classList.toggle('big', !!hot); hotNow = !!hot;
        if (!raf) raf = requestAnimationFrame(loop);
      }, { passive: true });
      document.addEventListener('mouseleave', function () {
        dot.classList.remove('on'); ring.classList.remove('on');
        trail.forEach(function (t) { t.el.classList.remove('on'); });
        orbs.forEach(function (o) { o.classList.remove('on'); }); active = false;
      });
    }
  });
})();
