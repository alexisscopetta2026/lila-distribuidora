// ─── APP: config, auth, estado global, navegación y utilidades compartidas ───

// ─── SUPABASE CONFIG ───
const SB_URL = 'https://ixniwmrjawlbpksdmbfo.supabase.co';

const SB_KEY = 'sb_publishable_PAsjtdtFMb7Q7ZBUe-SQ6A_BnzZC-wQ';

const sb = supabase.createClient(SB_URL, SB_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lila-auth' },
  global: { fetch: (url, init) => _pestActiva() ? _pestFetch(url, init) : fetch(url, init) }
});

// ¿Es una computadora? Por el aparato, no por el ancho de la ventana: con dos
// ventanas lado a lado la app tiene que seguir en vista de escritorio.
function _esComputadora(){
  const ua = navigator.userAgent, tactil = navigator.maxTouchPoints || 0;
  if (/Android|iPhone|iPad|iPod|BlackBerry|Opera Mini|Mobile/i.test(ua)) return false;
  if (/Windows NT|CrOS/.test(ua)) return true;
  if (/Macintosh/.test(ua)) return tactil <= 1;      // el iPad se presenta como Mac
  return /X11|Linux/.test(ua) && tactil === 0;       // Android con "sitio de escritorio" se presenta como Linux
}
// Varias pestañas (js/pestanas.js): solo en una compu y en vista de escritorio.
function _pestActiva(){ return !!usuarioActual && usuarioActual.vista !== 'movil' && _esComputadora(); }

// Si falla la renovación automática del token (sesión vieja/corrupta tras un
// "borrar caché" parcial, o token ya usado), Supabase cierra la sesión sola.
// Sin este listener la app seguía "andando" con la sesión rota: las consultas
// a las tablas fallaban en silencio (ej: zonas quedaban vacías sin ningún aviso).
sb.auth.onAuthStateChange((event)=>{
  if(_venDentro) return;   // ventana interna: lo resuelve el marco (js/ventanas.js)
  if(event==='SIGNED_OUT' && usuarioActual){
    if(_pestActiva() && _pestSalioOtra()){ _pestSesionCerradaAfuera(); return; }   // "Salir" en otra pestaña
    _pestSinPreguntar = true;
    usuarioActual=null;
    localStorage.removeItem('lila-sesion');
    alert('Tu sesión expiró. Volvé a iniciar sesión.');
    location.reload();
  }
});

// ─── USUARIOS ───
// Las contraseñas ya NO viven acá: las valida Supabase Auth.
// Esta lista solo mapea usuario → email y define el rol dentro de la app.
const EMAIL_DOMINIO = 'lila.local';

 // los emails son internos, no reciben correo
// dualRolMovil: true → en el celular puede alternar Vendedor/Repartidor con
// el botón "Cambiar a..." en vez de tener un solo rol fijo.
const USUARIOS = [
  {user:'mauricio',  nombre:'Mauricio',  rol:'vendedor',    rol_original:'admin', dualRolMovil:true},
  {user:'alexis',    nombre:'Alexis',    rol:'vendedor',    esAdmin:true,         dualRolMovil:true},
  {user:'franco',    nombre:'Franco',    rol:'vendedor',    vendedor:'Franco'},
  {user:'david',     nombre:'David',     rol:'vendedor',    vendedor:'David',     dualRolMovil:true},
  {user:'emiliano',  nombre:'Emiliano',  rol:'repartidor',  vendedor:'Emiliano'},
  {user:'gaston',    nombre:'Gastón',    rol:'repartidor',  vendedor:'Gastón'},
    // USUARIO DE PRUEBA REPARTIDOR
  {user:'repartidor', nombre:'Repartidor Test', rol:'repartidor', vendedor:'Repartidor Test'},
];

const emailDe = u => u.user + '@' + EMAIL_DOMINIO;

const usuarioPorEmail = em => USUARIOS.find(x => emailDe(x) === String(em||'').toLowerCase());

// Pantallas por rol
const MENUS_ADMIN=['dash','pedidos','pedido-movil','carga','remitos','cobranza','tesoreria','cheques','cuentas','clientes','maestro-proveedores','listas-precios','productos','remito-rapido','nc','rendicion','stock','informes','comisiones','contrib-zona','saldos-zona','gastos-fijos','contabilidad','exportar','importar-historico'];

const MENUS_VENDEDOR=['vendedor-home','pedidos','pedido-movil','cobranza','cuentas'];

const MENUS_REPARTIDOR=['vendedor-home','cobranza','hoja-ruta','nc'];

let usuarioActual = null;

// ─── ESTADO LOCAL ───
let _clientes=[], _clientesTodos=[], _productos=[], _pedidos=[], _pedidosTodos=[], _remitos=[], _cobros=[], _cargas=[], _gastosReparto=[];

let _cliPg=1, _proPg=1, _remPg=1, _cobPg=1, _ccPg=1;

const PP=200;

// ─── VERSIONADO / AUTO-ACTUALIZACIÓN ───
const APP_VERSION = '20261219-01';

// IMPORTANTE: al hacer deploy, actualizar APP_VERSION aquí, CACHE_VERSION en
// sw.js, Y el ?v= de cada <script src="js/..."> en index.html (sin eso el
// navegador puede seguir sirviendo JS viejo hasta 10 min por el cache-control
// de GitHub Pages, aunque el HTML ya se haya refrescado).
document.addEventListener('DOMContentLoaded', function(){
  const vEl=document.getElementById('top-version');
  if(vEl) vEl.textContent='v'+APP_VERSION;
  // Versión visible en el home móvil (esquina superior izquierda).
  const vhEl=document.getElementById('vh-version');
  if(vhEl) vhEl.textContent='v'+APP_VERSION;
});
function actualizarApp(){
  if('serviceWorker' in navigator){
    navigator.serviceWorker.getRegistration().then(reg=>{
      if(reg?.waiting)reg.waiting.postMessage({type:'SW_SKIP_WAITING'});
    });
  }
  location.reload();
}

// Hay una versión nueva: recargar. En la compu, si hay algo sin guardar, espera.
function _versionNueva(){
  if(_venDentro){ try{ window.top._versionNueva(); }catch(e){} return; }   // recarga el marco, con todas sus ventanas
  if(typeof _pestDemorarRecarga==='function' && _pestDemorarRecarga()) return;
  location.reload();
}

async function initVersionCheck(){
  let _updateReady=false;
  let _bgDesde=0;

  // Recarga silenciosa: si hay diferencia de versión, recargar directamente.
  // APP_VERSION vive en js/app.js, no en index.html — hay que traer ese
  // archivo puntual (bypaseando cache) para poder comparar la versión real.
  const _autoReload=async()=>{
    try{
      const url=new URL('js/app.js?_v='+Date.now(),location.href).href;
      const r=await fetch(url,{cache:'no-store'});
      if(!r.ok)return;
      const txt=await r.text();
      const m=txt.match(/APP_VERSION\s*=\s*'([^']+)'/);
      if(m&&m[1]&&m[1]!==APP_VERSION)_versionNueva();
    }catch{}
  };

  // El SW avisa cuando activó una versión nueva
  if('serviceWorker' in navigator){
    navigator.serviceWorker.addEventListener('message',e=>{
      if(e.data?.type==='SW_ACTUALIZADO'){
        _updateReady=true;
        // Si la app está en fondo (celular bloqueado), recargar ya
        if(document.hidden)_versionNueva();
      }
    });
  }

  // Gestión de fondo/frente
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'){
      _bgDesde=Date.now();
      // Recargar en fondo si hay update pendiente
      if(_updateReady)setTimeout(_versionNueva,400);
    } else {
      // Volviendo al frente: si había update listo → recargar antes de que el usuario haga nada
      if(_updateReady){_versionNueva();return;}
      // Si estuvo más de 1 minuto en fondo → verificar versión en servidor
      if(_bgDesde&&Date.now()-_bgDesde>60000)_autoReload();
    }
  });

  // Verificar al iniciar y cada 15 minutos
  _autoReload();
  setInterval(_autoReload,15*60*1000);

  // Forzar update del SW por las dudas
  if(!('serviceWorker' in navigator))return;
  try{
    const reg=await navigator.serviceWorker.getRegistration('/lila-distribuidora/');
    if(reg)reg.update().catch(()=>{});
  }catch(e){}
}

// ─── LOGIN ───
// ─── LOGIN AUTOMÁTICO POR URL ───
(function(){
  const params = new URLSearchParams(window.location.search);
  // Limpiar param _v (cache-bust post-actualización) sin afectar el historial
  if(params.get('_v')) history.replaceState(null,'',location.pathname+location.hash);
  const v = params.get('v') || params.get('user');
  if(v){
    const found = USUARIOS.find(x => x.user === v.toLowerCase() || (x.vendedor||'').toLowerCase() === v.toLowerCase());
    if(found){
      // Solo precarga el usuario; la contraseña la escribe cada uno
      // (si ya hay sesión guardada de Supabase, entra directo igual por la auto-sesión)
      document.addEventListener('DOMContentLoaded', ()=>{
        document.getElementById('login-user').value = found.user;
        const pw = document.getElementById('login-pass');
        if(pw) pw.focus();
      });
    }
  }
})();

async function doLogin(){
  const u=document.getElementById('login-user').value.trim().toLowerCase();
  const p=document.getElementById('login-pass').value;
  const err=document.getElementById('login-err');
  const found=USUARIOS.find(x=>x.user===u);
  if(!found){err.textContent='Usuario o contraseña incorrectos';return;}
  err.textContent='Verificando...';
  // Autenticación REAL contra Supabase Auth (la contraseña se valida en el servidor)
  const {error}=await sb.auth.signInWithPassword({email:emailDe(found),password:p});
  if(error){
    err.textContent = /invalid/i.test(error.message||'')
      ? 'Usuario o contraseña incorrectos'
      : 'No se pudo iniciar sesión: '+(error.message||'error de conexión');
    return;
  }
  err.textContent='';
  entrarApp(found);
  if(_pestActiva()) _pestDecir({t:'entro', user:found.user});   // las otras pestañas entran solas
}

function entrarApp(found) {
  // 1. Detectar dispositivo. Una compu es siempre escritorio, aunque la ventana sea angosta.
  const esMovil = !_esComputadora() && (window.innerWidth <= 768 || 
                  /Android|iPhone|iPad|iPod|BlackBerry|Opera Mini/i.test(navigator.userAgent) ||
                  ('ontouchstart' in window && window.innerWidth <= 1024));

  // 2. Determinar si es admin
  const esAdmin = found.esAdmin || found.rol === 'admin' || found.rol_original === 'admin';

  // 3. Validar acceso según rol y dispositivo
  //    - Admin sin dualRol: solo escritorio
  if (esAdmin && !found.dualRolMovil && esMovil) {
    const err = document.getElementById('login-err');
    if (err) err.textContent = '⚠️ El administrador solo puede acceder desde una computadora.';
    // Asegurar que la pantalla de login esté visible
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('app').style.display = 'none';
    // Limpiar campos (opcional)
    document.getElementById('login-pass').value = '';
    return;
  }

  //    - Vendedor/Repartidor (no admin): solo móvil
  if (!esAdmin && !esMovil) {
    const err = document.getElementById('login-err');
    if (err) err.textContent = '⚠️ Esta cuenta solo puede acceder desde un dispositivo móvil.';
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('app').style.display = 'none';
    document.getElementById('login-pass').value = '';
    return;
  }

  // 4. Si pasa la validación, asignar usuarioActual
  usuarioActual = found;

  // 5. Determinar vista y rol según dispositivo y permisos
  const esAdminReal = found.esAdmin || found.rol === 'admin' || found.rol_original === 'admin';

  if (esAdminReal && !esMovil) {
    // Admin en escritorio → vista completa
    usuarioActual.vista = 'escritorio';
    usuarioActual.rol = 'admin';
  } else if (esAdminReal && esMovil) {
    // Admin en móvil (solo si tiene dualRol) → vista móvil, rol vendedor
    usuarioActual.vista = 'movil';
    usuarioActual.rol = 'vendedor';
  } else {
    // Vendedor o repartidor en móvil → vista móvil, rol original
    usuarioActual.vista = 'movil';
    // Mantener su rol (vendedor o repartidor)
  }

  // Guardar rol original y esAdmin
  usuarioActual.rol_original = found.rol_original || found.rol;
  usuarioActual.esAdmin = esAdminReal;

  // 6. Ocultar login, mostrar app con pantalla de carga, cargar datos...
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
  document.getElementById('app').style.flexDirection = 'column';
  // Pantalla de carga: tapa el contenido (que todavía tiene el último panel
  // que quedó con .on del cierre de sesión anterior) hasta que cargarTodo()
  // termine y go('dash') deje la app en el panel correcto.
  const _loading = document.getElementById('app-cargando');
  if (_loading) _loading.style.display = 'flex';
  document.getElementById('top-usuario').textContent = found.nombre + ' (' + usuarioActual.rol + ')';
  document.getElementById('top-fecha').textContent = new Date().toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  ['np-fecha', 'cob-fecha', 'nc-fecha'].forEach(id => { const el = document.getElementById(id); if (el) el.value = hoyLocal(); });

  // 7. Aplicar vista (movil o escritorio)
  if (usuarioActual.vista === 'movil') {
    mostrarVistaMovil();
       
    // Si tiene dualRolMovil, mostrar toggle (vendedor/repartidor)
    if (found.dualRolMovil) {
      const btnRol = document.getElementById('btn-cambiar-rol-movil');
      if (btnRol) { btnRol.style.display = 'flex'; actualizarBtnRolMovil(); }
    }
  } else {
    mostrarVistaEscritorio();
  }

  // 8. Cargar datos y navegar
  cargarTodo().then(() => {
    if (!_venDentro) initVersionCheck();
    if (usuarioActual.vista === 'movil') {
      go('vendedor-home');
      renderVendedorHome();
    } else {
      // Limpiar estado del sidebar
      document.querySelectorAll('.sidebar-group').forEach(g => {
        g.classList.remove('open', 'active');
        const chev = g.querySelector('.sidebar-group-btn span');
        if (chev) chev.textContent = '▶';
        const items = g.querySelector('.sidebar-items');
        if (items) items.style.display = '';
      });
      document.querySelectorAll('.sidebar-item,.sidebar-dash').forEach(b => b.classList.remove('on'));
      // En la compu se arranca en el menú principal (teclado estilo Eternum,
      // ver js/teclado.js). El Dashboard queda como opción 0 del menú.
      // Si la dirección pide otra pantalla (#/cobranza, F5), va a esa.
      // En la compu se trabaja con ventanas internas (js/ventanas.js).
      if (!_venArrancar()) _rutaInicial();
      initSidebarKeyNav();
    }
    // Ahora sí: ocultar la pantalla de carga.
    const _loading = document.getElementById('app-cargando');
    if (_loading) _loading.style.display = 'none';
  }).catch(e => {
    // Si por algún motivo cargarTodo() falla, no dejar al usuario atrapado
    // en la pantalla de carga para siempre.
    console.error('[entrarApp] cargarTodo falló:', e);
    const _loading = document.getElementById('app-cargando');
    if (_loading) _loading.style.display = 'none';
    toast('⚠️ Error al cargar datos. Recargá la página.', 'err', 6000);
  });
}

