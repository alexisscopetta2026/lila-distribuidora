/* ═══════════════════════════════════════════════════════════════════════
   VARIAS PESTAÑAS A LA VEZ — solo en la compu (en el celular no hace nada)
   ───────────────────────────────────────────────────────────────────────
   1) Cada pantalla tiene su dirección (#/cobranza, #/remito/1234...): F5
      vuelve a la misma pantalla y clic derecho / Ctrl+clic / ruedita la abren
      en otra pestaña. F9 abre la pantalla actual en una ventana nueva.
   2) Al grabar, la pestaña avisa QUÉ tablas cambiaron y las otras recargan
      solo eso, sin tocar un formulario que se esté cargando.
   3) Login y "Salir" valen para todas las pestañas de este navegador.
   4) Una versión nueva de la app espera a que no haya nada sin guardar.

   En la compu todo esto corre dentro de cada VENTANA INTERNA (ventanas.js):
   cada ventana es una copia de la app, y los avisos van de una a otra.

   _pestActiva() (app.js) dice si todo esto corre. Clientes, proveedores y
   productos van en la dirección por CÓDIGO, nunca por id (ver buscarEnt).
   ═══════════════════════════════════════════════════════════════════════ */

// ─── 1) DIRECCIONES ─────────────────────────────────────────────────────
// Pantallas cuyo nombre en la dirección es distinto del nombre interno.
const _RUTA_SLUG = {'maestro-proveedores':'proveedores', 'dash':'dashboard'};
// Pantallas del celular: no tienen dirección en la compu.
const _RUTA_NO = ['vendedor-home','pedido-movil','cobranza-hoy','nc-movil'];
// Pantallas con solapas: prefijo de setBreadcrumbSub y casillero de cada solapa.
// pend: la solapa pedida justo antes de go() (la usa el marco de ventanas).
const _RUTA_SUBS = {
  'informes':       {prefix:'inf',  sec:'inf-sec-', ir:t => { _pendingInfTab = t; }, tab:t => infTab(t), pend:() => { const t = _pendingInfTab; _pendingInfTab = null; return t; }},
  'contabilidad':   {prefix:'cont', sec:'cont-',    ir:t => { _pendingContTab = t; }, tab:t => contTab(t), pend:() => { const t = _pendingContTab; _pendingContTab = null; return t; }},
  'tesoreria':      {prefix:'teso', sec:'tp-',      ir:t => { _tesoTabActual = t; }, tab:t => tesoTab(t), pend:() => _tesoTabActual},
  'listas-precios': {prefix:'lp',   sec:'lp-sec-',  ir:t => { _pendingLpTab = t; }, tab:t => lpTab(t), pend:() => { const t = _pendingLpTab; _pendingLpTab = null; return t; }},
};
// Datos puntuales: pantalla de fondo, y cómo se abre.
const _RUTA_DET = {
  remito:    {panel:'remitos', nombre:'Remito', abrir:id => verRemito(+id), hay:id => _remitos.some(x => x.id === +id)},
  pedido:    {panel:'pedidos', nombre:'Pedido', nuevo:() => abrirPedido(), abrir:id => verPedido(+id), hay:id => _pedidos.some(x => x.id === +id)},
  nc:        {panel:'nc', nombre:'Nota de crédito', nuevo:() => abrirNC()},
  nd:        {panel:'nc', nombre:'Nota de débito', nuevo:() => abrirND()},
  cliente:   {panel:'cuentas', nombre:'Cliente', cc:true, lista:() => _clientes, abrir:id => histCliente(id)},
  proveedor: {panel:'maestro-proveedores', nombre:'Proveedor', cc:true, lista:() => _proveedores, abrir:id => histProveedor(id)},
  producto:  {panel:'productos', nombre:'Producto', lista:() => _productos, abrir:id => editarProducto(id)},
};

const _rutaSub = {};       // pantalla → solapa elegida
let _rutaDet = null;       // dato abierto en una ventana: {modal, ruta}

