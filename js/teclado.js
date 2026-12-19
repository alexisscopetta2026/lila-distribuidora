/* ═══════════════════════════════════════════════════════════════════════
   TECLADO ESTILO ETERNUM — solo en la compu (en el celular no hace nada)
   ───────────────────────────────────────────────────────────────────────
   Esc ........ cierra lo que está encima (formulario, cartel, buscador).
                Si es un formulario con datos sin guardar, pregunta antes.
   Esc Esc .... (dos veces seguidas) vuelve al MENÚ PRINCIPAL desde
                cualquier lado; pregunta si hay algo cargado sin guardar.
   Fin ........ un paso atrás, en orden inverso al camino recorrido:
                formulario → pantalla anterior → submenú → menú.
                Dentro de un casillero con texto, si el cursor NO está al
                final, Fin hace lo de siempre (lleva el cursor al final); si
                ya está al final, o el casillero está vacío, vuelve atrás.
   F8 ......... limpia el formulario actual (pregunta si hay datos cargados).
   F9 ......... abre esta pantalla en una ventana nueva; F6 pasa a la
                siguiente, F4 la cierra, Ctrl+1…8 va a una (ventanas.js).
   F10 ........ grabar: cartel Grabar / Grabar e imprimir (está en app.js).
   Enter ...... en los formularios de carga pasa al campo siguiente; en el
                último campo abre el cartel de grabar. Si hay una lista de
                clientes/productos abierta, Enter elige de la lista.
   Menú ....... ↑↓ eligen, Enter o → entran, ← o Fin vuelven, y los números
                van directo a la opción (0 = Dashboard).
   La lista de formularios de carga (_F8_FORMS) está en app.js.
   ═══════════════════════════════════════════════════════════════════════ */

function _tecEsCompu(){ return !!usuarioActual && usuarioActual.vista !== 'movil'; }
function _tecPanelActual(){ return document.querySelector('.panel.on')?.id?.replace('p-','') || ''; }
function _tecF3Abierto(){
  const f = document.getElementById('f3-modal');
  return !!f && f.style.display !== 'none' && f.style.display !== '';
}
function _tecEsCampo(el){
  if (!el || !el.tagName) return false;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  return el.tagName === 'INPUT' && !['hidden','button','submit','reset','image','file'].includes(el.type);
}
function _tecModalArriba(){ return [...document.querySelectorAll('.mbg.on')].pop() || null; }

// Lista desplegable de clientes/productos abierta (ahí Enter y Esc son de la lista).
function _tecHayListaAbierta(){
  return [...document.querySelectorAll('.drop, [id$="-drop"]')]
    .some(d => d.children.length > 0 && d.getClientRects().length > 0 && getComputedStyle(d).visibility !== 'hidden');
}
// Ventanitas sueltas que arman algunas pantallas y se borran al cerrarlas
// (buscadores F2 de cliente/producto/proveedor, detalles, selección de
// cheques). Lista explícita: antes se buscaba "cualquier cosa fija en
// pantalla" y eso agarraba la hoja de editar pedido del celular, que en la
// compu está siempre escondida debajo de la pantalla, y rompía Fin y Esc.
const _TEC_CAPAS_SUELTAS = ['modal-busq','modal-busq-pro','modal-busq-prov','cob-rem-popup','modal-sel-cheques','_gl-det-popup','pm-saldo-modal'];
function _tecSeVe(el){
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.opacity !== '0';
}
function _tecCapaSuelta(){
  for (const id of _TEC_CAPAS_SUELTAS) {
    const el = document.getElementById(id);
    if (el && _tecSeVe(el)) return el;
  }
  return null;
}
function _tecCerrarCapaSuelta(el){
  // La de cheques tiene su propio Cancelar (además vuelve la forma de pago a efectivo).
  if (el.id === 'modal-sel-cheques') [...el.querySelectorAll('button')].find(b => /Cancelar/.test(b.textContent))?.click();
  if (el.isConnected) el.remove();
}
// Último casillero donde estuvo el cursor, para devolverlo ahí al cerrar algo.
let _tecUltimoCampo = null;
function _tecVolverAlCampo(){
  const el = _tecUltimoCampo, act = document.activeElement;
  if (el && el.isConnected && el.getClientRects().length && (!act || act === document.body)) {
    try { el.focus({preventScroll:true}); } catch (x) {}
  }
}