async function logout(){
  const enCompu = _pestActiva();
  if (enCompu && !(await _pestConfirmarSalir())) return;
  // LIMPIAR CAMPOS DE LOGIN
  const userInput = document.getElementById('login-user');
  const passInput = document.getElementById('login-pass');
  const errEl = document.getElementById('login-err');
  
  if (userInput) userInput.value = '';
  if (passInput) passInput.value = '';
  if (errEl) errEl.textContent = '';
  
  // Cerrar sesión en Supabase
  usuarioActual = null;
  if (enCompu) {
    // Cierra la sesión de este navegador (todas sus pestañas), no la del celular.
    _venCerrarTodas();
    _pestMarcarSalida();
    try{ await sb.auth.signOut({scope:'local'}); }catch(e){}
    try{ localStorage.removeItem('lila-auth'); }catch(e){}   // sin internet, Supabase la deja guardada
    _pestDecir({t:'salio'});
    cerrarMenu();
    document.querySelectorAll('.mbg.on').forEach(m => m.classList.remove('on'));
    limpiarRR(); limpiarModalCobro(); _tecLimpiarMarcas();
    _navDesdePopstate = true; setTimeout(() => { _navDesdePopstate = false; }, 50);
    _navInicializado = false;
    history.replaceState(null, '', location.pathname);
    document.title = 'Distribuidora Lila — Sistema de Gestión';
  } else {
    try{ await sb.auth.signOut(); }catch(e){}
  }
  localStorage.removeItem('lila-sesion');

  // Limpiar estado de UI móvil que depende del usuario logueado.
  // Sin esto, los botones de rol y de admin quedaban con el display
  // del usuario anterior hasta que el nuevo login los pisara —
  // y si el nuevo usuario no era dualRol, nunca se pisaban.
  const _btnRolLogout = document.getElementById('btn-cambiar-rol-movil');
  if (_btnRolLogout) _btnRolLogout.style.display = 'none';
  const _btnAdminLogout = document.getElementById('btn-volver-admin');
  if (_btnAdminLogout) _btnAdminLogout.style.display = 'none';
  
  // Asegurar que la pantalla de carga quede oculta (por si quedó pegada de
  // un login anterior que falló a mitad de camino).
  const _loadingLogout = document.getElementById('app-cargando');
  if (_loadingLogout) _loadingLogout.style.display = 'none';

  // Mostrar pantalla de login
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('app').style.display = 'none';
  
  // Poner foco en el campo de usuario
  setTimeout(() => {
    if (userInput) userInput.focus();
  }, 100);
}

// ─── AUTO-SESIÓN ───
// Si Supabase tiene una sesión guardada válida, entra directo sin pedir contraseña.
//
// Caso "después de una actualización pide login": la actualización recarga
// la página justo cuando el celular vuelve del fondo (o incluso EN el fondo).
// Si el token venció (1 h), getSession() tiene que renovarlo por internet, y
// en ese momento el celular muchas veces todavía no tiene red → la renovación
// falla, getSession() devuelve session=null y antes se mostraba el login.
// Pero la sesión SIGUE guardada (Supabase solo la borra si el servidor la
// rechaza, no por falta de red). Entonces: si hay sesión guardada, esperar a
// que la app esté visible y con red, y reintentar antes de rendirse.
function _haySesionGuardada(){
  try{ return !!localStorage.getItem('lila-auth'); }catch(e){ return false; }
}
function _esperarVisibleYOnline(){
  return new Promise(res=>{
    // En la compu no hace falta verla: una pestaña abierta de fondo carga enseguida.
    const ok=()=>(!document.hidden||_esComputadora()) && navigator.onLine!==false;
    if(ok()) return res();
    const chk=()=>{ if(ok()){ document.removeEventListener('visibilitychange',chk); window.removeEventListener('online',chk); res(); } };
    document.addEventListener('visibilitychange',chk);
    window.addEventListener('online',chk);
  });
}
document.addEventListener('DOMContentLoaded', async function(){
  try{
    const esperas=[0,1000,2000,3000,4000]; // ~10 s en total, ya visible y con red
    for(const ms of esperas){
      if(ms){ await new Promise(r=>setTimeout(r,ms)); }
      await _esperarVisibleYOnline();
      if(usuarioActual) return; // entró a mano mientras reintentábamos
      let session=null;
      try{ ({data:{session}} = await sb.auth.getSession()); }catch(e){}
      if(session){
        const found = usuarioPorEmail(session.user?.email);
        if(!found){ await sb.auth.signOut(); return; }
        entrarApp(found);
        return;
      }
      // Sin sesión y nada guardado (o el servidor la rechazó y Supabase la
      // borró): no tiene sentido reintentar → login normal.
      if(!_haySesionGuardada()) return;
    }
  }catch(e){ /* sin sesión: queda la pantalla de login */ }
  finally{
    // Ya se resolvió: si no entró, el login tiene que verse (ver anti-parpadeo en index.html)
    document.documentElement.classList.remove('auto-login');
  }
});

// ─── CARGA INICIAL ───
async function recargarTodo(){
  const btn = document.querySelector('[onclick="recargarTodo()"]');
  if(btn){btn.textContent='⏳ Cargando...';btn.disabled=true;}
  await cargarTodo();
  if(btn){btn.textContent='🔄 Actualizar';btn.disabled=false;}
  go(_panelActual||'dash');
}

async function cargarTodo(){
  // Guardar HTML original del panel pedido-movil
  const pmPanel = document.getElementById('p-pedido-movil');
  if(pmPanel && !window._pmPanelOriginal) window._pmPanelOriginal = pmPanel.innerHTML;
  await Promise.all([cargarClientes(),cargarProductos(),cargarPedidos(),cargarRemitos(),cargarCobros(),cargarCargas(),cargarGastos(),cargarGastosReparto(),cargarProveedores(),cargarZonas(),cargarComprobantes(),cargarListasPrecios(),cargarNCs()]);
  renderDash();renderPedidos();renderClientes();renderProductos();renderProveedores();renderRemitos();renderCobros();renderCC();renderCargas();renderGastos();renderNCs();
  poblarZonas();
  // Asegurar que el panel activo sea el correcto
  if(!document.querySelector('.panel.on'))go(usuarioActual?.vista==='movil'?'vendedor-home':'menu');
}

// ─── MOSTRAR/OCULTAR CONTRASEÑA EN LOGIN ───
function togglePasswordVisibility() {
  const input = document.getElementById('login-pass');
  const svg = document.getElementById('eye-icon');
  if (!input || !svg) return;

  // Guardamos si el input ya tenía foco antes de togglear. Si NO lo tenía,
  // no hacemos focus() al final — así el teclado del celu no se abre solo.
  const teniaFoco = document.activeElement === input;
  const cursorPos = input.selectionStart;

  if (input.type === 'password') {
    input.type = 'text';
    svg.innerHTML = `
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    `;
    svg.setAttribute('stroke', '#666');
  } else {
    input.type = 'password';
    svg.innerHTML = `
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    `;
    svg.setAttribute('stroke', '#666');
  }

  if (teniaFoco) {
    // Estaba escribiendo → devolvemos el foco al input con el cursor donde estaba.
    input.focus();
    input.setSelectionRange(cursorPos, cursorPos);
  } else {
    // No estaba escribiendo → forzamos blur por si el cambio de tipo le dio foco.
    // (En iOS el cambio password↔text a veces reenfoca el input.)
    setTimeout(() => input.blur(), 0);
  }
}

// ─── HELPERS ───
// Fecha de "hoy" en formato YYYY-MM-DD usando la hora LOCAL del dispositivo.
// new Date().toISOString() da la fecha en UTC — en Argentina (UTC-3), entre
// las 21:00 y las 23:59 locales ya es el día siguiente en UTC, así que esa
// forma calculaba mal "hoy" durante 3 horas todas las noches.
function hoyLocal(){
  const d=new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
// Fecha local de hace N días (N negativo = en el futuro), mismo criterio que hoyLocal().
function hoyLocalOffset(dias){
  const d=new Date();
  d.setDate(d.getDate()+dias);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function fmt(n){return '$'+((Math.round(n||0))||0).toLocaleString('es-AR');}

function fmtN(n,d=2){return (n||0).toFixed(d);}

// Escapa texto antes de insertarlo en innerHTML (evita que un dato cargado
// por un usuario -nombre de cliente, observación, etc.- se interprete como
// HTML/JS). Usar en todo ${...} que venga de un campo de texto de la base.
function esc(v){
  if(v===null||v===undefined)return '';
  return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function cerrar(id){
  const el=document.getElementById(id);
  if(!el)return;
  el.classList.remove('on');
  // Mover foco fuera del modal para desbloquear scroll en mobile
  const active=document.activeElement;
  if(active&&el.contains(active))active.blur();
}

function diasDesde(fecha){if(!fecha)return null;return Math.floor((new Date()-new Date(fecha))/(864e5));}

// Popup liviano de "ver detalle" (mismo estilo que verRemitoEnCobro), reutilizable para cobro/NC/comprobante
function popupDetalle(titulo,subtitulo,bodyHTML){
  document.getElementById('detalle-popup')?.remove();
  const ov=document.createElement('div');
  ov.id='detalle-popup';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9990;display:flex;align-items:center;justify-content:center';
  ov.innerHTML=`<div style="background:var(--bg);border-radius:12px;padding:20px;max-width:520px;width:92%;max-height:80vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,.25)">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <span style="font-size:16px;font-weight:700;color:var(--P)">${titulo}</span>
      <button onclick="document.getElementById('detalle-popup').remove()" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--txt2);line-height:1">✕</button>
    </div>
    ${subtitulo?`<div style="font-size:12px;color:var(--txt2);margin-bottom:12px">${subtitulo}</div>`:''}
    ${bodyHTML}
    <div style="text-align:center;margin-top:14px">
      <button id="detalle-popup-cerrar" onclick="document.getElementById('detalle-popup').remove()" class="btn" style="padding:8px 28px">Cerrar</button>
    </div>
  </div>`;
  ov.onclick=e=>{if(e.target===ov)ov.remove();};
  ov.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();ov.remove();}});
  document.body.appendChild(ov);
  setTimeout(()=>document.getElementById('detalle-popup-cerrar')?.focus(),30);
}

// ─── FORMULARIOS DE CARGA: F10 = Grabar · F8 = Limpiar ───
// guardar / imprimir / editId → cartel de F10 (Grabar / Grabar e imprimir /
//   Solo imprimir). "imprimir" queda en null en los formularios que no generan
//   nada imprimible (ahí el cartel solo ofrece Grabar). "editId" es el campo
//   hidden que indica edición de un registro ya guardado.
// limpiar → F8: deja el formulario en blanco para empezar de nuevo. Si se
//   estaba editando un registro ya guardado, lo vuelve a cargar tal como está
//   en la base (descarta los cambios). Devuelve false si no hay nada abierto.
// descartar → (solo formularios que no son modales) qué hacer al salir sin
//   guardar con Esc Esc o Fin, después de que el usuario lo confirma.
// tieneDatos → datos cargados que no están en ningún casillero (ej. la lista
//   de productos de un pedido), para preguntar antes de salir o limpiar.
// El manejo de F8, Esc Esc, Fin y Enter está en js/teclado.js.
const _valorDe = id => document.getElementById(id)?.value || '';
const _F8_FORMS={
  'm-comprobante':{guardar:()=>guardarComprobante(),imprimir:id=>imprimirComprobante(id),editId:'comp-edit-id',
    limpiar:()=>{const id=_valorDe('comp-edit-id'); if(id)editarComprobante(+id); else abrirComprobante();}},
  'cob-form-inline':{guardar:()=>guardarCobro(),imprimir:id=>imprimirRecibo(id),editId:null,
    limpiar:()=>limpiarModalCobro(), descartar:()=>limpiarModalCobro()},
  'm-nc':{guardar:()=>guardarNC(),imprimir:id=>imprimirNC(id),editId:null,
    limpiar:()=>abrirNC(), tieneDatos:()=>_ncItems.length>0},
  'm-nd':{guardar:()=>guardarND(),imprimir:id=>imprimirNC(id),editId:null,
    limpiar:()=>abrirND()},
  'm-pedido':{guardar:()=>guardarPedido(),imprimir:null,editId:null,
    limpiar:()=>{const id=_valorDe('np-edit-id'); const p=id&&_pedidos.find(x=>String(x.id)===id); if(p)editarPedidoPC(p); else abrirPedido();},
    tieneDatos:()=>!_valorDe('np-edit-id')&&_items.length>0},
  'm-cliente':{guardar:()=>guardarCliente(),imprimir:null,editId:null,
    limpiar:()=>{const id=_valorDe('cli-edit-id'); if(id)editarCliente(+id); else abrirCliente();}},
  'm-producto':{guardar:()=>guardarProducto(),imprimir:null,editId:null,
    limpiar:()=>{const id=_valorDe('pro-edit-id'); if(id)editarProducto(+id); else abrirProducto();}},
  'm-proveedor':{guardar:()=>guardarProveedor(),imprimir:null,editId:null,
    limpiar:()=>{const id=_valorDe('prov-edit-id'); if(id)editarProveedor(+id); else abrirProveedor();}},
  'm-zona':{guardar:()=>guardarZona(),imprimir:null,editId:null,
    limpiar:()=>{const id=_valorDe('zona-edit-id'); if(id)editarZona(+id); else abrirZona();}},
  'm-gasto':{guardar:()=>guardarGasto(),imprimir:null,editId:null,
    limpiar:()=>abrirGasto()},
  'm-comp-ajuste':{guardar:()=>guardarAjusteComp(),imprimir:null,editId:null,
    limpiar:()=>abrirAjusteComp(+_valorDe('ca-comp-id'),_valorDe('ca-tipo')), tieneDatos:()=>_caItems.length>0},
  'm-carga':{guardar:()=>guardarCarga(),imprimir:null,editId:null},
  'p-remito-rapido':{guardar:()=>emitirRemitoRapido(),imprimir:()=>imprimirRemito(true),editId:null,
    limpiar:()=>limpiarRR(), descartar:()=>limpiarRR(), tieneDatos:()=>_rrItems.length>0},
  'tp-pagos':{guardar:()=>guardarPago(),imprimir:null,editId:null,
    limpiar:()=>{const w=document.getElementById('pag-form-wrap'); if(!w||w.offsetParent===null)return false; ocultarFormPago(); mostrarFormPago();},
    descartar:()=>ocultarFormPago(), tieneDatos:()=>_chequesSeleccionadosPago.length>0},
  'tp-concil':{guardar:()=>guardarMovBanc(),imprimir:null,editId:null,
    limpiar:()=>{['conc-importe','conc-desc'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});},
    descartar:()=>{['conc-importe','conc-desc'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});}},
  'stock-conteo-section':{guardar:()=>guardarConteo(),imprimir:null,editId:null,
    limpiar:()=>iniciarConteo(), tieneDatos:()=>Object.keys(_conteoActual).length>0},
};

// Contenedor visible de un formulario de carga (los modales primero, porque
// tapan a los formularios fijos de la pantalla). Devuelve el elemento o null.
function _formVisible(cont){
  // Los modales .mbg son position:fixed → offsetParent siempre da null, hay que mirar la clase .on.
  // El resto (secciones inline como cob-form-inline) se ocultan/muestran con display, ahí sí sirve offsetParent.
  return cont.classList.contains('mbg')?cont.classList.contains('on'):cont.offsetParent!==null;
}
function _formCargaActivo(){
  let fijo=null;
  for(const id in _F8_FORMS){
    const cont=document.getElementById(id);
    if(!cont||!_formVisible(cont))continue;
    if(cont.classList.contains('mbg'))return cont;
    if(!fijo)fijo=cont;
  }
  return fijo;
}
let _f8Cfg=null;

