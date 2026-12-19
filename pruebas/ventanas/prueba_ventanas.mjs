// Ventanas internas (js/ventanas.js): varias pantallas a la vez dentro de una
// sola pestaña, con su barra, sus teclas y todo lo cargado. Ver pruebas/LEEME.md.
import { laboratorio, sleep } from '../pestanas/laboratorio.mjs';

const hoy = new Date().toLocaleDateString('sv');
const cli = (id, codigo, nombre, saldo) => ({ id, codigo, nombre, saldo, total_comprado: saldo, localidad: 'X', zona: '', vendedor: '', activo: true, ultimo_remito: hoy, condicion_pago: 0, telefono: '' });
const MARY = cli(700, 508, 'LO DE MARY', 100000), PEPE = cli(701, 509, 'ALMACEN PEPE', 5000);
const DATOS = {
  clientes: [MARY, PEPE],
  productos: [{ id: 1, codigo: '20-1', nombre: 'MUZZARELLA', precio: 1000, costo: 500, stock: 100, unidad: 'kg', iva: 21, activo: true }],
  proveedores: [{ id: 9, codigo: 12, nombre: 'LACTEOS SA' }],
  remitos: [{ id: 1234, cliente_id: 700, cliente: 'LO DE MARY', fecha: hoy, total: 60000, saldo_pendiente: 60000, cobrado: false, anulado: false, items: [], created_at: `${hoy}T10:00:00` }],
};

let total = 0, fallas = 0;
const ver = (ok, txt) => { total++; if (!ok) fallas++; console.log((ok ? '✅ ' : '❌ ') + txt); };
const titulo = t => console.log(`\n── ${t} ──`);
const L = await laboratorio(DATOS), { base } = L;
const de = (t, id) => base.t(t).find(x => x.id === id);
// Cómo está el marco: ventanas (ruta, ● sin guardar), cuál se ve, título, menú y carteles.
const marco = p => p.ev(`({n:_ven.lista.length, rutas:_ven.lista.map(v=>v.ruta), activa:_ven.lista.indexOf(_ven.activa), sucias:_ven.lista.map(v=>v.sucio),
  menu:!_ven.activa && _tecPanelActual()==='menu', t:document.title, h:location.hash, barra:document.getElementById('ven-barra').innerText,
  c:document.getElementById('_conf-popup')?.textContent||'', visibles:[...document.querySelectorAll('#ven-area iframe')].filter(f=>getComputedStyle(f).visibility==='visible').length})`);
// Cómo está la ventana que se ve (o la n): pantalla, ventanita abierta, cursor.
const est = (p, n = 'activa') => p.w(`({h:location.hash, p:_navPanelActual, m:[...document.querySelectorAll('.mbg.on')].pop()?.id||'', foco:document.activeElement?.id||'',
  mt:document.getElementById('m-ver-title').textContent})`, n);