// ─── DATOS SIN GUARDAR ──────────────────────────────────────────────────
// Se anota cada casillero que el usuario cambia, con el valor que tenía
// antes. Un formulario tiene "datos sin guardar" si alguno de sus casilleros
// anotados quedó distinto de como estaba, o si su tieneDatos() lo dice
// (ej. la lista de productos de un pedido). Cuando el formulario se limpia
// o se graba y vuelve a sus valores iniciales, deja de contar solo.
const _tecMarcas = new Map();     // casillero → valor antes de que lo tocaran
const _tecAlFoco = new WeakMap(); // casillero → valor al recibir el foco
function _tecValor(el){ return (el.type === 'checkbox' || el.type === 'radio') ? String(el.checked) : el.value; }

document.addEventListener('focusin', e => {
  const el = e.target;
  if (!_tecEsCampo(el)) return;
  if (!_tecMarcas.has(el)) _tecAlFoco.set(el, _tecValor(el));
  if (!_TEC_CAPAS_SUELTAS.some(id => el.closest('#' + id))) _tecUltimoCampo = el;
}, true);
function _tecAnotar(e){
  const el = e.target;
  if (!_tecEsCampo(el) || _tecMarcas.has(el)) return;
  _tecMarcas.set(el, _tecAlFoco.has(el) ? _tecAlFoco.get(el) : '');
}
document.addEventListener('input', _tecAnotar, true);
document.addEventListener('change', _tecAnotar, true);

function _tecFormSucio(cont){
  if (!cont) return false;
  for (const [el, antes] of _tecMarcas) {
    if (!el.isConnected) { _tecMarcas.delete(el); continue; }
    if (cont.contains(el) && _tecValor(el) !== antes) return true;
  }
  try { if (_F8_FORMS[cont.id]?.tieneDatos?.()) return true; } catch (err) { console.error('[teclado] tieneDatos', err); }
  return false;
}
function _tecLimpiarMarcas(cont){
  for (const el of [..._tecMarcas.keys()]) if (!cont || cont.contains(el)) _tecMarcas.delete(el);
}
function _tecFormsSucios(){
  return Object.keys(_F8_FORMS).map(id => document.getElementById(id))
    .filter(c => c && _formVisible(c) && _tecFormSucio(c));
}
function _tecConfirmarDescartar(){
  return _confirmar('Hay datos cargados sin guardar. Si salís, se pierden.',
    {titulo:'¿Salir sin guardar?', textoOk:'Salir sin guardar (S)', textoCancelar:'Seguir cargando (N)', peligro:true, enterCancela:true});
}
// Si hay formularios a la vista con datos sin guardar, pregunta. Devuelve
// true si se puede salir (no había nada, o el usuario aceptó descartarlo).
async function _tecPuedeSalir(){
  const sucios = _tecFormsSucios();
  if (!sucios.length) return true;
  if (!(await _tecConfirmarDescartar())) return false;
  sucios.forEach(c => {
    _tecLimpiarMarcas(c);
    if (!c.classList.contains('mbg')) {
      try { _F8_FORMS[c.id]?.descartar?.(); } catch (err) { console.error('[teclado] descartar', err); }
    }
  });
  return true;
}

// Al abrir o cerrar una ventana de formulario, lo anotado ahí deja de contar
// (al abrir se carga de cero; al cerrar ya se grabó o se descartó).
// Además, al abrir una ventana de formulario el cursor queda en su primer
// campo. Si la ventana ya lo puso en otro (ej. Nota de crédito → código de
// cliente, porque la fecha ya viene cargada), se respeta.
document.addEventListener('DOMContentLoaded', () => {
  const obs = new MutationObserver(muts => muts.forEach(m => {
    _tecLimpiarMarcas(m.target);
    const abrio = m.target.classList.contains('on') && !/(^|\s)on(\s|$)/.test(m.oldValue || '');
    if (abrio && _tecEsCompu()) setTimeout(() => _tecFocoAlAbrir(m.target), 250);
  }));
  document.querySelectorAll('.mbg').forEach(m => obs.observe(m, {attributes:true, attributeFilter:['class'], attributeOldValue:true}));
});
function _tecFocoAlAbrir(modal){
  if (!modal.classList.contains('on') || _tecModalArriba() !== modal) return;   // ya se cerró, o hay otra encima
  if (document.getElementById('_conf-popup') || _tecCapaSuelta()) return;
  const a = document.activeElement;
  if (a && a !== modal && modal.contains(a)) return;                           // la ventana ya eligió dónde (campo, lista o botón)
  _tecFocoPrimerCampo(modal);
}