function _f8AbrirPopup(cfg){
  _f8Cfg=cfg;
  const idExistente=cfg.editId?document.getElementById(cfg.editId)?.value:'';
  const body=`<div id="f8-botonera" style="display:flex;flex-direction:column;gap:10px;margin-top:6px" onkeydown="_f8Nav(event)">
    <button class="btn P" style="padding:14px;font-size:14px" onclick="_f8Ejecutar('grabar')">💾 Grabar</button>
    ${cfg.imprimir?`<button class="btn P" style="padding:14px;font-size:14px" onclick="_f8Ejecutar('grabarImprimir')">💾🖨️ Grabar e imprimir</button>`:''}
    ${cfg.imprimir&&idExistente?`<button class="btn" style="padding:14px;font-size:14px" onclick="_f8Ejecutar('soloImprimir')">🖨️ Solo imprimir</button>`:''}
  </div>`;
  popupDetalle('¿Qué querés hacer? (F10)','',body);
  // Foco en el primer botón para poder elegir con flechas ↑↓ + Enter, sin mouse
  setTimeout(()=>document.querySelector('#f8-botonera button')?.focus(),30);
}

function _f8Nav(e){
  if(e.key==='Escape'){e.stopPropagation();document.getElementById('detalle-popup')?.remove();return;}
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  e.preventDefault();
  e.stopPropagation();
  const btns=[...document.querySelectorAll('#f8-botonera button')];
  const idx=btns.indexOf(document.activeElement);
  const next=e.key==='ArrowDown'?Math.min(idx+1,btns.length-1):Math.max(idx-1,0);
  btns[next]?.focus();
}

async function _f8Ejecutar(accion){
  document.getElementById('detalle-popup')?.remove();
  if(!_f8Cfg)return;
  if(accion==='soloImprimir'){
    const id=_f8Cfg.editId?parseInt(document.getElementById(_f8Cfg.editId)?.value):null;
    if(id&&_f8Cfg.imprimir)_f8Cfg.imprimir(id);
    return;
  }
  const id=await _f8Cfg.guardar();
  if(accion==='grabarImprimir'&&id&&_f8Cfg.imprimir)_f8Cfg.imprimir(id);
}

// F10 = Grabar (antes era F8; F8 ahora limpia el formulario, ver teclado.js).
document.addEventListener('keydown',e=>{
  if(e.key!=='F10'||e.defaultPrevented)return;
  if(document.getElementById('detalle-popup'))return; // el cartel ya está abierto
  const cont=_formCargaActivo();
  if(!cont)return;
  e.preventDefault();
  _f8AbrirPopup(_F8_FORMS[cont.id]);
});

// Autofiltro por columna: soporta texto libre (includes) y comparación numérica (>500, <=100, etc.)
function matchFiltroCol(valor,filtro){
  filtro=(filtro||'').trim();
  if(!filtro)return true;
  const op=filtro.match(/^(>=|<=|>|<)\s*([\d.,]+)$/);
  if(op){
    const num=parseFloat((valor??'').toString().replace(/[^\d.,-]/g,'').replace(',','.'))||0;
    const ref=parseFloat(op[2].replace(',','.'))||0;
    if(op[1]==='>')return num>ref;
    if(op[1]==='<')return num<ref;
    if(op[1]==='>=')return num>=ref;
    return num<=ref;
  }
  return (valor??'').toString().toLowerCase().includes(filtro.toLowerCase());
}

function poblarSelectValores(id,valores,formatearTexto){
  const sel=document.getElementById(id);
  if(!sel||sel.options.length>1)return;
  const vals=[...new Set(valores)].filter(Boolean).sort();
  vals.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=formatearTexto?formatearTexto(v):v;sel.appendChild(o);});
}

// Nombre real de la zona (ej. "Arequito") en vez del código (ej. "Z2"), con fallback si no tiene descripción cargada
function nombreZona(codigo){
  // Buscar en el catálogo (para los casos donde todavía es código)
  const z = (_zonas||[]).find(x => x.codigo === codigo);
  if(z && z.descripcion) return z.descripcion;
  // Si no matchea, asumir que ya es un nombre de localidad y devolverlo tal cual
  return codigo || '—';
}

function poblarSelectZona(id){
  poblarSelectValores(id,_clientes.map(c=>c.zona||''),nombreZona);
}

function toast(msg,tipo='ok',ms=2800){
  const t=document.createElement('div');
  t.textContent=msg;
  const bg = tipo==='err' ? 'var(--D)' : tipo==='warn' ? 'var(--W)' : 'var(--P)';
  t.style.cssText=`position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:9999;padding:10px 20px;border-radius:8px;font-size:13px;font-weight:500;color:#fff;pointer-events:none;transition:opacity .4s;background:${bg}`;
  document.body.appendChild(t);
  setTimeout(()=>{t.style.opacity='0';setTimeout(()=>t.remove(),400);},ms);
}

// Modal de confirmación custom, con la estética de la app. Reemplaza al
// window.confirm() nativo, que muestra el dominio ("usuario.github.io dice:")
// en el título y no se puede cambiar. Devuelve una Promise<boolean>.
//   · opciones.titulo         → título del modal (default: 'Confirmar')
//   · opciones.textoOk        → texto del botón de aceptar (default: 'Aceptar')
//   · opciones.textoCancelar  → texto del botón de cancelar (default: 'Cancelar')
//   · opciones.peligro        → true (default) pinta el botón OK en rojo
//                               (para acciones destructivas como eliminar)
//   · opciones.enterCancela   → true: Enter elige Cancelar (y el foco arranca
//                               ahí), para que un Enter por costumbre no
//                               borre nada. S = Sí, N = No en ese caso.
let _confCerrarActual = null;  // cierra el cartel abierto (si se abre otro encima, el anterior se cancela)
function _confirmar(mensaje, opciones){
  const opts = opciones || {};
  return new Promise(resolve => {
    if(_confCerrarActual) _confCerrarActual(false);
    document.getElementById('_conf-popup')?.remove();
    // Dónde estaba el cursor: al cerrar el cartel vuelve ahí (si no, quedaba
    // en ningún lado y el teclado parecía no responder).
    const focoPrevio = document.activeElement;
    const ov = document.createElement('div');
    ov.id = '_conf-popup';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px';
    const titulo = opts.titulo || 'Confirmar';
    const textoOk = opts.textoOk || 'Aceptar';
    const textoCancelar = opts.textoCancelar || 'Cancelar';
    const esPeligro = opts.peligro !== false;
    const colorOk = esPeligro ? 'var(--D)' : 'var(--P)';
    ov.innerHTML = `
      <div style="background:var(--bg);border-radius:12px;padding:22px;max-width:440px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,.35)">
        <div style="font-size:15px;font-weight:700;color:var(--txt);margin-bottom:8px">${esc(titulo)}</div>
        <div style="font-size:14px;color:var(--txt2);line-height:1.55;white-space:pre-line;margin-bottom:20px">${esc(mensaje)}</div>
        <div style="display:flex;gap:8px;justify-content:flex-end">
          <button id="_conf-no" class="btn" style="padding:9px 18px">${esc(textoCancelar)}</button>
          <button id="_conf-si" class="btn" style="padding:9px 18px;background:${colorOk};color:#fff;border-color:${colorOk};font-weight:600">${esc(textoOk)}</button>
        </div>
      </div>`;
    document.body.appendChild(ov);

    let resuelto = false;
    const cerrar = (val) => {
      if(resuelto) return;
      resuelto = true;
      if(_confCerrarActual === cerrar) _confCerrarActual = null;
      document.removeEventListener('keydown', keyHandler, true);
      ov.remove();
      const act = document.activeElement;
      if(focoPrevio && focoPrevio !== document.body && focoPrevio.isConnected && focoPrevio.getClientRects().length
         && (!act || act === document.body)){
        try{ focoPrevio.focus({preventScroll:true}); }catch(e){}
      }
      resolve(val);
    };
    _confCerrarActual = cerrar;
    const keyHandler = (e) => {
      const k = (e.key||'').toLowerCase();
      if(e.key === 'Escape'){ e.stopPropagation(); e.preventDefault(); cerrar(false); }
      else if(e.key === 'Enter'){ e.stopPropagation(); e.preventDefault(); cerrar(opts.enterCancela ? false : true); }
      else if(opts.enterCancela && (k === 's' || k === 'n')){ e.stopPropagation(); e.preventDefault(); cerrar(k === 's'); }
    };
    ov.querySelector('#_conf-si').onclick = () => cerrar(true);
    ov.querySelector('#_conf-no').onclick = () => cerrar(false);
    ov.onclick = (e) => { if(e.target === ov) cerrar(false); };
    // capture=true para que atrape Enter/Escape antes que los handlers globales
    document.addEventListener('keydown', keyHandler, true);
    setTimeout(()=>ov.querySelector(opts.enterCancela ? '#_conf-no' : '#_conf-si')?.focus(), 40);
  });
}

function pag(elId,total,cur,fn){
  const pages=Math.ceil(total/PP)||1;
  const el=document.getElementById(elId);if(!el)return;
  if(pages<=1){el.innerHTML='';return;}
  let h='';for(let i=1;i<=pages;i++){h+=`<button class="${i===cur?'on':''}" onclick="(${fn.toString()})(${i})">${i}</button>`;}
  el.innerHTML=h;
}

// ─── BÚSQUEDA COMPARTIDA DE CLIENTES, PROVEEDORES Y PRODUCTOS ───
// Una sola regla en todo el sistema. Los códigos son los mismos de FoxPro.
// En productos el código puede tener letras o guion ("20-1"): se compara
// como texto, sin importar mayúsculas; si es solo números, "046" = "46".
// También en productos hay códigos que son el id de otro (código 100 =
// PAPAS AMERICANO X 600; id 100 = CRESPON VACIO NAHUEL, código 503).
//   · Un número busca SOLO por la columna "codigo", NUNCA por el id interno
//     de la base: hay más de 100 clientes cuyo código es el id de otro
//     (AGUILERA ROMINA tiene código 508 y AGOSTINI FRANCO tiene id 508).
//   · Orden de los resultados: código exacto → código que empieza con lo
//     escrito → nombre (primero los que empiezan así) → teléfono / CUIT
//     (siempre al final) → otros campos que pida la pantalla (localidad...).
//   · Quien no tiene código figura "s/c" y solo se encuentra por nombre.
// entPorCodigo(lista, cod) → el de ese código exacto (o null).
// buscarEnt(lista, q, {extra:['localidad',...]}) → la lista ordenada.
// codEnt(x) → su código como texto ('' si no tiene). codTag(x) → etiqueta HTML.
function codEnt(x){ const c=x?.codigo; return c==null?'':String(c).trim(); }
function _codNorm(s){ s=String(s??'').trim().toLowerCase(); return /^\d+$/.test(s)?String(Number(s)):s; } // "046" = "46"
function entPorCodigo(lista, cod){
  const k=_codNorm(cod); if(!k) return null;
  return (lista||[]).find(x=>{const c=codEnt(x);return c!==''&&_codNorm(c)===k;})||null;
}
function _rankEnt(x, t, k, dig, soloNum, extra){
  const cod=_codNorm(codEnt(x)), nom=(x.nombre||'').toLowerCase();
  if(cod&&cod===k) return 0;
  if(cod&&cod.startsWith(k)) return 1;
  if(nom.startsWith(t)) return 2;
  if(nom.includes(t)) return 3;
  if(dig&&(String(x.telefono||'').replace(/\D/g,'').includes(dig)||String(x.cuit||'').replace(/\D/g,'').includes(dig))) return 4;
  if(!soloNum&&extra.some(f=>String(x[f]||'').toLowerCase().includes(t))) return 5;
  return -1;
}
function buscarEnt(lista, q, opts){
  const t=String(q??'').trim().toLowerCase(); if(!t) return [];
  const k=_codNorm(t), dig=t.replace(/\D/g,''), soloNum=/^\d+$/.test(t), extra=(opts&&opts.extra)||[];
  const res=[];
  for(const x of lista||[]){ const r=_rankEnt(x,t,k,dig,soloNum,extra); if(r>=0) res.push([r,x]); }
  res.sort((a,b)=>a[0]-b[0]
    ||(a[0]===1?(Number(codEnt(a[1]))||0)-(Number(codEnt(b[1]))||0):0)
    ||(a[1].nombre||'').localeCompare(b[1].nombre||'','es'));
  return res.map(e=>e[1]);
}
function codTag(x){ const c=codEnt(x); return c?`<span class="ent-cod">${esc(c)}</span>`:'<span class="ent-cod sin">s/c</span>'; }

// Listas de comprobantes (Pedidos, Remitos, NC/ND, Cobros): dos casilleros
// separados para que un número no se confunda.
// filtroCliente(q) → función (cliente_id, nombre) que dice si el comprobante
//   es de un cliente que coincide (código o nombre, con buscarEnt).
// filtroNumero(q) → función (número) para el "N° de comprobante": los que
//   empiezan con lo escrito, sin letras ni ceros adelante ("R-0012" = 12).
function filtroCliente(q){
  q=String(q||'').trim();
  if(!q) return ()=>true;
  const ids=new Set(buscarEnt(_clientes,q).map(c=>String(c.id)));
  const num=/^\d+$/.test(q), t=q.toLowerCase();
  return (cid,nombre)=>(cid!=null&&ids.has(String(cid)))||(!num&&(nombre||'').toLowerCase().includes(t));
}
// Filtros por proveedor de Productos y Stock: el desplegable filtra por el
// nombre del proveedor que tiene cada producto. Las opciones muestran el
// código del proveedor, y el casillero de al lado acepta código o nombre + Enter.
function _provPorNombre(nom){
  const k=String(nom||'').trim().toLowerCase();
  return (_proveedores||[]).find(p=>(p.nombre||'').trim().toLowerCase()===k)||null;
}
function opcionesProv(sel, nombres, textoTodos){
  if(!sel) return;
  const actual=sel.value;
  sel.innerHTML='<option value="">'+esc(textoTodos)+'</option>'+nombres.map(n=>{
    const c=codEnt(_provPorNombre(n));
    return '<option value="'+esc(n)+'">'+(c?esc(c)+' · ':'')+esc(n)+'</option>';
  }).join('');
  if(actual&&nombres.includes(actual)) sel.value=actual;
}
function filtroProvKey(e, selId){
  if(e.key!=='Enter'&&!(e.key==='Tab'&&e.target.value.trim())) return;
  const inp=e.target, sel=document.getElementById(selId); if(!sel) return;
  const val=inp.value.trim();
  if(e.key==='Enter') e.preventDefault();
  let nombre='';
  if(val){
    // Un número va solo por código exacto; con letras, el primero de la búsqueda.
    const p=entPorCodigo(_proveedores,val)||(/^\d+$/.test(val)?null:buscarEnt(_proveedores,val)[0]);
    const opts=[...sel.options].map(o=>o.value).filter(Boolean);
    if(p) nombre=opts.find(o=>o.trim().toLowerCase()===(p.nombre||'').trim().toLowerCase())||'';
    if(!nombre&&!/^\d+$/.test(val)) nombre=opts.find(o=>o.toLowerCase().includes(val.toLowerCase()))||'';
    inp.style.borderColor=nombre?'':'var(--D)';
    if(!nombre) return;
  } else inp.style.borderColor='';
  sel.value=nombre;
  sel.dispatchEvent(new Event('change'));
}

function filtroNumero(q){
  const d=String(q||'').replace(/\D/g,'').replace(/^0+(?=\d)/,'');
  if(!d) return ()=>true;
  return n=>n!=null&&String(n).startsWith(d);
}