function _rutaPanel(p){
  const sub = p === 'tesoreria' ? _tesoTabActual : _rutaSub[p];
  return (_RUTA_SLUG[p] || p) + (_RUTA_SUBS[p] && sub ? '/' + sub : '');
}
// Dirección que corresponde a un paso del historial. Completa el paso con lo
// necesario para volver a él (F5, Adelante). En el celular: la de siempre.
function _rutaParaEstado(st){
  if (!_pestActiva()) return location.pathname;
  if (st.type !== 'panel') st.panel = _navPanelActual;
  st.ruta = st.type === 'modal' && _rutaDet?.modal === st.modalId && _rutaDet.ruta ? _rutaDet.ruta : _rutaPanel(st.panel);
  queueMicrotask(_rutaTitulo);
  return location.pathname + '#/' + st.ruta;
}
function _rutaTitulo(){
  if (!_pestActiva()) return;
  if (typeof _venMarcoActivo === 'function' && _venMarcoActivo()) { _venReflejar(); return; }   // el título es el de la ventana a la vista
  document.title = (_rutaTexto(history.state?.ruta) || 'Menú') + ' — Lila';
}
// Nombre de una pantalla para el título y la barra de ventanas
// ("Remito rápido", "Cta. cte. LO DE MARY", "Gerencial · Informes").
function _rutaTexto(ruta){
  const r = _rutaLeer(ruta || '');
  let t = '';
  if (r?.det) {
    const D = _RUTA_DET[r.det];
    if (r.nuevo) t = 'Nuevo: ' + D.nombre.toLowerCase();
    else if (D.lista) { const x = _rutaEntidad(D, r.arg).x; t = x ? (D.cc ? 'Cta. cte. ' : '') + x.nombre : D.nombre; }
    else t = D.nombre + ' ' + r.arg;
  } else if (r && r.panel !== 'menu') {
    t = _BC_PANELES[r.panel]?.label || '';
    const sub = r.sub && _BC_SUB[_RUTA_SUBS[r.panel].prefix + ':' + r.sub];
    if (sub) t = sub.label + ' · ' + t;
  }
  return t;
}

// Dirección de un cliente / proveedor / producto: por código. Si no tiene, o
// hay otro con el mismo, "id-<n>" (explícito, para no confundirlo con un código).
const _rutaCods = new WeakMap();
function _rutaEnt(tipo, x){
  const lista = _RUTA_DET[tipo].lista();
  let c = _rutaCods.get(lista);
  if (!c || c.n !== lista.length) {
    c = {n:lista.length, m:new Map()};
    lista.forEach(e => { const k = _codNorm(codEnt(e)); if (k) c.m.set(k, (c.m.get(k) || 0) + 1); });
    _rutaCods.set(lista, c);
  }
  const cod = codEnt(x);
  return tipo + '/' + (cod && c.m.get(_codNorm(cod)) === 1 ? encodeURIComponent(cod) : 'id-' + x.id);
}
function _rutaEntidad(D, arg){
  const id = /^id-(\d+)$/.exec(arg);
  if (id) return {x:D.lista().find(e => e.id === +id[1])};
  const k = _codNorm(arg), r = D.lista().filter(e => codEnt(e) !== '' && _codNorm(codEnt(e)) === k);
  return r.length > 1 ? {repetido:true} : {x:r[0]};
}

