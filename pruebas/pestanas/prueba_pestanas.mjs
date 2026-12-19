// Varias pestañas a la vez (etapa 2). Ver pruebas/LEEME.md.
// En la compu cada pestaña es un marco con ventanas internas (js/ventanas.js):
// las pantallas viven adentro de las ventanas, y es ahí donde se prueba que
// las direcciones, los avisos y los saldos sigan andando, entre ventanas de
// pestañas distintas. Lo propio de las ventanas está en pruebas/ventanas.
import { laboratorio, sleep } from './laboratorio.mjs';

const hoy = new Date().toLocaleDateString('sv');
const cli = (id, codigo, nombre, saldo) => ({ id, codigo, nombre, saldo, total_comprado: saldo, localidad: 'X', zona: '', vendedor: '', activo: true, ultimo_remito: hoy, condicion_pago: 0, telefono: '' });
const rem = (id, c, total) => ({ id, cliente_id: c.id, cliente: c.nombre, fecha: hoy, total, saldo_pendiente: total, cobrado: false, anulado: false, items: [], created_at: `${hoy}T10:00:00` });
// El código de una es el id del otro, como pasa en la base real.
const ROMINA = cli(700, 508, 'AGUILERA ROMINA', 100000), FRANCO = cli(508, 700, 'AGOSTINI FRANCO', 5000);
const DATOS = {
  clientes: [ROMINA, FRANCO, cli(801, 60, 'REPETIDO UNO', 0), cli(802, 60, 'REPETIDO DOS', 0), cli(803, null, 'SIN CODIGO', 0),
    ...Array.from({ length: 80 }, (_, i) => cli(1000 + i, 5000 + i, 'RELLENO ' + i, 0))],
  productos: [{ id: 1, codigo: '20-1', nombre: 'MUZZARELLA', precio: 1000, costo: 500, stock: 100, unidad: 'kg', iva: 21, activo: true }],
  proveedores: [{ id: 9, codigo: 12, nombre: 'LACTEOS SA' }],
  remitos: [rem(1234, ROMINA, 60000), rem(1235, ROMINA, 40000), rem(1236, FRANCO, 5000)],
  pedidos: [{ id: 88, cliente_id: 508, cliente: 'AGOSTINI FRANCO', fecha: hoy, total: 1000, items: [], estado: 'pendiente' }],
};