// ─── BÚSQUEDA GENÉRICA POR CÓDIGO ───
// Mapeo: prefijo modal → {selCli, selPro, campoNombre, campoCodPro, campoNomPro, foco siguiente}
// Nota: se arma en una función (no en un const de nivel superior) porque selCli/selCliNC/selCliCob/selCliRR/selCliND/selPro/selProNC/selProRR
// se definen en ventas.js y tesoreria.js, que cargan después de app.js. Evaluar el mapa al momento de usarlo evita el ReferenceError.
function _getModalMap(){
  return {
    'np':  {selCli: selCli,    selPro: selPro,    qCli:'np-cli-q',  idCli:'np-cli-id',  codCli:'np-cli-cod',  qPro:'np-pro-q',  codPro:'np-cod',  focoCliTras:'np-cod',  focoProTras:'np-cant'},
    // Nota de crédito: después del cliente se elige el modo (desde la factura / sin factura).
    'nc':  {selCli: selCliNC,  selPro: selProNC,  qCli:'nc-cli-q',  idCli:'nc-cli-id',  codCli:'nc-cli-cod',  qPro:'nc-pro-q',  codPro:'nc-cod',  focoCliTras:(typeof _ncModo!=='undefined'&&_ncModo==='producto')?'nc-modo-prod':'nc-modo-fac',  focoProTras:'nc-cant'},
    'cob': {selCli: selCliCob, selPro: null,       qCli:'cob-cli-q', idCli:'cob-cli-id', codCli:'cob-cli-cod', qPro:null,        codPro:null,      focoCliTras:'cob-ven-nom', focoProTras:null},
    'rr':  {selCli: selCliRR,  selPro: selProRR,  qCli:'rr-cli-q',  idCli:'rr-cli-id',  codCli:'rr-cli-cod',  qPro:'rr-pro-q',  codPro:'rr-cod',  focoCliTras:'rr-cod',  focoProTras:'rr-cant'},
    'nd':  {selCli: selCliND,  selPro: null,       qCli:'nd-cli-q',  idCli:'nd-cli-id',  codCli:'nd-cli-cod',  qPro:null,        codPro:null,      focoCliTras:'nd-importe', focoProTras:null},
    'ca':  {selCli: null,      selPro: selProCA,   qCli:null,        idCli:null,         codCli:null,          qPro:null,        codPro:'ca-cod',  focoCliTras:null,          focoProTras:'ca-cant'},
  };
}

function ajustarDrop(inputEl,dropEl){
  const rect=inputEl.getBoundingClientRect();
  const spaceBelow=window.innerHeight-rect.bottom;
  if(spaceBelow<230&&rect.top>spaceBelow){
    dropEl.style.top='auto';dropEl.style.bottom='100%';
  } else {
    dropEl.style.top='100%';dropEl.style.bottom='auto';
  }
}

function volverAdmin() {
  // Solo funciona si es admin y está en móvil
  if (!usuarioActual?.esAdmin || usuarioActual.vista !== 'movil') {
    toast('No tenés permisos de administrador en este dispositivo', 'info');
    return;
  }
  
  // Cambiar a vista escritorio
  usuarioActual.vista = 'escritorio';
  usuarioActual.rol = 'admin';
  mostrarVistaEscritorio();
  go('menu');
  toast('💻 Cambiado a modo administrador');
}

// Vuelve al inicio según el contexto del usuario:
//   · Admin en escritorio       → menú principal
//   · Vendedor/repartidor móvil → vendedor-home
function irAlHome(){
  if(!usuarioActual) return;
  const esMovilNav = usuarioActual?.vista === 'movil'
    || usuarioActual?.rol === 'vendedor'
    || usuarioActual?.rol === 'repartidor';
  go(esMovilNav ? 'vendedor-home' : 'menu');
}

// Alternar Vendedor/Repartidor en el mismo celular (mauricio, alexis, david:
// dualRolMovil=true en USUARIOS). Reutiliza tal cual toda la UI que ya
// distingue por usuarioActual.rol, sin tocar ningún otro chequeo del código.
async function toggleRolMovil(){
  if(!usuarioActual)return;
  usuarioActual.rol = usuarioActual.rol==='repartidor'?'vendedor':'repartidor';
  usuarioActual.vista = 'movil';
  actualizarBtnRolMovil();
  // Recalcular _clientes según el nuevo rol SIN volver a pedir a Supabase
  // (usamos el universo ya cacheado en _clientesTodos).
  _aplicarFiltroClientesPorRol();
  renderVendedorHome();
  if(usuarioActual.rol==='repartidor')cargarHojaRutaRepartidor();
  toast(`📲 Ahora estás como ${usuarioActual.rol==='repartidor'?'Repartidor':'Vendedor'}`);
}

function actualizarBtnRolMovil(){
  const btn=document.getElementById('btn-cambiar-rol-movil');
  if(!btn)return;
  const esRep=usuarioActual?.rol==='repartidor';
  btn.textContent=esRep?'Repartidor':'Vendedor';
}

function toggleNavGroup(grupo){
  const existing=document.getElementById('nav-floating-dropdown');
  const wasOpen=document.querySelector('.nav-group.open')?.id==='ng-'+grupo;
  document.querySelectorAll('.nav-group').forEach(g=>g.classList.remove('open'));
  if(existing)existing.remove();
  if(wasOpen)return;

  const ng=document.getElementById('ng-'+grupo);
  if(!ng)return;
  const btn=ng.querySelector('.nav-btn');
  const dropdown=ng.querySelector('.nav-dropdown');
  if(!btn||!dropdown)return;

  // Calcular posición real del botón en pantalla
  const btnRect=btn.getBoundingClientRect();
  const topPos=btnRect.bottom>0&&btnRect.bottom<200?btnRect.bottom:72;
  const leftPos=btnRect.left>0?btnRect.left:0;

  const f=document.createElement('div');
  f.id='nav-floating-dropdown';
  f.setAttribute('role','menu');
  f.style.cssText=`position:fixed;top:${topPos}px;left:${leftPos}px;background:#0f5438;min-width:200px;border-radius:0 0 8px 8px;box-shadow:0 8px 24px rgba(0,0,0,.5);z-index:99999;overflow:hidden`;

  const items=[];
  dropdown.querySelectorAll('button').forEach(b=>{
    const nb=document.createElement('button');
    nb.textContent=b.textContent;
    nb.setAttribute('role','menuitem');
    nb.setAttribute('tabindex','0');
    nb.onclick=()=>{
      if(b.onclick)b.onclick();
      cerrarNavDropdown();
    };
    nb.onkeydown=navDropdownKeydown;
    nb.style.cssText='display:block;width:100%;padding:11px 18px;background:none;border:none;border-bottom:1px solid rgba(255,255,255,.08);color:rgba(255,255,255,.85);font-size:13px;cursor:pointer;text-align:left;font-family:inherit;outline:none';
    nb.onmouseenter=()=>{nb.style.background='rgba(255,255,255,.15)';nb.focus();};
    nb.onmouseleave=()=>nb.style.background='none';
    f.appendChild(nb);
    items.push(nb);
  });

  document.body.appendChild(f);
  ng.classList.add('open');
  // Foco al primer item usando requestAnimationFrame
  requestAnimationFrame(()=>{
    requestAnimationFrame(()=>{
      const first=document.querySelector('#nav-floating-dropdown button');
      if(first)first.focus();
    });
  });
}

function navDropdownKeydown(e){
  const f=document.getElementById('nav-floating-dropdown');
  if(!f)return;
  const items=[...f.querySelectorAll('button')];
  const idx=items.indexOf(document.activeElement);
  if(e.key==='ArrowDown'){e.preventDefault();items[(idx+1)%items.length].focus();}
  else if(e.key==='ArrowUp'){e.preventDefault();items[(idx-1+items.length)%items.length].focus();}
  else if(e.key==='Enter'){e.preventDefault();document.activeElement.click();}
  else if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();cerrarNavDropdown();focusNavBtn();}
}

function cerrarNavDropdown(){
  document.querySelectorAll('.nav-group').forEach(g=>g.classList.remove('open'));
  const f=document.getElementById('nav-floating-dropdown');if(f)f.remove();
}

function focusNavBtn(){
  const active=document.querySelector('.nav-group.active .nav-btn')||document.querySelector('.nav-btn');
  if(active)active.focus();
}

// Navegación horizontal por los botones del nav con flechas
document.addEventListener('keydown',e=>{
  const navBtns=[...document.querySelectorAll('.nav-btn, .nav button[data-p]')].filter(b=>b.offsetParent!==null);
  const idx=navBtns.indexOf(document.activeElement);
  if(idx>=0){
    if(e.key==='ArrowRight'){e.preventDefault();navBtns[(idx+1)%navBtns.length].focus();}
    else if(e.key==='ArrowLeft'){e.preventDefault();navBtns[(idx-1+navBtns.length)%navBtns.length].focus();}
    else if(e.key==='ArrowDown'){
      e.preventDefault();
      const grupo=navBtns[idx].closest('.nav-group')?.id?.replace('ng-','');
      if(grupo)toggleNavGroup(grupo);
      else navBtns[idx].click();
    }
    // Enter lo maneja el onclick del botón directamente — no interceptar
  }
  if(e.key==='Escape'){
    // Si hay modal abierto, cerrarlo y devolver foco al buscador activo
    const modalAbierto=document.querySelector('.mbg.on');
    if(modalAbierto){modalAbierto.classList.remove('on');_focusActiveSearch();return;}
    // Si hay buscador F3 abierto, cerrarlo
    const f3=document.getElementById('f3-modal');
    if(f3&&f3.style.display!=='none'){f3Cerrar();return;}
    // Si hay un acordeón del sidebar abierto, colapsarlo primero
    const sidebarGroupOpen=document.querySelector('.sidebar-group.open');
    if(sidebarGroupOpen){toggleSidebar(sidebarGroupOpen.id.replace('sg-',''));return;}
    // Esc solo cierra lo que está encima. Volver al menú principal es Esc Esc
    // (dos veces seguidas), y un paso atrás es Fin: ver js/teclado.js.
    if(document.getElementById('sidebar')?.classList.contains('open'))cerrarMenu();
  }
});

function _focusActiveSearch(){
  const panel=document.querySelector('.panel.on');if(!panel)return;
  const map={
    'p-cuentas':'cc-q','p-clientes':'cli-q','p-productos':'pro-q',
    'p-remitos':'rem-q','p-maestro-proveedores':'prov-q','p-cobranza':'cob-q',
    'p-contabilidad':'gas-q','p-compras':'comp-q'
  };
  const id=map[panel.id];
  if(id){const el=document.getElementById(id);if(el)setTimeout(()=>el.focus(),30);}
}

document.addEventListener('click',e=>{
  if(!e.target.closest('.nav-group')&&!e.target.closest('#nav-floating-dropdown'))cerrarNavDropdown();
});

// ─── NAVEGACIÓN GENÉRICA EN LISTAS/TABLAS ───
const _tblNav={};

function _navMark(items,idx){
  items.forEach((r,i)=>{
    const on=i===idx;
    r.style.background=on?'var(--PL)':'';
    r.style.boxShadow=on?'inset 3px 0 0 var(--P)':'';
    r.style.outline=on?'1px solid var(--P)':'';
  });
}

function navTablaGen(e,listId,selector,enterFn){
  if(!['ArrowDown','ArrowUp','Tab','Enter','Escape'].includes(e.key))return;
  const items=[...document.querySelectorAll('#'+listId+' '+selector)].filter(el=>!el.querySelector('[colspan]'));
  if(!items.length)return;
  if(_tblNav[listId]===undefined)_tblNav[listId]=-1;
  let idx=_tblNav[listId];
  if(e.key==='ArrowDown'||e.key==='Tab'){
    e.preventDefault();idx=Math.min(idx+1,items.length-1); // sin loop
  }else if(e.key==='ArrowUp'){
    e.preventDefault();idx=Math.max(idx-1,0); // sin loop
  }else if(e.key==='Enter'&&idx>=0&&enterFn){
    e.preventDefault();enterFn(items[idx]);
    _tblNav[listId]=-1;_navMark(items,-1);return;
  }else if(e.key==='Escape'){
    if(_tblNav[listId]>=0)e.stopPropagation();
    _tblNav[listId]=-1;_navMark(items,-1);return;
  }else return;
  _tblNav[listId]=idx;
  _navMark(items,idx);
  if(idx>=0)items[idx]?.scrollIntoView({block:'nearest'});
}

function resetNav(listId){
  _tblNav[listId]=-1;
  document.querySelectorAll('#'+listId+' tr').forEach(r=>{r.style.background='';r.style.boxShadow='';r.style.outline='';});
}

function navCC(e){navTablaGen(e,'cc-tbody','tr',r=>r.click());}

function navCliTabla(e){navTablaGen(e,'cli-tbody','tr',r=>{
  // Enter abre historial del cliente (última acción = 📋)
  const btns=[...r.querySelectorAll('button.btn')];
  const b=btns[btns.length-1];if(b)b.click();
});}

function navRemitos(e){navTablaGen(e,'rem-tbody','tr',r=>{const b=r.querySelector('button.btn');if(b)b.click();});}

function navCobros(e){navTablaGen(e,'cob-tbody','tr',r=>{const b=r.querySelector('button.btn');if(b)b.click();});}

function navProductos(e){navTablaGen(e,'pro-tbody','tr',r=>{const b=r.querySelector('button.btn');if(b)b.click();});}

function navProveedores(e){navTablaGen(e,'prov-tbody','tr',r=>{const b=r.querySelector('button.btn');if(b)b.click();});}

function navGastos(e){navTablaGen(e,'gas-tbody','tr',null);}

function navPedidos(e){
  navTablaGen(e,'ped-lista','tbody tr',r=>{ r.click(); });
}

// ─── CERRAR DROPS ───
document.addEventListener('click',e=>{
  const hide=id=>{const el=document.getElementById(id);if(el)el.style.display='none';};
  if(!e.target.closest('#np-cli-q')&&!e.target.closest('#np-cli-drop'))hide('np-cli-drop');
  if(!e.target.closest('#np-pro-q')&&!e.target.closest('#np-pro-drop'))hide('np-pro-drop');
  if(!e.target.closest('#cob-cli-q')&&!e.target.closest('#cob-cli-drop'))hide('cob-cli-drop');
  if(!e.target.closest('#rr-cli-q')&&!e.target.closest('#rr-cli-drop'))hide('rr-cli-drop');
  if(!e.target.closest('#rr-cod')&&!e.target.closest('#rr-pro-drop'))hide('rr-pro-drop');
  if(!e.target.closest('#nc-cli-q')&&!e.target.closest('#nc-cli-drop'))hide('nc-cli-drop');
  if(!e.target.closest('#nc-pro-q')&&!e.target.closest('#nc-pro-drop'))hide('nc-pro-drop');
  if(!e.target.closest('#hr-cli-q')&&!e.target.closest('#hr-cli-drop'))hide('hr-cli-drop');
  if(!e.target.closest('#pag-prov-q')&&!e.target.closest('#pag-prov-drop'))hide('pag-prov-drop');
});

// ─── ACTUALIZACIÓN EN VIVO ───────────────────────────────────────────────
// Mecanismo genérico y reutilizable: cualquier pantalla puede "suscribirse"
// con registrarRefresco('nombre-panel', asyncFn) para que aparezca el botón
// 🔄 arriba y se auto-actualice sola cada _REFRESCO_SEGUNDOS mientras el
// usuario esté parado en esa pantalla — sin recargar la página (location.reload)
// y por lo tanto sin perder la sesión ni tener que volver a loguearse.
// asyncFn debe: 1) volver a pedir los datos a Supabase, 2) llamar al render
// correspondiente. No toca inputs de formularios en edición.
const _REFRESCO_HANDLERS = {};
const _REFRESCO_SEGUNDOS = 25;
let _refrescoAutoTimer = null;
let _refrescoEnCurso = false;

function registrarRefresco(panel, fn){ _REFRESCO_HANDLERS[panel] = fn; }