// Texto de la dirección → {panel, sub} o {det, arg / nuevo}. null si no existe.
function _rutaLeer(txt){
  let partes;
  try { partes = String(txt).replace(/^#?\/?/, '').split('/').filter(Boolean).map(decodeURIComponent); } catch (e) { return null; }
  const [a, b] = partes;
  if (!a) return null;
  const D = Object.hasOwn(_RUTA_DET, a) ? _RUTA_DET[a] : null;
  if (D) {
    if (D.nuevo && /^nuev[oa]$/.test(b || '')) return {det:a, nuevo:true};
    return D.abrir && b ? {det:a, arg:b} : null;
  }
  const panel = Object.keys(_RUTA_SLUG).find(k => _RUTA_SLUG[k] === a) || a;
  if (_RUTA_NO.includes(panel) || !document.getElementById('p-' + panel)?.classList.contains('panel')) return null;
  const S = _RUTA_SUBS[panel];
  return {panel, sub: S && b && document.getElementById(S.sec + b) ? b : null};
}
// Abre la ventana de un dato encima de la pantalla actual. false si no está.
function _rutaAbrirDet(r){
  const D = _RUTA_DET[r.det];
  if (r.nuevo) { D.nuevo(); return true; }
  if (D.lista) {
    const {x, repetido} = _rutaEntidad(D, r.arg);
    if (x) { D.abrir(x.id); return true; }
    toast(repetido ? `Hay más de un ${D.nombre.toLowerCase()} con el código ${r.arg}: elegilo de la lista` : `No hay ningún ${D.nombre.toLowerCase()} con el código ${r.arg}`, 'warn', 5000);
    return false;
  }
  if (D.hay(r.arg)) { D.abrir(r.arg); return true; }
  toast(`No encontré ${D.nombre.toLowerCase()} ${r.arg}`, 'warn', 5000);
  return false;
}

// Primera pantalla al entrar: la de la dirección, o el menú.
function _rutaInicial(){
  if (!_pestActiva() || !location.hash.startsWith('#/')) { go('menu'); return; }
  const r = _rutaLeer(location.hash), st = history.state;
  if (!r) { toast('Esa dirección no existe: te dejo en el menú', 'warn', 5000); go('menu'); return; }
  if (!r.det) { if (r.sub) _RUTA_SUBS[r.panel].ir(r.sub); go(r.panel); return; }
  // F5 con una ventana abierta: la misma pantalla de fondo, y la ventana
  // reemplaza su propio paso del historial en vez de agregar otro.
  if (st?.type === 'modal' && st.panel && '#/' + st.ruta === location.hash && _rutaLeer(_rutaPanel(st.panel))) {
    _navInicializado = true;
    go(st.panel, {fromPop:true});
    _navReemplazar = true;
    if (!_rutaAbrirDet(r)) { _navReemplazar = false; _rutaSincronizar(); }
    return;
  }
  go(_RUTA_DET[r.det].panel);
  _rutaAbrirDet(r);
}

// La llaman verRemito, histCliente, abrirPedido... justo antes de mostrar su ventana.
function _rutaDetalle(modal, ruta){
  if (!_pestActiva()) return;
  _rutaDet = ruta ? {modal, ruta} : null;
  if (document.getElementById(modal)?.classList.contains('on')) _rutaSincronizar();   // ya estaba abierta: cambió lo que muestra
}
function _rutaAlCerrarModal(modal){ if (_rutaDet?.modal === modal) _rutaDet = null; }
// La llama setBreadcrumbSub: cambió la solapa.
function _rutaAlCambiarSub(prefix, key){
  const p = Object.keys(_RUTA_SUBS).find(k => _RUTA_SUBS[k].prefix === prefix);
  if (!p) return;
  _rutaSub[p] = key;
  if (_navPanelActual === p && history.state?.type === 'panel' && history.state.panel === p) _rutaSincronizar();
}
// Deja el paso actual del historial igual a lo que se ve. Hace falta porque
// "cerrar una ventana" (history.back) llega tarde si enseguida se cambió de pantalla.
function _rutaSincronizar(){
  if (!_pestActiva() || _navConsumosPropios > 0 || !_navPanelActual) return;
  const m = _tecModalArriba();
  const st = _tecF3Abierto() ? {type:'f3'} : m ? {type:'modal', modalId:m.id} : {type:'panel', panel:_navPanelActual};
  const url = _rutaParaEstado(st), h = history.state || {};
  if (h.type !== st.type || h.panel !== st.panel || h.ruta !== st.ruta || h.modalId !== st.modalId || location.hash !== '#/' + st.ruta) history.replaceState(st, '', url);
}
// Atrás / Adelante del navegador, después de lo que ya hace app.js.
function _rutaAlVolver(st){
  if (!_pestActiva() || !st) return;
  const r = _rutaLeer(st.ruta || '');
  if (r?.sub && _RUTA_SUBS[r.panel] && _rutaPanel(r.panel) !== st.ruta) _RUTA_SUBS[r.panel].tab(r.sub);
  if (st.type === 'modal' && r?.det) _rutaAbrirDet(r);
}
// Antes de que go() arme la pantalla a la que se vuelve: con qué solapa.
function _rutaAntesDeVolver(st){
  if (!_pestActiva() || !st?.ruta) return;
  const r = _rutaLeer(st.ruta);
  if (r?.sub) _RUTA_SUBS[r.panel].ir(r.sub);
}
// El usuario escribió otra dirección en la barra del navegador.
function _rutaEsDeLaBarra(st){ return !st && _pestActiva() && location.hash.startsWith('#/'); }
async function _rutaDesdeBarra(){
  const r = _rutaLeer(location.hash);
  await new Promise(res => setTimeout(res, 10));
  if (!r) { toast('Esa dirección no existe', 'warn'); _rutaSincronizar(); return; }
  if (!(await _tecPuedeSalir())) { _rutaSincronizar(); return; }
  _navDesdePopstate = true;          // cerrar lo abierto sin mover el historial
  _tecCerrarCapas();
  await new Promise(res => setTimeout(res, 10));
  _navDesdePopstate = false;
  if (r.sub) _RUTA_SUBS[r.panel].ir(r.sub);
  go(r.det ? _RUTA_DET[r.det].panel : r.panel, {fromPop:true});
  _rutaSincronizar();
  if (r.det) _rutaAbrirDet(r);
}

// ─── LINKS (clic derecho → abrir en otra pestaña, Ctrl+clic, ruedita) ───
// En los listados: lk('remito/12','R-0012'). En el celular devuelve el texto solo.
function lk(ruta, html){
  return _pestActiva() ? `<a class="lk" href="#/${esc(ruta)}" tabindex="-1">${html}</a>` : html;
}
function _rutaDeItem(b){ return b.dataset.ruta || (b.dataset.p && !_RUTA_NO.includes(b.dataset.p) ? (_RUTA_SLUG[b.dataset.p] || b.dataset.p) : ''); }
// Las opciones de la barra lateral pasan de botón a link (mismo aspecto y mismo clic).
function _rutaLinksBarra(){
  if (!_pestActiva()) return;
  document.querySelectorAll('#sidebar button.sidebar-item, #sidebar button.sidebar-dash').forEach(b => {
    const ruta = _rutaDeItem(b);
    if (!ruta) return;
    const a = document.createElement('a');
    for (const at of b.attributes) a.setAttribute(at.name, at.value);
    a.href = '#/' + ruta;
    a.append(...b.childNodes);
    b.replaceWith(a);
  });
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || e.button !== 0) return;
  if (e.ctrlKey || e.metaKey || e.shiftKey) { e.stopPropagation(); return; }   // lo abre el navegador en otra pestaña
  e.preventDefault();
  if (!a.classList.contains('lk')) return;                                      // menú y barra: su propio clic
  e.stopPropagation();
  const r = _rutaLeer(a.getAttribute('href'));
  if (r?.det) _rutaAbrirDet(r);
}, true);

