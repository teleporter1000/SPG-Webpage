/* ════════════════════════════════════════════════════════════════════
   SPG — Buscador de la web (lupa del navbar)

   · Abre un panel tipo Spotlight al pulsar la lupa, Ctrl/⌘+K o "/".
   · Busca en todas las páginas de la web (se descargan una vez y se
     guardan en memoria) y en los títulos de los últimos vídeos.
   · Al elegir un resultado lleva a esa página, abre lo que haga falta
     (p. ej. una tarjeta plegada de la wiki), desplaza hasta el texto y
     lo marca en rojo, como una selección de texto.
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const PAGINAS = [
    { url: '/',               nombre: 'Inicio' },
    { url: '/servidores/',    nombre: 'Servidores' },
    { url: '/archivo/',       nombre: 'Archivo' },
    { url: '/redes-sociales/', nombre: 'Redes Sociales' },
    { url: '/wiki/',          nombre: 'Wiki' },
    { url: '/asistencia/',    nombre: 'Asistencia' },
  ];
  const MAX_RESULTADOS = 30;
  const NOMBRE_RESALTADO = 'spg-busqueda';

  // Zonas que no se indexan: navegación, menús, pie y el propio buscador.
  const EXCLUIR = 'nav, .nav-dropdown, .wiki-sidebar, .wiki-toc, script, style, noscript, template, svg, option, select, ' +
                  '.footer-bottom-bar, footer, #spg-buscador, #nav-hover-zone, .video-skeleton';
  // Elementos que cuentan como un "bloque" de texto completo.
  const BLOQUES = 'h1, h2, h3, h4, h5, h6, p, li, td, th, dt, dd, figcaption, blockquote, summary, label, ' +
                  'button, a, .server-tag, .server-status, .server-ip, .server-name, .server-game, ' +
                  '.video-card-title, .nov-item-title, .nov-left-title';

  /* ── Utilidades de texto ─────────────────────────────────────────── */
  const sinAcentos = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const normalizar = s => sinAcentos(s).toLowerCase();
  const limpiar = s => s.replace(/\s+/g, ' ').trim();
  const escapar = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Mapa de cada carácter del texto normalizado a su posición en el original
  // (la normalización NFD puede cambiar longitudes).
  function normalizarConMapa(texto) {
    let norm = '';
    const mapa = [];
    for (let i = 0; i < texto.length; i++) {
      const n = normalizar(texto[i]);
      for (let k = 0; k < n.length; k++) { norm += n[k]; mapa.push(i); }
    }
    mapa.push(texto.length);
    return { norm, mapa };
  }

  /* ── Extracción de bloques de texto de un documento ─────────────── */
  function bloquesDe(raiz) {
    const vistos = new Set();
    const bloques = [];
    const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    let nodo;
    while ((nodo = walker.nextNode())) {
      if (!nodo.nodeValue || !nodo.nodeValue.trim()) continue;
      const padre = nodo.parentElement;
      if (!padre || padre.closest(EXCLUIR)) continue;
      const bloque = padre.closest(BLOQUES) || padre;
      if (vistos.has(bloque)) continue;
      vistos.add(bloque);
      const texto = limpiar(bloque.textContent || '');
      if (texto.length < 2) continue;
      bloques.push({ el: bloque, texto });
    }
    return bloques;
  }

  /* ── Índice de las páginas ───────────────────────────────────────── */
  const rutaActual = () => {
    const p = location.pathname.replace(/index\.html$/, '');
    return p.endsWith('/') ? p : p + '/';
  };
  let indicePromesa = null;

  function cargarIndice() {
    if (indicePromesa) return indicePromesa;
    const parser = new DOMParser();
    const tareas = PAGINAS.map(async pag => {
      try {
        let doc;
        if (pag.url === rutaActual()) {
          doc = document;
        } else {
          const r = await fetch(pag.url, { cache: 'force-cache' });
          if (!r.ok) return [];
          doc = parser.parseFromString(await r.text(), 'text/html');
        }
        return bloquesDe(doc.body).map(b => ({ pagina: pag, texto: b.texto }));
      } catch (_) {
        return [];
      }
    });
    // Títulos de los últimos vídeos (se pintan por JS en la portada).
    tareas.push(fetch('/videos.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : { videos: [] }))
      .then(d => (d.videos || []).slice(0, 8).map(v => ({ pagina: PAGINAS[0], texto: limpiar(v.title || ''), video: true })))
      .catch(() => []));

    indicePromesa = Promise.all(tareas).then(listas => {
      const vistos = new Set();
      return listas.flat().filter(e => {
        const clave = e.pagina.url + '|' + e.texto;
        if (!e.texto || vistos.has(clave)) return false;
        vistos.add(clave);
        e.norm = normalizar(e.texto);
        return true;
      });
    });
    return indicePromesa;
  }

  function buscar(indice, consulta) {
    const q = normalizar(limpiar(consulta));
    if (q.length < 2) return [];
    const res = [];
    for (const e of indice) {
      const pos = e.norm.indexOf(q);
      if (pos === -1) continue;
      // Puntuación: título/inicio de bloque primero, luego bloques cortos.
      const puntos = (pos === 0 ? 0 : 1) + Math.min(e.texto.length, 400) / 400;
      res.push({ ...e, pos, puntos });
    }
    res.sort((a, b) => a.puntos - b.puntos);
    return res.slice(0, MAX_RESULTADOS);
  }

  function fragmento(e, consulta) {
    const { norm, mapa } = normalizarConMapa(e.texto);
    const q = normalizar(limpiar(consulta));
    const i = norm.indexOf(q);
    if (i === -1) return escapar(e.texto.slice(0, 120));
    const ini = mapa[i], fin = mapa[i + q.length];
    const desde = Math.max(0, ini - 50), hasta = Math.min(e.texto.length, fin + 70);
    return (desde > 0 ? '…' : '') + escapar(e.texto.slice(desde, ini)) +
      '<mark>' + escapar(e.texto.slice(ini, fin)) + '</mark>' +
      escapar(e.texto.slice(fin, hasta)) + (hasta < e.texto.length ? '…' : '');
  }

  /* ── Resaltado en rojo del texto encontrado ──────────────────────── */
  const soportaHighlight = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function';

  function limpiarResaltado() {
    if (soportaHighlight) CSS.highlights.delete(NOMBRE_RESALTADO);
    document.documentElement.classList.remove('spg-resaltando');
  }

  // Abre contenedores plegados que ocultan el elemento (tarjetas de la wiki, <details>).
  function desplegar(el) {
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      if (a.tagName === 'DETAILS' && !a.open) a.open = true;
      if (a.classList && a.classList.contains('boss-card') && !a.classList.contains('open')) {
        const cab = a.querySelector('.boss-header');
        if (cab) cab.click(); else a.classList.add('open');
      }
    }
  }

  const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);

  // Busca el texto en el bloque; devuelve un Range que lo cubre (puede abarcar varios nodos).
  function rangoEn(bloque, consulta) {
    const q = normalizar(limpiar(consulta));
    const nodos = [];
    let texto = '';
    const walker = document.createTreeWalker(bloque, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) { nodos.push({ n, ini: texto.length }); texto += n.nodeValue; }
    // Comparación ignorando espacios repetidos: se normaliza manteniendo el mapa.
    let plano = '';
    const mapa = [];
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (/\s/.test(c)) { if (plano.endsWith(' ')) continue; plano += ' '; mapa.push(i); continue; }
      const norm = normalizar(c);
      for (let k = 0; k < norm.length; k++) { plano += norm[k]; mapa.push(i); }
    }
    const pos = plano.indexOf(q);
    if (pos === -1) return null;
    const iniAbs = mapa[pos], finAbs = mapa[pos + q.length - 1] + 1;
    const localizar = abs => {
      for (let i = nodos.length - 1; i >= 0; i--) if (abs >= nodos[i].ini) return { nodo: nodos[i].n, off: abs - nodos[i].ini };
      return null;
    };
    const a = localizar(iniAbs), b = localizar(finAbs - 1);
    if (!a || !b) return null;
    const r = document.createRange();
    r.setStart(a.nodo, a.off);
    r.setEnd(b.nodo, b.off + 1);
    return r;
  }

  function resaltar(consulta, contexto) {
    const q = normalizar(limpiar(consulta));
    if (q.length < 2) return false;
    const ctx = contexto ? normalizar(limpiar(contexto)) : '';
    const candidatos = bloquesDe(document.body).filter(b => normalizar(b.texto).includes(q));
    if (!candidatos.length) return false;
    // Preferir el bloque del resultado elegido; si no, el primero visible.
    const elegido =
      (ctx && candidatos.find(b => normalizar(b.texto) === ctx)) ||
      (ctx && candidatos.find(b => normalizar(b.texto).startsWith(ctx.slice(0, 40)))) ||
      candidatos.find(b => visible(b.el)) ||
      candidatos[0];

    if (!visible(elegido.el)) desplegar(elegido.el);
    const rango = rangoEn(elegido.el, consulta);
    limpiarResaltado();
    if (rango) {
      if (soportaHighlight) {
        CSS.highlights.set(NOMBRE_RESALTADO, new Highlight(rango));
      } else {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(rango);
      }
      document.documentElement.classList.add('spg-resaltando');
    }
    // Esperar un instante por si se acaba de desplegar algo.
    requestAnimationFrame(() => {
      const objetivo = rango && rango.getBoundingClientRect().height ? rango : elegido.el;
      const caja = objetivo.getBoundingClientRect();
      const y = window.scrollY + caja.top - (window.innerHeight / 2) + caja.height / 2;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    });
    return true;
  }

  // Como una selección normal: desaparece al hacer clic en otro sitio.
  document.addEventListener('mousedown', e => {
    if (!document.documentElement.classList.contains('spg-resaltando')) return;
    if (e.target.closest && e.target.closest('#spg-buscador')) return;
    limpiarResaltado();
  });

  // Al llegar desde otra página: #buscar=texto&ctx=bloque
  function resaltarDesdeHash() {
    if (!location.hash.startsWith('#buscar=')) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const q = params.get('buscar') || '';
    const ctx = params.get('ctx') || '';
    history.replaceState(null, '', location.pathname + location.search);
    // El contenido dinámico (p. ej. los vídeos) puede tardar en aparecer.
    let intentos = 0;
    const probar = () => {
      if (resaltar(q, ctx) || ++intentos > 25) return;
      setTimeout(probar, 200);
    };
    probar();
  }

  /* ── Panel del buscador ──────────────────────────────────────────── */
  let panel, entrada, lista, seleccion = -1, resultados = [];

  function crearPanel() {
    panel = document.createElement('div');
    panel.id = 'spg-buscador';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Buscar en la web');
    panel.innerHTML =
      '<div class="spgb-caja">' +
        '<div class="spgb-campo">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
          '<input type="search" placeholder="Buscar en SpanishProGamers" autocomplete="off" spellcheck="false" aria-label="Buscar" aria-controls="spgb-lista"/>' +
        '</div>' +
        '<ul class="spgb-lista" id="spgb-lista" role="listbox"></ul>' +
      '</div>';
    document.body.appendChild(panel);
    entrada = panel.querySelector('input');
    lista = panel.querySelector('.spgb-lista');

    panel.addEventListener('mousedown', e => { if (e.target === panel) cerrar(); });
    entrada.addEventListener('input', actualizar);
    entrada.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); mover(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); elegir(seleccion >= 0 ? seleccion : 0); }
      else if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
    });
    lista.addEventListener('click', e => {
      const li = e.target.closest('li[data-i]');
      if (li) elegir(+li.dataset.i);
    });
  }

  function abrir() {
    if (!panel) crearPanel();
    cargarIndice();
    panel.classList.add('abierto');
    document.documentElement.classList.add('spgb-bloqueo');
    entrada.value = '';
    pintar([]);
    setTimeout(() => entrada.focus(), 30);
  }

  function cerrar() {
    if (!panel) return;
    panel.classList.remove('abierto');
    document.documentElement.classList.remove('spgb-bloqueo');
  }

  let ultimo = 0;
  async function actualizar() {
    const q = entrada.value;
    const turno = ++ultimo;
    if (limpiar(q).length < 2) { pintar([]); return; }
    if (!lista.childElementCount) lista.innerHTML = '<li class="spgb-vacio">Buscando…</li>';
    const indice = await cargarIndice();
    if (turno !== ultimo) return;
    pintar(buscar(indice, q), q);
  }

  function pintar(res, q) {
    resultados = res;
    seleccion = res.length ? 0 : -1;
    if (!q) {
      lista.innerHTML = ''; // sin texto: con el campo vacío solo se ve la barra
      return;
    }
    if (!res.length) {
      lista.innerHTML = '<li class="spgb-vacio">Sin resultados para «' + escapar(limpiar(q)) + '»</li>';
      return;
    }
    lista.innerHTML = res.map((r, i) =>
      '<li role="option" data-i="' + i + '"' + (i === 0 ? ' aria-selected="true"' : '') + '>' +
        '<span class="spgb-pagina">' + escapar(r.pagina.nombre) + (r.video ? ' · Vídeo' : '') + '</span>' +
        '<span class="spgb-texto">' + fragmento(r, q) + '</span>' +
      '</li>').join('');
  }

  function mover(d) {
    if (!resultados.length) return;
    seleccion = (seleccion + d + resultados.length) % resultados.length;
    lista.querySelectorAll('li[data-i]').forEach(li => {
      const activo = +li.dataset.i === seleccion;
      li.toggleAttribute('aria-selected', activo);
      if (activo) li.scrollIntoView({ block: 'nearest' });
    });
  }

  function elegir(i) {
    const r = resultados[i];
    if (!r) return;
    const q = limpiar(entrada.value);
    cerrar();
    if (r.pagina.url === rutaActual()) {
      if (!resaltar(q, r.texto)) {
        // Contenido aún cargándose (p. ej. vídeos): reintentar un momento.
        let n = 0;
        const t = setInterval(() => { if (resaltar(q, r.texto) || ++n > 25) clearInterval(t); }, 200);
      }
    } else {
      location.href = r.pagina.url + '#' + new URLSearchParams({ buscar: q, ctx: r.texto.slice(0, 160) }).toString();
    }
  }

  /* Con el buscador abierto, la rueda del ratón no debe llegar al script del
     navbar (que la usa para volverlo translúcido u ocultarlo). Se corta en la
     fase de captura de window, antes que cualquier otro manejador; no se
     cancela el evento, así la lista de resultados sigue desplazándose. */
  window.addEventListener('wheel', e => {
    if (panel && panel.classList.contains('abierto')) e.stopImmediatePropagation();
  }, { capture: true, passive: true });

  /* ── Conexión con la lupa del navbar y atajos ───────────────────── */
  function iniciar() {
    document.querySelectorAll('.nav-icon-btn[aria-label="Buscar"]').forEach(b => {
      b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); abrir(); });
    });
    document.addEventListener('keydown', e => {
      const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrir(); }
      else if (e.key === '/' && !escribiendo) { e.preventDefault(); abrir(); }
      else if (e.key === 'Escape') { cerrar(); limpiarResaltado(); }
    });
    resaltarDesdeHash();
    window.addEventListener('hashchange', resaltarDesdeHash);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
