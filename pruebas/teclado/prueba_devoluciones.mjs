// Prueba automática de devoluciones (nota de crédito) y de la carga con
// teclado en Nuevo pedido, Cobranza y Remito rápido.
// Uso:  node pruebas/teclado/prueba_devoluciones.mjs
// No graba nada en la base: arma remitos y notas de crédito de prueba en
// memoria y llega hasta el cartel de grabar (F10), sin grabar.
// Termina con código 0 si todo dio lo esperado, 1 si algo falló.
import { abrir, PREPARAR, sleep } from './navegador.mjs';

const b = await abrir();
let fallas = 0, total = 0;
const ver = (ok, txt) => { total++; if (!ok) fallas++; console.log(`${ok ? '✅' : '❌'} ${txt}`); };
const ev = x => b.evaluar(x);
const foco = () => ev(`document.activeElement?.id||document.activeElement?.className||''`);
const escribir = async t => { for (const ch of t) await b.tecla(ch); };
const enfocar = id => ev(`(()=>{const e=document.getElementById('${id}');e.focus();try{e.select()}catch(x){}return document.activeElement===e})()`);
const teclas = async (...ks) => { for (const k of ks) { await b.tecla(k); await sleep(180); } };

// Datos de prueba (solo en memoria): el producto se vendió a $100 con 10% de
// descuento hace 20 días y hoy vale $120 → la devolución tiene que salir a $90.
const DATOS = `(()=>{
  const hace=d=>{const f=new Date();f.setDate(f.getDate()-d);return f.toISOString().slice(0,10);};
  window._fHace20=hace(20);
  _productos.find(p=>p.id===99902).precio=120;
  if(!_productos.some(p=>p.id===99903))_productos.push({id:99903,codigo:99903,nombre:'OTRO DE PRUEBA',precio:50,unidad:'un',iva:21,stock:10});
  if(!_productos.some(p=>p.id===99904))_productos.push({id:99904,codigo:99904,nombre:'NUNCA VENDIDO',precio:75,unidad:'un',iva:21,stock:10});
  _remitos=_remitos.filter(r=>r.id<990000);
  _remitos.push({id:990001,cliente_id:99901,cliente:'CLIENTE DE PRUEBA',fecha:hace(20),total:180,saldo_pendiente:180,cobrado:false,numero_rendicion:77,
    items:[{id:99902,nom:'PRODUCTO DE PRUEBA',un:'un',cant:2,precio:100,dto:10,iva:21,esPeso:false}]});
  _remitos.push({id:990002,cliente_id:99901,cliente:'CLIENTE DE PRUEBA',fecha:hace(40),total:250,saldo_pendiente:0,cobrado:true,carga_id:555,
    items:[{id:99903,nom:'OTRO DE PRUEBA',un:'un',cant:5,precio:50,dto:0,iva:21,esPeso:false}]});
  _ncs=[];
  return true;
})()`;
const reiniciar = async () => {
  await ev(`_confCerrarActual?.(false); document.getElementById('detalle-popup')?.remove(); document.querySelectorAll('.mbg.on').forEach(m=>cerrar(m.id)); _ncs=[]; go('menu');`);
  await sleep(200);
};

