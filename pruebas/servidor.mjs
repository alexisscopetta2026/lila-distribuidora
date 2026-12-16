// Abre la app de esta carpeta en tu compu, sin publicarla:
//   node pruebas/servidor.mjs     → http://localhost:8080/lila-distribuidora/
// OJO: usa la base REAL. Lo que se graba, queda grabado.
// Solo se puede entrar desde esta misma compu. Para cortarlo: Ctrl+C.
import { servidor } from './teclado/navegador.mjs';

const puerto = +(process.argv[2] || 8080);
const srv = await servidor(puerto).catch(e => {
  console.log(e.code === 'EADDRINUSE' ? `El puerto ${puerto} está ocupado. Probá: node pruebas/servidor.mjs ${puerto + 1}` : e.message);
  process.exit(1);
});
console.log(`\n  Lila, versión de prueba:  http://localhost:${srv.address().port}/lila-distribuidora/`);
console.log('  ⚠️  Usa la base REAL: lo que grabes, queda grabado.\n  Para cortar: Ctrl+C\n');