async function ejecutarRefresco(manual){
  // 🔄 de arriba con una ventana a la vista: actualiza esa ventana.
  if (manual && _venMarcoActivo() && _ven.activa) { try { return await _ven.activa.ifr.contentWindow.ejecutarRefresco(true); } catch (e) { return; } }
  if (!manual && _venOculta()) return;   // ventana minimizada: se actualiza al volver a ella
  const panelActivo = document.querySelector('.panel.on');
  if(!panelActivo) return;
  const p = panelActivo.id.replace('p-','');
  const fn = _REFRESCO_HANDLERS[p];
  if(!fn || _refrescoEnCurso) return;
  _refrescoEnCurso = true;
  const btn = document.getElementById('btn-refresco');
  if(btn) btn.classList.add('girando');
  try{
    await fn();
    const marca = document.getElementById('refresco-marca');
    if(marca) marca.textContent = 'Act. ' + new Date().toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  }catch(e){
    console.error('[refresco]', e.message);
    if(manual) toast('No se pudo actualizar','err');
  } finally {
    _refrescoEnCurso = false;
    if(btn) btn.classList.remove('girando');
  }
}

function iniciarAutoRefresco(){
  detenerAutoRefresco();
  _refrescoAutoTimer = setInterval(()=>ejecutarRefresco(false), _REFRESCO_SEGUNDOS*1000);
}
function detenerAutoRefresco(){
  if(_refrescoAutoTimer){clearInterval(_refrescoAutoTimer);_refrescoAutoTimer=null;}
}

// Pausar el auto-refresco si el usuario cambia de pestaña/app (ahorra datos
// en el celu) y disparar un refresco al toque cuando vuelve.
document.addEventListener('visibilitychange', ()=>{
  if(document.hidden){detenerAutoRefresco();}
  else{
    const panelActivo=document.querySelector('.panel.on');
    if(panelActivo && _REFRESCO_HANDLERS[panelActivo.id.replace('p-','')]){
      ejecutarRefresco(false);
      iniciarAutoRefresco();
    }
  }
});

function actualizarVisibilidadBotonRefresco(p){
  const wrap = document.getElementById('refresco-wrap');
  const marca = document.getElementById('refresco-marca');
  if(!wrap) return;
  let hayHandler = !!_REFRESCO_HANDLERS[p];
  // Caso especial: el panel "carga" tiene 2 vistas (lista / nueva). El botón
  // de refresco solo tiene sentido en la vista nueva (donde se arman cargas
  // y aparecen pedidos nuevos). En la lista no aplica.
  if(p === 'carga'){
    const vistaNueva = document.getElementById('carga-vista-nueva');
    hayHandler = hayHandler && vistaNueva && vistaNueva.style.display !== 'none';
  }
  if(hayHandler){
    wrap.style.display='flex';
    if(marca)marca.textContent='';
    iniciarAutoRefresco();
  } else {
    wrap.style.display='none';
    detenerAutoRefresco();
  }
}

// ─── BREADCRUMB (migas de pan) ───────────────────────────────────────────
// Muestra la ruta de navegación arriba en el topbar (solo vista PC), tipo
// "Maestros › Clientes" o "Informes › Centro de informes › Mayores".
// Los emojis van envueltos en <span class="bc-emoji"> para que el CSS
// los vuelva blancos (filter:brightness(0) invert(1)) y no hagan ruido.
const _BC_GRUPOS = {
  maestros:     {icon:'🗂', label:'Maestros'},
  ventas:       {icon:'🛒', label:'Ventas'},
  logistica:    {icon:'🗺', label:'Logística'},
  compras:      {icon:'🛍', label:'Compras'},
  tesoreria:    {icon:'💰', label:'Tesorería'},
  contabilidad: {icon:'📒', label:'Contabilidad'},
  informes:     {icon:'📈', label:'Informes'},
  config:       {icon:'⚙️', label:'Configuración'}
};
const _BC_PANELES = {
  'dash':                {icon:'📊', label:'Dashboard'},
  'vendedor-home':       {icon:'🏠', label:'Inicio'},
  'clientes':            {icon:'👥', label:'Clientes'},
  'maestro-proveedores': {icon:'🏭', label:'Proveedores'},
  'listas-precios':      {icon:'💲', label:'Listas de precios'},
  'zonas':               {icon:'🗺', label:'Zonas'},
  'productos':           {icon:'📦', label:'Productos'},
  'stock':               {icon:'📊', label:'Stock'},
  'pedidos':             {icon:'🛒', label:'Pedidos'},
  'pedido-movil':        {icon:'📱', label:'Pedido móvil'},
  'carga':               {icon:'🚚', label:'Cargas'},
  'remitos':             {icon:'📄', label:'Remitos'},
  'remito-rapido':       {icon:'⚡', label:'Remito rápido'},
  'nc':                  {icon:'📋', label:'Notas de crédito'},
  'cuentas':             {icon:'⚖️', label:'Cuentas corrientes'},
  'hoja-ruta':           {icon:'🗺', label:'Hoja de ruta'},
  'compras':             {icon:'🧾', label:'Comprobantes'},
  'cobranza':            {icon:'💰', label:'Cobranza'},
  'rendicion':           {icon:'💼', label:'Rendición'},
  'tesoreria':           {icon:'🏦', label:'Caja y bancos'},
  'cheques':             {icon:'📋', label:'Cheques en cartera'},
  'contabilidad':        {icon:'📒', label:'Contabilidad'},
  'informes':            {icon:'📈', label:'Centro de informes'},
  'comisiones':          {icon:'👤', label:'Comisiones por persona'},
  'contrib-zona':        {icon:'📊', label:'Contrib. Marginal'},
  'saldos-zona':         {icon:'🗺️', label:'Saldos por Zona'},
  'gastos-fijos':        {icon:'📋', label:'Gastos Fijos'},
  'importar-historico':  {icon:'📥', label:'Importar histórico FoxPro'}
};
const _BC_PANEL_A_GRUPO = {
  'clientes':'maestros','cuentas':'maestros','productos':'maestros','stock':'maestros',
  'maestro-proveedores':'maestros','listas-precios':'maestros','zonas':'maestros',
  'pedidos':'ventas','pedido-movil':'ventas','carga':'ventas','remitos':'ventas',
  'remito-rapido':'ventas','nc':'ventas','nc-movil':'ventas',
  'hoja-ruta':'logistica',
  'compras':'compras',
  'cobranza':'tesoreria','rendicion':'tesoreria','tesoreria':'tesoreria',
  'cheques':'tesoreria','contabilidad':'contabilidad',
  'informes':'informes','comisiones':'informes','contrib-zona':'informes',
  'saldos-zona':'informes','gastos-fijos':'informes','importar-historico':'informes'
};
// Sub-niveles: cuando se cambia de tab DENTRO de un panel.
// Clave = "prefix:clave-tab", valor = {icon,label}
const _BC_SUB = {
  // Informes
  'inf:ventas':             {icon:'📅', label:'Ventas'},
  'inf:descuentos':         {icon:'🏷️', label:'Descuentos en remitos'},
  'inf:descuentos-cliente': {icon:'📉', label:'Descuentos contables por cliente'},
  'inf:clientes':           {icon:'👥', label:'Clientes'},
  'inf:productos':          {icon:'📦', label:'Productos'},
  'inf:comisiones':         {icon:'💰', label:'Comisiones'},
  'inf:comisiones2':        {icon:'⚙️', label:'Configuración de comisiones'},
  'inf:gerencial':          {icon:'📊', label:'Gerencial'},
  'inf:cmg-cli':            {icon:'👥', label:'CMG Clientes'},
  'inf:financiamiento':     {icon:'🏭', label:'Financiamiento'},
  'inf:financiero':         {icon:'📊', label:'Mayores'},
  'inf:fondos':             {icon:'💵', label:'Fondos'},
  'inf:plazos':             {icon:'📋', label:'Plazos'},
  'inf:calce':              {icon:'📊', label:'Calce de plazos'},
  'inf:historico':          {icon:'📈', label:'Evolución histórica'},
  // Contabilidad
  'cont:gastos':     {icon:'📝', label:'Gastos'},
  'cont:asientos':   {icon:'📖', label:'Asientos'},
  'cont:mayor':      {icon:'📊', label:'Mayor'},
  'cont:resultado':  {icon:'💹', label:'Resultado'},
  'cont:mensual':    {icon:'📅', label:'Mensual'},
  // Tesorería
  'teso:cobros': {icon:'📋', label:'Cobros'},
  'teso:pagos':  {icon:'💸', label:'Pagos a proveedores'},
  'teso:caja':   {icon:'🏧', label:'Saldo de caja'},
  'teso:concil': {icon:'🔍', label:'Conciliación'},
  // Listas de precios
  'lp:listas':   {icon:'📋', label:'Listas'},
  'lp:precios':  {icon:'💲', label:'Precios por lista'},
  'lp:clientes': {icon:'👥', label:'Clientes'},
  'lp:sim':      {icon:'🧮', label:'Simulador'}
};
// Estado del sub-nivel actual: {prefix:'inf', key:'ventas'} o null.
let _bcSubNivel = null;

// Llamar desde cada tab (infTab, contTab, tesoTab, lpTab) para que el
// breadcrumb se actualice al sub-nivel elegido.
function setBreadcrumbSub(prefix, key){
  if(typeof _rutaAlCambiarSub==='function') _rutaAlCambiarSub(prefix, key);   // la solapa va en la dirección
  if(_bcSubNivel && _bcSubNivel.prefix === prefix && _bcSubNivel.key === key) return;
  _bcSubNivel = {prefix, key};
  actualizarBreadcrumb(_bcPanelActual);
}
function limpiarBreadcrumbSub(){
  if(_bcSubNivel) { _bcSubNivel = null; }
}

// Cache del panel actual para que setBreadcrumbSub sepa qué pintar.
let _bcPanelActual = '';

function _bcEmoji(icon){
  return icon ? `<span class="bc-emoji">${icon}</span> ` : '';
}

function actualizarBreadcrumb(p){
  const bc = document.getElementById('breadcrumb-bar');
  if(!bc) return;
  _bcPanelActual = p;
  // Solo mostrar en vista escritorio. En móvil el topbar no aplica.
  if(usuarioActual?.vista === 'movil'){ bc.style.display='none'; return; }
  bc.style.display = '';
  // Paneles "raíz" no muestran breadcrumb (son el inicio de todo).
  if(p === 'menu' || p === 'dash' || p === 'vendedor-home'){
    bc.innerHTML = '';
    return;
  }
  const grupoKey = _BC_PANEL_A_GRUPO[p];
  const grupo = grupoKey ? _BC_GRUPOS[grupoKey] : null;
  const panel = _BC_PANELES[p] || {icon:'', label:p};
  const sep = '<span class="bc-sep">›</span>';
  let html = '';
  if(grupo){
    html += `${_bcEmoji(grupo.icon)}<span class="bc-crumb">${grupo.label}</span>${sep}`;
  }
  html += `${_bcEmoji(panel.icon)}<span class="bc-crumb">${panel.label}</span>`;
  // Sub-nivel (3° nivel) si hay uno activo para este panel.
  if(_bcSubNivel && _bcSubNivel.prefix){
    const prefixDelPanel = {
      'informes':'inf', 'contabilidad':'cont', 'tesoreria':'teso', 'listas-precios':'lp'
    }[p];
    if(prefixDelPanel && prefixDelPanel === _bcSubNivel.prefix){
      const sub = _BC_SUB[_bcSubNivel.prefix + ':' + _bcSubNivel.key];
      if(sub){
        html += sep + `${_bcEmoji(sub.icon)}<span class="bc-crumb">${sub.label}</span>`;
      }
    }
  }
  bc.innerHTML = html;
}

// Al entrar a una pantalla de consulta, el cursor va a su buscador. Salvo que
// ya se haya abierto un formulario encima (ej. "Nueva nota de crédito" desde
// el menú abre la pantalla y enseguida el formulario) o que el cursor ya esté
// en un casillero a la vista.
function _focoBuscador(id, ms = 100){
  setTimeout(()=>{
    if(document.querySelector('.mbg.on'))return;
    const a=document.activeElement;
    if(a&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)&&a.getClientRects().length)return;
    const q=document.getElementById(id);
    if(q&&q.getClientRects().length){q.focus();try{q.select();}catch(x){}}
  },ms);
}