function _tecCerrarCapas(){
  document.getElementById('detalle-popup')?.remove();
  if (_tecF3Abierto()) f3Cerrar();
  document.querySelectorAll('.mbg.on').forEach(m => cerrar(m.id));
  cerrarNavDropdown();
  if (document.getElementById('sidebar')?.classList.contains('open')) cerrarMenu();
}

function _tecFocoPrimerCampo(cont){
  const el = [...cont.querySelectorAll('input,select,textarea')]
    .find(x => _tecEsCampo(x) && !x.disabled && !x.readOnly && x.tabIndex !== -1 && x.getClientRects().length > 0);
  if (el) { el.focus(); try { el.select(); } catch (x) {} }
}

// ─── CAMINO RECORRIDO (para que Fin vuelva en orden inverso) ────────────
let _tecCamino = [];
function _tecAlNavegar(p){
  if (p === 'menu' || p === 'vendedor-home') _tecCamino = [];
  else if (_tecCamino.length > 1 && _tecCamino[_tecCamino.length - 2] === p) _tecCamino.pop(); // volvió a la anterior
  else if (_tecCamino[_tecCamino.length - 1] !== p) _tecCamino.push(p);
  if (_tecCamino.length > 30) _tecCamino.shift();
  _tecLimpiarMarcas();            // lo editado en la pantalla anterior ya no cuenta
  if (p === 'menu') setTimeout(() => _menuRender(true), 0);
  _keybarActualizar();
}

// ─── LISTAS DE CLIENTES / PRODUCTOS POR NOMBRE ──────────────────────────
// Al escribir un nombre aparece la lista: ↓ ↑ marcan, Enter elige (si no
// hay ninguna marcada, la primera), Esc la cierra sin cerrar la ventana.
// Al elegir, el cursor va al mismo campo que si se hubiera elegido por
// código (focoCliTras / focoProTras de _getModalMap en app.js).
// Va antes que el manejo de Esc para que Esc cierre primero la lista.
function _tecDropDe(el){
  if (!el || el.tagName !== 'INPUT') return null;
  if (/navDrop|_rrCodKeydown/.test(el.getAttribute('onkeydown') || '')) return null;   // tienen su propio manejo
  const d = el.closest('.drop-wrap')?.querySelector('.drop');
  if (!d || getComputedStyle(d).display === 'none') return null;
  const items = [...d.children].filter(x => x.hasAttribute('onmousedown'));
  return items.length ? {d, items} : null;
}
function _tecDropElegir(el, item){
  item.dispatchEvent(new MouseEvent('mousedown', {bubbles:true, cancelable:true}));
  let destino = null;
  try {
    for (const m of Object.values(_getModalMap())) {
      if (el.id && el.id === m.qCli) destino = m.focoCliTras;
      if (el.id && el.id === m.qPro) destino = m.focoProTras;
    }
  } catch (x) {}
  setTimeout(() => {
    if (document.activeElement !== el && document.activeElement !== document.body) return;   // la selección ya movió el cursor
    const sig = destino && document.getElementById(destino);
    if (sig && sig.getClientRects().length) { sig.focus(); try { sig.select(); } catch (x) {} }
    else _navNext(el);
  }, 160);
}
document.addEventListener('keydown', e => {
  if (!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key) || e.ctrlKey || e.altKey || e.metaKey || !_tecEsCompu()) return;
  const el = e.target, dd = _tecDropDe(el);
  if (!dd) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const {d, items} = dd;
  let i = items.findIndex(x => x.classList.contains('tec-on'));
  if (e.key === 'Escape') { d.style.display = 'none'; return; }
  if (e.key === 'Enter') { _tecDropElegir(el, items[i >= 0 ? i : 0]); return; }
  i = e.key === 'ArrowDown' ? Math.min(i + 1, items.length - 1) : Math.max(i - 1, 0);
  items.forEach((x, n) => x.classList.toggle('tec-on', n === i));
  items[i].scrollIntoView({block:'nearest'});
}, true);
// Cuando la lista aparece dentro de una ventana con scroll propio, que se vea.
document.addEventListener('input', e => {
  if (!e.target.closest?.('.mdl-scroll')) return;
  setTimeout(() => { const dd = _tecDropDe(e.target); if (dd) dd.d.scrollIntoView({block:'nearest'}); }, 0);
});

