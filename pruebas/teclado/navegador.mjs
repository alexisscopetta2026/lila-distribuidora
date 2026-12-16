// Herramientas para las pruebas automáticas: sirve la app desde esta carpeta
// del proyecto y la maneja con un Chrome invisible (protocolo de DevTools).
// No se loguea ni graba nada en la base: simula un usuario de compu en memoria.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const RAIZ = normalize(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
export const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

export function servidor(puerto = 0) {
  return new Promise((res, rej) => {
    const srv = createServer((req, resp) => {
      let ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (!ruta.startsWith('/lila-distribuidora/')) { resp.writeHead(404); return resp.end(); }
      ruta = ruta.slice('/lila-distribuidora/'.length) || 'index.html';
      const archivo = normalize(join(RAIZ, ruta));
      if (!archivo.startsWith(RAIZ + sep) || !existsSync(archivo) || statSync(archivo).isDirectory()) { resp.writeHead(404); return resp.end(); }
      resp.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      resp.end(readFileSync(archivo));
    });
    srv.on('error', rej);
    srv.listen(puerto, '127.0.0.1', () => res(srv));
  });
}

export function buscarChrome() {
  const c = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  const ok = c.find(p => existsSync(p));
  if (!ok) throw new Error('No encontré Chrome ni Edge. Indicá la ruta con la variable CHROME.');
  return ok;
}

export async function abrir() {
  const srv = await servidor();
  const url = `http://127.0.0.1:${srv.address().port}/lila-distribuidora/`;
  const perfil = mkdtempSync(join(tmpdir(), 'lila-prueba-'));
  const puerto = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(buscarChrome(), ['--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`,
    '--no-first-run', '--no-default-browser-check', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
  let page;
  for (let i = 0; i < 75 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json()).find(t => t.type === 'page'); } catch {}
    if (!page) await sleep(200);
  }
  if (!page) throw new Error('Chrome no arrancó');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map(); const errores = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const send = (method, params = {}, ms = 5000) => new Promise((res, rej) => {
    const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (pend.has(i)) { pend.delete(i); rej(new Error(`la página no respondió (${method}): ¿se congeló?`)); } }, ms);
  });
  await send('Runtime.enable'); await send('Page.enable');
  const evaluar = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  };
  const TECLAS = { Escape: 27, End: 35, Enter: 13, F8: 119, F10: 121, ArrowRight: 39, ArrowLeft: 37, ArrowDown: 40, ArrowUp: 38, Tab: 9, PageDown: 34, PageUp: 33, Home: 36, F2: 113 };
  const tecla = async key => {
    const p = TECLAS[key] ? { key, code: key, windowsVirtualKeyCode: TECLAS[key] }
      : { key, code: /^[0-9]$/.test(key) ? 'Digit' + key : 'Key' + key.toUpperCase(), text: key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p });
  };
  const clic = async selector => {
    const r = await evaluar(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];})()`);
    if (!r) return false;
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
    return true;
  };
  // Ruedita del mouse en el punto (x, y): dy positivo baja.
  const rueda = async (x, y, dy) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy });
  };
  const ir = async () => { await send('Page.navigate', { url }); await sleep(2500); };
  const cerrarTodo = async () => {
    try { ws.close(); } catch {}
    proc.kill(); srv.close();
    await sleep(500);
    try { rmSync(perfil, { recursive: true, force: true }); } catch {}
  };
  return { evaluar, tecla, clic, rueda, ir, errores, cerrarTodo };
}

// Deja la app como si hubiera entrado un administrador en la compu (sin login
// real), con un cliente y un producto de prueba solo en memoria.
export const PREPARAR = `(()=>{
  usuarioActual={user:'prueba',nombre:'Prueba',rol:'admin',vista:'escritorio',esAdmin:true,rol_original:'admin'};
  document.getElementById('login-screen').style.display='none';
  const app=document.getElementById('app');app.style.display='flex';app.style.flexDirection='column';
  mostrarVistaEscritorio();
  _clientes.push({id:99901,codigo:99901,nombre:'CLIENTE DE PRUEBA',localidad:'X',zona:'',vendedor:'',saldo:0});
  _productos.push({id:99902,codigo:99902,nombre:'PRODUCTO DE PRUEBA',precio:100,unidad:'kg',iva:21,stock:10});
  go('menu');
  return true;
})()`;