// F9: la pantalla actual en otra pestaña (sin lo que se esté cargando).
// Con ventanas internas, F9 abre una ventana nueva (ventanas.js) y esto no corre.
document.addEventListener('keydown', e => {
  if (e.key !== 'F9' || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || !_pestActiva() || _venEnJuego()) return;
  e.preventDefault();
  if (e.repeat) return;
  _rutaSincronizar();
  window.open(location.href, '_blank', 'noopener');
});

// ─── 2) AVISOS ENTRE PESTAÑAS ───────────────────────────────────────────
// Tabla de la base → cómo recargarla, y cómo leer/reponer lo que hay en
// memoria (si la recarga falla, quedan los datos que había).
const _PEST_TABLAS = {
  clientes:              {cargar:() => cargarClientes(),      ver:() => [_clientesTodos, _clientes], poner:v => { [_clientesTodos, _clientes] = v; }},
  productos:             {cargar:() => cargarProductos(),     ver:() => _productos,    poner:v => { _productos = v; }},
  pedidos:               {cargar:() => cargarPedidos(),       ver:() => [_pedidosTodos, _pedidos], poner:v => { [_pedidosTodos, _pedidos] = v; }},
  remitos:               {cargar:() => cargarRemitos(),       ver:() => _remitos,      poner:v => { _remitos = v; }},
  cobros:                {cargar:() => cargarCobros(),        ver:() => _cobros,       poner:v => { _cobros = v; }},
  cargas:                {cargar:() => cargarCargas(),        ver:() => _cargas,       poner:v => { _cargas = v; }},
  gastos:                {cargar:() => cargarGastos(),        ver:() => _gastos,       poner:v => { _gastos = v; }},
  gastos_reparto:        {cargar:() => cargarGastosReparto(), ver:() => _gastosReparto, poner:v => { _gastosReparto = v; }},
  proveedores:           {cargar:() => cargarProveedores(),   ver:() => _proveedores,  poner:v => { _proveedores = v; }},
  zonas:                 {cargar:() => cargarZonas(),         ver:() => _zonas,        poner:v => { _zonas = v; }},
  comprobantes_compras:  {cargar:() => cargarComprobantes(),  ver:() => _comprobantes, poner:v => { _comprobantes = v; }},
  listas_precios:        {cargar:() => cargarListasPrecios(), ver:() => _listasPrecios, poner:v => { _listasPrecios = v; }},
  notas_credito:         {cargar:() => cargarNCs(),           ver:() => _ncs,          poner:v => { _ncs = v; }},
  cheques:               {cargar:() => cargarCheques(),       ver:() => _cheques,      poner:v => { _cheques = v; }},
  pagos_proveedores:     {cargar:() => cargarPagosProv(),     ver:() => _pagosProv,    poner:v => { _pagosProv = v; }},
  movimientos_bancarios: {cargar:() => cargarMovBanc(),       ver:() => _movBanc,      poner:v => { _movBanc = v; }},
  hoja_ruta:             {cargar:() => cargarHojaRutaTodas(), ver:() => _hojaRutaTodas, poner:v => { _hojaRutaTodas = v; }},
};
const _PEST_MISMA = {lista_precios_items:'listas_precios'};