// ─── ESC y ESC ESC ──────────────────────────────────────────────────────
let _tecUltimoEsc = 0;
let _tecEscPendiente = null;   // cartel abierto por el primer Esc: {hasta, aMenu}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !e.isTrusted || !_tecEsCompu()) return;
  // Segundo Esc enseguida del primero, que abrió "¿Salir sin guardar?": es un
  // Esc Esc. El cartel queda abierto y, si contesta que sí, va al menú.
  if (_tecEscPendiente && document.getElementById('_conf-popup') && Date.now() < _tecEscPendiente.hasta) {
    _tecEscPendiente.aMenu = true;
    e.preventDefault(); e.stopImmediatePropagation();
    return;
  }
  if (document.getElementById('_conf-popup')) return;          // lo maneja el cartel de confirmación
  const ahora = Date.now();
  if (ahora - _tecUltimoEsc < 600) {                            // Esc Esc → menú principal
    _tecUltimoEsc = 0;
    e.preventDefault(); e.stopImmediatePropagation();
    _tecIrAlMenu();
    return;
  }
  _tecUltimoEsc = ahora;
  // Primer Esc: lo cierra app.js como siempre, salvo que vaya a cerrar un
  // formulario con datos sin guardar: ahí primero se pregunta.
  if (document.getElementById('detalle-popup') || _tecF3Abierto() || _tecHayListaAbierta() || _tecCapaSuelta()) return;
  const modal = _tecModalArriba();
  if (modal && _tecFormSucio(modal)) {
    e.preventDefault(); e.stopImmediatePropagation();
    _tecUltimoEsc = 0;
    const pend = _tecEscPendiente = {hasta: ahora + 600, aMenu: false};
    _tecConfirmarDescartar().then(ok => {
      if (_tecEscPendiente === pend) _tecEscPendiente = null;
      if (!ok) return;
      _tecLimpiarMarcas(modal); cerrar(modal.id);
      if (pend.aMenu) _tecIrAlMenu(); else _focusActiveSearch();
    });
  }
}, true);

async function _tecIrAlMenu(){
  // En una ventana interna: al menú del marco, y la ventana queda como está.
  if (_venDentro) { try { window.top._venMostrarMenu(); } catch (e) {} return; }
  if (!(await _tecPuedeSalir())) return;
  _tecCerrarCapas();
  _menuEstado.nivel = 'grupos';
  if (_tecPanelActual() === 'menu') _menuRender(true);
  else go('menu');
}

// ─── FIN: un paso atrás ─────────────────────────────────────────────────
function _tecCursorAlFinal(el){
  const v = el.value || '';
  if (!v) return true;
  let ini, fin;
  try { ini = el.selectionStart; fin = el.selectionEnd; } catch (x) { return true; }
  if (ini === null || ini === undefined) return true;   // número/fecha: no tienen cursor consultable
  return ini === fin && fin === v.length;
}

document.addEventListener('keydown', e => {
  if (e.key !== 'End' || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || !_tecEsCompu()) return;
  if (document.getElementById('_conf-popup')) return;
  const el = e.target;
  if (_tecEsCampo(el) && el.tagName !== 'SELECT' && !_tecCursorAlFinal(el)) return; // Fin de siempre: cursor al final
  e.preventDefault(); e.stopImmediatePropagation();
  // Un paso atrás propio de ese lugar (ej. en Nota de crédito: de los
  // productos del remito a la lista de remitos).
  if (typeof el._tecFin === 'function' && !_tecHayListaAbierta() && !document.getElementById('detalle-popup')) { el._tecFin(); return; }
  _tecAtras();
}, true);