function go(p,opts = {}) {
  // En la compu, el marco abre las pantallas en ventanas (js/ventanas.js).
  if (_venAntesDeGo(p)) return;
  // Limpiar overlays de confirmación huérfanos: si quedó alguno vivo de un
  // flujo previo (cobro o pedido confirmado), se elimina al navegar a
  // cualquier otro panel. Evita que "tape" la pantalla destino.
  document.getElementById('pm-confirmacion-overlay')?.remove();

  // Hoja de ruta en móvil: solo para repartidores. Los vendedores no la ven
  // (ni por botón ni por URL vieja / go('hoja-ruta') colado desde algún lado).
  const esRepartidorMovil = usuarioActual?.rol === 'repartidor';

  //  VERIFICAR ACCESO A ESCRITORIO
  if (usuarioActual?.vista === 'movil') {
    // Paneles permitidos en móvil
    const panelesMoviles = ['vendedor-home', 'pedido-movil', 'cobranza-hoy', 'cobranza', 'pedidos', 'cuentas', 'nc-movil'];
    if (esRepartidorMovil) panelesMoviles.push('hoja-ruta');
    
    // Si el panel no está en la lista de permitidos
    if (!panelesMoviles.includes(p) && p !== 'vendedor-home') {
      // Si es admin con permiso, ofrecer cambiar a escritorio
      if (usuarioActual.esAdmin) {
        _confirmar('📱 ¿Querés cambiar a vista de escritorio para acceder a esta función?',
          {titulo:'Cambiar a escritorio', textoOk:'Ir a escritorio', textoCancelar:'Quedarme acá', peligro:false}
        ).then(ok => {
          if(ok){
            usuarioActual.vista = 'escritorio';
            usuarioActual.rol = 'admin';
            mostrarVistaEscritorio();
            setTimeout(() => go(p), 300);
          }
        });
        return;
      } else {
        // Vendedor/repartidor: no tiene acceso
        toast('⚠️ Esta función solo está disponible en la versión de escritorio', 'info');
        return;
      }
    }
  }
  

  //  Limpiar parámetros de la URL para que no interfieran
  const params = new URLSearchParams(window.location.search);
  const origen = params.get('origen');
  if (p === 'remito-rapido' && origen === 'remitos') {
    window._origenRemito = 'remitos';
  } else {
    window._origenRemito = null;
  }
  
  // Limpiar la URL de parámetros para que no se queden pegados
  if (window.location.search) {
    const newUrl = window.location.pathname;
    window.history.replaceState({}, '', newUrl);
  }
  document.querySelectorAll('.panel').forEach(x=>x.classList.remove('on'));
  document.querySelectorAll('.nav-group').forEach(g=>g.classList.remove('active'));
  const panel=document.getElementById('p-'+p);
  if(panel)panel.classList.add('on');
  actualizarNavActivo(p);
  // Cerrar dropdowns
  document.querySelectorAll('.nav-group').forEach(g=>g.classList.remove('open'));
  // Si el usuario se va de Remito rápido a otro lado, cancelar la
  // facturación secuencial por carga en curso (evita que un remito suelto
  // más tarde siga saltando al próximo cajón de una carga ya abandonada).
  if(p!=='remito-rapido'&&typeof _facturandoCargaId!=='undefined'&&_facturandoCargaId)cancelarFacturarCarga();
  if(p==='remito-rapido')initRR();
  if(p==='informes')initInformes();
  if(p==='rendicion')initRendicion();
  if(p==='saldos-zona')initSaldosZona();
  if(p==='cobranza'){
    if(usuarioActual?.rol==='vendedor'||usuarioActual?.rol==='repartidor'){
      document.getElementById('cob-movil').style.display='block';
      document.getElementById('cob-form-inline').style.display='none';
      limpiarCobMovil();
      _cobmFiltroCli = null;
      cargarHojaRutaRepartidor().then(()=>{
        cobmRenderChipsCli();
        cobmRenderZonasAcordeon();
      });
      // Swipe: deslizar a la derecha en el paso de cobro = volver a elegir cliente
      initSwipeCobranza();
    } else {
      document.getElementById('cob-movil').style.display='none';
      document.getElementById('cob-form-inline').style.display='block';
      limpiarModalCobro();
      // "Imputar al guardar" solo tiene sentido para admin: es quien recibe el
      // pago directo, sin la rendición física vendedor/repartidor → oficina.
      const esAdminCob=usuarioActual?.esAdmin||usuarioActual?.rol==='admin'||usuarioActual?.rol_original==='admin';
      const wrapImp=document.getElementById('cob-imputar-wrap');
      if(wrapImp)wrapImp.style.display=esAdminCob?'block':'none';
    }
  }
  if(p==='vendedor-home'){
    const s=document.getElementById('vh-saludo');
    const f=document.getElementById('vh-fecha');
    if(s&&usuarioActual)s.textContent='Hola, '+esc(usuarioActual.nombre)+'!';
    if(f)f.textContent=new Date().toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'});
    renderVendedorHome();
  }
  if(p==='contabilidad'){contTab(_pendingContTab||'gastos');_pendingContTab=null;}
  if(p==='nc'){renderNCs();_focoBuscador('nc-q');}
  if(p==='hoja-ruta')hrInit();
  if(p==='cuentas'){
  // Filtro de estado según de dónde venga la navegación:
  //   · Con opts.filtroCC (KPI "Cuentas vencidas" del dashboard) → ese valor.
  //   · Sin opts (sidebar u otros accesos)                        → '' (Todos).
  const _ccf = document.getElementById('cc-f');
  if(_ccf) _ccf.value = (opts.filtroCC !== undefined) ? opts.filtroCC : '';
  const _ccq = document.getElementById('cc-q');
  if(_ccq) _ccq.value = '';
  _ccPg = 1;
  Promise.all([cargarRemitos(), cargarCobros(), cargarClientes()]).then(()=>{ renderCC(); });
  _focoBuscador('cc-q');
  }
  if(p==='clientes'){_focoBuscador('cli-q');}
  if(p==='productos'){_focoBuscador('pro-q');}
  if(p==='carga'){
    // Default: mostrar solo las cargas de HOY. Si el usuario ya tenía fechas
    // puestas, se respetan (por si viene de ver una carga de otro día).
    // Vacío en ambas = "todas las fechas", así que solo aplicamos default
    // cuando las dos están vacías.
    const fdEl=document.getElementById('car-fd');
    const fhEl=document.getElementById('car-fh');
    if(fdEl&&fhEl&&!fdEl.value&&!fhEl.value){
      fdEl.value=hoyLocal();
      fhEl.value=hoyLocal();
    }
    renderCargas();
  }
  if(p==='remitos'){_focoBuscador('rem-q');}
  if(p==='maestro-proveedores'){_focoBuscador('prov-q');}
  if(p==='pedidos'){
    // Filtro de estado según de dónde venga la navegación:
    //   · Con opts.filtroPedidos (KPI del dashboard) → ese valor.
    //   · Sin opts (sidebar u otros accesos)         → '' (Todos).
    // Después siempre se re-renderiza la lista, para que el filtro que
    // acabamos de aplicar se vea reflejado en las filas.
    const sel = document.getElementById('ped-est');
    if(sel) sel.value = (opts.filtroPedidos !== undefined) ? opts.filtroPedidos : '';
    // Para vendedores sin admin: usar la vista móvil unificada (hoy)
    if((usuarioActual?.rol==='vendedor'||usuarioActual?.rol==='repartidor')&&!usuarioActual?.esAdmin&&usuarioActual?.rol_original!=='admin'){
      verMisPedidosHoy();
      return;
    }
    const bv=document.getElementById('pedidos-btn-volver-movil');
    const bd=document.getElementById('btn-nuevo-pedido-desk');
    if(bv) bv.style.display='none';
    if(bd) bd.style.display=(usuarioActual?.esAdmin||usuarioActual?.rol==='admin')?'inline-flex':'none';
    renderPedidos();
    _focoBuscador('ped-q');
  }
  if(p==='listas-precios')initListasPrecios();
  if(p==='maestro-proveedores')renderProveedores();
  if(p==='comisiones')initComisiones();
  if(p==='contrib-zona')initContribZona();
  if(p==='gastos-fijos')initGastosFijos();
  if(p==='zonas'){renderZonas();_focoBuscador('zona-q');}
  if(p==='importar-historico')initImportarHistorico();
  if(p==='tesoreria')initTesoreria();
  if(p==='cheques')renderChequesCartera();
  if(p==='compras'){renderComprobantes();_focoBuscador('comp-q');}
  if(p==='remitos'){const f=document.getElementById('rem-grupo-fecha');if(f&&!f.value)f.value=hoyLocal();}
  // Actualizar sidebar activo
  document.querySelectorAll('.sidebar-item,.sidebar-dash').forEach(b=>b.classList.remove('on'));
  document.querySelectorAll(`[data-p="${p}"]`).forEach(b=>b.classList.add('on'));
  document.querySelectorAll('.sidebar-group').forEach(g=>g.classList.remove('active'));
  const grupoMap = {
    'clientes':'maestros','cuentas':'maestros','productos':'maestros','stock':'maestros','maestro-proveedores':'maestros','listas-precios':'maestros',
    'pedidos':'ventas','pedido-movil':'ventas','carga':'ventas','remitos':'ventas','remito-rapido':'ventas','nc':'ventas','nc-movil':'ventas',
    'cobranza':'tesoreria','rendicion':'tesoreria','tesoreria':'tesoreria','cheques':'tesoreria','contabilidad':'tesoreria',
    'informes':'informes','comisiones':'informes','contrib-zona':'informes','gastos-fijos':'informes','importar-historico':'informes'
  };
  actualizarVisibilidadBotonRefresco(p);
  limpiarBreadcrumbSub();
  actualizarBreadcrumb(p);
  const g=grupoMap[p];
  if(g){const sg=document.getElementById('sg-'+g);if(sg)sg.classList.add('active');}

  // Navegación con History API: registrar el paso para que el botón "atrás"
  // del navegador/celular vuelva al panel anterior. La primera navegación de
  // la sesión usa replaceState (no agrega entrada) para que el panel inicial
  // no quede duplicado en el history.
  if(!opts.fromPop){
    _navPanelActual = p;
    const st = {type:'panel', panel:p}, url = _rutaParaEstado(st);   // en la compu: #/cobranza, etc.
    if(!_navInicializado){
      history.replaceState(st, '', url);
      _navInicializado = true;
    } else {
      history.pushState(st, '', url);
    }
  } else {
    _navPanelActual = p;
  }
  // Teclado estilo Eternum (js/teclado.js): camino recorrido, menú y barra de teclas.
  if(typeof _tecAlNavegar === 'function') _tecAlNavegar(p);
}

// ─── MENÚ HAMBURGUESA (mostrar/ocultar sidebar) ───
// Punto de partida para navegar sin mouse: foco inicial al entrar y destino
// final de Escape. No hace nada si la hamburguesa está oculta (vista móvil).
function focoHamburguesa(){
  const btn=document.getElementById('btn-menu');
  if(btn&&btn.style.display!=='none')btn.focus();
}

// Flechas arriba/abajo entre los ítems visibles del sidebar mientras está
// abierto (botones de módulo e ítems de los grupos desplegados, en orden).
// Se registra una sola vez (no depende de qué camino de login lo abrió).
let _sidebarKeyNavInit=false;
function initSidebarKeyNav(){
  if (_sidebarKeyNavInit) return;
  _sidebarKeyNavInit = true;
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  sidebar.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    e.stopPropagation();
    const visibles = [...sidebar.querySelectorAll('.sidebar-dash, .sidebar-group-btn, .sidebar-item')]
      .filter(el => el.offsetParent !== null && el.getBoundingClientRect().height > 0);
    const idx = visibles.indexOf(document.activeElement);
    if (idx === -1) return;
    const nuevo = e.key === 'ArrowDown' ? Math.min(idx + 1, visibles.length - 1) : Math.max(idx - 1, 0);
    visibles[nuevo]?.focus();
  });
}

function abrirMenu(){
  const sidebar=document.getElementById('sidebar');
  if(sidebar){sidebar.classList.add('open');sidebar.removeAttribute('inert');}
  document.getElementById('sidebar-overlay')?.classList.add('open');
  const btn=document.getElementById('btn-menu');
  if(btn){btn.setAttribute('aria-expanded','true');btn.textContent='✕';}
  setTimeout(()=>{
    const first=sidebar?.querySelector('.sidebar-dash:not([style*="display:none"])');
    if(first)first.focus();
  },260);
}
function cerrarMenu(){
  const sidebar=document.getElementById('sidebar');
  const teniaFoco=sidebar?.contains(document.activeElement);
  if(sidebar){sidebar.classList.remove('open');sidebar.setAttribute('inert','');}
  document.getElementById('sidebar-overlay')?.classList.remove('open');
  const btn=document.getElementById('btn-menu');
  if(btn){
    btn.setAttribute('aria-expanded','false');
    btn.textContent='☰';
    if(teniaFoco)btn.focus();
  }
}
function toggleMenu(){
  document.getElementById('sidebar')?.classList.contains('open')?cerrarMenu():abrirMenu();
}
document.addEventListener('DOMContentLoaded',()=>{
  // Cerrar el menú al elegir un ítem de navegación (no al abrir/cerrar un grupo)
  document.getElementById('sidebar')?.addEventListener('click',e=>{
    if(e.target.closest('.sidebar-item,.sidebar-dash'))cerrarMenu();
  });
  // Tecla Inicio en cualquier lugar de una fila de Comprobantes de compra: ver ese comprobante
  document.getElementById('comp-tbody')?.addEventListener('keydown',e=>{
    if(e.key!=='Home')return;
    const tr=e.target.closest('tr[data-comp-id]');if(!tr)return;
    e.preventDefault();
    verComprobanteCompra(parseInt(tr.dataset.compId));
  });
});


function toggleSidebar(grupo){
  const sg=document.getElementById('sg-'+grupo);
  if(!sg)return;
  const open=sg.classList.contains('open');
  // Cerrar todos
  document.querySelectorAll('.sidebar-group').forEach(g=>{
    g.classList.remove('open');
    const chev=g.querySelector('.sidebar-group-btn span');
    if(chev)chev.textContent='▶';
  });
  if(!open){
    sg.classList.add('open');
    const chev=document.getElementById('sc-'+grupo);
    if(chev)chev.textContent='▼';
    // Foco al primer item
    const first=sg.querySelector('.sidebar-item');
    if(first)setTimeout(()=>first.focus(),50);
  }
}

// Navegación teclado en sidebar: Enter y Escape. (Las flechas ↑↓ las maneja
// initSidebarKeyNav, que corta el evento antes de que llegue acá.)
document.addEventListener('keydown',e=>{
  const active=document.activeElement;

  if(active?.classList.contains('sidebar-group-btn')||active?.classList.contains('sidebar-dash')){
    if(e.key==='Enter'){
      e.preventDefault();
      const grupo=active.closest('.sidebar-group')?.id?.replace('sg-','');
      if(grupo){
        // Si está cerrado, abrirlo y bajar al primer item
        const sg=document.getElementById('sg-'+grupo);
        if(!sg.classList.contains('open')){
          toggleSidebar(grupo);
        } else {
          // Si ya está abierto, bajar a items
          const first=sg.querySelector('.sidebar-item');
          if(first)first.focus();
        }
      } else {
        // Es el Dashboard u otro botón directo
        active.click();
      }
    }
  }

  if(active?.classList.contains('sidebar-item')){
    if(e.key==='Enter'){e.preventDefault();active.click();}
    if(e.key==='Escape'){
      const grupo=active.closest('.sidebar-group')?.id?.replace('sg-','');
      if(grupo)toggleSidebar(grupo);
      const btn=active.closest('.sidebar-group')?.querySelector('.sidebar-group-btn');
      if(btn)btn.focus();
    }
  }
});

// ─── BUSCADOR GLOBAL F3 ───
let _f3Tab = 'todo';

let _f3Idx = -1;

document.addEventListener('keydown', function(e){
  if(e.key === 'F3'){
    e.preventDefault();
    f3Abrir();
  }
  if(e.key === 'Escape'){
    const f3 = document.getElementById('f3-modal');
    if(f3 && f3.style.display !== 'none'){f3Cerrar();return;}
    const openModal = document.querySelector('.mbg.on');
    if(openModal){cerrar(openModal.id);return;}
  }
});

function f3Abrir(){
  const modal = document.getElementById('f3-modal');
  modal.style.display = 'flex';
  const input = document.getElementById('f3-input');
  input.value = '';
  input.focus();
  _f3Idx = -1;
  f3Buscar();
}

function f3Cerrar(){
  document.getElementById('f3-modal').style.display = 'none';
}

document.addEventListener('DOMContentLoaded', function(){
  const f3m = document.getElementById('f3-modal');
  if(f3m) f3m.addEventListener('click', function(e){ if(e.target === this) f3Cerrar(); });
});

function f3SetTab(tab){
  _f3Tab = tab;
  _f3Idx = -1;
  ['todo','clientes','productos','remitos'].forEach(t=>{
    const btn = document.getElementById('f3-tab-'+t);
    if(btn){ btn.style.background = t===tab ? 'var(--P)' : ''; btn.style.color = t===tab ? '#fff' : ''; }
  });
  f3Buscar();
}

function f3Buscar(){
  const q = (document.getElementById('f3-input').value||'').toLowerCase().trim();
  const el = document.getElementById('f3-resultados');
  _f3Idx = -1;
  
  if(q.length < 1){
    el.innerHTML = '<div style="color:var(--txt2);text-align:center;padding:20px;font-size:13px">Escribí para buscar...</div>';
    return;
  }
  
  let html = '';
  let count = 0;
  
  // Clientes
  if(_f3Tab === 'todo' || _f3Tab === 'clientes'){
    const clis = buscarEnt(_clientes, q, {extra:['localidad']}).slice(0,8);
    if(clis.length){
      html += '<div style="font-size:11px;font-weight:600;color:var(--txt2);padding:4px 8px;text-transform:uppercase">Clientes</div>';
      clis.forEach(c=>{
        html += `<div class="f3-item" data-type="cliente" data-id="${c.id}" 
          style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:6px;cursor:pointer"
          onmouseenter="f3Hover(this)" onclick="f3Seleccionar('cliente',${c.id})">
          <div>
            <div style="font-size:13px;font-weight:600">${codTag(c)}${esc(c.nombre)}</div>
            <div style="font-size:11px;color:var(--txt2)">${esc(c.localidad||'')} · ${esc(c.telefono||'')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:13px;font-weight:600;color:var(--D)">${fmt(c.saldo||0)}</div>
            <div style="font-size:10px;color:var(--txt2)">saldo</div>
          </div>
        </div>`;
        count++;
      });
    }
  }
  
  // Productos
  if(_f3Tab === 'todo' || _f3Tab === 'productos'){
    const pros = buscarEnt(_productos, q, {extra:['rubro']}).slice(0,8);
    if(pros.length){
      html += '<div style="font-size:11px;font-weight:600;color:var(--txt2);padding:4px 8px;text-transform:uppercase;margin-top:4px">Productos</div>';
      pros.forEach(p=>{
        html += `<div class="f3-item" data-type="producto" data-id="${p.id}"
          style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:6px;cursor:pointer"
          onmouseenter="f3Hover(this)" onclick="f3Seleccionar('producto',${p.id})">
          <div>
            <div style="font-size:13px;font-weight:600">${esc(p.nombre)}</div>
            <div style="font-size:11px;color:var(--txt2)">Cód: ${p.codigo||'-'} · ${esc(p.rubro||'')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:13px;font-weight:600">${fmt(p.precio||0)}</div>
            <div style="font-size:10px;color:var(--txt2)">stock: ${p.stock||0}</div>
          </div>
        </div>`;
        count++;
      });
    }
  }
  
  // Remitos
  if(_f3Tab === 'todo' || _f3Tab === 'remitos'){
    const rems = (_remitos||[]).filter(r=>{
      const cli = (_clientes||[]).find(c=>c.id===r.cliente_id);
      return (cli?.nombre||'').toLowerCase().includes(q) || String(r.id||'').includes(q) || String(r.numero||'').includes(q);
    }).slice(0,6);
    if(rems.length){
      html += '<div style="font-size:11px;font-weight:600;color:var(--txt2);padding:4px 8px;text-transform:uppercase;margin-top:4px">Remitos</div>';
      rems.forEach(r=>{
        const cli = (_clientes||[]).find(c=>c.id===r.cliente_id);
        html += `<div class="f3-item" data-type="remito" data-id="${r.id}"
          style="display:flex;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:6px;cursor:pointer"
          onmouseenter="f3Hover(this)" onclick="f3Seleccionar('remito',${r.id})">
          <div>
            <div style="font-size:13px;font-weight:600">R-${String(r.id).padStart(4,'0')} · ${esc(cli?.nombre||'-')}</div>
            <div style="font-size:11px;color:var(--txt2)">${r.fecha} · ${r.cobrado?'✓ cobrado':'pendiente'}</div>
          </div>
          <div style="font-size:13px;font-weight:600;color:var(--D)">${fmt(r.total||0)}</div>
        </div>`;
        count++;
      });
    }
  }
  
  if(!count){
    html = '<div style="color:var(--txt2);text-align:center;padding:20px;font-size:13px">Sin resultados para "'+q+'"</div>';
  }
  
  el.innerHTML = html;
}