// Cómo se redibuja cada pantalla con lo que hay en memoria (conserva filtros y
// página). Las que no figuran (formularios, informes que se piden con un
// botón) no se redibujan: ya usan los datos nuevos en la próxima consulta.
const _PEST_DIBUJAR = {
  'dash':() => renderDash(), 'pedidos':() => renderPedidos(), 'clientes':() => renderClientes(),
  'productos':() => renderProductos(), 'maestro-proveedores':() => renderProveedores(), 'remitos':() => renderRemitos(),
  'cuentas':() => renderCC(), 'nc':() => renderNCs(), 'zonas':() => renderZonas(), 'compras':() => renderComprobantes(),
  'cheques':() => renderChequesCartera(), 'rendicion':() => renderRendicion(), 'saldos-zona':() => renderSaldosZona(),
  'carga':() => document.getElementById('carga-vista-nueva')?.style.display === 'none' ? renderCargas() : ejecutarRefresco(false),
  'contabilidad':() => { if (_rutaSub.contabilidad === 'gastos') renderGastos(); },
  'listas-precios':() => { const t = _rutaSub['listas-precios']; if (t === 'listas') lpRenderListas(); else if (t === 'clientes') lpRenderClientes(); },
  'tesoreria':() => ({cobros:renderTesCobros, pagos:renderTesPagos, caja:renderTesCaja, concil:renderTesConcil})[_tesoTabActual]?.(),
};

const _pestCanal = 'BroadcastChannel' in window ? new BroadcastChannel('lila-pestanas') : null;
function _pestDecir(msg){ try { _pestCanal?.postMessage(msg); } catch (e) { console.error('[pestañas]', e); } }

// Todas las escrituras pasan por el fetch de Supabase (_sbFetch, app.js), así
// que no hay que acordarse de avisar en cada pantalla que graba.
const _pestPorAvisar = new Set();
let _pestAvisoTimer = null, _pestUltEscritura = 0, _pestEscribiendo = 0;
const _pestFallo = {};          // tabla → cuándo falló su última lectura
function _pestAvisar(){
  clearTimeout(_pestAvisoTimer);
  if (!_pestPorAvisar.size) return;
  _pestDecir({t:'cambio', tablas:[..._pestPorAvisar]});
  _pestPorAvisar.clear();
}
async function _pestFetch(url, init){
  const tabla = /\/rest\/v1\/([a-z_]+)(?:\?|$)/.exec(String(url?.url || url))?.[1];
  const escribe = !!tabla && !/^(GET|HEAD)$/i.test(init?.method || 'GET');
  const lee = !!tabla && /^GET$/i.test(init?.method || 'GET');
  if (lee) { const guardada = _venCacheLeer(url, init); if (guardada) return guardada; }   // ventana que recién se abre
  if (escribe) { _pestEscribiendo++; _pestUltEscritura = Date.now(); }
  try {
    const r = await fetch(url, init);
    if (lee && r.ok) _venCacheGuardar(tabla, url, init, r);
    if (escribe) _venCacheOlvidar(tabla);
    if (escribe && r.ok) {
      _pestPorAvisar.add(_PEST_MISMA[tabla] || tabla);
      clearTimeout(_pestAvisoTimer);
      _pestAvisoTimer = setTimeout(_pestAvisar, 500);   // un solo aviso por grabación completa
    }
    if (tabla && !escribe && !r.ok) _pestFallo[tabla] = Date.now();
    return r;
  } catch (e) {
    if (tabla && !escribe) _pestFallo[tabla] = Date.now();
    throw e;
  } finally {
    if (escribe) { _pestEscribiendo--; _pestUltEscritura = Date.now(); }
  }
}
window.addEventListener('pagehide', _pestAvisar);

