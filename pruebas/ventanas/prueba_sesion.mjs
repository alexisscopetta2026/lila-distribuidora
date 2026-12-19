// Varias ventanas (copias de la app) con UNA sesión de Supabase: que no se
// peleen al renovarla. La credencial vence a los 200 s (Supabase la renueva
// cuando le quedan menos de 90 s: una renovación cada ~2 minutos) y en el
// laboratorio cada renovación sirve una sola vez: si dos copias renuevan a la
// vez, la segunda es rechazada y la prueba lo cuenta. Además, cuando renueva
// una, las demás tienen que usar esa y no renovar de nuevo. Dura unos 5 minutos.
import { laboratorio, sleep } from '../pestanas/laboratorio.mjs';

const MINUTOS = 4.5, SEG = 200;
let total = 0, fallas = 0;
const ver = (ok, txt) => { total++; if (!ok) fallas++; console.log((ok ? '✅ ' : '❌ ') + txt); };
const L = await laboratorio({
  clientes: [{ id: 700, codigo: 508, nombre: 'LO DE MARY', saldo: 100, activo: true, localidad: 'X' }],
  productos: [{ id: 1, codigo: '20-1', nombre: 'MUZZARELLA', precio: 1000, stock: 100, unidad: 'kg', iva: 21, activo: true }],
}), { base } = L, A = base.auth;
A.seg = SEG;

try {
  const p = await L.abrir('#/remitos');
  await p.hasta(`typeof doLogin==='function'`); await sleep(400);
  await p.ev(`document.getElementById('login-user').value='mauricio';document.getElementById('login-pass').value='x';doLogin()`);
  await p.lista(); await p.wLista();
  for (const r of ['cuentas', 'remito-rapido', 'clientes', 'productos']) { await p.ev(`_venAbrir('${r}')`); await p.wLista(); }
  const q = await L.abrir('#/cobranza'); await q.lista(); await q.wLista();
  await q.ev(`_venAbrir('pedidos')`); await q.wLista();
  const copias = [...Array(5)].map((_, i) => [p, i]).concat([[q, 0], [q, 1]]);
  console.log(`   ${copias.length} ventanas y 2 marcos (9 copias de la app) con la misma sesión, durante ${MINUTOS} minutos…`);

  // Cada 10 s, cada copia lee la base. Si alguna recibe "sesión vencida" o un error, se anota.
  const errores = [];
  for (const fin = Date.now() + MINUTOS * 60000; Date.now() < fin; await sleep(10000)) {
    for (const [pag, i] of copias.concat([[p, 'marco'], [q, 'marco']])) {
      const expr = `sb.from('clientes').select('id').eq('id',700).then(r=>r.error?r.error.message:(r.data.length?'':'vacío'))`;
      const r = await (i === 'marco' ? pag.ev(expr) : pag.w(expr, i)).catch(e => e.message);
      if (r) errores.push(r);
    }
    process.stdout.write(`   ${Math.round((fin - Date.now()) / 1000)} s · renovaciones ${A.renovaciones} · rechazadas ${A.rechazos}   \r`);
  }
  console.log('');
  const esperadas = Math.floor(MINUTOS * 60 / (SEG - 90));
  ver(A.renovaciones >= 2, `La sesión se renovó sola (${A.renovaciones} veces)`);
  ver(A.renovaciones <= esperadas + 1, `Renueva una sola copia y las otras usan esa (${A.renovaciones} renovaciones; con una sola copia serían ${esperadas})`);
  ver(A.rechazos === 0, `Ninguna renovación repetida ni rechazada: las copias no se pisan (${A.rechazos})`);
  ver(A.vencidos === 0, `Ninguna consulta salió con la credencial vencida (${A.vencidos})`);
  ver(!errores.length, `Todas las consultas de todas las copias anduvieron (${errores.length} fallas${errores.length ? ': ' + [...new Set(errores)].join(', ') : ''})`);
  ver(!p.dialogos.length && !q.dialogos.length, `Sin carteles de "sesión expirada" (${JSON.stringify([...p.dialogos, ...q.dialogos])})`);
  const enSesion = async (pag, n) => { for (let i = 0; i < n; i++) if (!await pag.w(`!!usuarioActual`, i)) return false; return pag.ev(`!!usuarioActual`); };
  ver(await enSesion(p, 5) && await enSesion(q, 2), 'Todas las ventanas siguen adentro');
  await p.w(`sb.from('clientes').update({telefono:'123'}).eq('id',700).then(r=>1)`, 2);
  ver(base.t('clientes')[0].telefono === '123', 'Y se puede grabar desde una ventana');
  if (L.errores.length) ver(false, 'Errores de JavaScript en la página:\n   ' + [...new Set(L.errores)].slice(0, 8).join('\n   '));
} catch (err) {
  ver(false, 'La prueba se cortó: ' + err.stack);
} finally {
  console.log(`\n${fallas ? '❌' : '✅'} ${total - fallas} de ${total} casos dieron lo esperado.`);
  await L.fin();
  process.exit(fallas ? 1 : 0);
}