let total = 0, fallas = 0;
const ver = (ok, txt) => { total++; if (!ok) fallas++; console.log((ok ? '✅ ' : '❌ ') + txt); };
const titulo = t => console.log(`\n── ${t} ──`);
const L = await laboratorio(DATOS), { base } = L;
const de = (t, id) => base.t(t).find(x => x.id === id);
// Una pestaña vista desde su ventana a la vista: ev / hasta / lista / clic van
// adentro de la ventana; .marco es la pestaña (barra, menú, F5, carteles del navegador).
const V = p => Object.assign(Object.create(p), {
  marco: p, ev: expr => p.w(expr), hasta: (c, ms) => p.wHasta(c, ms), lista: () => p.wLista(),
  clic: (sel, o = {}) => p.clic(sel, { ...o, ventana: 'activa' }),
});
const est = async p => ({
  ...await p.ev(`({h:location.hash, p:document.querySelector('.panel.on')?.id.slice(2), m:[...document.querySelectorAll('.mbg.on')].pop()?.id||'',
    mt:document.getElementById('m-ver-title').textContent})`),
  t: await p.marco.ev(`document.title`), c: await p.marco.ev(`document.getElementById('_conf-popup')?.textContent||''`),
});
const ventanas = p => p.marco.ev(`({n:_ven.lista.length, rutas:_ven.lista.map(v=>v.ruta), activa:_ven.lista.indexOf(_ven.activa), menu:!_ven.activa && _tecPanelActual()==='menu'})`);
const abrir = async h => {
  const p = V(await L.abrir(h));
  if (!await p.marco.lista()) throw new Error('no entró ' + h);
  if (!await p.lista()) throw new Error('no abrió la ventana de ' + h);
  await sleep(250);
  return p;
};
const escribir = (p, id, v) => p.ev(`(()=>{const e=document.getElementById('${id}');e.focus();e.value=${JSON.stringify(v)};
  e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
const textoPagina = p => p.ev(`document.body.innerText`);
const entrar = p => p.ev(`document.getElementById('login-user').value='mauricio';document.getElementById('login-pass').value='x';doLogin()`);
const HAY_LOGIN = `getComputedStyle(document.getElementById('login-screen')).display!=='none'`;

try {
  titulo('Login una sola vez');
  const A0 = await L.abrir('#/cobranza'); await A0.hasta(`typeof _pestDecir==='function'`);
  const B0 = await L.abrir(''); await B0.hasta(`typeof _pestDecir==='function'`); await sleep(800);
  ver(await A0.ev(HAY_LOGIN), 'Sin sesión pide usuario y contraseña');
  await entrar(A0);
  const A = V(A0);
  ver(await A0.lista() && await A.lista(), 'Entra con usuario y contraseña'); await sleep(300);
  { const e = await est(A); ver(e.p === 'cobranza' && e.h === '#/cobranza', `Después del login va a la dirección pedida, en una ventana (${e.h})`); }
  ver(await B0.lista(), 'La otra pestaña, que estaba en el login, entra sola');
  { const v = await ventanas(V(B0)); ver(v.menu && v.n === 0, `Sin dirección → menú principal, sin ventanas (${v.n})`); }
  await B0.cerrar();

  titulo('Direcciones');
  for (const [h, panel, modal, t] of [
    ['#/proveedores', 'maestro-proveedores', '', 'Proveedores'], ['#/informes/gerencial', 'informes', '', 'Gerencial'],
    ['#/tesoreria/pagos', 'tesoreria', '', 'Pagos'], ['#/contabilidad/mayor', 'contabilidad', '', 'Mayor'],
    ['#/listas-precios/clientes', 'listas-precios', '', 'Clientes'], ['#/remito/1234', 'remitos', 'm-ver', 'Remito 1234'],
    ['#/pedido/88', 'pedidos', 'm-ver', 'Pedido 88'], ['#/pedido/nuevo', 'pedidos', 'm-pedido', 'Nuevo'],
    ['#/nc/nueva', 'nc', 'm-nc', 'Nuevo'], ['#/nd/nueva', 'nc', 'm-nd', 'Nuevo'],
    ['#/cliente/508', 'cuentas', 'm-ver', 'AGUILERA ROMINA'], ['#/cliente/id-803', 'cuentas', 'm-ver', 'SIN CODIGO'],
    ['#/proveedor/12', 'maestro-proveedores', 'm-ver', 'LACTEOS'], ['#/producto/20-1', 'productos', 'm-producto', 'MUZZARELLA']]) {
    const p = await abrir(h), e = await est(p);
    await p.recargar(); await p.marco.lista(); await p.lista(); await sleep(300);
    const f = await est(p), bien = x => x.h === h && x.p === panel && x.m === modal && x.t.includes(t);
    ver(bien(e) && bien(f), `${h} → abre, y F5 queda igual (${e.p} ${e.m} ${e.h} | F5: ${f.p} ${f.m} ${f.h} "${f.t}")`);
    await p.cerrar();
  }
  { const p = await abrir('#/cliente/60'); ver(!(await est(p)).m && /más de un cliente/.test(await textoPagina(p)), 'Código repetido: avisa y no elige uno al azar'); await p.cerrar(); }
  {
    const p = V(await L.abrir('#/noexiste')); await p.marco.lista(); await sleep(300);
    const v = await ventanas(p);
    ver(v.menu && v.n === 0 && /no existe/.test(await p.marco.ev(`document.body.innerText`)), 'Dirección inexistente → menú, con aviso'); await p.cerrar();
  }

  titulo('Atrás, Adelante, Esc y barra del navegador (adentro de una ventana)');
  {
    const p = V(await L.abrir('#/menu')); await p.marco.lista(); let e;
    await p.marco.ev(`go('remitos')`); await p.lista(); await p.ev(`verRemito(1234)`); await sleep(150);
    e = await est(p); ver(e.h === '#/remito/1234', `Abrir un remito cambia la dirección (${e.h})`);
    await p.tecla('Escape'); await sleep(400);
    e = await est(p); ver(e.h === '#/remitos' && !e.m, `Esc lo cierra y vuelve a ${e.h}`);
    await p.ev(`verRemito(1234)`); await sleep(150); await p.ev(`history.back()`); await sleep(400);
    e = await est(p); ver(e.h === '#/remitos' && !e.m && e.p === 'remitos', 'Atrás cierra la ventanita');
    await p.ev(`history.forward()`); await sleep(400);
    e = await est(p); ver(e.h === '#/remito/1234' && e.m === 'm-ver', 'Adelante la vuelve a abrir');
    await p.recargar(); await p.marco.lista(); await p.lista(); await sleep(300); await p.ev(`history.back()`); await sleep(400);
    e = await est(p); ver(e.h === '#/remitos' && !e.m, `F5 con la ventanita abierta y después Atrás → ${e.h}`);
    await p.ev(`verRemito(1234)`); await sleep(700); await p.tecla('Escape'); await sleep(80); await p.tecla('Escape'); await sleep(500);
    const v = await ventanas(p);
    ver(v.menu && v.n === 1 && await p.marco.w(`location.hash`, 0) === '#/remitos', `Esc Esc desde el remito → menú, y la ventana queda (${v.rutas})`);
    await p.marco.ev(`_venActivar(_ven.lista[0])`); await sleep(200);
    await p.ev(`verRemito(1234)`); await sleep(200); await p.ev(`(cerrar('m-ver'),go('cuentas'))`); await sleep(500);
    e = await est(p); ver(e.h === '#/cuentas' && e.p === 'cuentas', `Cerrar y cambiar de pantalla a la vez no mezcla direcciones (${e.h})`);
    await p.ev(`(go('informes'),infTab('plazos'))`); await p.ev(`go('remitos')`); await p.ev(`history.back()`); await sleep(400);
    e = await est(p); ver(e.h === '#/informes/plazos' && await p.ev(`document.getElementById('inf-sec-plazos').style.display==='block'`), `Atrás vuelve a la misma solapa (${e.h})`);
    await p.ev(`(_cargas=[{id:5,fecha:'${hoy}',pedidos:[88],nombre:'ZONA'}],go('carga'))`);
    await p.ev(`verRemito(1234)`); await sleep(150);
    await p.ev(`resumenCarga(5)`); await sleep(200);
    e = await est(p); ver(e.m === 'm-ver' && e.h === '#/carga', `Ver una carga no deja la dirección del remito anterior (${e.h})`);
    await p.ev(`cerrar('m-ver')`); await sleep(300);
    await p.marco.ev(`location.hash='#/cliente/508'`); await p.lista(); await sleep(600);
    e = await est(p); ver(e.m === 'm-ver' && e.mt.includes('ROMINA') && e.h === '#/cliente/508', `Dirección escrita a mano en la barra: en una ventana (${e.h})`);
    await p.cerrar();
  }

  titulo('Abrir en otra ventana (o en otra pestaña)');
  {
    const p = await abrir('#/remitos'); let n, v;
    const id = await p.ev(`document.querySelector('#rem-tbody a.lk').getAttribute('href')`);
    const cerrarActiva = () => p.marco.ev(`_venCerrar(_ven.activa,{sinPreguntar:true})`).then(() => sleep(200));
    await p.frente(); await p.clic('#rem-tbody a.lk', { ctrl: true }); await p.lista(); await sleep(300);
    v = await ventanas(p);
    ver(v.n === 2 && (await est(p)).h === id && await p.marco.w(`[...document.querySelectorAll('.mbg.on')].length`, 0) === 0, `Ctrl+clic en un remito lo abre en otra ventana y la primera no se mueve (${id})`);
    await cerrarActiva();
    await p.clic('#rem-tbody a.lk', { boton: 'middle' }); n = await L.nueva(); if (n) { n = V(n); await n.marco.lista(); await n.lista(); }
    ver(!!n && (await est(n)).h === id, 'Ruedita sobre un remito: en otra pestaña, como siempre'); await n?.cerrar();
    await p.frente(); await p.clic('#rem-tbody a.lk'); await sleep(250);
    ver((await est(p)).m === 'm-ver', 'Clic común: lo abre acá mismo');
    await p.tecla('F9'); await p.lista(); await sleep(300); v = await ventanas(p);
    ver(v.n === 2 && v.activa === 1 && (await est(p)).h === id, 'F9 abre la misma pantalla en una ventana nueva'); await cerrarActiva();
    await p.ev(`cerrar('m-ver')`); await sleep(200); await p.marco.ev(`(abrirMenu(),toggleSidebar('ventas'))`); await sleep(500);
    await p.marco.clic('#sidebar a[data-ruta="nc/nueva"]', { ctrl: true }); await p.lista(); await sleep(400);
    v = await ventanas(p);
    ver(v.n === 2 && (await est(p)).m === 'm-nc' && await p.marco.w(`_navPanelActual`, 0) === 'remitos', 'Barra lateral: Ctrl+clic en "Nueva nota de crédito" → otra ventana'); await cerrarActiva();
    await p.marco.ev(`(abrirMenu(),document.getElementById('sg-ventas').classList.contains('open')||toggleSidebar('ventas'))`); await sleep(500);
    await p.marco.clic('#sidebar a[data-p="carga"]'); await p.lista(); await sleep(300);
    ver((await est(p)).h === '#/carga' && (await ventanas(p)).n === 2, 'Barra lateral: el clic común abre la pantalla en una ventana');
    await p.marco.ev(`go('menu')`); await sleep(200); await p.marco.ev(`(_menuEstado={nivel:'items',g:2,i:0},_menuRender(true))`);
    await p.marco.clic('#menu-contenido a[href="#/cuentas"]', { ctrl: true }); await p.lista(); await sleep(300);
    ver((await est(p)).p === 'cuentas' && (await ventanas(p)).n === 3, 'Menú principal: Ctrl+clic en una opción → ventana nueva');
    await p.cerrar();
  }

  titulo('Avisos entre pestañas');
  const LC = await abrir('#/clientes'), R = await abrir('#/remito-rapido'), C = await abrir('#/cuentas');
  await A.ev(`selCliCob(700)`); await escribir(A, 'cob-obs2', 'a medio cargar'); await escribir(A, 'cob-efectivo', '1000');
  await LC.frente();
  await LC.ev(`(document.getElementById('cli-q').value='e',renderClientes())`);
  const scroll0 = await LC.ev(`(()=>{const e=[...document.querySelectorAll('#p-clientes, #p-clientes *, #main-body')].find(x=>x.scrollHeight>x.clientHeight+50&&/auto|scroll/.test(getComputedStyle(x).overflowY));
    window.__s=e;if(e)e.scrollTop=40;return e?e.scrollTop:-1})()`);
  await sleep(1500); base.lecturas.length = 0;
  await R.frente();
  await R.ev(`(async()=>{selCliRR(700);_rrItems=[{id:1,nom:'MUZZARELLA',cant:20,precio:1000,dto:0,un:'kg'}];await emitirRemitoRapido();})()`);
  ver(de('clientes', 700).saldo === 120000 && de('productos', 1).stock === 80, `Remito de $20.000: saldo ${de('clientes', 700).saldo}, stock ${de('productos', 1).stock}`);
  ver(await C.hasta(`document.getElementById('cc-tbody').textContent.includes('120.000')`), 'Cuentas corrientes, en otra pestaña, muestra el saldo nuevo sola');
  ver(await LC.hasta(`document.getElementById('cli-tbody').textContent.includes('120.000')`), 'Clientes también');
  ver(scroll0 > 0 && await LC.ev(`document.getElementById('cli-q').value==='e' && window.__s.scrollTop===${scroll0}`), `Conserva el filtro y el scroll (${scroll0})`);
  ver(!base.lecturas.some(t => ['proveedores', 'zonas', 'cargas', 'gastos'].includes(t)), `Solo se recarga lo que cambió (${[...new Set(base.lecturas)].join(', ')})`);
  await A.hasta(`_clientes.find(c=>c.id===700).saldo===120000`); await sleep(300);
  ver(await A.ev(`document.getElementById('cob-cli-id').value==='700' && document.getElementById('cob-obs2').value==='a medio cargar' && document.getElementById('cob-efectivo').value==='1000'`), 'El cobro a medio cargar no se tocó');
  ver(/Cambió en otra pestaña[^]*120\.000/.test(await textoPagina(A)), 'Y avisa que cambió el saldo de ese cliente');

  const P = await abrir('#/pedidos'); await P.ev(`abrirPedido()`); await sleep(300); await escribir(P, 'np-obs', 'hola');
  await R.ev(`sb.from('pedidos').insert({cliente_id:700,cliente:'AGUILERA ROMINA',fecha:'${hoy}',total:777,items:[],estado:'pendiente'}).then(x=>1)`);
  await P.hasta(`_pedidos.length===2`); await sleep(900);
  ver(await P.ev(`_pedidos.length===2 && document.getElementById('np-obs').value==='hola' && !document.getElementById('ped-tbody').textContent.includes('777')`), 'Con un pedido a medio cargar: llegan los datos, la lista espera');
  await P.ev(`(_tecLimpiarMarcas(),cerrar('m-pedido'))`);
  ver(await P.hasta(`document.getElementById('ped-tbody').textContent.includes('777')`, 6000), 'Al cerrarlo, la lista se actualiza');
  await P.cerrar();
  base.caida.add('clientes');
  await C.ev(`(_pestRecibido.add('clientes'),_pestActualizar())`);
  ver(await C.ev(`_clientes.length`) === DATOS.clientes.length, 'Si la recarga falla, quedan los datos que había');
  base.caida.clear();

  titulo('Saldos y stock: dos pestañas no se pisan');
  // La ventana de C queda "sorda" y con datos viejos: lo peor que puede pasar.
  await C.ev(`(_pestCanal.onmessage=null,clearTimeout(_pestTimer),_pestRecibido.clear(),_clientes.find(c=>c.id===700).saldo=100000,_productos[0].stock=100,go('cobranza'))`); await sleep(200);
  await C.ev(`(()=>{selCliCob(700);document.getElementById('cob-efectivo').value=50000;calcTotalCobro();document.getElementById('imp-rem-1234').value=50000;document.getElementById('cob-imputar-ya').checked=true;})()`);
  await C.ev(`guardarCobro()`);
  ver(de('clientes', 700).saldo === 70000, `Cobro de $50.000 con $100.000 en memoria y $120.000 en la base → $${de('clientes', 700).saldo} (tiene que dar 70000)`);
  ver(de('remitos', 1234).saldo_pendiente === 10000, `Pendiente del remito 1234: ${de('remitos', 1234).saldo_pendiente}`);
  await C.ev(`(_clientes.find(c=>c.id===700).saldo=1,_productos[0].stock=100,go('remito-rapido'))`);
  await C.ev(`(async()=>{selCliRR(700);_rrItems=[{id:1,nom:'MUZZARELLA',cant:5,precio:1000,dto:0,un:'kg'}];await emitirRemitoRapido();})()`);
  ver(de('clientes', 700).saldo === 75000 && de('productos', 1).stock === 75, `Remito con saldo y stock viejos en memoria → saldo ${de('clientes', 700).saldo}, stock ${de('productos', 1).stock}`);
  const nCob = base.t('cobros').length;
  await C.ev(`(()=>{go('cobranza');selCliCob(508);document.getElementById('cob-efectivo').value=5000;calcTotalCobro();document.getElementById('imp-rem-1236').value=5000;})()`);
  Object.assign(de('remitos', 1236), { cobrado: true, saldo_pendiente: 0 });
  await C.ev(`guardarCobro()`);
  ver(base.t('cobros').length === nCob && C.dialogos.some(d => /cambió mientras/.test(d.texto)), 'Un remito ya cobrado en otro lado no se cobra dos veces');
  await C.ev(`(limpiarModalCobro(),_tecLimpiarMarcas(),go('clientes'),editarCliente(700))`); de('clientes', 700).saldo = 99000;
  await C.ev(`(async()=>{document.getElementById('cli-tel').value='3414567890';await guardarCliente();})()`);
  ver(de('clientes', 700).saldo === 99000 && /3414567890/.test(de('clientes', 700).telefono), `Cambiar el teléfono en la ficha no pisa el saldo (${de('clientes', 700).saldo}, tel. ${de('clientes', 700).telefono})`);
  await C.ev(`(async()=>{editarCliente(700);document.getElementById('cli-saldo').value='80000';await guardarCliente();})()`);
  ver(de('clientes', 700).saldo === 80000, 'Si el saldo se cambia a mano en la ficha, sí se graba');
  await C.ev(`(go('productos'),editarProducto(1))`); de('productos', 1).stock = 33;
  await C.ev(`(async()=>{document.getElementById('pro-nom').value='MUZZA';await guardarProducto();})()`);
  ver(de('productos', 1).stock === 33 && de('productos', 1).nombre === 'MUZZA', 'Cambiar el nombre de un producto no pisa el stock');
  base.t('cobros').push({ id: 900, cliente_id: 700, cliente: 'AGUILERA ROMINA', fecha: hoy, importe: 1000, estado_rendicion: 'validado', imputaciones: [] });
  await C.ev(`(_cobros.push({id:900,cliente_id:700,cliente:'AGUILERA ROMINA',fecha:'${hoy}',importe:1000,estado_rendicion:'pendiente',imputaciones:[]}),window.__v=validarCobro(900),1)`);
  await sleep(200); await C.ev(`document.getElementById('_conf-si').click()`); await C.ev(`window.__v`);
  ver(de('clientes', 700).saldo === 80000, 'Un cobro ya validado en otra pestaña no descuenta dos veces');
  await C.cerrar();

  titulo('Versión nueva');
  await A.frente(); await A.marco.ev(`(window.__vieja=1,_versionNueva())`); await sleep(2500);
  ver(await A.marco.ev(`window.__vieja===1 && !!document.getElementById('pest-version')`), 'Con un cobro a medio cargar en una ventana, espera y avisa');
  await A.ev(`(limpiarModalCobro(),_tecLimpiarMarcas())`);
  ver(await A.marco.hasta(`!window.__vieja`, 9000), 'Al terminar, se actualiza sola');
  await A.marco.lista(); await A.lista(); await sleep(300);
  ver((await est(A)).h === '#/cobranza' && !A.dialogos.length, 'Y vuelve a la misma pantalla, sin preguntar nada');

  titulo('Ventana angosta');
  await A.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 800, deviceScaleFactor: 1, mobile: false });
  await A.recargar(); await A.marco.lista(); await A.lista();
  ver(await A.marco.ev(`usuarioActual.vista`) === 'escritorio' && await A.ev(`usuarioActual.vista`) === 'escritorio', 'Ventana del navegador de 640 px en la compu → vista de escritorio');
  await A.send('Emulation.clearDeviceMetricsOverride');

  titulo('Cerrar sesión');
  await R.frente(); await R.ev(`(go('cobranza'),selCliCob(700))`); await sleep(200); await R.clic('#cob-obs2'); await R.tecla('x'); await sleep(600);
  R.dialogos.length = 0; R.marco.aceptar = false; R.send('Page.reload').catch(() => {}); await sleep(700);
  ver(R.dialogos.some(d => d.tipo === 'beforeunload'), 'F5 con datos sin guardar: el navegador pregunta'); R.marco.aceptar = true;
  await A.frente(); await A.marco.ev(`(window.__l=logout(),1)`); await sleep(700);
  ver(/otra pestaña/.test((await est(A)).c), 'Salir avisa que otra pestaña tiene datos sin guardar');
  await A.marco.ev(`document.getElementById('_conf-no')?.click()`); await sleep(300);
  ver(await A.marco.ev(`!!usuarioActual`) && await R.marco.ev(`!!usuarioActual`) && !base.salidas.length, 'Arrepentirse: sigue todo abierto');
  R.dialogos.length = LC.dialogos.length = 0;
  await A.marco.ev(`(window.__l=logout(),1)`); await sleep(700); await A.marco.ev(`document.getElementById('_conf-si')?.click()`); await A.marco.ev(`window.__l`);
  const afuera = p => p.marco.hasta(`!usuarioActual && ${HAY_LOGIN} && document.getElementById('login-err').textContent==='Cerraste sesión en otra pestaña.'`);
  ver(await afuera(R) && await afuera(LC), 'Las otras pestañas se cierran con "Cerraste sesión en otra pestaña"');
  ver(!R.dialogos.length && !LC.dialogos.length, `Sin el cartel "Tu sesión expiró" (${JSON.stringify([...R.dialogos, ...LC.dialogos])})`);
  ver(base.salidas.length === 1 && base.salidas[0] === 'local', `Se cierra solo la sesión de este navegador, no la del celular (${base.salidas})`);
  await entrar(A.marco); await A.marco.lista();
  ver(await LC.marco.lista() && await LC.lista() && (await est(LC)).p === 'clientes', 'Al volver a entrar, las otras entran solas, cada una en su pantalla');
  await LC.marco.ev(`localStorage.removeItem('lila-salida')`); LC.dialogos.length = 0;
  await LC.marco.ev(`(sb.auth.signOut({scope:'local'}),1)`).catch(() => {}); await sleep(1500);
  ver(LC.dialogos.some(d => /expiró/.test(d.texto)), 'Si la sesión venció de verdad, dice "Tu sesión expiró"');

  titulo('Celular: no cambia nada');
  const M = await L.abrir('');
  await M.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36', platform: 'Android' });
  await M.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
  await M.send('Page.navigate', { url: L.url + '?v=mauricio' }); await M.hasta(`typeof _pestDecir==='function' && innerWidth===390`); await sleep(800);
  if (await M.ev(`!usuarioActual`)) await entrar(M);
  await M.hasta(`usuarioActual && document.getElementById('app-cargando').style.display==='none' && _navPanelActual`); await sleep(300);
  await M.ev(`go('cobranza')`); await sleep(300);
  ver(await M.ev(`usuarioActual.vista==='movil' && !_pestActiva() && location.hash===''`), 'Vista móvil, sin direcciones nuevas');
  ver(await M.ev(`document.title==='Distribuidora Lila — Sistema de Gestión' && lk('remito/1','R-1')==='R-1' && !document.querySelector('#sidebar a')`), 'Sin links ni títulos nuevos');
  const n0 = base.lecturas.length; await M.ev(`_releer('clientes',_clientes.slice(0,1))`);
  ver(base.lecturas.length === n0, 'Sin lecturas de más al grabar');
  await M.ev(`history.back()`); await sleep(400);
  ver((await M.ev(`document.querySelector('.panel.on')?.id`)) === 'p-vendedor-home', 'Atrás funciona como siempre');
  base.salidas.length = 0; await M.ev(`logout()`);
  ver(base.salidas[0] === 'global', 'Salir en el celular, como siempre');

  if (L.errores.length) ver(false, 'Errores de JavaScript en la página:\n   ' + [...new Set(L.errores)].slice(0, 8).join('\n   '));
} catch (err) {
  ver(false, 'La prueba se cortó: ' + err.stack);
} finally {
  console.log(`\n${fallas ? '❌' : '✅'} ${total - fallas} de ${total} casos dieron lo esperado.`);
  await L.fin();
  process.exit(fallas ? 1 : 0);
}