const escribir = (p, id, v) => p.w(`(()=>{const e=document.getElementById('${id}');e.focus();e.value=${JSON.stringify(v)};
  e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
const lecturas = () => base.lecturas.length;
const espera = ms => sleep(ms);

try {
  titulo('Entrar: la dirección pedida abre en una ventana');
  const A = await L.abrir('#/remitos');
  await A.hasta(`typeof doLogin==='function'`); await espera(400);
  await A.ev(`document.getElementById('login-user').value='mauricio';document.getElementById('login-pass').value='x';doLogin()`);
  await A.lista(); await A.wLista(); await espera(400);
  let m = await marco(A), e = await est(A);
  ver(m.n === 1 && m.rutas[0] === 'remitos' && e.p === 'remitos', `Una ventana con Remitos (${m.rutas})`);
  ver(m.t === 'Remitos — Lila' && m.h === '#/remitos' && /Ctrl\+1\s*Remitos/.test(m.barra), `Título "${m.t}", dirección ${m.h} y la barra de ventanas`);
  ver(await A.w(`getComputedStyle(document.querySelector('.topbar')).display==='none' && getComputedStyle(document.getElementById('sidebar')).display==='none'`),
    'Adentro de la ventana no se repite la barra de arriba ni la lateral');
  ver(e.foco === 'rem-q', `El cursor queda en el buscador de la ventana (${e.foco})`);
  ver(await A.ev(`document.getElementById('breadcrumb-bar').textContent.includes('Remitos')`), 'Arriba se ve dónde está la ventana (Ventas › Remitos)');
  const n0 = lecturas();

  titulo('Abrir otra pantalla no cierra la anterior');
  await A.tecla('0', { ctrl: true }); await espera(300);
  m = await marco(A);
  ver(m.menu && m.n === 1 && m.visibles === 0, 'Ctrl+0: menú principal, la ventana queda minimizada');
  ver(await A.ev(`document.querySelector('.menu-ven')?.textContent.includes('Remitos')`), 'El menú muestra la columna "Ventanas abiertas"');
  await A.tecla('2'); await espera(200); await A.tecla('4'); await A.wLista(); await espera(400);   // Ventas → Remito rápido
  m = await marco(A);
  ver(m.n === 2 && m.rutas[1] === 'remito-rapido' && m.activa === 1 && m.visibles === 1, `Desde el menú con el teclado: Remito rápido en la ventana 2 (${m.rutas})`);
  ver(lecturas() === n0, `La ventana nueva abre con lo que ya estaba bajado, sin leer la base (${lecturas() - n0} lecturas)`);
  await A.w(`selCliRR(700)`); await A.w(`(()=>{_rrItems=[{id:1,nom:'MUZZARELLA',cant:3,precio:1000,dto:0,un:'kg'}];renderItemsRR();})()`);
  await escribir(A, 'rr-obs', 'entregar temprano'); await espera(600);
  m = await marco(A);
  ver(m.sucias[1] && /Remito rápido\s*●/.test(m.barra), 'La barra marca con ● la ventana con datos sin guardar');
  const focoAntes = (await est(A)).foco;      // (al elegir el cliente, el remito rápido lleva el cursor al producto)
  await A.tecla('1', { ctrl: true }); await espera(400);
  m = await marco(A); e = await est(A);
  ver(m.activa === 0 && e.p === 'remitos' && m.visibles === 1, 'Ctrl+1 (con el cursor adentro de un casillero): pasa a la ventana 1');
  ver(await A.w(`_rrItems.length===1 && document.getElementById('rr-cli-id').value==='700' && document.getElementById('rr-obs').value==='entregar temprano'`, 1),
    'La ventana 2, minimizada, conserva el cliente, el producto y las observaciones');
  await A.tecla('Escape'); await espera(80); await A.tecla('Escape'); await espera(400);
  m = await marco(A);
  ver(m.menu && m.n === 2, 'Esc Esc desde una ventana: al menú, sin cerrar nada');
  await A.clic(`#menu-contenido .menu-op[data-ven="${await A.ev(`_ven.lista[1].id`)}"]`); await espera(400);
  m = await marco(A); e = await est(A);
  ver(m.activa === 1 && !!focoAntes && e.foco === focoAntes, `Elegir la ventana en el menú: vuelve igual, con el cursor donde estaba (${focoAntes} → ${e.foco})`);
  await A.tecla('F6'); await espera(300); m = await marco(A);
  ver(m.activa === 0, 'F6: la siguiente (de la última vuelve a la primera)');
  await A.tecla('F6', { shift: true }); await espera(300); m = await marco(A);
  ver(m.activa === 1, 'Mayús+F6: la anterior');
  await A.tecla('2', { ctrl: true, alt: true }); await espera(300); m = await marco(A);
  ver(m.activa === 1, 'AltGr+2 (para escribir @) no cambia de ventana');
  await A.tecla('0', { ctrl: true }); await espera(200);
  await A.ev(`_menuEstado={nivel:'items',g:2,i:4};_menuRender(true)`); await A.tecla('Enter'); await espera(500);
  m = await marco(A);
  ver(m.n === 2 && m.activa === 0, 'Elegir en el menú una pantalla ya abierta (Consultar remitos): va a esa ventana, no abre otra');

  titulo('F9: la misma pantalla en una ventana nueva');
  await A.tecla('2', { ctrl: true }); await espera(300);
  await A.tecla('F9'); await A.wLista(); await espera(400);
  m = await marco(A);
  ver(m.n === 3 && m.rutas[2] === 'remito-rapido' && m.activa === 2, `F9 abre otro Remito rápido (${m.rutas})`);
  await A.w(`selCliRR(701)`); await espera(200);
  ver(await A.w(`_rrItems.length===0 && document.getElementById('rr-cli-id').value==='701'`) && await A.w(`_rrItems.length===1 && document.getElementById('rr-cli-id').value==='700'`, 1),
    'Dos remitos rápidos a la vez, cada uno con su cliente: no se mezclan');
  await A.tecla('0', { ctrl: true }); await espera(200);
  await A.ev(`_menuEstado={nivel:'items',g:1,i:0};_menuRender(true)`); await A.tecla('F9'); await A.wLista(); await espera(300);
  m = await marco(A);
  ver(m.n === 4 && m.activa === 3 && (await est(A)).p === m.rutas[3].replace('proveedores', 'maestro-proveedores'), `En el menú, F9 abre la opción marcada en una ventana nueva (${m.rutas[3]})`);

  titulo('Cerrar ventanas');
  await A.tecla('F4'); await espera(400); m = await marco(A);
  ver(m.n === 3 && !m.c && m.activa === 2, 'F4 en una ventana sin nada cargado: se cierra sin preguntar y se ve la anterior');
  await A.tecla('F4'); await espera(300);
  await A.tecla('2', { ctrl: true }); await espera(300); await A.tecla('F4'); await espera(400); m = await marco(A);
  ver(/Cerrar la ventana[^]*Remito rápido/.test(m.c), 'F4 con datos sin guardar: pregunta antes');
  await A.tecla('n'); await espera(300); m = await marco(A);
  ver(m.n === 2 && m.activa === 1 && await A.w(`_rrItems.length===1`, 1), 'N: no la cierra, y sigue todo cargado');
  await A.tecla('F4'); await espera(400); await A.tecla('s'); await espera(400); m = await marco(A);
  ver(m.n === 1 && m.rutas[0] === 'remitos' && m.activa === 0, 'S: la cierra y se ve la que quedaba');
  await A.ev(`_venAbrir('proveedores')`); await A.wLista(); await espera(300);
  await A.tecla('End'); await espera(500); m = await marco(A);
  ver(m.n === 1 && m.menu && await A.ev(`_menuEstado.nivel==='items' && _menuGrupos()[_menuEstado.g].id==='maestros'`),
    'Fin en la primera pantalla de una ventana: la cierra y vuelve al menú, en Maestros');
  await A.ev(`['zonas','clientes','productos','cheques','compras','nc','cuentas'].forEach(r=>_venAbrir(r))`); await espera(300);
  await A.ev(`_venAbrir('stock')`); await espera(300); m = await marco(A);
  ver(m.n === 8 && /8 ventanas/.test(await A.ev(`document.body.innerText`)), `Límite de 8: la novena no se abre y avisa (${m.n})`);
  await A.ev(`_ven.lista.slice(1).forEach(v=>_venCerrar(v,{sinPreguntar:true}))`); await espera(300);

  titulo('Links y Atrás del navegador');
  await A.tecla('1', { ctrl: true }); await espera(300);
  await A.clic('#rem-tbody a.lk', { ventana: 'activa', ctrl: true }); await A.wLista(); await espera(500);
  m = await marco(A); e = await est(A);
  ver(m.n === 2 && m.rutas[1] === 'remito/1234' && e.m === 'm-ver' && (await est(A, 0)).m === '', `Ctrl+clic en un remito: lo abre en una ventana nueva y la otra no se mueve (${m.rutas[1]})`);
  const histo = async () => { const h = await A.send('Page.getNavigationHistory'); return h.result; };
  const atras = async () => { const h = await histo(); await A.send('Page.navigateToHistoryEntry', { entryId: h.entries[h.currentIndex - 1].id }); await espera(500); };
  await A.tecla('1', { ctrl: true }); await espera(300); await A.clic('#rem-tbody a.lk', { ventana: 'activa' }); await espera(400);
  ver((await est(A)).m === 'm-ver' && (await marco(A)).h === '#/remito/1234', 'Clic común: lo abre en la misma ventana, y la dirección de arriba es la de esa ventana');
  await A.tecla('2', { ctrl: true }); await espera(300);
  await atras(); e = await est(A, 1);
  ver(e.m === '' && e.p === 'remitos' && (await est(A, 0)).m === 'm-ver', 'Atrás del navegador: cierra el remito de la ventana que se ve, no el de la otra');
  await atras(); m = await marco(A);
  ver(m.menu && m.n === 2 && (await histo()).entries.at(-1).url.startsWith(L.url), 'Otra vez Atrás: al menú, sin irse del sistema');
  await A.ev(`location.hash='#/cliente/508'`); await A.wLista(); await espera(500);
  m = await marco(A); e = await est(A);
  ver(m.rutas.includes('cliente/508') && e.m === 'm-ver' && e.mt.includes('LO DE MARY') && /Cta\. cte\. LO DE MARY/.test(m.barra),
    `Dirección escrita a mano: abre en una ventana ("Cta. cte. LO DE MARY")`);

  titulo('F3 desde el menú');
  await A.tecla('0', { ctrl: true }); await espera(200);
  await A.ev(`f3Seleccionar('remito',1234)`); await espera(400); await A.wLista(); await espera(500);
  ver(await A.w(`_navPanelActual==='remitos' && document.getElementById('rem-nro').value==='1234'`), 'El resultado se abre en una ventana de Remitos, ya filtrado');

  titulo('Avisos entre ventanas');
  await A.ev(`_ven.lista.slice().forEach(v=>_venCerrar(v,{sinPreguntar:true}))`); await espera(200);
  await A.ev(`_venAbrir('cuentas')`); await A.wLista(); await A.ev(`_venAbrir('remito-rapido')`); await A.wLista(); await espera(500);
  const nAntes = lecturas();
  await A.w(`(async()=>{selCliRR(700);_rrItems=[{id:1,nom:'MUZZARELLA',cant:20,precio:1000,dto:0,un:'kg'}];await emitirRemitoRapido();})()`);
  ver(de('clientes', 700).saldo === 120000, `Remito de $20.000 grabado (saldo ${de('clientes', 700).saldo})`);
  ver(await A.wHasta(`document.getElementById('cc-tbody').textContent.includes('120.000')`, 8000, 0), 'Cuentas corrientes, minimizada, ya tiene el saldo nuevo');
  await A.ev(`_venAbrir('clientes',{nueva:true})`); await A.wLista(); await espera(300);
  ver(base.lecturas.slice(nAntes).includes('clientes') && await A.w(`_clientes.find(c=>c.id===700).saldo===120000`),
    'Una ventana abierta después de grabar lee los datos nuevos, no los guardados de antes');

  titulo('F5: vuelven las mismas ventanas');
  await A.tecla('2', { ctrl: true }); await espera(300); await A.w(`selCliRR(701)`); await escribir(A, 'rr-obs', 'x'); await espera(600);
  A.dialogos.length = 0; A.aceptar = false; A.send('Page.reload').catch(() => {}); await espera(800);
  ver(A.dialogos.some(d => d.tipo === 'beforeunload'), 'Con datos sin guardar en una ventana, el navegador pregunta antes de recargar');
  A.aceptar = true; await A.w(`(_tecLimpiarMarcas(),limpiarRR())`); await espera(300);
  const antes = await marco(A);
  await A.recargar(); await A.lista(); await A.wLista(); await espera(600);
  m = await marco(A);
  ver(JSON.stringify(m.rutas) === JSON.stringify(antes.rutas) && m.activa === antes.activa, `Mismas ventanas y la misma a la vista (${m.rutas} · ${m.activa + 1})`);

  titulo('Salir');
  await A.w(`selCliRR(700)`); await escribir(A, 'rr-obs', 'a medio cargar'); await espera(600);
  await A.ev(`window.__l=logout();1`); await espera(800);
  ver(/una ventana/.test((await marco(A)).c), 'Salir con una ventana sin guardar: avisa');
  await A.ev(`document.getElementById('_conf-si')?.click()`); await A.ev(`window.__l`); await espera(400);
  ver(await A.ev(`!usuarioActual && !document.querySelector('#ven-area iframe') && !document.body.classList.contains('ven-con-ventana')`), 'Al confirmar: se cierran todas las ventanas');
  await A.ev(`document.getElementById('login-user').value='mauricio';document.getElementById('login-pass').value='x';doLogin()`);
  await A.lista(); await espera(600);
  ver((await marco(A)).n === 0, 'Al volver a entrar, arranca sin ventanas viejas');

  titulo('Memoria');
  const mem = () => A.ev(`performance.memory.usedJSHeapSize`);
  const m0 = await mem();
  for (const r of ['remitos', 'cuentas', 'remito-rapido', 'clientes', 'productos', 'cobranza', 'pedidos', 'informes']) { await A.ev(`_venAbrir('${r}')`); await A.wLista(); }
  await espera(1500); await A.ev(`gc?.()`).catch(() => {});
  const mb = (await mem() - m0) / 8 / 1048576;
  console.log(`   (cada ventana ocupa unos ${mb.toFixed(1)} MB de memoria con los datos de prueba)`);
  ver(mb < 80, `8 ventanas abiertas a la vez (${mb.toFixed(1)} MB cada una)`);

  titulo('Celular: no hay ventanas');
  const M = await L.abrir('');
  await M.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36', platform: 'Android' });
  await M.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
  await M.send('Page.navigate', { url: L.url + '?v=mauricio' }); await M.hasta(`typeof _pestDecir==='function' && innerWidth===390`); await espera(800);
  if (await M.ev(`!usuarioActual`)) await M.ev(`document.getElementById('login-user').value='mauricio';document.getElementById('login-pass').value='x';doLogin()`);
  await M.hasta(`usuarioActual && document.getElementById('app-cargando').style.display==='none' && _navPanelActual`); await espera(300);
  await M.ev(`go('cobranza')`); await espera(300);
  ver(await M.ev(`!_venMarcoActivo() && !document.body.classList.contains('ven-marco') && !document.querySelector('#ven-area iframe') && _navPanelActual==='cobranza'`), 'Vista móvil como siempre: go() cambia de pantalla, sin marco ni ventanas');

  if (L.errores.length) ver(false, 'Errores de JavaScript en la página:\n   ' + [...new Set(L.errores)].slice(0, 8).join('\n   '));
} catch (err) {
  ver(false, 'La prueba se cortó: ' + err.stack);
} finally {
  console.log(`\n${fallas ? '❌' : '✅'} ${total - fallas} de ${total} casos dieron lo esperado.`);
  await L.fin();
  process.exit(fallas ? 1 : 0);
}