async function _tecAtras(){
  // 1) Capas sueltas: cartel, buscador F3, listas desplegables, menús.
  const pop = document.getElementById('detalle-popup');
  if (pop) { pop.remove(); setTimeout(_tecVolverAlCampo, 0); return; }
  if (_tecF3Abierto()) { f3Cerrar(); setTimeout(_tecVolverAlCampo, 0); return; }
  if (_tecHayListaAbierta()) {
    document.querySelectorAll('.drop, [id$="-drop"]').forEach(d => { if (d.getClientRects().length) d.style.display = 'none'; });
    return;
  }
  const capa = _tecCapaSuelta();
  if (capa) { _tecCerrarCapaSuelta(capa); setTimeout(_tecVolverAlCampo, 0); return; }
  if (document.getElementById('nav-floating-dropdown')) { cerrarNavDropdown(); return; }
  if (document.getElementById('sidebar')?.classList.contains('open')) { cerrarMenu(); return; }
  // 2) Formulario en ventana: cerrarlo (pregunta si tiene datos sin guardar).
  const modal = _tecModalArriba();
  if (modal) {
    if (_tecFormSucio(modal) && !(await _tecConfirmarDescartar())) return;
    _tecLimpiarMarcas(modal); cerrar(modal.id); _focusActiveSearch();
    return;
  }
  // 3) En el menú: del submenú a la lista principal.
  const p = _tecPanelActual();
  if (p === 'menu') {
    if (_menuEstado.nivel === 'items') { _menuEstado.nivel = 'grupos'; _menuRender(true); }
    return;
  }
  // 4) En una pantalla: a la anterior del camino, o al submenú de donde salió.
  if (!(await _tecPuedeSalir())) return;
  if (_tecCamino.length > 1) { go(_tecCamino[_tecCamino.length - 2]); return; }
  _menuIrAGrupoDe(p);
}

// ─── F8: limpiar el formulario ──────────────────────────────────────────
document.addEventListener('keydown', async e => {
  if (e.key !== 'F8' || !_tecEsCompu()) return;
  e.preventDefault();
  if (document.getElementById('_conf-popup')) return;
  const cont = _formCargaActivo();
  const cfg = cont && _F8_FORMS[cont.id];
  if (!cfg || !cfg.limpiar) { toast('F8 limpia formularios de carga: en esta pantalla no hay ninguno abierto', 'warn'); return; }
  if (_tecFormSucio(cont)) {
    const ok = await _confirmar('Se borra todo lo cargado en este formulario. No se guarda nada.',
      {titulo:'¿Limpiar el formulario? (F8)', textoOk:'Sí, limpiar (S)', textoCancelar:'No (N)', peligro:true, enterCancela:true});
    if (!ok) return;
  }
  document.getElementById('detalle-popup')?.remove();
  let r;
  try { r = await cfg.limpiar(); }
  catch (err) { console.error('[F8]', err); toast('No se pudo limpiar este formulario', 'err'); return; }
  if (r === false) { toast('No hay ningún formulario abierto para limpiar', 'warn'); return; }
  _tecLimpiarMarcas(cont);
  setTimeout(() => { if (!cont.contains(document.activeElement)) _tecFocoPrimerCampo(cont); }, 150);
  toast('🧹 Formulario limpio');
});

// ─── ENTER: campo siguiente en los formularios de carga ─────────────────
function _tecFormDe(el){
  const c = Object.keys(_F8_FORMS).map(id => document.getElementById(id)).filter(x => x && x.contains(el));
  return c.find(x => !c.some(o => o !== x && x.contains(o))) || null;   // el más interno
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.defaultPrevented || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
  if (!_tecEsCompu()) return;
  const el = e.target;
  if (!(el.tagName === 'INPUT' || el.tagName === 'SELECT') || !_tecEsCampo(el)) return;
  if (document.activeElement !== el) return;                 // otro manejador ya movió el foco
  if (el.closest('.drop')) return;
  if (el.hasAttribute('onkeydown') || el.hasAttribute('onkeypress') || el.hasAttribute('onkeyup')) return; // tiene su propio manejo
  if (_tecHayListaAbierta()) return;                         // Enter elige de la lista
  const cont = _tecFormDe(el);
  if (!cont) return;                                         // solo en formularios de carga
  e.preventDefault();
  const campos = _navGetFocusables(el).filter(x => x.tagName !== 'BUTTON' && cont.contains(x));
  const i = campos.indexOf(el);
  if (i >= 0 && i < campos.length - 1) { const nx = campos[i + 1]; nx.focus(); try { nx.select(); } catch (x) {} }
  else if (i === campos.length - 1 && _F8_FORMS[cont.id]?.guardar) _f8AbrirPopup(_F8_FORMS[cont.id]);
});

