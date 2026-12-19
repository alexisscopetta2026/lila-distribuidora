/* ═══════════════════════════════════════════════════════════════════════
   VENTANAS INTERNAS — solo en la compu (en el celular no hace nada)
   ───────────────────────────────────────────────────────────────────────
   Dentro de UNA pestaña del navegador se trabaja con varias pantallas a la
   vez, como en el Eternum. Cada ventana es una copia completa de la app
   (un <iframe> con la misma página), así cada una tiene SUS datos cargados:
   dos remitos rápidos a la vez no se mezclan. Minimizar es solo esconderla.

   La pestaña de arriba es el "marco": muestra la barra de arriba, el menú
   principal, la barra de ventanas (abajo) y las ventanas. No muestra
   pantallas de trabajo: go('cobranza') en el marco abre (o trae al frente)
   una ventana.

   Teclas (en el marco y en cualquier ventana):
     Ctrl+1 … Ctrl+8 (o Alt+número) ... ir a esa ventana. Ctrl+9: la última.
     Ctrl+0 ............................ menú principal, sin cerrar nada.
     F6 / Mayús+F6 ..................... ventana siguiente / anterior.
     F9 ................................ esta pantalla en una ventana nueva.
     F4 ................................ cerrar la ventana (pregunta si hay
                                         datos sin guardar).
     Esc Esc ........................... menú principal (la ventana queda).
     Fin en la primera pantalla ........ cierra la ventana y vuelve al menú.

   Cada ventana tiene su propio historial EN MEMORIA (history.pushState y
   compañía): si usaran el del navegador, que es uno solo para toda la
   pestaña, "cerrar" en una ventana movería otra. El Atrás del navegador (o
   del mouse) va a la ventana que se está mirando.

   Lo de pestanas.js sigue valiendo: cada ventana tiene su dirección
   (#/remito/12), se avisan los cambios entre ventanas, se relee el saldo
   antes de grabar, la versión nueva espera y Salir cierra todo.
   ═══════════════════════════════════════════════════════════════════════ */

const _VEN_MAX = 8;
const _VEN_CACHE_MS = 3 * 60 * 1000;

// ¿Esta página es una ventana dentro del marco? (el nombre lo pone el marco
// y sobrevive si la ventana se recarga sola)
const _venDentro = (() => {
  try { return window !== window.top && /^lila-ventana-/.test(window.name) && !!window.top.location.href; }
  catch (e) { return false; }
})();
let _venMarcoOn = false;
function _venMarcoActivo(){ return _venMarcoOn && _pestActiva(); }
// ¿Hay ventanas en juego? (en el marco o en una ventana)
function _venEnJuego(){ return _venDentro || _venMarcoActivo(); }

// ─── HISTORIAL PROPIO (en memoria) ───────────────────────────────────────
// Reemplaza pushState / replaceState / back / forward / go / state de esta
// página por una pila propia. El popstate lo dispara esta misma pila.
let _venDespachando = false;
let _venHist = null;
function _venHistoriaPropia(alReflejar){
  const H = history, P = History.prototype;
  const realRep = P.replaceState.bind(H);
  const absoluta = u => u == null ? location.href : new URL(u, location.href).href;
  const copia = s => s == null ? null : structuredClone(s);
  const pila = [{st: copia(H.state?.ven ? null : H.state), url: location.href}];
  let i = 0;
  const reflejar = () => alReflejar ? alReflejar(pila[i]) : realRep(pila[i].st, '', pila[i].url);
  Object.defineProperty(H, 'state', {configurable: true, get: () => pila[i].st});
  H.pushState = (st, t, u) => {
    pila.splice(i + 1, Infinity, {st: copia(st), url: absoluta(u)});
    i = pila.length - 1;
    if (pila.length > 80) { pila.shift(); i--; }
    reflejar();
  };
  H.replaceState = (st, t, u) => { pila[i] = {st: copia(st), url: absoluta(u)}; reflejar(); };
  H.go = n => {
    const j = Math.max(0, Math.min(pila.length - 1, i + (Math.trunc(+n) || 0)));
    if (j === i) return;
    i = j; reflejar();
    const st = pila[i].st;
    setTimeout(() => {
      _venDespachando = true;
      try { window.dispatchEvent(new PopStateEvent('popstate', {state: st})); } finally { _venDespachando = false; }
    }, 0);
  };
  H.back = () => H.go(-1);
  H.forward = () => H.go(1);
  return {puedeAtras: () => i > 0, actual: () => pila[i]};
}

