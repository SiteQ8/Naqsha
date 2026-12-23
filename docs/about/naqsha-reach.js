// Asks one part of the drawing where it leads and what leads to it. The first answer, about the portal, is on the page already.
(function () {
  'use strict';
  var box = document.querySelector('.trace'); if (!box) return;
  var all = function (sel, from) { return [].slice.call(from.querySelectorAll(sel)); };
  var svgs = all('.nq-svg', box), said = box.querySelector('.reach').children, d = box.dataset, names = {}, order = [], out = {}, into = {};
  all('.nq-node', svgs[0]).forEach(function (n) { names[n.dataset.node] = n.querySelector('text').textContent; order.push(n.dataset.node); });
  all('.nq-edge', svgs[0]).forEach(function (e) {
    (out[e.dataset.from] = out[e.dataset.from] || []).push(e.dataset.to);
    (into[e.dataset.to] = into[e.dataset.to] || []).push(e.dataset.from);
  });
  function reach(table, id) {
    var seen = [], next = [id];
    while (next.length) (table[next.pop()] || []).forEach(function (n) { if (seen.indexOf(n) < 0 && n !== id) { seen.push(n); next.push(n); } });
    return seen.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
  }
  function ask(id) {
    var after = reach(out, id), before = reach(into, id), list = function (a) { return a.map(function (n) { return names[n]; }).join(d.sep) || d.none; };
    svgs.forEach(function (svg) {
      all('.nq-node', svg).forEach(function (n) { var k = n.dataset.node; n.classList.toggle('seed', k === id); n.classList.toggle('after', after.indexOf(k) >= 0); n.classList.toggle('before', before.indexOf(k) >= 0); n.setAttribute('aria-pressed', String(k === id)); });
      all('.nq-edge', svg).forEach(function (e) {
        var a = e.dataset.from, b = e.dataset.to;
        var hot = (a === id || after.indexOf(a) >= 0) && after.indexOf(b) >= 0, line = e.querySelector('.nq-edge-path');
        e.classList.toggle('after', hot); line.setAttribute('marker-end', line.getAttribute('marker-end').replace(/nq-arrow(-hot)?\)/, hot ? 'nq-arrow-hot)' : 'nq-arrow)'));
        e.classList.toggle('before', before.indexOf(a) >= 0 && (b === id || before.indexOf(b) >= 0));
      });
    });
    said[0].textContent = d.to.replace('{x}', names[id]); said[1].textContent = list(after);
    said[2].textContent = d.from.replace('{x}', names[id]); said[3].textContent = list(before);
  }
  svgs.forEach(function (svg) {
    svg.setAttribute('role', 'group');
    all('.nq-node', svg).forEach(function (n) {
      n.setAttribute('role', 'button'); n.setAttribute('tabindex', '0'); n.setAttribute('aria-label', names[n.dataset.node]); n.setAttribute('aria-pressed', String(n.classList.contains('seed')));
    });
  });
  box.addEventListener('click', function (e) { var n = e.target.closest('.nq-node'); if (n) ask(n.dataset.node); });
  box.addEventListener('keydown', function (e) {
    var n = e.target.closest('.nq-node'); if (!n || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); ask(n.dataset.node);
  });
})();
