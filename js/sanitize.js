/* Sanitizador de HTML por lista de permissão (usa DOMParser, não regex).
   Usado para renderizar o conteúdo dos posts do blog sem executar scripts/handlers. */
(function () {
  var TAGS = 'P BR B I EM STRONG U S H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE CODE HR A IMG FIGURE FIGCAPTION SPAN DIV TABLE THEAD TBODY TR TH TD SUB SUP MARK'.split(' ');
  var ATTRS = { A: ['href', 'title'], IMG: ['src', 'alt', 'title', 'width', 'height'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] };
  function safeUrl(v, img) {
    v = String(v || '').trim();
    if (img) return /^(https:\/\/|\/)/i.test(v) && !/^\/\//.test(v);
    return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(v);
  }
  function walk(node) {
    Array.prototype.slice.call(node.childNodes).forEach(function (el) {
      if (el.nodeType === 3) return;
      if (el.nodeType !== 1) { node.removeChild(el); return; }
      if (TAGS.indexOf(el.tagName) === -1) {
        // remove totalmente tags perigosas; mantém o texto das demais
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|MATH|FORM|INPUT|TEXTAREA|BUTTON|LINK|META|BASE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) { node.removeChild(el); return; }
        walk(el);
        while (el.firstChild) node.insertBefore(el.firstChild, el);
        node.removeChild(el); return;
      }
      var allowed = ATTRS[el.tagName] || [];
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        var n = a.name.toLowerCase();
        if (allowed.indexOf(n) === -1 || ((n === 'href' || n === 'src') && !safeUrl(a.value, n === 'src'))) el.removeAttribute(a.name);
      });
      if (el.tagName === 'A') { el.setAttribute('rel', 'noopener noreferrer nofollow'); if (/^https?:/i.test(el.getAttribute('href') || '')) el.setAttribute('target', '_blank'); }
      if (el.tagName === 'IMG') el.setAttribute('loading', 'lazy');
      walk(el);
    });
  }
  window.sanitizeHtml = function (html) {
    var doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    walk(doc.body);
    return doc.body.innerHTML;
  };
  window.escHtml = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
})();