// ═══ DENTRO DE UNA VENTANA ═══════════════════════════════════════════════
let _venFoco = null;          // último lugar donde estuvo el cursor
let _venInicial = true;       // arrancando: puede usar lo que ya bajó el marco
if (_venDentro) {
  _venHist = _venHistoriaPropia(null);
  // Un popstate de verdad no debería llegar acá; si llega, que no lo vea la app.
  window.addEventListener('popstate', e => { if (!_venDespachando) e.stopImmediatePropagation(); }, true);
  document.addEventListener('focusin', e => { _venFoco = e.target; }, true);
}
// Las llama el marco (son funciones de esta ventana).
function _venSucio(){ try { return _pestDatosSinGuardar(); } catch (e) { return false; } }
function _venGrabando(){ try { return _pestEscribiendo > 0; } catch (e) { return false; } }
function _venOculta(){ return _venDentro && !window.frameElement?.classList.contains('on'); }
function _venPuedeAtras(){ return !!_venHist?.puedeAtras(); }
function _venRuta(){ try { _rutaSincronizar(); } catch (e) {} return location.hash.startsWith('#/') ? location.hash.slice(2) : ''; }
function _venAlMostrar(){
  try { if (_REFRESCO_HANDLERS[_navPanelActual]) ejecutarRefresco(false); } catch (e) {}
  const el = _venFoco;
  if (el && el.isConnected && el !== document.body && el.getClientRects().length) { try { el.focus({preventScroll: true}); } catch (e) {} }
  else { try { _focusActiveSearch(); } catch (e) {} }
}
// El marco pide esta pantalla y la ventana ya la mostraba: cambiar de solapa si hace falta.
function _venIr(ruta){
  const r = _rutaLeer(ruta);
  if (r?.sub && _navPanelActual === r.panel && _RUTA_SUBS[r.panel] && _rutaPanel(r.panel) !== ruta) _RUTA_SUBS[r.panel].tab(r.sub);
}
function _venListoYa(){
  window._venListo = true;
  // Si es la que se está mirando, el cursor va adentro (al abrirla, y después de F5).
  if (!_venOculta()) { try { window.focus(); } catch (e) {} }
  setTimeout(() => { _venInicial = false; }, 1500);
}

// ═══ EL MARCO ════════════════════════════════════════════════════════════
const _ven = {lista: [], activa: null, mru: [], sig: 1, firma: ''};
let _venMarcoHist = null;
const _venReal = {rep: null, push: null};

// Arranque después del login (lo llama entrarApp en vez de _rutaInicial).
// Devuelve false si no corresponde (celular): sigue lo de siempre.
function _venArrancar(){
  if (_venDentro) { _rutaInicial(); _venListoYa(); return true; }
  if (!_pestActiva()) return false;
  const hash = location.hash;
  if (!_venMarcoOn) { _venMarcoOn = true; _venArmar(); }
  go('menu');
  _venRestaurar();
  if (hash.startsWith('#/') && !/^#\/menu\/?$/.test(hash)) {
    if (_rutaLeer(hash)) _venAbrir(hash.slice(2));
    else toast('Esa dirección no existe: te dejo en el menú', 'warn', 5000);
  }
  return true;
}

function _venArmar(){
  // Historial: el de la pestaña queda con dos pasos fijos (base y guardia)
  // para que el Atrás del navegador no se vaya del sistema.
  const P = History.prototype;
  _venReal.rep = P.replaceState.bind(history);
  _venReal.push = P.pushState.bind(history);
  const estadoReal = Object.getOwnPropertyDescriptor(P, 'state').get.call(history);
  if (estadoReal?.ven !== 'g') { _venReal.rep({ven: 'base'}, '', location.href); _venReal.push({ven: 'g'}, '', location.href); }
  _venMarcoHist = _venHistoriaPropia(() => _venReflejar());
  window.addEventListener('popstate', _venPopstateReal, true);

  const area = document.createElement('div');
  area.id = 'ven-area';
  document.body.append(area);
  const barra = document.createElement('div');
  barra.id = 'ven-barra';
  barra.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  barra.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.menu) { _venMostrarMenu(); return; }
    const v = _ven.lista.find(x => x.id === +b.dataset.ven);
    if (!v) return;
    if (e.target.closest('.x')) _venCerrar(v); else _venActivar(v);
  });
  barra.addEventListener('auxclick', e => {
    const b = e.target.closest('button[data-ven]');
    if (b && e.button === 1) { e.preventDefault(); _venCerrar(_ven.lista.find(x => x.id === +b.dataset.ven)); }
  });
  document.body.append(barra);
  document.body.classList.add('ven-marco');
  setInterval(_venVigilar, 400);
}

