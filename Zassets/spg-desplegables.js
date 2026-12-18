/* ════════════════════════════════════════════════════════════════════
   SPG — Desplegables con la estética de la web (página Archivo)

   La lista nativa de un <select> no se puede estilizar, así que cada
   <select> de .sel-row se oculta y se muestra en su lugar un botón en
   píldora con una lista oscura y redondeada (como la de resultados del
   buscador). El <select> real sigue existiendo y es el que usa el script
   de la página: al elegir una opción se le pone el valor y se dispara su
   evento "change"; y cualquier cambio que el script haga en el <select>
   (opciones, valor, bloqueo) se refleja aquí automáticamente.
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const abiertos = new Set();
  const cerrarTodos = (excepto) => abiertos.forEach(d => { if (d !== excepto) d.cerrar(); });

  function mejorar(select) {
    const caja = document.createElement('div');
    caja.className = 'sd';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'sd-boton';
    boton.setAttribute('aria-haspopup', 'listbox');
    boton.setAttribute('aria-expanded', 'false');
    const texto = document.createElement('span');
    texto.className = 'sd-texto';
    boton.appendChild(texto);
    const lista = document.createElement('ul');
    lista.className = 'sd-lista';
    lista.setAttribute('role', 'listbox');
    caja.append(boton, lista);
    select.after(caja);
    select.classList.add('sd-oculto');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    let activo = -1;
    let firma = '';

    function opcionesReales() {
      return [...select.options].map((o, i) => ({ o, i })).filter(x => !x.o.disabled && x.o.value !== '');
    }

    function pintar() {
      const sel = select.options[select.selectedIndex];
      const esPlaceholder = !sel || sel.value === '' || sel.disabled;
      texto.textContent = sel ? sel.textContent : '';
      caja.classList.toggle('sd-vacio', esPlaceholder);
      caja.classList.toggle('sd-bloqueado', select.disabled);
      boton.disabled = select.disabled;
      if (select.disabled) cerrar();
      const ops = opcionesReales();
      lista.innerHTML = ops.map(({ o, i }) =>
        `<li role="option" data-i="${i}"${i === select.selectedIndex ? ' aria-selected="true"' : ''}>${o.textContent.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</li>`).join('');
      firma = estado();
    }

    const estado = () => select.disabled + '|' + select.selectedIndex + '|' + select.options.length + '|' + (select.options[select.selectedIndex] || {}).text;

    function abrir() {
      if (select.disabled) return;
      cerrarTodos(api);
      caja.classList.add('sd-abierto');
      boton.setAttribute('aria-expanded', 'true');
      abiertos.add(api);
      const items = [...lista.children];
      activo = items.findIndex(li => li.hasAttribute('aria-selected'));
      marcar();
    }
    function cerrar() {
      caja.classList.remove('sd-abierto');
      boton.setAttribute('aria-expanded', 'false');
      abiertos.delete(api);
    }
    function marcar() {
      [...lista.children].forEach((li, k) => {
        li.classList.toggle('sd-activo', k === activo);
        if (k === activo) li.scrollIntoView({ block: 'nearest' });
      });
    }
    function elegir(i) {
      select.selectedIndex = i;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      pintar();
      cerrar();
      boton.focus();
    }

    boton.addEventListener('click', () => (caja.classList.contains('sd-abierto') ? cerrar() : abrir()));
    boton.addEventListener('keydown', e => {
      const items = [...lista.children];
      if (!caja.classList.contains('sd-abierto')) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); activo = Math.min(items.length - 1, activo + 1); marcar(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activo = Math.max(0, activo - 1); marcar(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (items[activo]) elegir(+items[activo].dataset.i); }
      else if (e.key === 'Escape' || e.key === 'Tab') { cerrar(); }
    });
    lista.addEventListener('mousedown', e => e.preventDefault()); // no perder el foco del botón
    lista.addEventListener('click', e => {
      const li = e.target.closest('li[data-i]');
      if (li) elegir(+li.dataset.i);
    });

    // Reflejar lo que el script de la página haga con el <select>.
    new MutationObserver(pintar).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    select.addEventListener('change', pintar);
    // Asignaciones directas de .value no generan eventos: se comprueban a menudo.
    setInterval(() => { if (estado() !== firma) pintar(); }, 200);

    const api = { cerrar };
    pintar();
  }

  document.addEventListener('click', e => { if (!e.target.closest('.sd')) cerrarTodos(null); });

  function iniciar() { document.querySelectorAll('.sel-row select').forEach(mejorar); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