function f3Hover(el){
  document.querySelectorAll('.f3-item').forEach(e=>e.style.background='');
  el.style.background = 'var(--bg2)';
  _f3Idx = Array.from(el.parentElement.querySelectorAll('.f3-item')).indexOf(el);
}

function f3NavKey(e){
  const items = document.querySelectorAll('.f3-item');
  if(e.key==='ArrowDown'){ e.preventDefault(); _f3Idx=Math.min(_f3Idx+1,items.length-1); }
  else if(e.key==='ArrowUp'){ e.preventDefault(); _f3Idx=Math.max(_f3Idx-1,0); }
  else if(e.key==='Enter' && items.length){ e.preventDefault(); items[_f3Idx>=0?_f3Idx:0]?.click(); return; }   // sin marcar, el primero (el código exacto)
  items.forEach((el,i)=>el.style.background=i===_f3Idx?'var(--bg2)':'');
  items[_f3Idx]?.scrollIntoView({block:'nearest'});
}

function f3Seleccionar(tipo, id){
  f3Cerrar();
  if(_venMarcoActivo()){ _venF3(tipo, id); return; }   // desde el menú: en una ventana
  if(tipo==='cliente'){
    go('clientes');
    setTimeout(()=>{
      const q = document.getElementById('cli-q');
      const c = (_clientes||[]).find(x=>x.id===id);
      if(q && c){ q.value=codEnt(c)||c.nombre; renderClientes(); }
    },300);
  } else if(tipo==='producto'){
    go('productos');
    setTimeout(()=>{
      const q = document.getElementById('pro-q');
      const p = (_productos||[]).find(x=>x.id===id);
      if(q && p){ q.value=codEnt(p)||p.nombre; renderProductos(); }
    },300);
  } else if(tipo==='remito'){
    go('remitos');
    setTimeout(()=>{
      // El remito elegido, por su número (casillero "N° de remito").
      const q = document.getElementById('rem-q'), n = document.getElementById('rem-nro');
      if(q && n){ q.value=''; n.value=id; renderRemitos(); }
    },300);
  }
}

// ─── NAVEGACIÓN GLOBAL POR TECLADO (FoxPro-style) ────────────────────────────
function _navGetFocusables(from){
  if(from.closest('.drop'))return[];
  const scope=from.closest('.mbg')||from.closest('.panel')||document.body;
  // Incluye inputs, selects y botones. Los botones del footer de modal
  // (.mf) quedan EXCLUIDOS para no caer por accidente en Guardar/Cancelar
  // con la flecha y cerrar el modal sin querer.
  const sel='input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]),select:not([disabled]):not([tabindex="-1"]),button:not([disabled]):not([tabindex="-1"])';
  const all=[...scope.querySelectorAll(sel)].filter(el=>{
    if(el.offsetParent===null) return false;
    if(el.closest('.drop')) return false;
    if(el.closest('.mf')) return false;    // botones de footer de modal
    return true;
  });
  const wi=all.filter(el=>el.tabIndex>0).sort((a,b)=>a.tabIndex-b.tabIndex);
  const wo=all.filter(el=>!(el.tabIndex>0));
  return[...wi,...wo];
}

function _navNext(el){const ls=_navGetFocusables(el);const i=ls.indexOf(el);if(i>=0&&i<ls.length-1){const nx=ls[i+1];nx.focus();try{nx.select();}catch(x){}}}

function _navPrev(el){const ls=_navGetFocusables(el);const i=ls.indexOf(el);if(i>0){const pv=ls[i-1];pv.focus();try{pv.select();}catch(x){}}}

function _popupDetalleProducto(p){
  document.getElementById('_gl-det-popup')?.remove();
  const ov=document.createElement('div');
  ov.id='_gl-det-popup';
  ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9990;display:flex;align-items:center;justify-content:center;padding:16px';
  ov.innerHTML=`<div style="background:var(--bg);border-radius:14px;padding:24px;max-width:460px;width:100%;box-shadow:0 8px 40px rgba(0,0,0,.3)">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <span style="font-size:16px;font-weight:700">${esc(p.nombre)}</span>
      <button onclick="document.getElementById('_gl-det-popup').remove()" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--txt2);line-height:1">✕</button>
    </div>
    <table style="width:100%;font-size:13px;border-collapse:collapse">
      ${p.codigo!=null?`<tr><td style="color:var(--txt2);padding:5px 0;width:130px">Código</td><td style="font-weight:700">${p.codigo}</td></tr>`:''}
      <tr><td style="color:var(--txt2);padding:5px 0">Unidad</td><td>${p.unidad||p.un||'—'}</td></tr>
      <tr><td style="color:var(--txt2);padding:5px 0">Precio</td><td style="font-weight:700;color:var(--P);font-size:15px">${fmt(p.precio||0)}</td></tr>
      ${p.precio_kg?`<tr><td style="color:var(--txt2);padding:5px 0">Precio KG</td><td style="font-weight:700">${fmt(p.precio_kg)}</td></tr>`:''}
      ${p.iva?`<tr><td style="color:var(--txt2);padding:5px 0">IVA</td><td>${p.iva}%</td></tr>`:''}
      ${p.categoria?`<tr><td style="color:var(--txt2);padding:5px 0">Categoría</td><td>${esc(p.categoria)}</td></tr>`:''}
      ${p.proveedor?`<tr><td style="color:var(--txt2);padding:5px 0">Proveedor</td><td>${esc(p.proveedor)}</td></tr>`:''}
    </table>
    <div style="text-align:center;margin-top:16px"><button onclick="document.getElementById('_gl-det-popup').remove()" class="btn" style="padding:8px 28px">Cerrar</button></div>
  </div>`;
  ov.onclick=e=>{if(e.target===ov)ov.remove();};
  document.body.appendChild(ov);
  setTimeout(()=>ov.querySelector('button')?.focus(),50);
}

function _verDetalleDesdeInput(el){
  const fid=el.id||'';
  const val=(el.value||'').trim();
  if(!val)return;
  // Helper: busca campo oculto complementario (*-id) para el campo actual
  const _hid=(suf='')=>{
    for(const s of['-q','-cod','-nom','-nro','-label','-nombre','-search']){
      if(fid.endsWith(s)){const h=document.getElementById(fid.slice(0,-s.length)+suf);if(h?.value)return h.value;}
    }
    return '';
  };
  // CLIENTE (campo contiene "cli" pero no "prov")
  if(/cli/.test(fid)&&!/prov/.test(fid)){
    const hid=_hid('-id');
    const c=(hid&&_clientes.find(x=>String(x.id)===String(hid)))
           ||_clientes.find(x=>String(x.codigo)===val)
           ||_clientes.find(x=>x.nombre.toLowerCase()===val.toLowerCase());
    if(c){histCliente(c.id);return;}
  }
  // CLIENTE en cob-q y cc-q (campos de búsqueda de cliente sin "cli" en el ID)
  if(fid==='cob-q'){
    const hid=document.getElementById('cob-cli-id')?.value;
    const c=(hid&&_clientes.find(x=>String(x.id)===String(hid)))||_clientes.find(x=>x.nombre.toLowerCase().startsWith(val.toLowerCase()));
    if(c){histCliente(c.id);return;}
  }
  if(fid==='cc-q'){
    const c=_clientes.find(x=>x.nombre.toLowerCase().startsWith(val.toLowerCase())||String(x.codigo)===val);
    if(c){histCliente(c.id);return;}
  }
  // PRODUCTO por código exacto (rr-cod, np-cod, etc.)
  if(/\bcod\b/.test(fid)&&!/cli|prov|rem/.test(fid)){
    const p=entPorCodigo(_productos,val);
    if(p){_popupDetalleProducto(p);return;}
  }
  // PRODUCTO por campo de búsqueda (rr-pro-q, np-pro-q, etc.)
  if(/pro/.test(fid)&&!/prov|cli/.test(fid)){
    const hid=_hid('-id');
    const p=(hid&&_productos.find(x=>String(x.id)===String(hid)))
            ||(_rrProTemp&&fid.startsWith('rr')&&_rrProTemp)
            ||_productos.find(x=>x.nombre.toLowerCase().startsWith(val.toLowerCase()));
    if(p){_popupDetalleProducto(p);return;}
  }
  // REMITO por número
  if(/rem/.test(fid)){
    const rid=val.replace(/^R-0*/i,'');
    const r=_remitos.find(x=>String(x.id)===rid);
    if(r){verRemito(r.id);return;}
  }
}

document.addEventListener('keydown',function(e){
  if(e.defaultPrevented)return;
  const el=e.target;
  const tag=el.tagName;
  if(tag!=='INPUT'&&tag!=='SELECT'&&tag!=='BUTTON')return;
  if(el.closest('.drop'))return;

  // ←/→ siempre navegan entre campos
  if(e.key==='ArrowRight'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){e.preventDefault();_navNext(el);return;}
  if(e.key==='ArrowLeft'  &&!e.ctrlKey&&!e.altKey&&!e.shiftKey){e.preventDefault();_navPrev(el);return;}

  // ↓/↑ navegan igual que ←/→, EXCEPTO en los controles donde el
  // navegador ya usa las flechas para otra cosa:
  //   · input[type=number] → sube/baja el valor con step
  //   · select             → cambia la opción elegida
  //   · textarea           → mueve el cursor
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){
    const esNumber = el.tagName==='INPUT' && el.type==='number';
    const esSelect = el.tagName==='SELECT';
    const esTextarea = el.tagName==='TEXTAREA';
    if(esNumber||esSelect||esTextarea) return; // comportamiento nativo
    e.preventDefault();
    if(e.key==='ArrowDown') _navNext(el);
    else                    _navPrev(el);
    return;
  }

  if(e.key==='Home'){_verDetalleDesdeInput(el);}
});

function volverDeRemito() {
  sessionStorage.removeItem('origenRemito');
  go('remitos');
}

//Forzar scroll en dashboard 
function fixDashScroll() {
  const dash = document.getElementById('p-dash');
  if (!dash || !dash.classList.contains('on')) return;
  
  const canvases = dash.querySelectorAll('canvas');
  canvases.forEach(c => {
    c.style.touchAction = 'pan-y';
    c.style.pointerEvents = 'auto';
    
    // NO prevenir el scroll
    c.addEventListener('wheel', function(e) {
      // Solo permitir que el scroll pase al contenedor
      e.stopPropagation();
    }, { passive: true });
  });
}

// Ejecutar cuando se muestra el dashboard
const observer = new MutationObserver(() => {
  const dash = document.getElementById('p-dash');
  if (dash && dash.classList.contains('on')) {
    setTimeout(fixDashScroll, 300);
  }
});
observer.observe(document.getElementById('main-body'), { 
  childList: true, 
  subtree: true,
  attributes: true,
  attributeFilter: ['class']
});

// También ejecutar al cargar
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(fixDashScroll, 500);
});

// ═══════════════════════════════════════════════════════════════
// VISTAS: ESCRITORIO vs MÓVIL
// ═══════════════════════════════════════════════════════════════

function mostrarVistaMovil() {
  // Ocultar sidebar y navegación
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const nav = document.getElementById('main-nav');
  const btnMenu = document.getElementById('btn-menu');
  
  if (sidebar) sidebar.style.display = 'none';
  if (overlay) overlay.style.display = 'none';
  if (nav) nav.style.display = 'none';
  if (btnMenu) btnMenu.style.display = 'none';
  
  // Ocultar todos los paneles
  document.querySelectorAll('.panel').forEach(p => {
    p.classList.remove('on');
    p.style.display = 'none';
  });
  
  // Mostrar el home del vendedor
  const home = document.getElementById('p-vendedor-home');
  if (home) {
    home.classList.add('on');
    home.style.display = 'flex';
  }
  
  // // Si es admin, mostrar botón para volver a escritorio
  // if (usuarioActual?.esAdmin) {
  //   const btnAdmin = document.getElementById('btn-volver-admin');
  //   if (btnAdmin) btnAdmin.style.display = 'flex';
  // } else {
  //   const btnAdmin = document.getElementById('btn-volver-admin');
  //   if (btnAdmin) btnAdmin.style.display = 'none';
  // }
  
  // Mostrar toggle de rol solo si tiene dualRolMovil. Si NO lo tiene,
  // hay que ocultarlo explícitamente: sin este else, un usuario que
  // inició con dualRol y después cierra sesión y entra con uno que no
  // lo tiene, se queda viendo el botón pegado del login anterior.
  const btnRol = document.getElementById('btn-cambiar-rol-movil');
  if (btnRol) {
    if (usuarioActual?.dualRolMovil) {
      btnRol.style.display = 'flex';
      actualizarBtnRolMovil();
    } else {
      btnRol.style.display = 'none';
    }
  }

    // Mostrar elementos solo-móvil
  document.querySelectorAll('.movil-only').forEach(el => {
    el.style.display = '';
  });
}

// Recalcula _clientes a partir de _clientesTodos según el rol actual.
//   · Admin / Repartidor → _clientes = universo completo.
//   · Vendedor (incluye dualRol en rol vendedor) → solo los suyos
//     + los que no tienen vendedor asignado.
// No hace fetch: opera sobre lo que ya está en memoria. Así el
// cambio de rol es instantáneo.
function _aplicarFiltroClientesPorRol(){
  if(!_clientesTodos.length){ _clientes = []; return; }
  const esAdmin = usuarioActual?.esAdmin
    || usuarioActual?.rol === 'admin'
    || usuarioActual?.rol_original === 'admin';
  const esRepartidor = usuarioActual?.rol === 'repartidor';

  if(usuarioActual?.vendedor && !esAdmin && !esRepartidor){
    const v = usuarioActual.vendedor.toLowerCase();
    _clientes = _clientesTodos.filter(c => {
      const cv = (c.vendedor || '').toLowerCase();
      return cv === '' || cv.includes(v);
    });
  } else {
    _clientes = _clientesTodos;
  }
}