// Atrás del navegador / del mouse, o una dirección escrita en la barra.
function _venPopstateReal(e){
  if (_venDespachando) return;
  e.stopImmediatePropagation();
  if (!_venMarcoActivo()) return;
  if (!e.state && location.hash.startsWith('#/')) {              // escrita a mano
    const ruta = location.hash.slice(2);
    _venReal.rep({ven: 'g'}, '', location.href);
    if (_rutaLeer(ruta)) _venAbrir(ruta); else { toast('Esa dirección no existe', 'warn'); _venReflejar(); }
    return;
  }
  _venReal.push({ven: 'g'}, '', location.href);                 // volver a poner la guardia
  const v = _ven.activa;
  if (v) {
    let w; try { w = v.ifr.contentWindow; } catch (x) {}
    if (w?._venPuedeAtras?.()) w.history.back(); else _venMostrarMenu();
  } else if (_venMarcoHist.puedeAtras()) history.back();
}

// Dirección y título de la pestaña: los de la ventana que se está mirando.
function _venReflejar(){
  if (!_venReal.rep) return;
  const v = _ven.activa;
  const url = v ? location.pathname + '#/' + v.ruta : (_venMarcoHist?.actual().url || location.href);
  try { _venReal.rep({ven: 'g'}, '', url); } catch (e) {}
  if (_venMarcoActivo()) document.title = (v ? _venTitulo(v) : 'Menú') + ' — Lila';
}

function _venTitulo(v){
  let t = '';
  try { t = _rutaTexto(v.ruta); } catch (e) {}
  return t || 'Ventana';
}
function _venPanelDe(ruta){
  const r = _rutaLeer(ruta);
  return !r ? null : r.det ? _RUTA_DET[r.det].panel : r.panel;
}