try {
  await b.ir();
  await ev(PREPARAR);
  await ev(DATOS);

  console.log('\n── Nota de crédito desde la factura (camino 1), todo con teclado ──');
  await reiniciar(); await ev(`go('nc'); abrirNC();`); await sleep(300);
  ver(await foco() === 'nc-cli-cod', `Al abrir, el cursor está en el código de cliente (${await foco()})`);
  await escribir('99901'); await teclas('Enter'); await sleep(200);
  ver(await foco() === 'nc-modo-fac', `Código + Enter → elige el cliente y pasa al modo (${await foco()})`);
  await teclas('Enter');
  { const f = await foco(); const n = await ev(`document.getElementById('nc-rem-lista')._kl?.n`);
    const prim = await ev(`document.querySelector('#nc-rem-lista .kl-op b')?.textContent`);
    ver(f === 'nc-rem-lista' && n === 2 && prim === 'R-990001', `Enter en "Desde la factura" → lista de remitos, del más nuevo al más viejo (${n} remitos, primero ${prim})`); }
  await teclas('Enter');
  ver(await foco() === 'nc-rp-lista' && await ev(`_ncRemSel?.id`) === 990001, `Enter → abre el remito y muestra sus productos (${await foco()})`);
  await teclas('Enter');
  ver(await foco() === 'nc-rp-cant', `Enter en el producto → pasa a la cantidad (${await foco()})`);
  await teclas('Enter');
  { const it = await ev(`JSON.stringify(_ncItems[0]||null)`); const o = JSON.parse(it || 'null');
    const tot = await ev(`document.getElementById('nc-total-show').textContent`);
    ver(o && o.precio === 90 && o.cant === 1 && o.remito_origen_id === 990001 && /90/.test(tot) && !/120/.test(tot),
      `Vendido a $100 con 10% hace 20 días (hoy $120) → el renglón sale a $90 con remito_origen_id (precio ${o?.precio}, total ${tot})`); }
  ver(await foco() === 'nc-rp-lista', `Después de agregar vuelve a la lista de productos (${await foco()})`);
  await teclas('Enter'); await escribir('5'); await teclas('Enter');
  { const c = await ev(`_ncItems[0].cant`); const v = await ev(`document.getElementById('nc-rp-cant').value`);
    ver(c === 1 && v === '1', `No deja devolver más de lo vendido: pide 5 y quedaba 1 → no agrega y corrige a 1 (en la NC: ${c}, casillero: ${v})`); }
  await teclas('End');
  ver(await foco() === 'nc-rp-lista', `Fin en la cantidad → vuelve a los productos (${await foco()})`);
  await teclas('End');
  ver(await foco() === 'nc-rem-lista', `Fin en los productos → vuelve a la lista de remitos (${await foco()})`);
  await teclas('Tab');
  ver(await foco() === 'nc-obs-m', `Tab → sigue a observaciones (${await foco()})`);
  await teclas('Enter');
  ver(await ev(`!!document.getElementById('f8-botonera')`), 'Enter en observaciones → cartel de grabar (F10), sin grabar');
  await ev(`document.getElementById('detalle-popup')?.remove()`);

  console.log('\n── Lo ya devuelto, Rendición / Carga Nº y accesos directos ──');
  await reiniciar();
  await ev(`_ncs=[{motivo:'devolucion',remito_id:990001,items:[{id:99902,cant:1,precio:90}]}]; abrirNC({clienteId:99901,remitoId:990001});`); await sleep(300);
  { const p = JSON.parse(await ev(`JSON.stringify(_ncRpProds[0])`));
    ver(p.vendido === 2 && p.devuelto === 1 && p.queda === 1, `Resta lo devuelto en una nota de crédito anterior (vendido ${p.vendido}, devuelto ${p.devuelto}, queda ${p.queda})`); }
  await reiniciar(); await ev(`go('nc'); abrirNC(); selCliNC(99901);`); await sleep(200);
  await enfocar('nc-num-rep'); await escribir('77'); await teclas('Enter');
  ver(await ev(`_ncRemSel?.id`) === 990001 && await foco() === 'nc-rp-lista', `Rendición Nº 77 + Enter → trae directo el remito de ese reparto (${await ev(`_ncRemSel?.id`)})`);
  await ev(`_ncVolverARemitos()`); await enfocar('nc-num-rep'); await escribir('555'); await teclas('Enter');
  ver(await ev(`_ncRemSel?.id`) === 990002, `Carga Nº 555 + Enter → trae el remito de esa carga (${await ev(`_ncRemSel?.id`)})`);
  await reiniciar(); await ev(`abrirNCDesdeRendicion(99901, window._fHace20)`); await sleep(300);
  ver(await ev(`document.getElementById('m-nc').classList.contains('on')&&_ncRemSel?.id===990001`) && await foco() === 'nc-rp-lista',
    'Desde Rendición → abre la nota de crédito con el remito de ese reparto ya elegido');
  await reiniciar(); await ev(`go('cobranza'); limpiarModalCobro(); selCliCob(99901);`); await sleep(300);
  await enfocar('imp-rem-990001'); await teclas('d'); await sleep(200);
  ver(await ev(`document.getElementById('m-nc').classList.contains('on')&&_ncRemSel?.id===990001`), 'Desde Cobranza, tecla D en la factura → devolución de ese remito');

  console.log('\n── Nota de crédito sin factura (camino 2) ──');
  await reiniciar(); await ev(`go('nc'); abrirNC();`); await sleep(300);
  await escribir('99901'); await teclas('Enter'); await teclas('s');
  ver(await foco() === 'nc-cod', `Tecla S en el modo → "Sin factura" y pasa al código de producto (${await foco()})`);
  await escribir('99902'); await teclas('Enter');
  { const pr = await ev(`document.getElementById('nc-precio').value`); const w = await ev(`document.getElementById('nc-precio-aviso').className`);
    ver(await foco() === 'nc-cant' && pr === '90' && !/warn/.test(w), `Precio por defecto = último remito de ese cliente, neto de dto ($${pr}, no $120)`); }
  await teclas('Enter', 'Enter');
  { const o = JSON.parse(await ev(`JSON.stringify(_ncItems[0]||null)`));
    ver(o && o.precio === 90 && o.remito_origen_id === null && await foco() === 'nc-cod', `Cantidad → Precio → Enter agrega el renglón (sin remito de origen) y vuelve al código (${await foco()})`); }
  await escribir('99904'); await teclas('Enter');
  { const pr = await ev(`document.getElementById('nc-precio').value`); const w = await ev(`document.getElementById('nc-precio-aviso').className`);
    ver(pr === '75' && /warn/.test(w), `Producto que nunca se le vendió → precio actual ($${pr}) con aviso en amarillo`); }

  console.log('\n── Nota de crédito: listas por nombre y scroll de la ventana ──');
  await reiniciar(); await ev(`go('nc'); abrirNC();`); await sleep(300);
  await enfocar('nc-cli-q'); await escribir('cliente'); await sleep(150);
  await teclas('ArrowDown', 'Enter'); await sleep(150);
  ver(await ev(`document.getElementById('nc-cli-id').value`) === '99901' && await foco() === 'nc-modo-fac', `Nombre + ↓ + Enter → elige el cliente de la lista (${await foco()})`);
  await enfocar('nc-cli-q'); await escribir('x'); await ev(`document.getElementById('nc-cli-q').value='clie';dropCliNC()`); await sleep(100);
  await teclas('Escape');
  ver(await ev(`document.getElementById('nc-cli-drop').style.display==='none'&&document.getElementById('m-nc').classList.contains('on')`), 'Esc con la lista abierta → cierra la lista y no la ventana');
  await ev(`ncSetModo('producto'); for(let i=0;i<25;i++)_ncItems.push({id:99902,nom:'P'+i,un:'un',cant:1,precio:1,remito_origen_id:null}); renderItemsNC();`); await sleep(200);
  { const r = JSON.parse(await ev(`(()=>{const mb=document.querySelector('#m-nc .mb');return JSON.stringify({sh:mb.scrollHeight,ch:mb.clientHeight})})()`));
    ver(r.sh > r.ch, `La ventana tiene scroll propio (contenido ${r.sh}px en ${r.ch}px)`); }
  await b.rueda(700, 450, 400); await sleep(400);
  ver(await ev(`document.querySelector('#m-nc .mb').scrollTop`) > 0, 'La ruedita baja la ventana');
  await ev(`document.querySelector('#m-nc .mb').scrollTop=0`); await enfocar('nc-obs-m'); await sleep(200);
  ver(await ev(`(()=>{const mb=document.querySelector('#m-nc .mb').getBoundingClientRect(),r=document.getElementById('nc-obs-m').getBoundingClientRect();return r.top>=mb.top&&r.bottom<=mb.bottom})()`),
    'Al pasar a un campo de abajo, la ventana se corre sola para mostrarlo');

  console.log('\n── Celu: Registrar devolución ──');
  await reiniciar(); await ev(`abrirNCMovil(); seleccionarClienteNCM(99901);`); await sleep(200);
  ver(await ev(`!_ncmRemSel&&/990001/.test(document.getElementById('ncm-prods-lista').textContent.replace(/R-0*/g,''))`), 'Primero muestra los remitos del cliente');
  await ev(`_ncmElegirRemito(990001); _ncmAgregarProducto(99902);`);
  { const o = JSON.parse(await ev(`JSON.stringify(_ncmItems[0]||null)`));
    ver(o && o.precio === 90 && o.cant === 2 && o.remito_origen_id === 990001, `Al elegir el producto toma el precio cobrado neto ($${o?.precio}, antes tomaba $100 sin descuento) y lo que queda (${o?.cant})`); }
  await ev(`go('menu')`);

  console.log('\n── Nuevo pedido con teclado ──');
  await reiniciar(); await ev(`go('pedidos'); abrirPedido();`); await sleep(300);
  await enfocar('np-cli-cod'); await teclas('Enter');
  ver(await foco() === 'np-cli-q', `Código de cliente vacío + Enter → pasa al nombre, no queda trabado (${await foco()})`);
  await enfocar('np-cli-cod'); await escribir('99901'); await teclas('Enter'); await sleep(200);
  ver(await foco() === 'np-cod', `Código + Enter → elige el cliente y pasa al producto (${await foco()})`);
  await escribir('99902'); await teclas('Enter'); await sleep(100);
  await escribir('3'); await teclas('Enter', 'Enter', 'Enter');
  { const o = JSON.parse(await ev(`JSON.stringify(_items[0]||null)`));
    ver(o && o.cant === 3 && await foco() === 'np-cod', `Cantidad → Precio → Descuento → Enter agrega el producto y vuelve al código (cant ${o?.cant}, cursor ${await foco()})`); }
  await teclas('Enter'); await escribir('producto'); await sleep(150); await teclas('Enter'); await sleep(150);
  ver(await foco() === 'np-cant', `Nombre de producto + Enter → elige el primero de la lista y pasa a cantidad (${await foco()})`);
  await ev(`document.getElementById('np-pro-q').value='';_proTemp=null;document.getElementById('np-pro-drop').style.display='none'`);
  await enfocar('np-pro-q'); await teclas('Enter');
  ver(await foco() === 'np-obs', `Nombre vacío + Enter → termina los productos y pasa a observaciones (${await foco()})`);
  ver(await ev(`[...document.querySelectorAll('#m-pedido button')].some(x=>/Agregar/.test(x.textContent))`), 'Volvió el botón "+ Agregar producto"');

  console.log('\n── Cobranza y Remito rápido con teclado ──');
  await reiniciar(); await ev(`go('cobranza'); limpiarModalCobro();`); await sleep(300);
  await enfocar('cob-cli-q'); await escribir('cliente'); await sleep(150); await teclas('Enter'); await sleep(150);
  ver(await ev(`document.getElementById('cob-cli-id').value`) === '99901', `Cobranza: nombre + Enter → elige el cliente (antes saltaba a la fecha sin elegir) (cursor ${await foco()})`);
  await enfocar('cob-cheque3'); await escribir('100'); await sleep(100); await teclas('Enter');
  ver(await foco() === 'cob-banco', `Cobranza: importe en cheque + Enter → pasa a Banco (${await foco()})`);
  await reiniciar(); await ev(`go('remito-rapido'); limpiarRR();`); await sleep(300);
  await enfocar('rr-cli-q'); await escribir('cliente'); await sleep(150); await teclas('ArrowDown', 'Enter'); await sleep(250);
  ver(await ev(`document.getElementById('rr-cli-id').value`) === '99901' && await foco() === 'rr-cod', `Remito rápido: nombre + ↓ + Enter → elige el cliente y pasa al producto (${await foco()})`);
} catch (e) {
  ver(false, 'La prueba se cortó: ' + e.message);
} finally {
  const errs = [...new Set(b.errores)].filter(e => !/supabase|fetch|network|JWT|permission|401|403/i.test(e));
  if (errs.length) { console.log('\nErrores de JavaScript en la página:'); errs.slice(0, 10).forEach(e => console.log('  ' + e.split('\n')[0])); }
  console.log(`\n${fallas ? '❌' : '✅'} ${total - fallas} de ${total} casos dieron lo esperado.`);
  await b.cerrarTodo();
  process.exit(fallas ? 1 : 0);
}
