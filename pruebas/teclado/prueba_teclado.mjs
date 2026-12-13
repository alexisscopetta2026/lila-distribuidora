// Prueba automática del teclado estilo Eternum (js/teclado.js).
// Uso:  node pruebas/teclado/prueba_teclado.mjs
// Abre la app en un Chrome invisible, simula un usuario de compu (sin login y
// sin grabar nada en la base) y aprieta las teclas de verdad.
// Termina con código 0 si todo dio lo esperado, 1 si algo falló.
import { abrir, PREPARAR, sleep } from './navegador.mjs';

const DATOS_RR = `_rrItems.length=0; _rrItems.push({id:99902,nom:'PRODUCTO DE PRUEBA',un:'kg',cant:1,peso:5.5,precio:100,dto:5,iva:21,esPeso:true,listaId:null}); renderItemsRR();`;
const FORMS = {
  'Remito rápido':   { ventana: false, prep: `go('remito-rapido'); ${DATOS_RR}`,
                       campos: ['rr-cli-cod', 'rr-cli-q', 'rr-obs', 'rr-cod', 'rr-cant', 'rr-precio', 'rr-dto'] },
  'Cobranza':        { ventana: false, prep: `go('cobranza');`, escribir: ['cob-obs2', 'pago'],
                       campos: ['cob-cli-cod', 'cob-cli-q', 'cob-efectivo', 'cob-obs2'] },
  'Nuevo pedido':    { ventana: true, prep: `go('pedidos'); abrirPedido(); _items.push({id:99902,nom:'PRODUCTO DE PRUEBA',un:'kg',cant:1,precio:100,dto:0});`,
                       campos: ['np-cli-cod', 'np-cli-q', 'np-cod', 'np-cant', 'np-precio', 'np-obs'] },
  'Nota de crédito': { ventana: true, prep: `go('nc'); abrirNC(); ncSetModo('producto'); _ncItems.push({id:99902,nom:'PRODUCTO DE PRUEBA',un:'kg',cant:1,precio:100,iva:21,remito_origen_id:null}); renderItemsNC();`,
                       campos: ['nc-cli-cod', 'nc-cli-q', 'nc-cod', 'nc-cant', 'nc-precio', 'nc-obs-m'] },
};
// Con datos cargados: qué tiene que pasar con cada tecla.
//   Esc solo cierra lo que está encima: en Remito rápido y Cobranza no hay nada encima.
const ESPERADO = { Fin: 'pregunta', F8: 'pregunta', Esc: v => v ? 'pregunta' : 'nada', 'Esc Esc': 'pregunta' };
const TECLAS = { Fin: ['End'], F8: ['F8'], Esc: ['Escape'], 'Esc Esc': ['Escape', 'Escape'] };

const b = await abrir();
let fallas = 0, total = 0;
const ver = (ok, txt) => { total++; if (!ok) fallas++; console.log(`${ok ? '✅' : '❌'} ${txt}`); };
const estado = async () => JSON.parse(await b.evaluar(`JSON.stringify({p:document.querySelector('.panel.on')?.id?.replace('p-',''),
  m:document.querySelector('.mbg.on')?.id||'', c:!!document.getElementById('_conf-popup'),
  f:document.activeElement?.id||'', items:(typeof _rrItems!=='undefined'?_rrItems.length:0),
  menu:_menuEstado.nivel, g:_menuEstado.g, i:_menuEstado.i})`));
const reiniciar = async () => { await b.evaluar(`_confCerrarActual?.(false); document.querySelectorAll('.mbg.on').forEach(m=>cerrar(m.id)); go('menu');`); await sleep(150); };
const enfocar = (campo, alFinal = true) => b.evaluar(`(()=>{const e=document.getElementById('${campo}'); if(!e||!e.getClientRects().length) return false;
  e.focus(); try{const n=${alFinal ? '(e.value||"").length' : '0'}; e.setSelectionRange(n,n);}catch(x){} return document.activeElement===e;})()`);