// Abre una pantalla: si ya hay una ventana con esa pantalla, la trae al
// frente; si no (o con nueva:true), abre otra.
function _venAbrir(ruta, o = {}){
  ruta = String(ruta || '').replace(/^#?\/?/, '');
  if (!ruta || /^menu\/?$/.test(ruta)) { _venMostrarMenu(); return null; }
  if (!o.nueva) {
    const v = _venBuscar(ruta);
    if (v) {
      _venActivar(v);
      try { v.ifr.contentWindow._venIr?.(ruta); } catch (e) {}
      return v;
    }
  }
  return _venCrear(ruta);
}
function _venBuscar(ruta){
  const igual = _ven.mru.find(v => v.ruta === ruta);
  if (igual) return igual;
  const r = _rutaLeer(ruta);
  if (!r || r.det) return null;                 // un remito, un cliente, un "nuevo": solo si es el mismo
  return _ven.mru.find(v => _venPanelDe(v.ruta) === r.panel) || null;
}

function _venCrear(ruta){
  if (_ven.lista.length >= _VEN_MAX) {
    toast(`Ya hay ${_VEN_MAX} ventanas abiertas: cerrá una con F4 para abrir otra`, 'warn', 5000);
    return null;
  }
  const id = _ven.sig++;
  const ifr = document.createElement('iframe');
  ifr.name = 'lila-ventana-' + id;
  ifr.title = 'Ventana ' + id;
  ifr.src = location.pathname + '#/' + ruta;
  const v = {id, ifr, ruta, sucio: false};
  document.getElementById('ven-area').append(ifr);
  _ven.lista.push(v);
  _venActivar(v);
  _venGuardar();
  return v;
}

// Muestra una ventana (o el menú, con v = null) y esconde las demás.
function _venActivar(v){
  const antes = _ven.activa;
  if (antes && antes !== v) antes.ifr.classList.remove('on');
  _ven.activa = v || null;
  document.body.classList.toggle('ven-con-ventana', !!v);
  if (v) {
    _ven.mru = [v, ..._ven.mru.filter(x => x !== v)];
    v.ifr.classList.add('on');
    try { if (_tecF3Abierto()) f3Cerrar(); } catch (e) {}
    try { if (document.getElementById('sidebar')?.classList.contains('open')) cerrarMenu(); } catch (e) {}
    try { v.ifr.focus(); v.ifr.contentWindow.focus(); } catch (e) {}
    try { if (antes !== v) v.ifr.contentWindow._venAlMostrar?.(); } catch (e) {}
  } else {
    try { actualizarBreadcrumb('menu'); actualizarVisibilidadBotonRefresco('menu'); } catch (e) {}
    document.getElementById('breadcrumb-bar')?.classList.remove('ven-espejo');
  }
  _venDibujarBarra();
  _venReflejar();
  _venEspejo();
}
function _venMostrarMenu(){
  _venActivar(null);
  if (_tecPanelActual() !== 'menu') go('menu');
  else _menuRender(true);
}

async function _venCerrar(v, o = {}){
  if (!v || !_ven.lista.includes(v)) return false;
  let w = null;
  try { w = v.ifr.contentWindow; } catch (e) {}
  if (!o.sinPreguntar && w) {
    if (w._venGrabando?.()) { toast('Esa ventana está grabando: esperá un momento', 'warn'); return false; }
    if (w._venSucio?.()) {
      if (_ven.activa !== v) _venActivar(v);
      const ok = await _confirmar(`"${_venTitulo(v)}" tiene datos cargados sin guardar. Si la cerrás, se pierden.`,
        {titulo: '¿Cerrar la ventana?', textoOk: 'Cerrar sin guardar (S)', textoCancelar: 'No cerrar (N)', peligro: true, enterCancela: true});
      if (!ok) { if (_ven.lista.includes(v)) _venActivar(v); return false; }
    }
  }
  if (!_ven.lista.includes(v)) return false;
  const eraActiva = _ven.activa === v;
  v.ifr.remove();
  _ven.lista = _ven.lista.filter(x => x !== v);
  _ven.mru = _ven.mru.filter(x => x !== v);
  if (eraActiva) {
    if (o.alMenu || !_ven.mru.length) _venMostrarMenu();
    else _venActivar(_ven.mru[0]);
  } else _venDibujarBarra();
  _venGuardar();
  return true;
}
// Fin en la primera pantalla de una ventana: la cierra (ya preguntó si
// había algo sin guardar) y vuelve al menú, en el submenú de esa pantalla.
function _venCerrarDesde(win, p){
  const v = _ven.lista.find(x => { try { return x.ifr.contentWindow === win; } catch (e) { return false; } });
  if (v) _venCerrar(v, {sinPreguntar: true, alMenu: true});
  _menuIrAGrupoDe(p);
}
function _venCerrarTodas(){
  _ven.lista.forEach(v => v.ifr.remove());
  _ven.lista = []; _ven.mru = []; _ven.activa = null;
  document.body.classList.remove('ven-con-ventana');
  _venOlvidar();
  _venCacheMapa.clear();
  _venDibujarBarra();
}
// Cuántas ventanas tienen datos sin guardar (0 si no hay marco).
function _venSucias(){
  if (!_venMarcoOn) return 0;
  return _ven.lista.filter(v => { try { return v.ifr.contentWindow._venSucio(); } catch (e) { return false; } }).length;
}
function _venAlgunaOcupada(){
  if (!_venMarcoOn) return false;
  return _ven.lista.some(v => { try { return v.ifr.contentWindow._pestOcupado(); } catch (e) { return false; } });
}

function _venSiguiente(d){
  const L = _ven.lista;
  if (!L.length) { toast('No hay ventanas abiertas: elegí una opción del menú', 'warn'); return; }
  if (!_ven.activa) { _venActivar(_ven.mru[0] || L[0]); return; }
  const i = L.indexOf(_ven.activa);
  _venActivar(L[(i + d + L.length) % L.length]);
}

// F9: la pantalla que se está mirando, en una ventana nueva. En el menú: la
// opción elegida.
function _venF9(){
  const v = _ven.activa;
  let ruta = '';
  if (v) { try { ruta = v.ifr.contentWindow._venRuta() || v.ruta; } catch (e) { ruta = v.ruta; } }
  else {
    const g = _menuGrupos()[_menuEstado.g];
    ruta = !g?.items ? 'dashboard' : _menuEstado.nivel === 'items' ? g.items[_menuEstado.i]?.ruta || '' : '';
  }
  if (!ruta) { toast('Elegí una opción del menú y apretá F9 para abrirla en una ventana nueva', 'warn'); return; }
  _venAbrir(ruta, {nueva: true});
}

// Las teclas de ventanas. Las llama el marco y cada ventana (en ese orden de
// prioridad: antes que cualquier otra tecla). true = la usó.
function _venTecla(e){
  if (!_venMarcoActivo() || document.getElementById('_conf-popup')) return false;
  const dig = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
  if (dig && e.ctrlKey !== e.altKey && !e.shiftKey && !e.metaKey) {   // Ctrl+n o Alt+n (Ctrl+Alt = AltGr: no)
    if (e.repeat) return true;
    const n = +dig[1];
    if (n === 0) { _venMostrarMenu(); return true; }
    const v = n === 9 ? _ven.lista[_ven.lista.length - 1] : _ven.lista[n - 1];
    if (v) _venActivar(v); else toast(_ven.lista.length ? `No hay ventana ${n}: hay ${_ven.lista.length}` : 'No hay ventanas abiertas', 'warn');
    return true;
  }
  if (e.ctrlKey || e.altKey || e.metaKey) return false;
  if (e.key === 'F6') { if (!e.repeat) _venSiguiente(e.shiftKey ? -1 : 1); return true; }
  if (e.shiftKey) return false;
  if (e.key === 'F4') {
    if (!e.repeat) { if (_ven.activa) _venCerrar(_ven.activa); else toast('F4 cierra la ventana que estás mirando: ahora estás en el menú', 'warn'); }
    return true;
  }
  if (e.key === 'F9') { if (!e.repeat) _venF9(); return true; }
  return false;
}
window.addEventListener('keydown', e => {
  let usada = false;
  try { usada = _venDentro ? window.top._venTecla(e) : _venTecla(e); } catch (x) {}
  if (usada) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

// Clics: barra lateral → ventana; Ctrl+clic en cualquier link → ventana nueva;
// en el menú, la columna de ventanas abiertas.
document.addEventListener('click', e => {
  if (e.button !== 0 || !_venEnJuego()) return;
  const marco = _venDentro ? window.top : window;
  const op = e.target.closest?.('#menu-contenido .menu-op[data-ven]');
  if (op && !_venDentro) {
    e.preventDefault(); e.stopImmediatePropagation();
    const v = _ven.lista.find(x => x.id === +op.dataset.ven);
    if (v) _venActivar(v);
    return;
  }
  const a = e.target.closest?.('a[href^="#/"]');
  if (a && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
    e.preventDefault(); e.stopImmediatePropagation();
    marco._venAbrir(a.getAttribute('href'), {nueva: true});
    return;
  }
  if (_venDentro || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const b = e.target.closest?.('#sidebar .sidebar-item, #sidebar .sidebar-dash');
  const ruta = b && _rutaDeItem(b);
  if (!ruta) return;
  e.preventDefault(); e.stopImmediatePropagation();
  cerrarMenu();
  _venAbrir(ruta);
}, true);

// Lo llama go() antes de hacer nada. true = ya está (no seguir).
function _venAntesDeGo(p){
  if (_venDentro) {
    if (p !== 'menu') return false;
    try { window.top._venMostrarMenu(); } catch (e) {}
    return true;
  }
  if (!_venMarcoActivo()) return false;
  if (p === 'menu') { _venActivar(null); return false; }
  if (!document.getElementById('p-' + p) || _RUTA_NO.includes(p)) return true;
  const S = _RUTA_SUBS[p], sub = S?.pend?.();
  _venAbrir((_RUTA_SLUG[p] || p) + (sub ? '/' + sub : ''));
  return true;
}

// F3 en el menú: el resultado se abre en una ventana (una libre de esa
// pantalla, o una nueva).
function _venF3(tipo, id){
  const ruta = {cliente: 'clientes', producto: 'productos', remito: 'remitos'}[tipo];
  if (!ruta) return;
  let v = _ven.mru.find(x => _venPanelDe(x.ruta) === _venPanelDe(ruta) && !(() => { try { return x.ifr.contentWindow._venSucio(); } catch (e) { return true; } })());
  if (v) _venActivar(v); else v = _venCrear(ruta);
  if (v) _venCuandoListo(v, w => w.f3Seleccionar(tipo, id));
}
function _venCuandoListo(v, fn){
  const hasta = Date.now() + 30000;
  const mirar = () => {
    if (!_ven.lista.includes(v)) return;
    let w; try { w = v.ifr.contentWindow; } catch (e) {}
    if (w?._venListo) { try { fn(w); } catch (e) { console.error('[ventanas]', e); } return; }
    if (Date.now() < hasta) setTimeout(mirar, 150);
  };
  mirar();
}

// ─── Barra de ventanas y menú ───
function _venDibujarBarra(){
  const barra = document.getElementById('ven-barra');
  if (!barra) return;
  const n = _ven.lista.length;
  barra.innerHTML =
    `<button data-menu="1" class="ven-menu${_ven.activa ? '' : ' on'}" title="Menú principal (Ctrl+0 o Esc Esc)">🏠 Menú</button>`
    + _ven.lista.map((v, i) => {
        const t = _venTitulo(v);
        return `<button data-ven="${v.id}" class="${v === _ven.activa ? 'on' : ''}" title="${esc(t)} — Ctrl+${i + 1}">`
          + `<kbd>${i < 8 ? 'Ctrl+' + (i + 1) : ''}</kbd><span class="t">${esc(t)}</span>`
          + (v.sucio ? '<span class="s" title="Tiene datos sin guardar">●</span>' : '')
          + '<span class="x" title="Cerrar (F4)">×</span></button>';
      }).join('')
    + `<span class="ven-info">${n ? `${n} de ${_VEN_MAX}` : 'Sin ventanas'} · F6 siguiente · F9 nueva · F4 cerrar</span>`;
}
// La columna "Ventanas abiertas" del menú principal (la arma _menuRender).
function _venColumnaMenu(){
  if (!_venMarcoActivo() || !_ven.lista.length) return '';
  const ops = _ven.lista.map((v, i) =>
    `<div class="menu-op" data-ven="${v.id}"><span class="num">Ctrl+${i + 1}</span><span class="txt">${esc(_venTitulo(v))}</span>`
    + (v.sucio ? '<span class="ven-s" title="Tiene datos sin guardar">●</span>' : '') + '</div>').join('');
  return `<div class="menu-col menu-ven"><div class="menu-tit">VENTANAS ABIERTAS</div>${ops}`
    + '<div class="menu-vacio">Ctrl+número o F6 para ir · F4 cierra la que estás mirando</div></div>';
}

// Cada 400 ms: qué muestra cada ventana y si tiene algo sin guardar.
function _venVigilar(){
  if (!_venMarcoActivo()) return;
  for (const v of _ven.lista) {
    try {
      const w = v.ifr.contentWindow, h = w.location.hash;
      if (h.startsWith('#/') && w._venListo) v.ruta = h.slice(2);
      v.sucio = !!w._venSucio?.();
    } catch (e) {}
  }
  const firma = JSON.stringify([_ven.activa?.id, _ven.lista.map(v => [v.id, v.ruta, v.sucio, _venTitulo(v)])]);
  if (firma !== _ven.firma) {
    _ven.firma = firma;
    _venDibujarBarra(); _venGuardar(); _venReflejar();
    if (!_ven.activa && _tecPanelActual() === 'menu') _menuRender(false);
  }
  _venEspejo();
}
// Arriba se ve la ubicación y el botón 🔄 de la ventana que se está mirando.
function _venEspejo(){
  const v = _ven.activa;
  if (!v) return;
  let d;
  try { d = v.ifr.contentWindow.document; } catch (e) { return; }
  const bc = document.getElementById('breadcrumb-bar'), bcV = d.getElementById('breadcrumb-bar');
  if (bc && bcV && bc.innerHTML !== bcV.innerHTML) bc.innerHTML = bcV.innerHTML;
  bc?.classList.add('ven-espejo');
  const wrap = document.getElementById('refresco-wrap'), wrapV = d.getElementById('refresco-wrap');
  if (wrap && wrapV) wrap.style.display = wrapV.style.display;
  const m = document.getElementById('refresco-marca'), mV = d.getElementById('refresco-marca');
  if (m && mV && m.textContent !== mV.textContent) m.textContent = mV.textContent;
  document.getElementById('btn-refresco')?.classList.toggle('girando', !!d.getElementById('btn-refresco')?.classList.contains('girando'));
}

// ─── Volver a abrir las mismas ventanas con F5 ───
// Se guarda por pestaña (window.name no pasa a una pestaña nueva).
function _venClave(){
  if (!/^lila-p-/.test(window.name)) window.name = 'lila-p-' + Math.random().toString(36).slice(2);
  return 'lila-ventanas:' + window.name;
}
function _venGuardar(){
  if (!_venMarcoOn) return;
  try { sessionStorage.setItem(_venClave(), JSON.stringify({rutas: _ven.lista.map(v => v.ruta), activa: _ven.lista.indexOf(_ven.activa)})); } catch (e) {}
}
function _venOlvidar(){ try { sessionStorage.removeItem(_venClave()); } catch (e) {} }
function _venRestaurar(){
  let d = null;
  try { d = JSON.parse(sessionStorage.getItem(_venClave()) || 'null'); } catch (e) {}
  if (!d?.rutas?.length || _ven.lista.length) return;
  const vs = d.rutas.slice(0, _VEN_MAX).filter(r => _rutaLeer(r)).map(r => _venCrear(r)).filter(Boolean);
  const a = vs[d.activa];
  if (a) _venActivar(a); else _venMostrarMenu();
}

// ─── Lo que ya bajó una ventana sirve para abrir otra al toque ───
// Las lecturas de la base quedan guardadas en el marco unos minutos. Una
// ventana nueva las usa SOLO mientras arranca; cualquier grabación (de
// cualquier ventana o pestaña) borra lo guardado de esa tabla.
const _venCacheMapa = new Map();
function _venCacheClave(url, init){
  const h = new Headers(init?.headers || {});
  return [String(url?.url || url), h.get('accept'), h.get('range'), h.get('prefer')].join('|');
}
// En el marco (los objetos se crean acá, no en la ventana, que puede cerrarse).
function _venCachePoner(clave, tabla, cuerpo, status, statusText, headers){
  if (_venDentro || !_pestActiva()) return;
  _venCacheMapa.set(clave, {tabla, cuerpo, status, statusText, headers, t: Date.now()});
}
function _venCacheSacar(clave){
  const x = _venCacheMapa.get(clave);
  if (!x) return null;
  if (Date.now() - x.t > _VEN_CACHE_MS) { _venCacheMapa.delete(clave); return null; }
  return x;
}
function _venCacheBorrar(tabla){
  for (const [k, x] of _venCacheMapa) if (x.tabla === tabla || _PEST_MISMA[x.tabla] === tabla) _venCacheMapa.delete(k);
}
// Dónde se guardan: en el marco. También lo que baja el marco al entrar,
// antes de que haya ventanas (así la primera abre rápido).
function _venMarcoVentana(){
  if (_venDentro) { try { return window.top; } catch (e) { return null; } }
  return _pestActiva() ? window : null;
}
// Las usa _pestFetch (pestanas.js).
function _venCacheLeer(url, init){
  if (!_venDentro || !_venInicial) return null;
  let x = null;
  try { x = window.top._venCacheSacar(_venCacheClave(url, init)); } catch (e) {}
  if (!x) return null;
  return new Response(x.cuerpo, {status: x.status, statusText: x.statusText, headers: JSON.parse(x.headers)});
}
function _venCacheGuardar(tabla, url, init, r){
  const M = _venMarcoVentana();
  if (!M || !r.ok) return;
  const clave = _venCacheClave(url, init), headers = JSON.stringify([...r.headers]), {status, statusText} = r;
  r.clone().text().then(cuerpo => { try { M._venCachePoner(clave, tabla, cuerpo, status, statusText, headers); } catch (e) {} }).catch(() => {});
}
function _venCacheOlvidar(tabla){
  const M = _venMarcoVentana();
  try { M?._venCacheBorrar(tabla); } catch (e) {}
}