// ─── MENÚ PRINCIPAL ─────────────────────────────────────────────────────
// Se arma con los mismos grupos e ítems de la barra lateral (☰), así hay
// una sola lista que mantener. Elegir un ítem hace lo mismo que tocarlo ahí.
let _menuEstado = {nivel:'grupos', g:0, i:0};
const _menuUltimoItem = {};      // grupo → último ítem elegido

function _menuGrupos(){
  const grupos = [{id:'dash', label:'📊 Dashboard', items:null}];
  document.querySelectorAll('#sidebar .sidebar-group').forEach(g => {
    const btn = g.querySelector('.sidebar-group-btn');
    const items = [...g.querySelectorAll('.sidebar-item')]
      .filter(b => !b.classList.contains('movil-only') && b.style.display !== 'none')
      .map(b => ({label:b.textContent.trim(), boton:b, panel:b.dataset.p || '', ruta:_rutaDeItem(b)}));
    if (btn && items.length) grupos.push({id:g.id.replace('sg-',''), label:btn.textContent.replace(/[▶▼]/g,'').trim(), items});
  });
  return grupos;
}

function _menuRender(foco){
  const cont = document.getElementById('menu-contenido');
  if (!cont) return;
  const grupos = _menuGrupos();
  const st = _menuEstado;
  st.g = Math.min(Math.max(st.g, 0), grupos.length - 1);
  const g = grupos[st.g];
  if (!g.items) st.nivel = 'grupos';
  else st.i = Math.min(Math.max(st.i, 0), g.items.length - 1);
  // Las opciones que abren una pantalla son links: clic derecho → otra pestaña.
  const op = (clase, dato, num, label, ruta) => {
    const t = ruta ? 'a' : 'div';
    return `<${t}${ruta ? ` href="#/${ruta}" tabindex="-1"` : ''} class="menu-op${clase}" ${dato}><span class="num">${num}</span><span class="txt">${esc(label)}</span></${t}>`;
  };
  const opGrupos = grupos.map((x, n) => op(n === st.g ? ' on' : '', `data-g="${n}"`, n, x.label, x.items ? '' : 'dashboard')).join('');
  const opItems = g.items
    ? g.items.map((x, n) =>
        op(st.nivel === 'items' && n === st.i ? ' on' : '', `data-i="${n}"`, n + 1, x.label, x.ruta)).join('')
    : '<div class="menu-vacio">Enter para abrir el Dashboard</div>';
  const ventanas = _venColumnaMenu();     // ventanas abiertas (js/ventanas.js)
  cont.innerHTML =
    `<div class="menu-col${st.nivel === 'items' ? ' inactiva' : ''}"><div class="menu-tit">MENÚ PRINCIPAL</div>${opGrupos}</div>
     <div class="menu-col${st.nivel === 'grupos' ? ' previa' : ''}"><div class="menu-tit">${esc(g.label.toUpperCase())}</div>${opItems}</div>${ventanas}`;
  document.getElementById('menu-wrap')?.classList.toggle('con-ven', !!ventanas);
  if (foco) document.getElementById('menu-wrap')?.focus({preventScroll:true});
}

function _menuEntrar(){
  const g = _menuGrupos()[_menuEstado.g];
  if (!g.items) { go('dash'); return; }
  _menuEstado.nivel = 'items';
  _menuEstado.i = _menuUltimoItem[g.id] ?? 0;
  _menuRender(true);
}
function _menuEjecutar(){
  const g = _menuGrupos()[_menuEstado.g];
  if (!g.items) { go('dash'); return; }
  const it = g.items[_menuEstado.i];
  if (!it) return;
  _menuUltimoItem[g.id] = _menuEstado.i;
  if (_venMarcoActivo() && it.ruta) { _venAbrir(it.ruta); return; }   // en una ventana (js/ventanas.js)
  it.boton.onclick?.call(it.boton, new MouseEvent('click'));
}
// Desde una pantalla, volver al menú con el submenú de esa pantalla abierto.
function _menuIrAGrupoDe(p){
  // Fin en la primera pantalla de una ventana interna: se cierra la ventana.
  if (_venDentro) { try { window.top._venCerrarDesde(window, p); } catch (e) {} return; }
  const grupos = _menuGrupos();
  let gi = -1, ii = 0;
  grupos.forEach((g, n) => {
    if (gi >= 0 || !g.items) return;
    const i = g.items.findIndex(x => x.panel === p);
    if (i >= 0) { gi = n; ii = _menuUltimoItem[g.id] ?? i; if (g.items[ii]?.panel !== p) ii = i; }
  });
  if (p === 'dash') { gi = 0; }
  _menuEstado = gi > 0 ? {nivel:'items', g:gi, i:ii} : {nivel:'grupos', g:Math.max(gi, 0), i:0};
  go('menu');
}