try {
  await b.ir();
  await b.evaluar(PREPARAR);

  // 1) Matriz: cada formulario con datos, cursor en cada campo, cada tecla.
  //    Si pregunta, se contesta N: el cartel se tiene que cerrar y el cursor volver al campo.
  for (const [nom, f] of Object.entries(FORMS)) {
    console.log(`\n── ${nom} (con datos cargados) ──`);
    for (const campo of f.campos) {
      for (const [tit, teclas] of Object.entries(TECLAS)) {
        await reiniciar();
        await b.evaluar(f.prep); await sleep(250);
        if (f.escribir) { await enfocar(f.escribir[0]); for (const ch of f.escribir[1]) await b.tecla(ch); }
        if (!(await enfocar(campo))) { ver(false, `${nom} · ${campo} · ${tit}: el campo no está visible`); continue; }
        const antes = await estado();
        for (const k of teclas) { await b.tecla(k); await sleep(110); }
        await sleep(350);
        const d = await estado();
        const res = d.c ? 'pregunta' : (d.p !== antes.p || d.m !== antes.m) ? `salió (${d.m || d.p})` : 'nada';
        const esp = typeof ESPERADO[tit] === 'function' ? ESPERADO[tit](f.ventana) : ESPERADO[tit];
        let txt = `${nom} · ${campo.padEnd(11)} · ${tit.padEnd(7)} → ${res}`;
        let ok = res === esp;
        if (d.c) {
          await b.tecla('n'); await sleep(250);
          const e2 = await estado();
          if (e2.c) { ok = false; txt += ' · la N NO cerró el cartel'; }
          else if (e2.f !== campo) { ok = false; txt += ` · el cursor quedó en "${e2.f || 'ningún lado'}"`; }
          else txt += ' · N cierra y el cursor vuelve al campo';
        }
        ver(ok, txt + (ok ? '' : `  (esperado: ${esp})`));
      }
    }
  }

  console.log('\n── Otros casos ──');
  // 2) Sin datos, Fin sale sin preguntar.
  await reiniciar(); await b.evaluar(`go('pedidos'); abrirPedido();`); await sleep(250); await enfocar('np-obs');
  await b.tecla('End'); await sleep(350);
  { const d = await estado(); ver(!d.c && !d.m && d.p === 'pedidos', `Nuevo pedido vacío · Fin → cierra sin preguntar (quedó: ${d.c ? 'cartel' : d.m || d.p})`); }

  // 3) Fin con el cursor en el medio del texto: solo lleva el cursor al final.
  await reiniciar(); await b.evaluar(`go('pedidos'); abrirPedido(); document.getElementById('np-obs').value='dejar en la puerta';`); await sleep(250);
  await enfocar('np-obs', false); await b.tecla('End'); await sleep(250);
  { const d = await estado(); const pos = await b.evaluar(`document.getElementById('np-obs').selectionStart`);
    ver(!d.c && d.m === 'm-pedido' && pos === 18, `Fin con cursor al principio → cursor al final (pos ${pos}), el pedido sigue abierto`); }

  // 4) Esc Esc + S en Remito rápido: sale al menú y descarta lo cargado.
  await reiniciar(); await b.evaluar(`go('remito-rapido'); ${DATOS_RR}`); await sleep(250); await enfocar('rr-cod');
  await b.tecla('Escape'); await sleep(110); await b.tecla('Escape'); await sleep(350); await b.tecla('s'); await sleep(400);
  { const d = await estado(); ver(d.p === 'menu' && d.items === 0, `Remito rápido · Esc Esc + S → menú y descarta (panel ${d.p}, productos ${d.items})`); }

  // 4b) Esc Esc + S en un formulario en ventana con datos: cierra el pedido y va al menú.
  await reiniciar(); await b.evaluar(FORMS['Nuevo pedido'].prep); await sleep(250); await enfocar('np-obs');
  await b.tecla('Escape'); await sleep(110); await b.tecla('Escape'); await sleep(350); await b.tecla('s'); await sleep(400);
  { const d = await estado(); ver(d.p === 'menu' && !d.m && !d.c, `Nuevo pedido con datos · Esc Esc + S → cierra el pedido y va al menú (panel ${d.p}, ventana ${d.m || 'ninguna'})`); }

  // 5) Clic en los botones del cartel.
  for (const [boton, esp] of [['#_conf-no', 'sigue'], ['#_conf-si', 'menu']]) {
    await reiniciar(); await b.evaluar(`go('remito-rapido'); ${DATOS_RR}`); await sleep(250); await enfocar('rr-precio');
    await b.tecla('Escape'); await sleep(110); await b.tecla('Escape'); await sleep(350);
    await b.clic(boton); await sleep(400);
    const d = await estado();
    const ok = esp === 'menu' ? d.p === 'menu' : (!d.c && d.p === 'remito-rapido' && d.f === 'rr-precio');
    ver(ok, `Cartel · clic en ${boton === '#_conf-no' ? '"Seguir cargando"' : '"Salir sin guardar"'} → ${esp === 'menu' ? 'menú' : 'sigue en el remito con el cursor en precio'} (panel ${d.p}, cursor ${d.f || 'ningún lado'})`);
  }

  // 6) Ventanita suelta (buscador F2 de clientes) dentro del pedido: Fin la cierra y vuelve al campo.
  await reiniciar(); await b.evaluar(`go('pedidos'); abrirPedido();`); await sleep(250); await enfocar('np-cli-cod');
  await b.evaluar(`abrirBuscadorCli('np')`); await sleep(300);
  const hayBusq = await b.evaluar(`!!document.getElementById('modal-busq')`);
  await b.evaluar(`document.activeElement?.blur()`); await b.tecla('End'); await sleep(300);
  { const d = await estado(); const sigue = await b.evaluar(`!!document.getElementById('modal-busq')`);
    ver(hayBusq && !sigue && d.m === 'm-pedido' && d.f === 'np-cli-cod', `Buscador F2 abierto · Fin → lo cierra, el pedido sigue abierto, cursor en np-cli-cod (cursor: ${d.f || 'ningún lado'})`); }

  // 7) Menú con números y Fin para volver.
  await reiniciar(); await sleep(150); await b.tecla('2'); await sleep(150); await b.tecla('4'); await sleep(400);
  { const d = await estado(); ver(d.p === 'remito-rapido', `Menú · 2 y 4 → Remito rápido (panel ${d.p})`); }
  await b.evaluar(`_rrItems.length=0; renderItemsRR(); document.activeElement?.blur()`);
  await b.tecla('End'); await sleep(400);
  { const d = await estado(); ver(d.p === 'menu' && d.menu === 'items' && d.i === 3, `Remito rápido vacío · Fin → submenú Ventas con Remito rápido marcado (${d.p}, ${d.menu}, ítem ${d.i + 1})`); }
  await b.tecla('End'); await sleep(250);
  { const d = await estado(); ver(d.menu === 'grupos' && d.g === 2, `Submenú · Fin → menú principal con Ventas marcado (${d.menu}, opción ${d.g})`); }

  // 8) Informes: ← → recorren las 17 pestañas, vuelven al principio y la marcada se ve.
  await reiniciar(); await b.evaluar(`go('informes'); infTab('ventas'); document.getElementById('inf-tab-ventas').focus()`); await sleep(400);
  const cant = await b.evaluar(`[...document.querySelectorAll('#inf-tabs-bar button[id^="inf-tab-"]')].filter(x=>x.offsetParent).length`);
  const vistas = []; let todasVisibles = true;
  for (let i = 0; i < cant; i++) {
    await b.tecla('ArrowRight'); await sleep(120);
    const r = await b.evaluar(`(()=>{const a=document.activeElement, bar=document.getElementById('inf-tabs-bar'), r=a.getBoundingClientRect(), rb=bar.getBoundingClientRect();
      return {id:a.id, visible: r.left>=rb.left-1 && r.right<=rb.right+1 && r.top>=0 && r.bottom<=innerHeight};})()`);
    vistas.push(r.id); if (!r.visible) todasVisibles = false;
  }
  ver(new Set(vistas).size === cant && vistas[cant - 1] === 'inf-tab-ventas',
      `Informes · → recorre las ${cant} pestañas y vuelve a Ventas (recorridas: ${new Set(vistas).size})`);
  ver(todasVisibles, 'Informes · la pestaña marcada siempre queda a la vista');
  await b.tecla('ArrowLeft'); await sleep(120);
  { const id = await b.evaluar(`document.activeElement.id`); ver(id === 'inf-tab-tablero', `Informes · ← desde Ventas va a la última (${id})`); }
} catch (e) {
  ver(false, 'La prueba se cortó: ' + e.message);
} finally {
  const errs = [...new Set(b.errores)].filter(e => !/supabase|fetch|network|JWT|permission|401|403/i.test(e));
  if (errs.length) { console.log('\nErrores de JavaScript en la página:'); errs.slice(0, 10).forEach(e => console.log('  ' + e.split('\n')[0])); }
  console.log(`\n${fallas ? '❌' : '✅'} ${total - fallas} de ${total} casos dieron lo esperado.`);
  await b.cerrarTodo();
  process.exit(fallas ? 1 : 0);
}
