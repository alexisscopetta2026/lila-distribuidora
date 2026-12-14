// Prueba automática de la búsqueda compartida de clientes y proveedores
// (buscarEnt / entPorCodigo en js/app.js), del menú "Nuevo… / Consultar…"
// y del cursor en el primer campo al abrir cada formulario.
// Uso:  node pruebas/teclado/prueba_busqueda.mjs
// No graba nada en la base: arma clientes, proveedores y comprobantes de
// prueba en memoria. Termina con código 0 si todo dio lo esperado, 1 si no.
//
// Caso real (confirmado en la base): más de 100 clientes tienen como CÓDIGO
// el ID interno de otro cliente. Un número tiene que buscar SOLO por código:
//   AGUILERA ROMINA  código 508  ·  AGOSTINI FRANCO  id 508
//   BIG BURGER       código 372  ·  PAZ DANIELA      id 372
import { abrir, PREPARAR, sleep } from './navegador.mjs';

const b = await abrir();
let fallas = 0, total = 0;
const ver = (ok, txt) => { total++; if (!ok) fallas++; console.log(`${ok ? '✅' : '❌'} ${txt}`); };
const ev = x => b.evaluar(x);
const foco = () => ev(`document.activeElement?.id||document.activeElement?.tagName||''`);
const escribir = async t => { for (const ch of t) await b.tecla(ch); };
const enfocar = id => ev(`(()=>{const e=document.getElementById('${id}');e.focus();try{e.select()}catch(x){}return document.activeElement===e})()`);
const valor = id => ev(`document.getElementById('${id}')?.value`);
const nombreCli = id => ev(`(_clientes.find(c=>String(c.id)===String(${JSON.stringify('' + id)}))||{}).nombre||'(ninguno)'`);

// Datos de prueba (solo en memoria). Se vuelven a poner antes de cada parte,
// por si alguna pantalla recargó las listas desde la base.
const DATOS = `(()=>{
  const cli=[
    {id:9001, codigo:'508', nombre:'AGUILERA ROMINA', localidad:'X', telefono:'3410000001', saldo:100},
    {id:508,  codigo:'77',  nombre:'AGOSTINI FRANCO', localidad:'X', telefono:'3410000002', saldo:200},
    {id:9002, codigo:'372', nombre:'BIG BURGER',      localidad:'X', telefono:'3410000003', saldo:300},
    {id:372,  codigo:'1999',nombre:'PAZ DANIELA',     localidad:'X', telefono:'3410000004', saldo:400},
    {id:9003, codigo:'46',  nombre:'LO DE MARY',      localidad:'X', telefono:'3410000005', saldo:0},
    {id:9004, codigo:'460', nombre:'KIOSCO EL 460',   localidad:'X', telefono:'3410000006', saldo:0},
    {id:46,   codigo:'901', nombre:'ALMACEN TELEFONO',localidad:'X', telefono:'3414646000', saldo:0},
    {id:9010, codigo:null,  nombre:'SIN CODIGO SA',   localidad:'X', telefono:'',           saldo:0},
  ];
  const ids=new Set(cli.map(c=>c.id));
  _clientes=_clientes.filter(c=>!ids.has(c.id)).concat(cli.map(c=>({zona:'',vendedor:'',activo:true,...c})));
  if(!_clientes.some(c=>c.id===99901))_clientes.push({id:99901,codigo:99901,nombre:'CLIENTE DE PRUEBA',localidad:'X',zona:'',vendedor:'',saldo:0});
  const prov=[
    {id:8001, codigo:'15', nombre:'PROVEEDOR QUINCE', cuit:'30111111111'},
    {id:15,   codigo:'33', nombre:'OTRO PROVEEDOR', cuit:'30222222222'},
  ];
  const pids=new Set(prov.map(p=>p.id));
  _proveedores=(_proveedores||[]).filter(p=>!pids.has(p.id)).concat(prov);
  _remitos=(_remitos||[]).filter(r=>r.id<500||r.id>600);
  _remitos.push({id:508, cliente_id:508,  cliente:'AGOSTINI FRANCO', fecha:'2026-12-01', total:10, saldo_pendiente:10, cobrado:false, items:[]});
  _remitos.push({id:555, cliente_id:9001, cliente:'AGUILERA ROMINA', fecha:'2026-12-02', total:20, saldo_pendiente:20, cobrado:false, items:[]});
  _pedidos=(_pedidos||[]).filter(p=>p.id<500||p.id>600);
  _pedidos.push({id:508, cliente_id:508,  cliente:'AGOSTINI FRANCO', fecha:'2026-12-01', estado:'pendiente', total:1, items:[]});
  _pedidos.push({id:556, cliente_id:9001, cliente:'AGUILERA ROMINA', fecha:'2026-12-02', estado:'pendiente', total:2, items:[]});
  _ncs=[{id:508, cliente_id:508, cliente:'AGOSTINI FRANCO', fecha:'2026-12-01', motivo:'devolucion', importe:5},
        {id:557, cliente_id:9001, cliente:'AGUILERA ROMINA', fecha:'2026-12-02', motivo:'devolucion', importe:6}];
  _cobros=[{id:508, cliente_id:508, cliente:'AGOSTINI FRANCO', fecha:'2026-12-01', importe:5, forma:'efectivo'},
           {id:558, cliente_id:9001, cliente:'AGUILERA ROMINA', fecha:'2026-12-02', importe:6, forma:'efectivo'}];
  return true;
})()`;
const reiniciar = async () => {
  await ev(`_confCerrarActual?.(false); document.getElementById('modal-busq')?.remove(); if(document.getElementById('f3-modal').style.display==='flex')f3Cerrar();
    document.querySelectorAll('.mbg.on').forEach(m=>cerrar(m.id)); go('menu'); _menuEstado={nivel:'grupos',g:0,i:0}; _menuRender(true);`);
  await sleep(250);
  await ev(DATOS);
};
// Elige un cliente/proveedor escribiendo el código y Enter, como en la compu.
const porCodigo = async (campo, cod) => { await enfocar(campo); await escribir(cod); await b.tecla('Enter'); await sleep(350); };

