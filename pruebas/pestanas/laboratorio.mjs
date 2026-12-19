// Laboratorio para probar varias pestañas: un Chrome invisible con pestañas de
// verdad y una base SIMULADA en memoria. El servidor entrega js/app.js con la
// dirección de Supabase cambiada por la suya: nada llega a la base real.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { RAIZ, TIPOS, buscarChrome, sleep } from '../teclado/navegador.mjs';

export { sleep };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const leer = req => new Promise(r => { let s = ''; req.on('data', d => s += d); req.on('end', () => r(s)); });

// Lo mínimo de Supabase que usa la app: filtros, altas, cambios y bajas.
function crearBase(datos) {
  const tablas = structuredClone(datos);
  // auth: cada renovación de la sesión sirve UNA vez (más estricto que Supabase,
  // que la acepta repetida durante 10 s): si dos ventanas renuevan a la vez, se nota.
  const base = { tablas, lecturas: [], salidas: [], caida: new Set(), demora: 0, registro: null,
    auth: { seg: 36000, n: 0, vigente: null, renovaciones: 0, rechazos: 0, vencidos: 0 } };
  base.t = n => (tablas[n] ||= []);
  const filtrar = (filas, u) => {
    for (const [k, v] of u.searchParams) {
      if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue;
      const m = /^(not\.)?(eq|in|is|gte|lte|gt|lt|neq|ilike)\.(.*)$/.exec(v);
      if (!m) throw new Error('filtro no simulado: ' + k + '=' + v);
      const [, no, op, val] = m;
      const lista = op === 'in' ? val.slice(1, -1).split(',').map(x => x.replace(/"/g, '')) : null;
      filas = filas.filter(f => {
        const x = f[k] ?? null, s = String(x);
        const ok = op === 'ilike' ? s.toLowerCase() === val.toLowerCase() : op === 'eq' ? x !== null && s === val : op === 'neq' ? s !== val : op === 'in' ? lista.includes(s) : op === 'is' ? s === val
          : op === 'gte' ? s >= val : op === 'lte' ? s <= val : op === 'gt' ? s > val : s < val;
        return no ? !ok : ok;
      });
    }
    return filas;
  };
  base.atender = async (req, resp) => {
    const u = new URL(req.url, 'http://x'), ruta = u.pathname.replace('/sb', '');
    const dar = (cod, obj) => { resp.writeHead(cod, { 'Content-Type': 'application/json' }); resp.end(JSON.stringify(obj)); };
    const cuerpo = await leer(req);
    const A = base.auth, email = 'mauricio@lila.local', user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email };
    if (ruta.startsWith('/auth/v1/token')) {
      const pedido = JSON.parse(cuerpo || '{}');
      if (u.searchParams.get('grant_type') === 'refresh_token') {
        if (pedido.refresh_token !== A.vigente) { A.rechazos++; return dar(400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token: Already Used' }); }
        A.renovaciones++;
      }
      A.vigente = 'r' + (++A.n);
      const exp = Math.floor(Date.now() / 1000) + A.seg;
      const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp, email: pedido.email || email })}.eA`;
      return dar(200, { access_token: jwt, token_type: 'bearer', expires_in: A.seg, expires_at: exp, refresh_token: A.vigente, user });
    }
    if (ruta.startsWith('/auth/v1/logout')) { base.salidas.push(u.searchParams.get('scope')); resp.writeHead(204); return resp.end(); }
    if (ruta.startsWith('/auth/v1/user')) return dar(200, user);
    if (!ruta.startsWith('/rest/v1/')) return dar(200, {});
    // Con la credencial vencida, la base contesta 401 (como PostgREST: "JWT expired").
    try {
      const jwt = (req.headers.authorization || '').replace(/^Bearer /, '').split('.')[1];
      if (jwt && JSON.parse(Buffer.from(jwt, 'base64url')).exp * 1000 < Date.now()) { A.vencidos++; return dar(401, { code: 'PGRST301', message: 'JWT expired' }); }
    } catch {}
    const n = ruta.slice(9);
    if (base.caida.has(n)) return dar(500, { message: 'caída simulada' });
    const uno = /vnd\.pgrst\.object/.test(req.headers.accept || ''), devolver = /return=representation/.test(req.headers.prefer || '');
    let filas;
    if (req.method === 'GET') {
      base.lecturas.push(n);
      const desde = +(u.searchParams.get('offset') || 0), lim = +(u.searchParams.get('limit') || 1000);
      filas = filtrar([...base.t(n)], u).slice(desde, desde + lim);
    } else if (req.method === 'POST') {
      filas = [JSON.parse(cuerpo)].flat().map((f, i) => ({ id: Math.max(0, ...base.t(n).map(x => x.id || 0)) + 1 + i, created_at: new Date().toISOString(), ...f }));
      base.t(n).push(...filas);
    } else if (req.method === 'PATCH') {
      filas = filtrar(base.t(n), u); filas.forEach(f => Object.assign(f, JSON.parse(cuerpo)));
    } else {
      filas = filtrar(base.t(n), u); tablas[n] = base.t(n).filter(f => !filas.includes(f));
    }
    if (req.method !== 'GET' && !devolver) { resp.writeHead(204); return resp.end(); }
    if (!uno) return dar(200, filas);
    if (filas.length === 1) return dar(200, filas[0]);
    return dar(406, { code: 'PGRST116', message: 'no rows', details: `The result contains ${filas.length} rows` });
  };
  return base;
}

export async function laboratorio(datos) {
  const base = crearBase(datos);
  const srv = createServer((req, resp) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta.startsWith('/sb/')) {
      // demora: lo que tarda la ida y vuelta a Supabase de verdad. registro: cada llamada, con su hora.
      const r = base.registro && { m: req.method, ruta: ruta.slice(3).replace(/\?.*/, ''), t0: Date.now() };
      (async () => {
        if (base.demora) await sleep(base.demora);
        await base.atender(req, resp);
        if (r) { r.t1 = Date.now(); base.registro.push(r); }
      })().catch(e => { console.log('   (base simulada: ' + e.message + ')'); resp.writeHead(500); resp.end('{}'); });
      return;
    }
    const archivo = normalize(join(RAIZ, ruta.replace('/lila-distribuidora/', '') || 'index.html'));
    if (!ruta.startsWith('/lila-distribuidora/') || !archivo.startsWith(RAIZ + sep) || !existsSync(archivo)
        || statSync(archivo).isDirectory() || archivo.endsWith('sw.js')) { resp.writeHead(404); return resp.end(); }
    let txt = readFileSync(archivo);
    if (archivo.endsWith(sep + 'app.js')) {
      txt = txt.toString().replace(/const SB_URL = '[^']+'/, "const SB_URL = location.origin + '/sb'");
      if (txt.includes('.supabase.co')) { resp.writeHead(500); return resp.end('js/app.js sigue apuntando a la base real'); }
    }
    resp.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    resp.end(txt);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/lila-distribuidora/`;
  const perfil = mkdtempSync(join(tmpdir(), 'lila-pestanas-')), puerto = 9950 + Math.floor(Math.random() * 600);
  const proc = spawn(buscarChrome(), ['--headless=new', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--no-first-run',
    '--no-default-browser-check', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
  const api = (r, o) => fetch(`http://127.0.0.1:${puerto}${r}`, o).then(x => x.json());
  for (let i = 0; i < 75; i++) { try { await api('/json/version'); break; } catch { await sleep(200); } }

  const errores = [], conocidas = new Set((await api('/json/list')).map(t => t.id));
  async function conectar(t) {
    conocidas.add(t.id);
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pend = new Map(), p = { dialogos: [], aceptar: true };
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); return; }
      if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Page.javascriptDialogOpening') {
        p.dialogos.push({ tipo: m.params.type, texto: m.params.message });
        p.send('Page.handleJavaScriptDialog', { accept: p.aceptar }).catch(() => {});
      }
    };
    p.send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++id, to = setTimeout(() => { pend.delete(i); rej(new Error('la página no respondió: ' + method + ' ' + (params.expression || '').slice(0, 80))); }, 15000);
      pend.set(i, m => { clearTimeout(to); res(m); });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    await p.send('Runtime.enable'); await p.send('Page.enable');
    p.ev = async expr => {
      const r = await p.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.error) throw new Error(r.error.message);
      if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text) + '\n   en: ' + expr.slice(0, 120));
      return r.result.result.value;
    };
    // Espera a que se cumpla la condición (la página puede estar recargando).
    p.hasta = async (cond, ms = 10000) => {
      for (const fin = Date.now() + ms; Date.now() < fin; await sleep(100)) { try { if (await p.ev(`!!(${cond})`)) return true; } catch {} }
      return false;
    };
    p.lista = () => p.hasta(`typeof _pestActiva==='function' && _pestActiva() && document.getElementById('app-cargando').style.display==='none' && _navPanelActual`);
    // Teclas: la recibe la ventana (o el marco) que tiene el cursor, como con el teclado de verdad.
    const COD = { F4: 115, F6: 117, F9: 120, Escape: 27, Enter: 13, End: 35 };
    p.tecla = async (key, { ctrl = false, shift = false, alt = false } = {}) => {
      const k = COD[key] ? { key, code: key, windowsVirtualKeyCode: COD[key] }
        : /^[0-9]$/.test(key) ? { key, code: 'Digit' + key, windowsVirtualKeyCode: 48 + +key, ...(ctrl || alt ? {} : { text: key }) }
        : { key, text: key, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) };
      const modifiers = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0);
      await p.send('Input.dispatchKeyEvent', { type: 'keyDown', modifiers, ...k });
      await p.send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers, ...k });
    };
    // Clic en un elemento del marco o, con ventana: n (o 'activa'), adentro de esa ventana.
    p.clic = async (sel, { ctrl = false, boton = 'left', ventana = null } = {}) => {
      const doc = ventana === null ? 'document' : `${VEN(ventana)}.ifr.contentDocument`;
      const off = ventana === null ? '[0,0]' : `(b=>[b.x,b.y])(${VEN(ventana)}.ifr.getBoundingClientRect())`;
      const r = await p.ev(`(()=>{const e=${doc}.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect(),o=${off};return [o[0]+b.x+b.width/2,o[1]+b.y+b.height/2];})()`);
      if (!r) throw new Error('no existe ' + sel);
      for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: boton, clickCount: 1, modifiers: ctrl ? 2 : 0 });
    };
    // Ventanas internas (js/ventanas.js): evaluar adentro de una (la que se ve, o la n-ésima de la barra).
    const VEN = n => n === 'activa' || n === null ? '_ven.activa' : `_ven.lista[${n}]`;
    p.w = (expr, n = 'activa') => p.ev(`(async()=>{const v=${VEN(n)};if(!v)throw new Error('no hay ventana ${n}');`
      + `return await v.ifr.contentWindow.eval(${JSON.stringify('(' + expr + ')')});})()`);
    p.wHasta = async (cond, ms = 10000, n = 'activa') => {
      for (const fin = Date.now() + ms; Date.now() < fin; await sleep(100)) { try { if (await p.w(`!!(${cond})`, n)) return true; } catch {} }
      return false;
    };
    p.wLista = (n = 'activa', ms = 15000) => p.wHasta(`window._venListo && document.getElementById('app-cargando').style.display==='none' && _navPanelActual`, ms, n);
    p.recargar = async () => { await p.ev(`window.__vieja=1`); p.send('Page.reload').catch(() => {}); await p.hasta(`!window.__vieja`); };
    p.frente = () => p.send('Page.bringToFront');
    p.cerrar = async () => { try { await fetch(`http://127.0.0.1:${puerto}/json/close/${t.id}`); } catch {} try { ws.close(); } catch {} };
    return p;
  }
  return {
    base, errores, url,
    abrir: async (hash = '') => {
      const p = await conectar(await api('/json/new?about:blank', { method: 'PUT' }));
      await p.send('Page.navigate', { url: url + hash });
      return p;
    },
    // La pestaña que abrió la propia app (F9, Ctrl+clic, ruedita).
    nueva: async () => {
      for (let i = 0; i < 50; i++) {
        const t = (await api('/json/list')).find(x => x.type === 'page' && !conocidas.has(x.id) && x.url.startsWith(url));
        if (t) return conectar(t);
        await sleep(100);
      }
      return null;
    },
    fin: async () => {
      proc.kill(); srv.close(); srv.closeAllConnections();
      await sleep(600);
      try { rmSync(perfil, { recursive: true, force: true }); } catch {}
    },
  };
}