// ¿Hay algo a medio cargar que no conviene mover ni recargar?
function _pestOcupado(){
  if (_pestDatosSinGuardar() || _pestEscribiendo > 0 || Date.now() - _pestUltEscritura < 3000) return true;
  if (document.getElementById('_conf-popup') || document.getElementById('detalle-popup') || document.getElementById('cob-rap-btn') || _tecCapaSuelta()) return true;
  if (_tecPanelActual() === 'carga' && document.getElementById('carga-vista-nueva')?.style.display !== 'none') return true;
  return _venAlgunaOcupada();                     // en el marco: alguna de sus ventanas
}
// Datos cargados que se perderían (el ● de la barra de ventanas, y la
// pregunta al cerrar una ventana).
function _pestDatosSinGuardar(){
  if (!_pestActiva()) return false;
  if (_tecFormsSucios().length) return true;
  const p = _tecPanelActual(), cambiado = cont => [..._tecMarcas].some(([el, antes]) => el.isConnected && cont.contains(el) && _tecValor(el) !== antes);
  if (p === 'carga') {
    const n = document.getElementById('carga-vista-nueva');
    return !!n && n.style.display !== 'none' && (!!n.querySelector('input[type=checkbox]:checked') || cambiado(n));
  }
  return ['contabilidad','listas-precios','stock','importar-historico','informes'].includes(p) && cambiado(document.getElementById('p-' + p));
}

const _pestRecibido = new Set();
let _pestCargando = false, _pestTimer = null, _pestDibujoPend = false;
function _pestProgramar(ms){ clearTimeout(_pestTimer); _pestTimer = setTimeout(_pestActualizar, ms); }
async function _pestActualizar(){
  if (_pestCargando || !_pestRecibido.size || !_pestActiva()) return;
  // Esta pestaña está grabando: esperar, para no mezclar su recarga con esta.
  if (_pestEscribiendo > 0 || Date.now() - _pestUltEscritura < 1500) { _pestProgramar(700); return; }
  _pestCargando = true;
  const tablas = [..._pestRecibido]; _pestRecibido.clear();
  const antes = _pestEnUso();
  let fallo = false;
  await Promise.all(tablas.map(async t => {
    const T = _PEST_TABLAS[t], previo = T.ver(), desde = Date.now();
    let mal = false;
    try { await T.cargar(); } catch (e) { mal = true; console.error('[pestañas]', t, e); }
    if (mal || (_pestFallo[t] || 0) >= desde) { T.poner(previo); _pestRecibido.add(t); fallo = true; }
  }));
  _pestCargando = false;
  _pestDibujoPend = true;
  _pestDibujar();
  _pestAvisarEnUso(antes);
  if (_pestRecibido.size) _pestProgramar(fallo ? 15000 : 300);
}
window.addEventListener('online', () => { if (_pestRecibido.size) _pestProgramar(500); });