// Teclas del menú (capture: corre antes que la navegación genérica de app.js).
document.addEventListener('keydown', e => {
  if (!_tecEsCompu() || _tecPanelActual() !== 'menu') return;
  if (e.ctrlKey || e.altKey || e.metaKey || _tecEsCampo(e.target)) return;
  if (e.target !== document.body && !e.target.closest?.('#p-menu')) return;   // el foco está en otro lado (ej. botón Salir)
  if (document.querySelector('.mbg.on') || document.getElementById('detalle-popup') || document.getElementById('_conf-popup')
      || _tecF3Abierto() || document.getElementById('sidebar')?.classList.contains('open')) return;
  const st = _menuEstado, grupos = _menuGrupos(), k = e.key;
  const listo = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    listo();
    const d = k === 'ArrowDown' ? 1 : -1;
    if (st.nivel === 'grupos') st.g = (st.g + d + grupos.length) % grupos.length;
    else { const n = grupos[st.g].items.length; st.i = (st.i + d + n) % n; }
    _menuRender(true);
  } else if (k === 'Enter' || k === 'ArrowRight') {
    listo();
    if (st.nivel === 'grupos') _menuEntrar();
    else if (k === 'Enter') _menuEjecutar();
  } else if (k === 'ArrowLeft') {
    if (st.nivel === 'items') { listo(); st.nivel = 'grupos'; _menuRender(true); }
  } else if (/^[0-9]$/.test(k)) {
    listo();
    const n = +k;
    if (st.nivel === 'grupos') { if (n < grupos.length) { st.g = n; _menuEntrar(); } }
    else { const items = grupos[st.g].items; if (n >= 1 && n <= items.length) { st.i = n - 1; _menuRender(); _menuEjecutar(); } }
  }
}, true);

// Con el mouse: un clic en un módulo lo abre; un clic en una opción la ejecuta.
document.addEventListener('click', e => {
  const op = e.target.closest('#menu-contenido .menu-op');
  if (!op) return;
  if (op.dataset.g !== undefined) { _menuEstado.g = +op.dataset.g; _menuEntrar(); }
  else if (op.dataset.i !== undefined) { _menuEstado.i = +op.dataset.i; _menuEjecutar(); }
});

// ─── BARRA DE TECLAS (abajo de todo) ────────────────────────────────────
function _keybarActualizar(){
  const bar = document.getElementById('keybar');
  if (!bar) return;
  const app = document.getElementById('app');
  const activa = _tecEsCompu() && !!app && getComputedStyle(app).display !== 'none';
  document.body.classList.toggle('con-keybar', activa);
  if (!activa) return;
  const form = _formCargaActivo();
  const k = (tecla, txt, clase) => `<span class="k${clase ? ' ' + clase : ''}"><kbd>${tecla}</kbd>${txt}</span>`;
  const ven = _venEnJuego();      // ventanas internas (js/ventanas.js)
  const html = _tecPanelActual() === 'menu'
    ? k('↑ ↓','Elegir') + k('Enter','Entrar') + k('0 - 9','Ir directo') + k('Fin','Volver') + k('F3','Buscar')
      + (ven ? k('F9','En ventana nueva') + k('Ctrl+1…8','Ir a una ventana') + k('F6','Siguiente ventana') : k('F9','Otra pestaña'))
    : k('Esc Esc','Menú principal') + k('Fin','Atrás') + k('Esc','Cerrar')
      + k('Enter','Campo siguiente', form ? '' : 'off') + k('F3','Buscar')
      + k('F8','Limpiar', form ? 'dest' : 'off') + k('F10','Grabar', form ? 'dest' : 'off')
      + (ven ? k('F9','Ventana nueva') + k('F6','Siguiente ventana') + k('F4','Cerrar ventana') : k('F9','Otra pestaña'));
  if (bar._html !== html) { bar.innerHTML = html; bar._html = html; }
}
setInterval(_keybarActualizar, 600);