try {
  await b.ir();
  await ev(PREPARAR);
  await ev(DATOS);

  console.log('\n── La función compartida: un número busca SOLO por código ──');
  ver(await ev(`entPorCodigo(_clientes,'508')?.nombre`) === 'AGUILERA ROMINA', 'Código 508 → AGUILERA ROMINA (no AGOSTINI FRANCO, que tiene id 508)');
  ver(await ev(`entPorCodigo(_clientes,'372')?.nombre`) === 'BIG BURGER', 'Código 372 → BIG BURGER (no PAZ DANIELA, que tiene id 372)');
  ver(await ev(`entPorCodigo(_clientes,'046')?.nombre`) === 'LO DE MARY', 'Código 046 = 46 → LO DE MARY');
  ver(await ev(`entPorCodigo(_clientes,'9010')`) === null, 'Un id sin código (9010) no se encuentra por número');
  ver(await ev(`entPorCodigo(_proveedores,'15')?.nombre`) === 'PROVEEDOR QUINCE', 'Proveedor código 15 → PROVEEDOR QUINCE (no el de id 15)');
  { const r = await ev(`buscarEnt(_clientes,'46').map(c=>c.nombre)`);
    ver(r[0] === 'LO DE MARY' && r[1] === 'KIOSCO EL 460', `"46": primero el código exacto, después los que empiezan con 46 (${r.slice(0, 3).join(' · ')})`);
    ver(r.indexOf('ALMACEN TELEFONO') > 1, `"46": el teléfono queda último y el id 46 no cuenta (ALMACEN TELEFONO en el lugar ${r.indexOf('ALMACEN TELEFONO') + 1})`); }
  ver(JSON.stringify(await ev(`buscarEnt(_clientes,'508').map(c=>c.nombre)`)) === '["AGUILERA ROMINA"]', '"508": solo AGUILERA ROMINA');
  ver((await ev(`buscarEnt(_clientes,'agui').map(c=>c.nombre)`))[0] === 'AGUILERA ROMINA', 'Con letras busca por nombre ("agui")');

  console.log('\n── Código + Enter en cada pantalla de carga ──');
  await reiniciar(); await ev(`go('remito-rapido')`); await sleep(300);
  await porCodigo('rr-cli-cod', '508');
  ver(await nombreCli(await valor('rr-cli-id')) === 'AGUILERA ROMINA', `Remito rápido · 508 → ${await nombreCli(await valor('rr-cli-id'))}`);
  await ev(`limpiarRR()`); await sleep(150);
  await porCodigo('rr-cli-cod', '372');
  ver(await nombreCli(await valor('rr-cli-id')) === 'BIG BURGER', `Remito rápido · 372 → ${await nombreCli(await valor('rr-cli-id'))}`);
  await ev(`limpiarRR()`); await sleep(150);
  await porCodigo('rr-cli-cod', '9010');
  ver(!(await valor('rr-cli-id')), 'Remito rápido · 9010 (es un id, no un código) → no elige a nadie');
  await ev(`limpiarRR()`);

  await reiniciar(); await ev(`go('pedidos'); abrirPedido()`); await sleep(400);
  await porCodigo('np-cli-cod', '508');
  ver(await nombreCli(await valor('np-cli-id')) === 'AGUILERA ROMINA', `Nuevo pedido · 508 → ${await nombreCli(await valor('np-cli-id'))}`);

  await reiniciar(); await ev(`go('nc'); abrirNC()`); await sleep(400);
  await porCodigo('nc-cli-cod', '372');
  ver(await nombreCli(await valor('nc-cli-id')) === 'BIG BURGER', `Nota de crédito · 372 → ${await nombreCli(await valor('nc-cli-id'))}`);

  await reiniciar(); await ev(`go('nc'); abrirND()`); await sleep(400);
  await porCodigo('nd-cli-cod', '508');
  ver(await nombreCli(await valor('nd-cli-id')) === 'AGUILERA ROMINA', `Nota de débito · 508 → ${await nombreCli(await valor('nd-cli-id'))}`);

  await reiniciar(); await ev(`go('cobranza')`); await sleep(400); await ev(DATOS);
  await porCodigo('cob-cli-cod', '508');
  ver(await nombreCli(await valor('cob-cli-id')) === 'AGUILERA ROMINA', `Cobranza · 508 → ${await nombreCli(await valor('cob-cli-id'))}`);
  await ev(`limpiarModalCobro()`);

  await reiniciar(); await ev(`go('compras'); abrirComprobante()`); await sleep(400); await ev(DATOS);
  await porCodigo('comp-prov-cod', '15');
  ver(await ev(`document.getElementById('comp-prov-id').value`) === '8001', `Comprobante de compra · proveedor 15 → ${await valor('comp-prov-q')}`);

  await reiniciar(); await ev(`go('tesoreria')`); await sleep(2500); await ev(`tesoTab('pagos'); mostrarFormPago()`); await sleep(300); await ev(DATOS);
  ver(await foco() === 'pag-prov-cod', `Pago a proveedor · al abrir, cursor en el código de proveedor (${await foco()})`);
  await porCodigo('pag-prov-cod', '15');
  ver(await valor('pag-prov') === '8001' && await foco() === 'pag-importe', `Pago a proveedor · 15 + Enter → ${await valor('pag-prov-q')}, cursor en ${await foco()}`);
  await ev(`ocultarFormPago()`); await sleep(100);
  await ev(`mostrarFormPago()`); await sleep(200); await enfocar('pag-prov-q'); await escribir('quin'); await sleep(200);
  await b.tecla('Enter'); await sleep(400);
  ver(await valor('pag-prov') === '8001', `Pago a proveedor · nombre "quin" + Enter → ${await valor('pag-prov-q')}`);
  await ev(`ocultarFormPago()`);

  console.log('\n── Al elegir, el casillero de código muestra el CÓDIGO (no el id) ──');
  await reiniciar(); await ev(`go('remito-rapido'); selCliRR(9001)`); await sleep(150);
  ver(await valor('rr-cli-cod') === '508', `Remito rápido · AGUILERA ROMINA elegida por nombre → código ${await valor('rr-cli-cod')}`);
  await ev(`selCliRR(9010)`); await sleep(100);
  ver(await valor('rr-cli-cod') === '', `Cliente sin código → casillero vacío (no muestra el id: "${await valor('rr-cli-cod')}")`);
  await ev(`limpiarRR()`);

  console.log('\n── Buscadores F2 y F3 ──');
  await reiniciar(); await ev(`go('remito-rapido')`); await sleep(300);
  await enfocar('rr-cli-cod'); await b.tecla('F2'); await sleep(300); await escribir('508'); await sleep(150);
  { const items = await ev(`[...document.querySelectorAll('#busq-cli-list div[onmousedown]')].map(d=>d.textContent.replace(/\\s+/g,' ').trim())`);
    ver(items.length === 1 && /508/.test(items[0]) && /AGUILERA/.test(items[0]), `F2 · "508" → solo AGUILERA ROMINA, con el código a la vista (${items[0] || 'nada'})`); }
  await b.tecla('Enter'); await sleep(400);
  ver(await nombreCli(await valor('rr-cli-id')) === 'AGUILERA ROMINA', 'F2 · Enter sin marcar elige el primero (el código exacto)');
  await ev(`limpiarRR()`);

  await reiniciar(); await ev(`f3Abrir()`); await sleep(200); await escribir('46'); await sleep(200);
  { const items = await ev(`[...document.querySelectorAll('.f3-item[data-type="cliente"]')].map(d=>d.textContent.replace(/\\s+/g,' ').trim())`);
    ver(/^46\s*LO DE MARY/.test(items[0] || ''), `F3 · "46" → primero LO DE MARY con su código (${items[0] || 'nada'})`);
    ver(/^460\s*KIOSCO/.test(items[1] || ''), `F3 · después el que empieza con 46 (${items[1] || 'nada'})`);
    const iTel = items.findIndex(x => /ALMACEN TELEFONO/.test(x));
    ver(iTel === items.length - 1, `F3 · el que solo tiene 46 en el teléfono queda último (lugar ${iTel + 1} de ${items.length})`); }
  await ev(`f3Cerrar()`);
  await reiniciar(); await ev(`f3Abrir()`); await sleep(200); await escribir('508'); await sleep(200);
  { const items = await ev(`[...document.querySelectorAll('.f3-item[data-type="cliente"]')].map(d=>d.textContent.replace(/\\s+/g,' ').trim())`);
    ver(items.length === 1 && /AGUILERA/.test(items[0]), `F3 · "508" → solo AGUILERA ROMINA (${items.length} resultado/s)`); }
  await ev(`f3Cerrar()`);

  console.log('\n── Listas y consultas ──');
  const filas = tb => ev(`[...document.querySelectorAll('#${tb} tr')].map(r=>r.textContent.replace(/\\s+/g,' ').trim()).filter(Boolean)`);
  await reiniciar(); await ev(`document.getElementById('cli-q').value='508'; renderClientes()`);
  { const f = await filas('cli-tbody'); ver(f.length === 1 && /AGUILERA/.test(f[0]), `Maestro de clientes · 508 → ${f.length} fila/s: ${f[0]?.slice(0, 40)}`); }
  await ev(`document.getElementById('prov-q').value='15'; renderProveedores()`);
  { const f = await filas('prov-tbody'); ver(f.length === 1 && /QUINCE/.test(f[0]), `Maestro de proveedores · 15 → ${f.length} fila/s: ${f[0]?.slice(0, 40)}`); }
  await ev(`document.getElementById('cc-q').value='372'; renderCC()`);
  { const f = await filas('cc-tbody'); ver(f.length === 1 && /BIG BURGER/.test(f[0]), `Cuentas corrientes · 372 → ${f.length} fila/s: ${f[0]?.slice(0, 40)}`); }
  await ev(`lpRenderClientes&&(document.getElementById('lp-cli-q').value='508',lpRenderClientes())`);
  { const f = (await filas('lp-cli-res')).slice(1); ver(f.length === 1 && /AGUILERA/.test(f[0]), `Listas de precios · 508 → ${f.length} fila/s`); }

  // Listas de comprobantes: "Cliente" y "N° de comprobante" por separado.
  // El remito/pedido/NC/cobro N° 508 es de AGOSTINI FRANCO (id 508); el de AGUILERA ROMINA (código 508) es otro.
  const caso = async (nombre, cli, nro, render, tb) => {
    await ev(`document.getElementById('${cli}').value='508'; document.getElementById('${nro}').value=''; ${render}`);
    let f = await filas(tb);
    ver(f.length === 1 && /AGUILERA/.test(f[0]), `${nombre} · Cliente 508 → solo los de AGUILERA ROMINA (${f.length} fila/s)`);
    await ev(`document.getElementById('${cli}').value=''; document.getElementById('${nro}').value='508'; ${render}`);
    f = await filas(tb);
    ver(f.length === 1 && /AGOSTINI/.test(f[0]), `${nombre} · N° 508 → el comprobante 508 (de AGOSTINI) (${f.length} fila/s)`);
    await ev(`document.getElementById('${nro}').value=''; ${render}`);
  };
  await caso('Remitos', 'rem-q', 'rem-nro', `renderRemitos()`, 'rem-tbody');
  await caso('Pedidos', 'ped-q', 'ped-nro', `renderPedidos()`, 'ped-tbody');
  await caso('NC/ND', 'nc-q', 'nc-nro', `renderNCs()`, 'nc-tbody');
  await caso('Cobros', 'tco-q', 'tco-nro', `renderTesCobros()`, 'tco-tbody');

  console.log('\n── Menú: "Nuevo…" abre el formulario, "Consultar…" la lista ──');
  // Ventas: 1 Nuevo pedido · 2 Consultar pedidos · 3 Cargas · 4 Remito rápido ·
  //         5 Consultar remitos · 6 Nueva nota de crédito · 7 Consultar NC/ND
  const menu = async (teclas, espera = 700) => { await reiniciar(); for (const k of teclas) { await b.tecla(k); await sleep(250); } await sleep(espera); };
  const estado = () => ev(`({p:document.querySelector('.panel.on')?.id||'', m:[...document.querySelectorAll('.mbg.on')].map(x=>x.id).join(',')})`);
  await menu(['2', '1']); { const e = await estado(), f = await foco(); ver(e.m === 'm-pedido' && f === 'np-cli-cod', `Ventas · 1 Nuevo pedido → formulario abierto, cursor en el código de cliente (${e.m || 'sin ventana'}, ${f})`); }
  await menu(['2', '2']); { const e = await estado(), f = await foco(); ver(e.p === 'p-pedidos' && !e.m && f === 'ped-q', `Ventas · 2 Consultar pedidos → lista, cursor en el buscador (${e.p}, ${f})`); }
  await menu(['2', '4']); { const e = await estado(), f = await foco(); ver(e.p === 'p-remito-rapido' && f === 'rr-cli-cod', `Ventas · 4 Remito rápido → cursor en el código de cliente (${f})`); }
  await menu(['2', '5']); { const e = await estado(), f = await foco(); ver(e.p === 'p-remitos' && f === 'rem-q', `Ventas · 5 Consultar remitos → lista, cursor en el buscador (${e.p}, ${f})`); }
  await menu(['2', '6']); { const e = await estado(), f = await foco(); ver(e.m === 'm-nc' && f === 'nc-cli-cod', `Ventas · 6 Nueva nota de crédito → formulario abierto, cursor en el código de cliente (${e.m || 'sin ventana'}, ${f})`); }
  await escribir('508'); await b.tecla('Enter'); await sleep(350);
  ver(await nombreCli(await valor('nc-cli-id')) === 'AGUILERA ROMINA', `   … y escribiendo 508 + Enter elige AGUILERA ROMINA (${await nombreCli(await valor('nc-cli-id'))})`);
  await menu(['2', '7']); { const e = await estado(), f = await foco(); ver(e.p === 'p-nc' && !e.m && f === 'nc-q', `Ventas · 7 Consultar NC/ND → lista, cursor en el buscador (${e.p}, ${f})`); }
  await menu(['5', '2'], 1500); { const e = await estado(), f = await foco(); ver(e.p === 'p-tesoreria' && f === 'tco-q', `Tesorería · 2 Consultar cobros → lista de cobros, cursor en el buscador (${e.p}, ${f})`); }

  console.log('\n── Al abrir cualquier formulario, el cursor queda en el primer campo ──');
  const formularios = [
    ['Nuevo pedido', `go('pedidos'); abrirPedido()`, 'np-cli-cod'],
    ['Nota de crédito', `go('nc'); abrirNC()`, 'nc-cli-cod'],
    ['Nota de débito', `go('nc'); abrirND()`, 'nd-cli-cod'],
    ['Comprobante de compra', `go('compras'); abrirComprobante()`, 'comp-prov-cod'],
    ['Cliente nuevo', `go('clientes'); abrirCliente()`, 'cli-nom'],
    ['Producto nuevo', `go('productos'); abrirProducto()`, 'pro-cod'],
    ['Proveedor nuevo', `go('maestro-proveedores'); abrirProveedor()`, 'prov-nom'],
    ['Zona nueva', `go('zonas'); abrirZona()`, 'zona-nombre'],
    ['Remito rápido', `go('remito-rapido')`, 'rr-cli-cod'],
    ['Cobranza', `go('cobranza')`, 'cob-cli-cod'],
  ];
  for (const [nombre, js, campo] of formularios) {
    await reiniciar(); await ev(js); await sleep(600);
    const f = await foco();
    ver(f === campo, `${nombre} → cursor en ${f} (esperado ${campo})`);
  }
  await reiniciar();

  if (b.errores.length) { fallas++; console.log('❌ Errores de JavaScript en la página:\n  ' + b.errores.join('\n  ')); }
  console.log(`\n${fallas ? '❌' : '✅'} ${total - fallas} de ${total} casos dieron lo esperado.`);
} catch (err) {
  fallas++; console.log('❌ La prueba se cortó: ' + err.message);
} finally {
  await b.cerrarTodo();
  process.exit(fallas ? 1 : 0);
}