// Redibuja la pantalla actual con los datos nuevos. Si hay un formulario a
// medio cargar, queda pendiente hasta que se grabe o se cierre.
function _pestDibujar(){
  if (!_pestDibujoPend || !_pestActiva()) return;
  const p = _tecPanelActual(), vistaCarga = p === 'carga';
  if (!vistaCarga && _pestOcupado()) return;
  _pestDibujoPend = false;
  const panel = document.getElementById('p-' + p);
  if (!panel) return;
  const scrolls = [panel, ...panel.querySelectorAll('*')].filter(x => x.scrollTop > 0 || x.scrollLeft > 0).map(x => [x, x.scrollTop, x.scrollLeft]);
  // Si el cursor está en una fila de la lista, vuelve a la misma fila.
  const foco = document.activeElement, tb = foco?.closest?.('tbody');
  const fila = tb?.id && panel.contains(tb) ? [...tb.children].indexOf(foco.closest('tr')) : -1;
  const iFoco = fila >= 0 ? [tb.children[fila], ...tb.children[fila].querySelectorAll('*')].indexOf(foco) : -1;
  try { _PEST_DIBUJAR[p]?.(); } catch (e) { console.error('[pestañas] dibujar', p, e); }
  scrolls.forEach(([x, t, l]) => { if (x.isConnected) { x.scrollTop = t; x.scrollLeft = l; } });
  if (fila >= 0 && !foco.isConnected) {
    const tr = document.getElementById(tb.id)?.children[fila];
    if (tr) [tr, ...tr.querySelectorAll('*')][iFoco]?.focus({preventScroll:true});
  }
  _pestRedibujarVentana();
}
// Remito, pedido o cuenta corriente abiertos para mirar: se actualizan también.
function _pestRedibujarVentana(){
  const m = _tecModalArriba();
  if (m?.id !== 'm-ver' || _rutaDet?.modal !== 'm-ver') return;
  const r = _rutaLeer(_rutaDet.ruta), cuerpo = document.getElementById('m-ver-body');
  if (!r || r.nuevo) return;
  const D = _RUTA_DET[r.det];
  if (D.lista ? !_rutaEntidad(D, r.arg).x : !D.hay(r.arg)) return;   // lo borraron: queda lo que se veía
  const s1 = m.scrollTop, s2 = cuerpo.scrollTop;
  _rutaAbrirDet(r);
  const volver = () => { m.scrollTop = s1; cuerpo.scrollTop = s2; };
  volver(); setTimeout(volver, 100);
}
setInterval(_pestDibujar, 700);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (_pestRecibido.size) _pestProgramar(0); _pestDibujar(); } });

// El cliente que se está usando en el formulario abierto: si cambió su saldo o
// lo que debe de cada remito, avisar (el formulario no se toca).
function _pestEnUso(){
  const f = _formCargaActivo();
  const id = f && ['cob-cli-id','rr-cli-id','np-cli-id','nc-cli-id','nd-cli-id'].map(i => document.getElementById(i)).find(x => x && f.contains(x) && x.value)?.value;
  const c = id && _clientes.find(x => String(x.id) === String(id));
  if (!c) return null;
  const deuda = _remitos.filter(r => r.cliente_id === c.id && !r.anulado && !r.cobrado).map(r => r.id + ':' + (r.saldo_pendiente ?? r.total)).sort().join();
  return {id:c.id, nombre:c.nombre, saldo:c.saldo || 0, deuda, cobranza:f.id === 'cob-form-inline'};
}
function _pestAvisarEnUso(antes){
  const ahora = antes && _pestEnUso();
  if (!ahora || ahora.id !== antes.id) return;
  const t = [];
  if (ahora.saldo !== antes.saldo) t.push(`el saldo de ${ahora.nombre} ahora es ${fmt(ahora.saldo)}`);
  if (ahora.cobranza && ahora.deuda !== antes.deuda) t.push(`cambiaron los remitos pendientes de ${ahora.nombre}: volvé a elegir el cliente para verlos`);
  if (t.length) toast('🔄 Cambió en otra pestaña: ' + t.join('. Además, '), 'warn', 7000);
}