function mostrarVistaEscritorio() {
  // Mostrar sidebar y navegación
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const nav = document.getElementById('main-nav');
  const btnMenu = document.getElementById('btn-menu');
  
  if (sidebar) sidebar.style.display = '';
  if (overlay) overlay.style.display = '';
  if (nav) nav.style.display = 'flex';
  if (btnMenu) btnMenu.style.display = '';
  
  // Ocultar el home del vendedor
  const home = document.getElementById('p-vendedor-home');
  if (home) {
    home.classList.remove('on');
    home.style.display = 'none';
  }
  
  // Ocultar botones de cambio
  const btnAdmin = document.getElementById('btn-volver-admin');
  if (btnAdmin) btnAdmin.style.display = 'none';
  const btnRol = document.getElementById('btn-cambiar-rol-movil');
  if (btnRol) btnRol.style.display = 'none';
  _rutaLinksBarra();   // clic derecho → abrir en otra pestaña
}

function toggleVista() {
  if (!usuarioActual) return;
  
  if (usuarioActual.vista === 'escritorio') {
    usuarioActual.vista = 'movil';
    usuarioActual.rol = 'vendedor'; // Por defecto
    mostrarVistaMovil();
    renderVendedorHome();
    go('vendedor-home');
    toast('📱 Cambiado a vista móvil');
  } else {
    usuarioActual.vista = 'escritorio';
    usuarioActual.rol = usuarioActual.rol_original || 'admin';
    mostrarVistaEscritorio();
    go('menu');
    toast('💻 Cambiado a vista escritorio');
  }

    // Ocultar elementos solo-móvil
  document.querySelectorAll('.movil-only').forEach(el => {
    el.style.display = 'none !important';
  });
}

// ─── TRAER TODOS LOS REGISTROS CON PAGINACIÓN ───
async function traerTodos(tabla, select, orderBy) {
  let all = [];
  let from = 0;
  const pageSize = 1000;
  let hasMore = true;

  while (hasMore) {
    let query = sb.from(tabla).select(select);
    if (orderBy) query = query.order(orderBy, { ascending: true });
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) {
      console.error(`[traerTodos] Error en ${tabla}:`, error);
      break;
    }
    if (!data || data.length === 0) {
      hasMore = false;
      break;
    }
    all = all.concat(data);
    from += pageSize;
    if (data.length < pageSize) hasMore = false;
  }
  return all;
}

// ─── RELEER ANTES DE GRABAR (solo compu) ───
// Los saldos y el stock se calculan sobre lo que hay en memoria, que puede
// haber quedado viejo si se grabó en otra pestaña o en otra compu. Esto trae
// el valor actual de la base y lo pone en esos objetos, justo antes de la
// cuenta. Achica el riesgo a fracciones de segundo, no lo elimina: para eso
// la cuenta tiene que hacerse dentro de Supabase.
const _RELEER_CAMPOS = {
  clientes:'id,saldo,total_comprado', productos:'id,stock,costo',
  remitos:'id,saldo_pendiente,cobrado,anulado,total,forma_cobro', cobros:'id,estado_rendicion'
};
async function _releer(tabla, objs){
  if(!_pestActiva()) return true;
  objs = (objs||[]).filter(Boolean);
  const ids = [...new Set(objs.map(o=>o.id))];
  if(!ids.length) return true;
  const memoria = {clientes:_clientes, productos:_productos, remitos:_remitos, cobros:_cobros}[tabla];
  for(let i=0;i<ids.length;i+=100){
    const tanda = ids.slice(i,i+100);
    let data=null;
    for(let intento=0;intento<2&&!data;intento++){
      try{ ({data}=await sb.from(tabla).select(_RELEER_CAMPOS[tabla]).in('id',tanda)); }catch(e){}
    }
    if(!data){ toast(`⚠️ No se pudo releer ${tabla} antes de grabar: revisá que el saldo o el stock haya quedado bien`,'err',9000); return false; }
    data.forEach(d=>{
      objs.forEach(o=>{ if(o.id===d.id) Object.assign(o,d); });
      const m=memoria.find(x=>x.id===d.id); if(m) Object.assign(m,d);
    });
  }
  return true;
}

// ─── WRAPPER DE ERRORES PARA CONSULTAS SUPABASE ───
async function q(promesa, contexto) {
  try {
    const { data, error } = await promesa;
    if (error) {
      console.error(`[${contexto}] Error:`, error.message, error.details);
      toast(`⚠️ No se pudieron cargar los datos de ${contexto}`, 'err', 4000);
      return null; // null = falló (distinto de [] que significa "sin datos")
    }
    return data || [];
  } catch (e) {
    console.error(`[${contexto}] Excepción:`, e);
    toast(`⚠️ Error al cargar ${contexto}`, 'err', 4000);
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════
// NAVEGACIÓN CON HISTORY API
// Hace que el botón "atrás" del navegador/celular funcione como en una
// app nativa: cierra modales, sidebar y F3 si están abiertos; navega entre
// paneles; y desde el panel base sale del sitio.
// ═══════════════════════════════════════════════════════════════

let _navPanelActual = '';       // panel actualmente visible (espejo de _panelActual)
let _navDesdePopstate = false;  // evita que un popstate dispare un pushState
let _navInicializado = false;   // primera navegación: replaceState en vez de push

// Empuja un estado al history (solo si no viene de un popstate).
function _navPush(state) {
  if (_navDesdePopstate) return;
  const url = _rutaParaEstado(state);
  if (_navReemplazar) { _navReemplazar = false; history.replaceState(state, '', url); return; }
  history.pushState(state, '', url);
}

let _navReemplazar = false;    // F5 con una ventana abierta: reusar su paso del historial
let _navConsumosPropios = 0;   // cuántos history.back() propios están pendientes

// Consume un estado: equivale a "el usuario tocó atrás". Se usa cuando una
// capa se cierra por métodos normales (botón, Escape) para no dejar un estado
// fantasma en el history.
function _navConsumir() {
  _navDesdePopstate = true;
  _navConsumosPropios++;
  history.back();
  setTimeout(() => { _navDesdePopstate = false; }, 0);
}

// Cierra la capa más alta que esté abierta, en orden de prioridad:
// F3 → modal → sidebar. Devuelve true si cerró algo.
function _navCerrarCapaSuperior() {
  // 1. F3 (buscador global)
  const f3 = document.getElementById('f3-modal');
  if (f3 && f3.style.display !== 'none' && f3.style.display !== '') {
    f3Cerrar();
    return true;
  }
  // 2. Modal (.mbg con class 'on')
  const modal = document.querySelector('.mbg.on');
  if (modal) {
    cerrar(modal.id);
    return true;
  }
  // 3. Sidebar (class 'open')
  const sidebar = document.getElementById('sidebar');
  if (sidebar && sidebar.classList.contains('open')) {
    cerrarMenu();
    return true;
  }
  // 4. Pedido móvil: si estás en Info / Mi pedido / Grilla, el atrás del
  //    celu cancela el pedido (con confirm si hay items). Si estás en la
  //    vista de una localidad, retrocede al listado de localidades.
  const panelPedido = document.getElementById('p-pedido-movil');
  if (panelPedido && panelPedido.classList.contains('on')) {
    const pasoResumen = document.getElementById('pm-paso-resumen');
    const pasoProductos = document.getElementById('pm-paso-productos');
    const pasoZona = document.getElementById('pm-paso-zona');
    const pasoInfo = document.getElementById('pm-paso-cliente-info');
    const enResumen = pasoResumen && getComputedStyle(pasoResumen).display !== 'none';
    const enProductos = pasoProductos && getComputedStyle(pasoProductos).display !== 'none';
    const enZona = pasoZona && getComputedStyle(pasoZona).display !== 'none';
    const enInfo = pasoInfo && getComputedStyle(pasoInfo).display !== 'none';

    if (enResumen || enProductos || enInfo) {
      // Atrás en Info / Mi pedido / Grilla → cancelar pedido (confirm si hay items)
      if (typeof _pmCancelarPedido === 'function') _pmCancelarPedido();
      history.pushState({type:'panel', panel:'pedido-movil'}, '', location.pathname);
      return true;
    }
    if (enZona) {
      pmVolverAZonas();
      history.pushState({type:'panel', panel:'pedido-movil'}, '', location.pathname);
      return true;
    }
  }

  // 5. Cobranza móvil: si está en el paso de carga de cobro o en un
  //    sub-panel (Cuenta corriente / Mis cobranzas), el atrás
  //    retrocede un paso dentro del panel, sin perder lo cargado.
  const cobMovil = document.getElementById('cob-movil');
  const panelCobranza = document.getElementById('p-cobranza');
  const enCobranza = cobMovil && panelCobranza && panelCobranza.classList.contains('on') && cobMovil.offsetParent !== null;
  if (enCobranza) {
    const pasoCobro = document.getElementById('cobm-paso-cobro');
    const panelCC = document.getElementById('cobm-panel-cc');
    const panelMC = document.getElementById('cobm-panel-miscobranzas');
    const enPasoCobro = pasoCobro && getComputedStyle(pasoCobro).display !== 'none';
    const enCC = panelCC && getComputedStyle(panelCC).display !== 'none';
    const enMC = panelMC && getComputedStyle(panelMC).display !== 'none';
    if (enPasoCobro || enCC || enMC) {
      if (enPasoCobro) cobmVolverAcciones();
      else if (enCC || enMC) cobmVolverAcciones();
      history.pushState({type:'panel', panel:'cobranza'}, '', location.pathname);
      return true;
    }
  }
  return false;
}

/// Listener global de popstate (botón atrás del navegador/celular).
window.addEventListener('popstate', (e) => {
  _navDesdePopstate = true;
  try {
    // Si este popstate lo disparamos nosotros al cerrar una capa,
    // solo consumirlo y salir: no procesar ninguna otra capa. Sin
    // esto, cerrar un modal desde cobranza móvil disparaba el caso #5
    // (cobmVolverAcciones) que devolvía al listado de zonas sin que
    // el usuario hubiera apretado atrás.
    if (_navConsumosPropios > 0) {
      _navConsumosPropios--;
      return;
    }

    // Dirección escrita a mano en la barra del navegador (solo compu):
    if (_rutaEsDeLaBarra(e.state)) { _rutaDesdeBarra(); return; }

    // Popstate real del usuario (atrás del celu/navegador):
    if (_navCerrarCapaSuperior()) return;
    const panelDest = e.state?.panel;
    if (panelDest && panelDest !== _navPanelActual) {
      _rutaAntesDeVolver(e.state);
      go(panelDest, {fromPop: true});
    }
    _rutaAlVolver(e.state);
  } finally {
    setTimeout(() => { _navDesdePopstate = false; if (!_rutaEsDeLaBarra(history.state)) _rutaSincronizar(); }, 0);
  }
});

// ─── Gestos para cerrar el modal de cuenta corriente (m-ver) ───
// Dos formas de volver sin buscar la ✕:
//   1) Deslizar hacia la DERECHA (izquierda → derecha), como el "atrás"
//      de cualquier app. Funciona en cualquier parte, aunque estés
//      scrolleado mirando movimientos. Excepción: si el dedo arranca
//      sobre la tabla y la tabla está corrida a la derecha, el gesto
//      la vuelve a correr (nativo) y no cierra.
//   2) Deslizar hacia ABAJO, solo si el contenido está arriba de todo
//      (si estás scrolleado, el gesto scrollea y no cierra).
// Aplica tanto al modal abierto desde Cuenta corriente móvil como al
// abierto desde el botón "📋 Cta. cte." del paso cobro.
(function initSwipeCerrarModalCC(){
  // ¿Algún contenedor entre el dedo y el modal está corrido a la derecha?
  function hayScrollHorizontal(el, tope){
    for (let n = el; n && n !== tope; n = n.parentElement) {
      if (n.scrollLeft > 2) return true;
    }
    return false;
  }

  function enganchar(){
    const modal = document.getElementById('m-ver');
    if (!modal || modal.dataset.swipeDownOn) return;
    modal.dataset.swipeDownOn = '1';

    let startY = 0, startX = 0, startT = 0;
    let abajoValido = false, derechaValido = false;

    modal.addEventListener('touchstart', (e) => {
      abajoValido = derechaValido = false;
      if (!modal.classList.contains('on')) return;
      if (e.touches.length !== 1) return; // pinch/zoom: no
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      startT = Date.now();
      // Ignorar si arranca sobre un campo de texto
      if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
      // Abajo: solo si el contenido está arriba de todo
      const body = document.getElementById('m-ver-body');
      abajoValido = !(modal.scrollTop > 2) && !(body && body.scrollTop > 2);
      // Derecha: siempre, salvo que la tabla bajo el dedo esté corrida
      derechaValido = !hayScrollHorizontal(e.target, modal);
    }, { passive: true });

    modal.addEventListener('touchend', (e) => {
      const puedeAbajo = abajoValido, puedeDerecha = derechaValido;
      abajoValido = derechaValido = false;
      if (!puedeAbajo && !puedeDerecha) return;
      if (!modal.classList.contains('on')) return;
      const t = e.changedTouches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      if (Date.now() - startT > 800) return; // gestos muy lentos no cuentan

      // Derecha: mínimo 70px y claramente más horizontal que vertical
      const esDerecha = dx > 70 && dx > Math.abs(dy) * 1.5;
      // Abajo: mínimo 80px y claramente más vertical que horizontal
      const esAbajo = dy > 80 && dy > Math.abs(dx) * 1.5;

      if ((esDerecha && puedeDerecha) || (esAbajo && puedeAbajo)) {
        cerrar('m-ver'); // respeta el History API (el observer consume la entrada)
      }
    }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enganchar);
  } else {
    enganchar();
  }
})();

// Observadores de apertura/cierre de capas (modales, sidebar, F3).
// Cada apertura empuja un estado; cada cierre "normal" lo consume.
function _navInitObservers() {
  // Modales (.mbg)
  document.querySelectorAll('.mbg').forEach(m => {
    new MutationObserver((mutations) => {
      mutations.forEach(mut => {
        if (mut.type !== 'attributes' || mut.attributeName !== 'class') return;
        const el = mut.target;
        const eraOn = (mut.oldValue || '').split(/\s+/).includes('on');
        const esOn = el.classList.contains('on');
        if (!eraOn && esOn) {
          _navPush({ type: 'modal', modalId: el.id });
        } else if (eraOn && !esOn) {
          _rutaAlCerrarModal(el.id);
          if (!_navDesdePopstate) _navConsumir();
        }
      });
    }).observe(m, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  });

  // F3 (cambio de display)
  const f3 = document.getElementById('f3-modal');
  if (f3) {
    new MutationObserver((mutations) => {
      mutations.forEach(mut => {
        if (mut.type !== 'attributes' || mut.attributeName !== 'style') return;
        const eraVisible = /display\s*:\s*flex/.test(mut.oldValue || '');
        const esVisible = f3.style.display === 'flex';
        if (!eraVisible && esVisible) {
          _navPush({ type: 'f3' });
        } else if (eraVisible && !esVisible) {
          if (!_navDesdePopstate) _navConsumir();
        }
      });
    }).observe(f3, { attributes: true, attributeFilter: ['style'], attributeOldValue: true });
  }
}

document.addEventListener('DOMContentLoaded', _navInitObservers);

// function volverAdmin() {
//   // Cambiar rol temporalmente a admin
//   if(usuarioActual) {
//     usuarioActual.rol = 'admin';
//     usuarioActual.vista = 'escritorio';
//   }
//   mostrarVistaEscritorio();
//   go('dash');
//   initSidebarKeyNav();
//   focoHamburguesa();
// }