// ─── 3) SESIÓN: una sola para todas las pestañas ────────────────────────
let _pestSinPreguntar = false;       // recarga decidida: no preguntar "¿salir del sitio?"
let _pestRespuestas = null;
async function _pestOtrasSinGuardar(){
  _pestRespuestas = 0;
  _pestDecir({t:'sin-guardar?'});
  await new Promise(r => setTimeout(r, 350));
  const n = _pestRespuestas; _pestRespuestas = null;
  return n;
}
// "Salir" en la compu. Devuelve false si el usuario se arrepintió.
async function _pestConfirmarSalir(){
  const ventanas = _venSucias(), aca = _tecFormsSucios().length + ventanas, otras = await _pestOtrasSinGuardar();
  if (!aca && !otras) return true;
  const esta = ventanas > 1 ? `en ${ventanas} ventanas` : ventanas ? 'en una ventana' : 'en esta pestaña';
  const donde = aca && otras ? `${esta} y en otra pestaña` : otras > 1 ? `en otras ${otras} pestañas` : otras ? 'en otra pestaña' : esta;
  return _confirmar(`Hay datos cargados sin guardar ${donde}. Si cerrás la sesión, se pierden.`,
    {titulo:'¿Cerrar sesión?', textoOk:'Cerrar sesión (S)', textoCancelar:'Seguir trabajando (N)', peligro:true, enterCancela:true});
}
function _pestMarcarSalida(){ try { localStorage.setItem('lila-salida', String(Date.now())); } catch (e) {} }
function _pestSalioOtra(){ try { return Date.now() - (+localStorage.getItem('lila-salida') || 0) < 20000; } catch (e) { return false; } }
function _pestSesionCerradaAfuera(){
  if (_venDentro) return;                          // lo resuelve el marco
  if (_pestSinPreguntar) return;
  _pestSinPreguntar = true;
  usuarioActual = null;
  _venOlvidar();
  try { sessionStorage.setItem('lila-aviso-login', 'Cerraste sesión en otra pestaña.'); } catch (e) {}
  location.reload();
}
document.addEventListener('DOMContentLoaded', () => {
  try {
    const t = sessionStorage.getItem('lila-aviso-login');
    if (!t) return;
    sessionStorage.removeItem('lila-aviso-login');
    const el = document.getElementById('login-err');
    if (el) el.textContent = t;
  } catch (e) {}
});

if (_pestCanal) _pestCanal.onmessage = e => {
  const m = e.data || {};
  // Una ventana interna no entra, no sale ni contesta por su cuenta: lo hace su marco.
  if (_venDentro && ['entro', 'salio', 'sin-guardar?', 'con-datos'].includes(m.t)) return;
  if (m.t === 'entro') {                                  // entraron en otra pestaña: entrar también acá
    if (_esComputadora() && (!usuarioActual || usuarioActual.user !== m.user)) { _pestSinPreguntar = true; location.reload(); }
    return;
  }
  if (m.t === 'con-datos') { if (_pestRespuestas !== null) _pestRespuestas++; return; }
  if (!_pestActiva()) return;
  if (m.t === 'cambio') {
    m.tablas.forEach(_venCacheOlvidar);
    m.tablas.filter(t => Object.hasOwn(_PEST_TABLAS, t)).forEach(t => _pestRecibido.add(t));
    if (_pestRecibido.size) _pestProgramar(150);
  }
  else if (m.t === 'sin-guardar?') { if (_tecFormsSucios().length || _venSucias()) _pestDecir({t:'con-datos'}); }
  else if (m.t === 'salio') _pestSesionCerradaAfuera();
};

// Cerrar la pestaña o F5 con datos sin guardar: pregunta el navegador.
// En el marco cuentan también sus ventanas (cada ventana no pregunta sola).
window.addEventListener('beforeunload', e => {
  if (_venDentro || _pestSinPreguntar || !_pestActiva() || !(_tecFormsSucios().length || _venSucias())) return;
  e.preventDefault(); e.returnValue = '';
});

// ─── 4) VERSIÓN NUEVA: esperar a que no haya nada sin guardar ───────────
let _pestVersionPend = false;
// true = se recarga más tarde; false = se puede recargar ya.
function _pestDemorarRecarga(){
  if (!_pestActiva() || !_pestOcupado()) return false;
  if (_pestVersionPend) return true;
  _pestVersionPend = true;
  const d = document.createElement('div');
  d.id = 'pest-version';
  d.innerHTML = '🔄 Hay una versión nueva. Se actualiza sola cuando termines lo que estás cargando.';
  document.body.appendChild(d);
  const t = setInterval(() => { if (_pestOcupado()) return; clearInterval(t); location.reload(); }, 2000);
  return true;
}
