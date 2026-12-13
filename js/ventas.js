// ─── VENTAS: pedidos, remito rápido, notas de crédito/débito, venta móvil ───

let _items=[], _proTemp=null;
let _pmVisitoGrilla = false;

async function cargarPedidos() {
  let all = [];
  let from = 0;
  const pageSize = 1000;
  let hasMore = true;

  while (hasMore) {
    const result = await q(
      sb
        .from('pedidos')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1),
      'pedidos (página ' + (Math.floor(from / pageSize) + 1) + ')'
    );

    if (result === null) {
      _pedidosTodos = [];
      _pedidos = [];
      return;
    }

    if (result.length === 0) {
      hasMore = false;
      break;
    }

    all = all.concat(result);
    from += pageSize;
    if (result.length < pageSize) hasMore = false;
  }

  _pedidosTodos = all;
  // Aplicar filtro por vendedor (si existe)
  if (usuarioActual?.vendedor) {
    _pedidos = _pedidosTodos.filter(p => {
      const v = p.vendedor || '';
      return v === '' || v.toLowerCase().includes(usuarioActual.vendedor.toLowerCase());
    });
  } else {
    _pedidos = _pedidosTodos;
  }
}

// ─── PEDIDOS ───
function renderPedidos(){
  const q = (document.getElementById('ped-q')?.value || '').toLowerCase();
  const est = document.getElementById('ped-est')?.value || '';
  const tbody = document.getElementById('ped-tbody');
  if (!tbody) return;

  let data = _pedidos.filter(p =>
    (!q ||
      (p.cliente||'').toLowerCase().includes(q) ||
      String(p.id).includes(q) ||
      (p.localidad||'').toLowerCase().includes(q) ||
      (p.vendedor||'').toLowerCase().includes(q)
    ) && (!est || p.estado === est)
  );

  // Orden: más recientes primero (por fecha, y por id como desempate)
  data.sort((a,b) => (b.fecha||'').localeCompare(a.fecha||'') || (b.id - a.id));

  if (!data.length) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty">Sin pedidos</div></td></tr>';
    return;
  }

  const stBadge = s => {
    const cls = s==='pendiente' ? 'bW' : s==='en_carga' ? 'bA' : s==='remitado' ? 'bP' : 'bA';
    const txt = s==='pendiente' ? 'Pendiente' : s==='en_carga' ? 'En carga' : s==='remitado' ? 'Remitado' : (s||'');
    return `<span class="b ${cls}" style="font-size:10px;padding:2px 8px;">${txt}</span>`;
  };

  tbody.innerHTML = data.map(p => {
    const items = (p.items || []).length;
    return `<tr onclick="verPedido(${p.id})" style="cursor:pointer">
      <td style="font-weight:700;color:var(--A)">#${p.id}</td>
      <td style="font-size:12px;color:var(--txt2);white-space:nowrap">${p.fecha||''}</td>
      <td style="font-weight:600">${esc(p.cliente)}</td>
      <td style="font-size:12px;color:var(--txt2)">${esc(p.localidad||'')}</td>
      <td style="font-size:12px">${esc(p.vendedor||'—')}</td>
      <td style="text-align:center;color:var(--txt2)">${items}</td>
      <td style="text-align:right;font-weight:700;color:var(--P);white-space:nowrap">${fmt(p.total)}</td>
      <td style="text-align:center">${stBadge(p.estado)}</td>
      <td style="text-align:center;white-space:nowrap" onclick="event.stopPropagation()">
        ${p.estado==='pendiente'
          ? `<button class="btn sm" onclick="editarPedidoPC(_pedidos.find(x=>x.id===${p.id}))" title="Editar pedido" style="padding:3px 8px;font-size:12px">✏️</button>
             <button class="btn D sm" onclick="elimPedido(${p.id})" title="Eliminar pedido" style="padding:3px 8px;font-size:12px">🗑</button>`
          : ''}
        ${p.estado==='remitado' && p.remito_id
          ? `<button class="btn sm" onclick="verRemito(${p.remito_id})" title="Ver remito" style="padding:3px 8px;font-size:12px">📄</button>`
          : ''}
      </td>
    </tr>`;
  }).join('');
}

function toggleDetallePed(id){
  const det=document.getElementById('ped-det-'+id);
  const chev=document.getElementById('ped-chev-'+id);
  if(!det)return;
  const open=det.style.display==='none';
  det.style.display=open?'block':'none';
  if(chev)chev.style.transform=open?'rotate(180deg)':'rotate(0deg)';
}

function verPedido(id){
  const p=_pedidos.find(x=>x.id===id);if(!p)return;
  document.getElementById('m-ver-title').textContent='Pedido #'+p.id+' — '+p.cliente;
  document.getElementById('m-ver-body').innerHTML=detalleHTML(p,false);
  document.getElementById('m-ver-print').style.display='none';
  document.getElementById('m-ver').classList.add('on');
}

async function elimPedido(id){
  if(!await _confirmar('¿Eliminar este pedido?', {titulo:'Eliminar pedido', textoOk:'Eliminar'}))return;
  await sb.from('pedidos').delete().eq('id',id);
  await cargarPedidos();renderPedidos();renderDash();
}

// ─── NUEVO PEDIDO ───
function abrirPedido(){
  _items=[];_proTemp=null;
  document.getElementById('np-edit-id').value = '';
  ['np-cli-q','np-ven','np-obs','np-pro-q'].forEach(id=>document.getElementById(id).value='');
  const nv=document.getElementById('np-visita');if(nv)nv.value='';
  document.getElementById('np-cli-id').value='';
  ['np-cli-cod','np-cod'].forEach(id=>{const e=document.getElementById(id);if(e){e.value='';e.style.borderColor='';}});
  document.getElementById('np-cant').value='1';
  document.getElementById('np-precio').value='0';
  document.getElementById('np-dto').value='0';
  document.getElementById('np-cli-info').style.display='none';
  renderItems();
  const lista = document.getElementById('np-items-lista');
  const btn = document.getElementById('np-toggle-items');
  if (lista) lista.style.display = '';
  if (btn) btn.innerHTML = '▼ Ocultar';
  document.getElementById('m-pedido').classList.add('on');
}

// ─── LIMPIAR MODAL DE PEDIDO ───
function limpiarPedidoModal() {
  document.getElementById('np-edit-id').value = '';
  // Limpiar cliente
  document.getElementById('np-cli-cod').value = '';
  document.getElementById('np-cli-q').value = '';
  document.getElementById('np-cli-id').value = '';
  document.getElementById('np-cli-info').style.display = 'none';
  
  // Limpiar vendedor
  document.getElementById('np-ven').value = '';
  
  // Limpiar producto
  document.getElementById('np-cod').value = '';
  document.getElementById('np-pro-q').value = '';
  document.getElementById('np-precio').value = '0';
  
  const cantInput = document.getElementById('np-cant');
  if (cantInput) {
    cantInput.value = '0';
    cantInput.setAttribute('value', '0');
  }
  
  const dtoInput = document.getElementById('np-dto');
  if (dtoInput) {
    dtoInput.value = '0';
    dtoInput.setAttribute('value', '0');
  }
  
  // Limpiar observaciones
  document.getElementById('np-obs').value = '';
  
  // Limpiar lista de items
  _pedidoItems = [];
  renderItems();
  
  // Ocultar total
  document.getElementById('np-totbar').style.display = 'none';
  document.getElementById('np-total-show').textContent = '$0';
  
  toast('🧹 Modal limpiado', 'ok');
}

function dropCli(){
  const q=(document.getElementById('np-cli-q').value||'').toLowerCase();
  const drop=document.getElementById('np-cli-drop');
  if(q.length<1){drop.style.display='none';return;}
  const m=_clientes.filter(c=>(c.nombre||'').toLowerCase().includes(q)||(c.telefono||'').includes(q));
  drop.innerHTML=m.map(c=>`<div onmousedown="selCli(${c.id})"><strong>${esc(c.nombre)}</strong> <span style="color:var(--txt2);font-size:11px">${esc(c.localidad)} · ${(_zonas.find(z=>z.codigo===c.zona)?.descripcion||c.zona)||''}</span></div>`).join('');
  drop.style.display=m.length?'block':'none';
}

function selCli(id){
  const c=_clientes.find(x=>x.id===id);if(!c)return;
  document.getElementById('np-cli-id').value=id;
  document.getElementById('np-cli-q').value=c.nombre;
  document.getElementById('np-cli-drop').style.display='none';
  const cc=document.getElementById('np-cli-cod');if(cc){cc.value=c.codigo||c.id||'';cc.style.borderColor='var(--P)';}
  document.getElementById('np-ven').value=c.vendedor||'';
  document.getElementById('np-dto').value=c.descuento||0;
  const dias=diasDesde(c.ultimo_remito);
  const info=document.getElementById('np-cli-info');
  const nombre=document.getElementById('np-cli-nombre');
  const detalle=document.getElementById('np-cli-detalle');
  const saldoEl=document.getElementById('np-cli-saldo');
  if(nombre)nombre.textContent=c.nombre;
  if(detalle)detalle.textContent=`📍 ${esc(c.localidad||'')} · ${(_zonas.find(z=>z.codigo===c.zona)?.descripcion||c.zona)||''} · 📞 ${esc(c.telefono||'—')} · Dto: ${c.descuento||0}%${dias!==null?' · Último rem: '+dias+' días':''}`;
  if(saldoEl){
    saldoEl.textContent=fmt(c.saldo||0);
    saldoEl.style.color=(c.saldo||0)>0?'var(--D)':'var(--P)';
  }
  info.style.display='block';
}

// Indicador de stock con el mismo criterio en toda la app (PC y celular):
// sin stock en rojo, 5 o menos en naranja como aviso, y el resto con tilde.
function _stockInfo(p){
  const s=p.stock||0;
  return {
    color: s<=0?'#C00000':s<=5?'#C55A11':'var(--P)',
    peso:  s<=5?'700':'600',
    txt:   s<=0?'❌ Sin stock':s<=5?'⚠️ Quedan '+s+' '+(p.unidad||''):'✓ '+s+' '+(p.unidad||'')
  };
}

function dropPro(){
  const q=(document.getElementById('np-pro-q').value||'').toLowerCase();
  const drop=document.getElementById('np-pro-drop');
  if(q.length<1){drop.style.display='none';_proTemp=null;return;}
  const m=_productos.filter(p=>p.activo!==false&&((p.nombre||'').toLowerCase().includes(q)||(p.codigo||'').toString().includes(q)));
  drop.innerHTML=m.map(p=>{
    const stock=p.stock||0;
    const stockColor=stock<=0?'color:#C00000;font-weight:600':stock<=5?'color:#C55A11;font-weight:600':'color:var(--txt2)';
    const stockIcon=stock<=0?'❌ Sin stock':stock<=5?'⚠️ Stock bajo: '+stock:stock+' '+( p.unidad||'');
    return `<div class="drop-item" onmousedown="selPro(${p.id})">
      <div style="font-weight:600">${esc(p.nombre)}</div>
      <div style="display:flex;gap:8px;font-size:11px;margin-top:2px">
        <span style="color:var(--PD);font-weight:600">${fmt(p.precio)}</span>
        <span style="${stockColor}">${stockIcon}</span>
      </div>
    </div>`;
  }).join('');
  drop.style.display=m.length?'block':'none';
}

function selPro(id){
  _proTemp=_productos.find(x=>x.id===id);if(!_proTemp)return;
  document.getElementById('np-pro-q').value=_proTemp.nombre;
  document.getElementById('np-pro-drop').style.display='none';
  const cp=document.getElementById('np-cod');if(cp){cp.value=_proTemp.codigo||_proTemp.id;cp.style.borderColor='var(--P)';}
  document.getElementById('np-precio').value=_proTemp.precio||0;
  const cid=document.getElementById('np-cli-id').value;
  const c=cid?_clientes.find(x=>x.id==cid):null;
  const dto=Math.max(_proTemp.descuento||0, c?.descuento||0);
  document.getElementById('np-dto').value=dto;
}

// Teclado del pedido (compu), como en FoxPro:
//   Cliente: código + Enter (vacío: pasa al nombre) · nombre + Enter elige de la lista.
//   Producto: código + Enter (vacío: pasa al nombre) · nombre vacío + Enter: terminar (→ observaciones).
//   Cantidad → Precio → Descuento → Enter agrega el producto y vuelve al código.
//   Ctrl+Enter agrega desde cantidad, precio o descuento. F2: buscadores.
function _npKey(e,campo){
  const ir=id=>{const el=document.getElementById(id);if(el){el.focus();try{el.select();}catch(x){}}};
  if(e.key==='F2'){
    if(campo.startsWith('cli')){e.preventDefault();abrirBuscadorCli('np');}
    else if(campo==='cod'||campo==='pro-q'){e.preventDefault();abrirBuscadorPro('np');}
    return;
  }
  const tab=e.key==='Tab'&&!e.shiftKey;
  if(e.key!=='Enter'&&!tab)return;
  if(campo==='cli-cod'){
    e.preventDefault();
    if(e.target.value.trim())buscarCliPorCodigo('np');else ir('np-cli-q');
    return;
  }
  if(campo==='cod'){
    e.preventDefault();
    if(e.target.value.trim())buscarPorCodigo();else ir('np-pro-q');
    return;
  }
  if(!(e.key==='Enter'))return;          // Tab sigue normal en el resto
  e.preventDefault();e.stopPropagation();
  if(campo==='cli-q'){if(document.getElementById('np-cli-id').value)ir('np-cod');return;}
  if(campo==='pro-q'){
    if(!e.target.value.trim()){ir('np-obs');return;}   // terminó de cargar productos
    if(_proTemp)ir('np-cant');
    return;
  }
  if(e.ctrlKey){_npAgregarYSeguir();return;}
  if(campo==='cant'){ir('np-precio');return;}
  if(campo==='precio'){ir('np-dto');return;}
  if(campo==='dto'){
    if(_proTemp||(document.getElementById('np-pro-q').value||'').trim())_npAgregarYSeguir();
    else ir('np-obs');
  }
}
function _npAgregarYSeguir(){
  if(!_proTemp&&!(document.getElementById('np-pro-q').value||'').trim()){
    toast('Elegí un producto (código o nombre) antes de agregarlo','warn');
    const c=document.getElementById('np-cod');if(c)c.focus();
    return;
  }
  agregarItem();
  const c=document.getElementById('np-cod');if(c)c.focus();
}

function agregarItem(){
  if(!_proTemp){const q=(document.getElementById('np-pro-q').value||'').toLowerCase();_proTemp=_productos.find(p=>(p.nombre||'').toLowerCase().includes(q));}
  if(!_proTemp){alert('Seleccioná un producto');return;}
  const cant=parseFloat(document.getElementById('np-cant').value)||1;
  const precio=parseFloat(document.getElementById('np-precio').value)||0;
  const dto=parseFloat(document.getElementById('np-dto').value)||0;
  const ex=_items.find(i=>i.id===_proTemp.id);
  if(ex){ex.cant+=cant;}else{_items.push({id:_proTemp.id,nom:_proTemp.nombre,un:_proTemp.unidad||'',cant,precio,dto,iva:_proTemp.iva||21});}
  _proTemp=null;document.getElementById('np-pro-q').value='';document.getElementById('np-cant').value='1';
  const _npc=document.getElementById('np-cod');if(_npc){_npc.value='';_npc.style.borderColor='';}
  renderItems();
}

function renderItems(){
  const el = document.getElementById('np-items-lista');
  const tb = document.getElementById('np-totbar');
  
  if(!el || !tb) return;
  
  if(!_items.length){
    el.innerHTML = '<div class="empty" style="padding:14px">Agregá productos al pedido</div>';
    tb.style.display = 'none';
    return;
  }
  
  let sub = 0, dtoT = 0, tot = 0;
  el.innerHTML = _items.map((it, i) => {
    const base = it.precio * it.cant;
    const dtoA = base * (it.dto / 100);
    const neto = base - dtoA;
    sub += base;
    dtoT += dtoA;
    tot += neto;
    return `<div class="pitem">
      <span class="pnom">${esc(it.nom)}</span>
      <input type="number" value="${it.cant}" min="0.01" step="0.01" onchange="updItem(${i},'cant',this.value)" style="width:70px">
      <span style="color:var(--txt2);font-size:11px">${it.un}</span>
      <input type="number" value="${it.precio}" onchange="updItem(${i},'precio',this.value)" style="width:90px;text-align:right">
      <span style="width:45px;text-align:center;font-size:11px;color:var(--txt2)">${it.dto ? it.dto + '%' : ''}</span>
      <span class="ptot">${fmt(it.precio * it.cant * (1 - it.dto / 100))}</span>
      <button class="btn D sm" onclick="delItem(${i})">🗑</button>
    </div>`;
  }).join('');
  
  tb.style.display = 'flex';
  // document.getElementById('np-desglose').textContent = `Sub ${fmt(sub)}${dtoT > 0 ? ' | Dto ' + fmt(dtoT) : ''}`;
  const totalEl = document.getElementById('np-total-show');
  if (totalEl) totalEl.textContent = fmt(tot);
}

function updItem(i,k,v){_items[i][k]=parseFloat(v)||0;renderItems();}

function delItem(i){_items.splice(i,1);renderItems();}

async function guardarPedido(){
  const cid=document.getElementById('np-cli-id').value;
  if(!cid){alert('Seleccioná un cliente');return;}
  if(!_items.length){alert('Agregá al menos un producto');return;}
  const c=_clientes.find(x=>x.id==cid);
  let tot=0;_items.forEach(it=>{tot+=it.precio*it.cant*(1-it.dto/100);});
  const {error}=await sb.from('pedidos').insert({
    cliente_id:parseInt(cid),cliente:c?.nombre||'?',localidad:c?.localidad||'',
    zona:c?.zona||'',vendedor:document.getElementById('np-ven').value||c?.vendedor||'',
    fecha:document.getElementById('np-fecha').value,observaciones:document.getElementById('np-obs').value,visita:document.getElementById('np-visita').value||null,
    items:_items,total:Math.round(tot*100)/100,estado:'pendiente'
  });
  if(error){alert('Error: '+error.message);return;}
  cerrar('m-pedido');await cargarPedidos();renderPedidos();renderDash();go('pedidos');
}

function toggleNuevoCompVentas(e){
  e.stopPropagation();
  const m=document.getElementById('nuevo-comp-ventas-menu');
  if(!m)return;
  const showing=m.style.display!=='none';
  m.style.display=showing?'none':'block';
  if(!showing){
    const close=()=>{m.style.display='none';document.removeEventListener('click',close);};
    setTimeout(()=>document.addEventListener('click',close),10);
  }
}

function cerrarMenuNuevoComp(){
  const m=document.getElementById('nuevo-comp-ventas-menu');if(m)m.style.display='none';
}

// ─── REMITO RÁPIDO ───
let _rrItems=[], _rrProTemp=null, _rrPedidoId=null;

// Fila de carga (estilo FoxPro): valores crudos tipeados en la última fila de
// #rr-items, todavía sin confirmar como ítem del remito. _rrProTemp guarda el
// producto ya resuelto (por código o por el desplegable de nombre). "lista"
// es la lista de precios elegida PARA ESTA FILA (cada producto puede llevar
// una distinta dentro del mismo remito) — se mantiene entre filas para no
// tener que reelegirla cada vez, pero se puede cambiar fila por fila.
let _rrStagingVals={cod:'',cant:'1',peso:'',precio:'0',dto:'0',lista:''};

function initRR(){
  const hoy = hoyLocal();
  document.getElementById('rr-fecha').value = hoy;
  _rrItems=[];_rrProTemp=null;
  _rrStagingVals={cod:'',cant:'1',peso:'',precio:'0',dto:'0',lista:''};
  ['rr-cli-q','rr-obs','rr-lugar','rr-carga-num'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  const codCli=document.getElementById('rr-cli-cod');if(codCli){codCli.value='';codCli.style.borderColor='';}
  document.getElementById('rr-cli-id').value='';
  const info=document.getElementById('rr-cli-info');if(info)info.style.display='none';
  renderItemsRR();

  // Mostrar/ocultar botón de volver
  const volverBtn = document.getElementById('rr-btn-volver');
  if (volverBtn) {
    const origen = sessionStorage.getItem('origenRemito');
    if (origen === 'remitos') {
      volverBtn.style.display = 'inline-flex';
      sessionStorage.removeItem('origenRemito');
    } else {
      volverBtn.style.display = 'none';
    }
  }

  // Forzar actualización de fecha y vendedor en el card
  const fechaShow = document.getElementById('rr-fecha-show');
  if (fechaShow) {
    // Mostrar fecha formateada: ej "10/08/2026"
    const fechaObj = new Date(hoy + 'T00:00:00');
    fechaShow.textContent = fechaObj.toLocaleDateString('es-AR', {day:'2-digit', month:'2-digit', year:'numeric'});
  }

  const venShow = document.getElementById('rr-ven-show');
  if (venShow) venShow.textContent = usuarioActual?.nombre || 'Sin vendedor';

  // Foco al campo de código de cliente
  if(!_facturandoCargaId){
    setTimeout(()=>{
      const codCli=document.getElementById('rr-cli-cod');
      if(codCli) codCli.focus();
    }, 100);
  }
}

// ─── BUSCADOR POR NOMBRE (F1) ───
function abrirBuscadorCli(pfx){
  const m=_getModalMap()[pfx];if(!m)return;
  // Crear modal overlay temporal
  const existing=document.getElementById('modal-busq');
  if(existing)existing.remove();
  const div=document.createElement('div');
  div.id='modal-busq';
  div.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center';
  div.innerHTML=`
    <div style="background:var(--bg);border-radius:12px;padding:20px;width:420px;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,0.3)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <span style="font-weight:600;font-size:14px">🔍 Buscar cliente</span>
        <button onclick="document.getElementById('modal-busq').remove()" style="background:none;border:none;font-size:18px;cursor:pointer;color:var(--txt2)">✕</button>
      </div>
      <input id="busq-cli-q" placeholder="Escribí nombre, dirección o teléfono..." autocomplete="off"
        style="padding:8px 12px;border:1px solid var(--brd);border-radius:8px;font-size:14px;margin-bottom:10px"
        oninput="filtrarBusqCli()"
        onkeydown="navBusq(event,'busq-cli-list','busq-cli-q',false)">
      <div id="busq-cli-list" style="overflow-y:auto;flex:1;max-height:50vh"></div>
    </div>`;
  document.body.appendChild(div);
  // Cerrar al hacer click fuera
  div.addEventListener('click',e=>{if(e.target===div)div.remove();});
  setTimeout(()=>{
    document.getElementById('busq-cli-q')?.focus();
    filtrarBusqCli(pfx);
  },50);
  div._pfx=pfx;
}

// ─── NAVEGACIÓN CON FLECHAS EN BUSCADOR F1 ───
let _busqIdx=-1;

function navBusq(e, listaId, inputId, esPro){
  const lista=document.getElementById(listaId);
  if(!lista)return;
  const items=lista.querySelectorAll('div[onmousedown]');
  if(!items.length)return;

  if(e.key==='ArrowDown'){
    e.preventDefault();
    _busqIdx=Math.min(_busqIdx+1, items.length-1);
    items.forEach((el,i)=>el.style.background=i===_busqIdx?'var(--PL)':'');
    items[_busqIdx]?.scrollIntoView({block:'nearest'});
  } else if(e.key==='ArrowUp'){
    e.preventDefault();
    _busqIdx=Math.max(_busqIdx-1, 0);
    items.forEach((el,i)=>el.style.background=i===_busqIdx?'var(--PL)':'');
    items[_busqIdx]?.scrollIntoView({block:'nearest'});
  } else if(e.key==='Enter'){
    e.preventDefault();
    if(_busqIdx>=0 && items[_busqIdx]){
      // Simular click en el item seleccionado (llama el handler directo,
      // sin eval)
      items[_busqIdx].onmousedown?.();
    } else if(items.length===1){
      // Si hay solo uno, seleccionarlo directo
      items[0].onmousedown?.();
    }
    _busqIdx=-1;
  } else if(e.key==='Escape'){
    const modal=esPro?document.getElementById('modal-busq-pro'):document.getElementById('modal-busq');
    if(modal)modal.remove();
    _busqIdx=-1;
  }
}

function filtrarBusqCli(){
  _busqIdx=-1;
  const div=document.getElementById('modal-busq');if(!div)return;
  const pfx=div._pfx||'rr';
  const m=_getModalMap()[pfx];if(!m)return;
  const q=(document.getElementById('busq-cli-q')?.value||'').toLowerCase();
  const lista=document.getElementById('busq-cli-list');if(!lista)return;
  const res=_clientes.filter(c=>
    !q||
    (c.nombre||'').toLowerCase().includes(q)||
    (c.direccion||'').toLowerCase().includes(q)||
    (c.telefono||'').includes(q)||
    String(c.codigo||'').includes(q)
  );
  lista.innerHTML=res.length?res.map(c=>`
    <div onmousedown="selDesدeBuscador('${pfx}',${c.id})"
      style="padding:8px 10px;border-bottom:0.5px solid var(--brd);cursor:pointer;border-radius:6px"
      onmouseover="this.style.background='var(--bg2)'" onmouseout="this.style.background=''">
      <div style="font-weight:600">${esc(c.nombre)} <span style="color:var(--txt2);font-size:11px">Cód: ${c.codigo||c.id}</span></div>
      <div style="font-size:11px;color:var(--txt2)">${esc(c.direccion||'')} ${esc(c.localidad||'')} ${esc(c.telefono?'· Tel: '+c.telefono:'')}</div>
    </div>`).join(''):'<div style="padding:12px;color:var(--txt2);font-size:12px">Sin resultados</div>';
}

function selDesدeBuscador(pfx,id){
  document.getElementById('modal-busq')?.remove();
  const m=_getModalMap()[pfx];if(!m)return;
  m.selCli(id);
}

function abrirBuscadorPro(pfx){
  const m=_getModalMap()[pfx];if(!m||!m.codPro)return;
  const existing=document.getElementById('modal-busq-pro');
  if(existing)existing.remove();
  const div=document.createElement('div');
  div.id='modal-busq-pro';
  div.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center';
  div.innerHTML=`
    <div style="background:var(--bg);border-radius:12px;padding:20px;width:420px;max-height:80vh;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,0.3)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <span style="font-weight:600;font-size:14px">🔍 Buscar producto</span>
        <button onclick="document.getElementById('modal-busq-pro').remove()" style="background:none;border:none;font-size:18px;cursor:pointer;color:var(--txt2)">✕</button>
      </div>
      <input id="busq-pro-q" placeholder="Escribí nombre o código..." autocomplete="off"
        style="padding:8px 12px;border:1px solid var(--brd);border-radius:8px;font-size:14px;margin-bottom:10px"
        oninput="filtrarBusqPro()"
        onkeydown="navBusq(event,'busq-pro-list','busq-pro-q',true)">
      <div id="busq-pro-list" style="overflow-y:auto;flex:1;max-height:50vh"></div>
    </div>`;
  document.body.appendChild(div);
  div.addEventListener('click',e=>{if(e.target===div)div.remove();});
  div._pfx=pfx;
  setTimeout(()=>{
    document.getElementById('busq-pro-q')?.focus();
    filtrarBusqPro();
  },50);
}

function filtrarBusqPro(){
  _busqIdx=-1;
  const div=document.getElementById('modal-busq-pro');if(!div)return;
  const pfx=div._pfx||'rr';
  const m=_getModalMap()[pfx];if(!m)return;
  const q=(document.getElementById('busq-pro-q')?.value||'').toLowerCase();
  const lista=document.getElementById('busq-pro-list');if(!lista)return;
  const res=_productos.filter(p=>
    !q||
    (p.nombre||'').toLowerCase().includes(q)||
    String(p.codigo||'').includes(q)
  );
  lista.innerHTML=res.length?res.map(p=>`
    <div onmousedown="selProDesdeBuscador('${pfx}',${p.id})"
      style="padding:8px 10px;border-bottom:0.5px solid var(--brd);cursor:pointer;border-radius:6px"
      onmouseover="this.style.background='var(--bg2)'" onmouseout="this.style.background=''">
      <div style="font-weight:600">${esc(p.nombre)} <span style="color:var(--txt2);font-size:11px">Cód: ${p.codigo||p.id}</span></div>
      <div style="font-size:11px;color:var(--txt2)">${fmt(p.precio)} · ${p.unidad||''} · Stock: ${p.stock||0}</div>
    </div>`).join(''):'<div style="padding:12px;color:var(--txt2);font-size:12px">Sin resultados</div>';
}

function selProDesdeBuscador(pfx,id){
  document.getElementById('modal-busq-pro')?.remove();
  const m=_getModalMap()[pfx];if(!m)return;
  m.selPro(id);
  setTimeout(()=>{const f=document.getElementById(m.focoProTras);if(f)f.focus();},50);
}

function buscarCodCli(pfx){
  const m=_getModalMap()[pfx];if(!m)return;
  const cod=(document.getElementById(m.codCli)?.value||'').trim();
  const el=document.getElementById(m.codCli);
  if(!cod){if(el)el.style.borderColor='';return;}
  const c=_clientes.find(x=>String(x.codigo||'').trim()===cod||String(x.id).trim()===cod);
  if(c){
    m.selCli(c.id);
    if(el)el.style.borderColor='var(--P)';
    // foco al siguiente campo útil
    const sig=document.getElementById(m.focoCliTras);
    if(sig)setTimeout(()=>{sig.focus();if(sig.select)sig.select();},150);
  } else {
    if(el)el.style.borderColor='var(--D)';
  }
}

function buscarCodPro(pfx){
  const m=_getModalMap()[pfx];if(!m||!m.codPro)return;
  const cod=(document.getElementById(m.codPro)?.value||'').trim();
  const el=document.getElementById(m.codPro);
  if(!cod){if(el)el.style.borderColor='';return;}
  const p=_productos.find(x=>String(x.codigo||'').trim()===cod||String(x.id).trim()===cod);
  if(p){
    m.selPro(p.id);
    if(el)el.style.borderColor='var(--P)';
    // Cursor a la cantidad con el valor marcado, así se escribe encima.
    setTimeout(()=>{const f=document.getElementById(m.focoProTras);if(f){f.focus();try{f.select();}catch(x){}}},50);
  } else {
    el.style.borderColor='var(--D)';
  }
}

function buscarPorCodCli(){buscarCodCli('rr');}

function dropCliRR(){
  const inp=document.getElementById('rr-cli-q');
  const q=(inp.value||'').toLowerCase();
  const drop=document.getElementById('rr-cli-drop');
  if(q.length<1){drop.style.display='none';return;}
  const esAdmin=!!(usuarioActual?.esAdmin||usuarioActual?.rol_original==='admin');
  const ven=(esAdmin?'':(usuarioActual?.vendedor||usuarioActual?.nombre||'')).toLowerCase();
  const m=_clientes.filter(c=>{
    const matchQ=(c.nombre||'').toLowerCase().includes(q)||(c.telefono||'').includes(q);
    if(!ven)return matchQ;
    return matchQ&&(c.vendedor||'').toLowerCase().includes(ven);
  });
  drop.innerHTML=m.map(c=>`<div onmousedown="selCliRR(${c.id})"><strong>${esc(c.nombre)}</strong> <span style="color:var(--txt2);font-size:11px">${esc(c.localidad)} · ${(_zonas.find(z=>z.codigo===c.zona)?.descripcion||c.zona)||''}</span></div>`).join('');
  if(m.length){ajustarDrop(inp,drop);drop.style.display='block';}else{drop.style.display='none';}
}

function selCliRR(id){
  const c=_clientes.find(x=>x.id===id);if(!c)return;
  document.getElementById('rr-cli-id').value=id;
  document.getElementById('rr-cli-q').value=c.nombre;
  document.getElementById('rr-cli-drop').style.display='none';
  const cc=document.getElementById('rr-cli-cod');if(cc){cc.value=c.codigo||c.id||'';cc.style.borderColor='var(--P)';}
  // Actualizar vendedor con el del cliente si corresponde
  const venEl=document.getElementById('rr-ven');
  const venShow=document.getElementById('rr-ven-show');
  const venNombre=c.vendedor||usuarioActual?.nombre||'';
  if(venEl) venEl.value=venNombre;
  if(venShow) venShow.textContent=venNombre||'Sin vendedor';
  // Por defecto para la fila de carga, la lista de precios asignada al
  // cliente (cada ítem la puede cambiar a mano en su propia columna).
  const listaCliente=getListaCliente(c.id);
  _rrStagingVals.lista=listaCliente?String(listaCliente):'';
  const dias=diasDesde(c.ultimo_remito);
  const info=document.getElementById('rr-cli-info');

  info.innerHTML=`<div style="font-weight:600;font-size:13px;margin-bottom:3px">${esc(c.nombre)}</div>
    <div style="font-size:12px;color:var(--txt2)">${esc(c.direccion?'📍 '+esc(c.direccion)+', ':'')} ${esc(c.localidad||'')} · ${(_zonas.find(z=>z.codigo===c.zona)?.descripcion||c.zona)||''} | 📞 ${esc(c.telefono||'—')} | Lista: <b>${c.lista||1}</b> | Dto: <b>${c.descuento||0}%</b> | Saldo CC: <b style="${(c.saldo||0)>0?'color:var(--D)':''}">${fmt(c.saldo)}</b>${dias!==null?` | Último rem: <b>${dias} días</b>`:''}</div>`;
  info.style.display='block';

  // Si estamos facturando una carga con número de rendición asignado,
  // precargar el campo (el operador lo puede cambiar si quiere).
  const rrn = document.getElementById('rr-rend-num');
  if(rrn && _facturandoCargaId){
    const cg = _cargas.find(c=>c.id===_facturandoCargaId);
    if(cg && cg.numero_rendicion) rrn.value = cg.numero_rendicion;
  }

  // Pedido pendiente → solo un chip chico que avisa que existe; usarlo es opcional.
  const pedPend=_pedidos.filter(p=>p.cliente_id===id&&p.estado==='pendiente');
  const chip=document.getElementById('rr-pedido-chip');
  if(pedPend.length&&chip){
    const ped=pedPend[0];
    chip.style.display='block';
    chip.innerHTML=`<button onclick="cargarItemsDePedido(${ped.id});setTimeout(()=>{const f=document.getElementById('rr-cod');if(f){f.focus();f.select();}},120);"
      style="background:var(--WL);color:#7a5a00;border:1.5px solid #e6c300;border-radius:20px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">
      📋 Tiene pedido pendiente — #${ped.id} · ${(ped.items||[]).length} productos · ${fmt(ped.total)} &nbsp;·&nbsp; Usar</button>`;
  } else if(chip){
    chip.style.display='none';
    chip.innerHTML='';
  }
  // En modo facturar carga el foco lo maneja _facturarSiguientePedidoCarga()
  // (va al primer peso a completar), no la fila de carga.
  if(!_facturandoCargaId){
    setTimeout(()=>{const f=document.getElementById('rr-cod');if(f){f.focus();f.select();}},120);
  }
}

function cargarItemsDePedido(pedId){
  const ped=_pedidos.find(x=>x.id===pedId);if(!ped)return;
  _rrPedidoId=pedId;
  const cid=document.getElementById('rr-cli-id').value;
  const c=_clientes.find(x=>x.id==cid);

  // Cargar los items del pedido al remito rápido (limpio la fila de carga en curso)
  _rrItems=[];
  _rrProTemp=null;_rrStagingVals={cod:'',cant:'1',peso:'',precio:'0',dto:'0'};
  (ped.items||[]).forEach(it=>{
    const prod=_productos.find(p=>p.id===it.id||p.nombre===it.nom);
    const precio=prod?.precio||it.precio||0;
    const dto=Math.max(it.dto||0, c?.descuento||0);
    const esPeso=(it.un||'').toLowerCase()==='kg';
    _rrItems.push({
      id:it.id,
      nom:it.nom,
      un:it.un||'',
      cant:it.cant,
      peso:0, // peso real de balanza, a completar para productos kg
      precio:precio,
      dto:dto,
      iva:it.iva||21,
      esPeso:esPeso,
      pedido_cant:it.cant
    });
  });
  renderItemsRR();

  // Ese pedido ya está cargado: ocultar el chip "tiene pedido pendiente"
  // para no invitar a usarlo de nuevo (quedaba confuso mostrar los dos a la vez).
  const chip=document.getElementById('rr-pedido-chip');
  if(chip){chip.style.display='none';chip.innerHTML='';}
}

function buscarPorCodigoRR(){
  const cod=(document.getElementById('rr-cod').value||'').trim();
  if(!cod)return;
  const prod=_productos.find(p=>String(p.codigo).trim()===cod);
  if(prod){
    selProRR(prod.id);
  } else {
    const el=document.getElementById('rr-cod');if(el)el.style.borderColor='var(--D)';
  }
}

function navDropProRR(e){
  const drop = document.getElementById('rr-pro-drop');
  const items = drop?.querySelectorAll('.drop-item');
  if(!items || !items.length){
    if(e.key==='ArrowUp'){e.preventDefault();document.getElementById('rr-cod').focus();}
    return;
  }
  let idx = Array.from(items).findIndex(i=>i.classList.contains('active'));
  if(e.key==='ArrowDown'){e.preventDefault();idx=Math.min(idx+1,items.length-1);}
  else if(e.key==='ArrowUp'){
    e.preventDefault();
    if(idx<=0){drop.style.display='none';document.getElementById('rr-cod').focus();return;}
    idx=Math.max(idx-1,0);
  }
  else if(e.key==='Enter'&&idx>=0){e.preventDefault();items[idx].click();return;}
  else if(e.key==='Escape'){drop.style.display='none';return;}
  items.forEach(i=>i.classList.remove('active'));
  if(idx>=0){items[idx].classList.add('active');items[idx].scrollIntoView({block:'nearest'});}
}

// Celda Código de la fila de carga (estilo FoxPro): dígitos → código exacto
// (Enter/Tab confirma), letras → autocompletar por nombre (dropdown abajo).
function _rrCodKeydown(e){
  if(e.key==='F2'){e.preventDefault();abrirBuscadorPro('rr');return;}
  const drop=document.getElementById('rr-pro-drop');
  const items=drop?.querySelectorAll('.drop-item');
  if(items&&items.length&&drop.style.display!=='none'&&(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Enter'||e.key==='Escape')){
    navDropProRR(e);
    return;
  }
  if(e.key==='Enter'||(e.key==='Tab'&&e.target.value.trim())){
    e.preventDefault();
    buscarPorCodigoRR();
  }
}

function dropProRR(){
  const val=(document.getElementById('rr-cod')?.value||'').trim();
  const drop=document.getElementById('rr-pro-drop');
  if(!drop)return;
  if(!val){drop.style.display='none';_rrProTemp=null;return;}
  // Solo dígitos: es búsqueda por código exacto (Enter/Tab la resuelve), no autocompletar por nombre
  if(/^[0-9]+$/.test(val)){drop.style.display='none';return;}
  const q=val.toLowerCase();
  const m=_productos.filter(p=>p.activo!==false&&(p.nombre||'').toLowerCase().includes(q));
  drop.innerHTML=m.length?m.map(p=>{
    const stock=p.stock||0;
    const stockColor=stock<=0?'color:#C00000;font-weight:600':stock<=5?'color:#C55A11;font-weight:600':'color:var(--txt2)';
    const stockIcon=stock<=0?'❌ Sin stock':stock<=5?'⚠️ Bajo: '+stock:stock+' '+(p.unidad||'');
    return `<div class="drop-item" onmousedown="selProRR(${p.id})" style="padding:9px 12px">
      <div style="font-weight:600;font-size:14px">${esc(p.nombre)}</div>
      <div style="display:flex;gap:8px;font-size:12px;margin-top:3px">
        <span style="color:var(--PD);font-weight:600">${fmt(p.precio)}</span>
        <span style="${stockColor}">${stockIcon}</span>
      </div>
    </div>`;
  }).join(''):'<div style="padding:8px;color:var(--txt2);font-size:12px">Sin resultados</div>';
  drop.style.display='block';
}

// Resuelve el producto (por código exacto o elegido del desplegable/buscador F2)
// para la fila de carga: llena código/precio/dto en _rrStagingVals y re-renderiza.
function selProRR(id){
  _rrProTemp=_productos.find(x=>x.id===id);if(!_rrProTemp)return;
  const drop=document.getElementById('rr-pro-drop');if(drop)drop.style.display='none';
  _rrStagingVals.cod=String(_rrProTemp.codigo||_rrProTemp.id);
  const listaId=_rrStagingVals.lista?parseInt(_rrStagingVals.lista):null;
  const precioLista=listaId?getPrecioLista(_rrProTemp.id,listaId):null;
  _rrStagingVals.precio=String(precioLista!=null?precioLista:(_rrProTemp.precio||0));
  const cid=document.getElementById('rr-cli-id').value;
  const c=cid?_clientes.find(x=>x.id==cid):null;
  _rrStagingVals.dto=String(Math.max(_rrProTemp.descuento||0,c?.descuento||0));
  if(!_rrStagingVals.cant)_rrStagingVals.cant='1';
  // Si es producto por peso, dejar el peso vacío para que se complete a mano
  const unidad=(_rrProTemp.unidad||'').toLowerCase().trim();
  const esPeso=['kg','kilo','kilos','k','kilogramo','kilogramos'].includes(unidad);
  _rrStagingVals.peso=esPeso?'':'0';
  renderItemsRR();
  setTimeout(()=>{
    const f=document.getElementById('rr-'+(esPeso?'peso':'cant'));
    if(f){f.focus();f.select();}
  },80);
}

// Navegación Código→Cant/Peso→Precio→Dto de la fila de carga. Al completar la
// última celda, confirma el ítem y deja lista una fila nueva vacía (sin botón Agregar).
function _rrStagingKeydown(e, campo) {
  const esPeso = _rrProTemp && ['kg','kilo','kilos','k','kilogramo','kilogramos'].includes((_rrProTemp.unidad||'').toLowerCase().trim());

  if (e.key === 'Home') {
    e.preventDefault();
    if (campo === 'precio' && _rrProTemp) {
      _rrHistPrecioAbrir(document.getElementById('rr-precio'), _rrProTemp.id, -1);
    }
    return;
  }

  // Enter y Tab caminan por todos los campos de la fila, como en FoxPro:
  // Cant → Peso (si va por kg) → Precio → Dto → agrega el producto.
  // Ctrl+Enter agrega el producto desde cualquier campo.
  if (e.key !== 'Enter' && e.key !== 'Tab') return;
  e.preventDefault();

  const marcarPeso = () => {
    const input = document.getElementById('rr-peso');
    if (input) {
      input.style.borderColor = 'var(--D)';
      input.style.background = '#fdecea';
      input.focus();
      input.select();
    }
  };
  const pesoOk = !esPeso || (parseFloat(_rrStagingVals.peso) || 0) > 0;

  if (e.key === 'Enter' && e.ctrlKey) {
    if (!pesoOk) { marcarPeso(); toast('⚠️ Ingresá el peso real del producto (kg) antes de confirmar.', 'warn'); return; }
    _rrCommitStaging();
    return;
  }

  if (campo === 'peso' && esPeso && !pesoOk) {
    marcarPeso();
    toast('⚠️ Ingresá el peso real del producto (kg) antes de continuar.', 'warn');
    return;
  }

  const orden = esPeso ? ['cant', 'peso', 'precio', 'dto'] : ['cant', 'precio', 'dto'];
  const idx = orden.indexOf(campo);
  if (idx === -1 || idx >= orden.length - 1) {
    if (!pesoOk) { marcarPeso(); toast('⚠️ Ingresá el peso real del producto (kg) antes de confirmar.', 'warn'); return; }
    _rrCommitStaging();
    return;
  }
  const nextField = document.getElementById('rr-' + orden[idx + 1]);
  if (nextField) { nextField.focus(); nextField.select(); }
}

function updStagingRR(campo,v,inputEl){
  _rrStagingVals[campo]=v;
  renderItemsRR();
  if(!inputEl)return;
  // Mismo cuidado que updItemRR: restaurar el string crudo tipeado para no
  // pisar un punto decimal a medio escribir con el valor ya parseado, y
  // dejar el cursor al final (si no, al reenfocar vuelve a la posición 0 y
  // lo siguiente que tipeás se inserta ANTES de lo ya escrito).
  const el2=document.getElementById('rr-'+campo);
  if(el2){el2.value=v;el2.focus();el2.setSelectionRange(v.length,v.length);}
}

function _rrCommitStaging() {
  if (!_rrProTemp) {
    toast('Seleccioná un producto (código o nombre)', 'warn');
    return;
  }
  const cant = parseFloat(_rrStagingVals.cant) || 1;
  const peso = parseFloat(_rrStagingVals.peso) || 0;
  const precio = parseFloat(_rrStagingVals.precio) || 0;
  const dto = parseFloat(_rrStagingVals.dto) || 0;
  const unidad = (_rrProTemp.unidad || '').toLowerCase().trim();
  const esPorPeso = ['kg','kilo','kilos','k','kilogramo','kilogramos'].includes(unidad);

  if (esPorPeso && peso <= 0) {
    // ✅ Reemplazado alert por toast
    toast('⚠️ ' + esc(_rrProTemp.nombre) + ' se vende por kg. Ingresá el peso real de la balanza.', 'warn');
    const f = document.getElementById('rr-peso');
    if (f) { f.focus(); f.select(); f.style.borderColor = 'var(--D)'; }
    return;
  }

  const unFinal = esPorPeso ? 'kg' : (_rrProTemp.unidad || 'un');
  const listaId = _rrStagingVals.lista ? parseInt(_rrStagingVals.lista) : null;
  const ex = _rrItems.find(i => i.id === _rrProTemp.id);
  if (ex) {
    ex.cant += cant;
    if (esPorPeso) ex.peso = (ex.peso || 0) + peso;
  } else {
    _rrItems.push({
      id: _rrProTemp.id,
      nom: _rrProTemp.nombre,
      un: unFinal,
      cant: cant,
      peso: esPorPeso ? peso : 0,
      precio: precio,
      dto: dto,
      iva: _rrProTemp.iva || 21,
      esPeso: esPorPeso,
      listaId: listaId
    });
  }
  // Aviso de stock: si el producto tiene poco o nada, avisar sin bloquear.
  // El toast se auto-cierra a los 4s y no interrumpe la carga.
  const si = _stockInfo(_rrProTemp);
  if((_rrProTemp.stock||0) <= 5){
    toast(si.txt + ' — ' + _rrProTemp.nombre, (si.stock||0) <= 0 ? 'err' : 'warn', 4000);
  }
  _rrProTemp = null;
  _rrStagingVals = { cod: '', cant: '1', peso: '', precio: '0', dto: '0', lista: _rrStagingVals.lista };
  renderItemsRR();
  setTimeout(() => {
    const f = document.getElementById('rr-cod');
    if (f) f.focus();
  }, 80);
}

// Alias para el botón "+" - llama a _rrCommitStaging
function agregarItemRR() {
  _rrCommitStaging();
}

function _rrStagingRowHTML(){
  const p = _rrProTemp;
  const unidad = p ? (p.unidad||'').toLowerCase().trim() : '';
  const esPeso = p ? ['kg','kilo','kilos','k','kilogramo','kilogramos'].includes(unidad) : false;
  const badge = p ? badgeUnidad(p.unidad) : '📦 Un';
  const cant = parseFloat(_rrStagingVals.cant)||0;
  const peso = parseFloat(_rrStagingVals.peso)||0;
  const precio = parseFloat(_rrStagingVals.precio)||0;
  const dto = parseFloat(_rrStagingVals.dto)||0;
  const q = esPeso ? peso : cant;
  const neto = p && q>0 ? precio*q*(1-dto/100) : 0;
  const pesoCol = p && esPeso
    ? `<input type="text" inputmode="decimal" id="rr-peso" value="${_rrStagingVals.peso}" oninput="updStagingRR('peso',this.value,this)" onkeydown="_rrStagingKeydown(event,'peso')" style="width:70px;${peso<=0?'border-color:var(--D);background:#fdecea':''}" placeholder="kg real" title="Peso real de balanza">`
    : `<span style="width:70px;display:inline-block;text-align:center;font-size:12px;color:var(--txt2)">—</span>`;
  return `<div class="pitem rr-staging">
    <span class="drop-wrap" style="width:55px;flex-shrink:0;position:relative">
      <input id="rr-cod" value="${_rrStagingVals.cod}" placeholder="Cód." autocomplete="off" title="Código de producto — F2 para buscar por nombre"
        oninput="dropProRR()" onkeydown="_rrCodKeydown(event)" style="width:100%;text-align:center">
      <div class="drop" id="rr-pro-drop" style="width:280px"></div>
    </span>
    <input id="rr-pro-q" readonly tabindex="-1" value="${esc(p?p.nombre:'')}" style="flex:1">
    <span style="font-size:10px;color:var(--txt2);margin-left:4px;background:var(--bg2);padding:1px 6px;border-radius:4px;white-space:nowrap">${badge}</span>
    <select id="rr-item-lista" onchange="actualizarListaStagingRR(this.value)" style="width:72px;font-size:11px" title="Lista de precios para este producto">${_rrListaOptions(_rrStagingVals.lista)}</select>
    <input type="text" inputmode="decimal" id="rr-cant" value="${_rrStagingVals.cant}" oninput="updStagingRR('cant',this.value,this)" onkeydown="_rrStagingKeydown(event,'cant')" style="width:58px" title="Cantidad">
    ${pesoCol}
    <input type="text" inputmode="decimal" id="rr-precio" value="${_rrStagingVals.precio}" oninput="updStagingRR('precio',this.value,this)" onkeydown="_rrStagingKeydown(event,'precio')" onblur="_rrHistPrecioCerrar()" style="width:88px;text-align:right">
    <input type="text" inputmode="decimal" id="rr-dto" value="${_rrStagingVals.dto}" oninput="updStagingRR('dto',this.value,this)" onkeydown="_rrStagingKeydown(event,'dto')" style="width:42px;text-align:center">
    <span class="ptot">${neto>0?fmt(neto):'—'}</span>
    <span style="width:42px;flex-shrink:0;">
      <button onclick="agregarItemRR()" 
        style="background:var(--P);color:#fff;border:none;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:13px;font-weight:700;width:100%;min-height:32px;"
        title="Agregar producto (Enter)">
        +
      </button>
    </span> 
  </div>`;
}

// Opciones <option> de lista de precios para la columna "Lista" de la grilla.
function _rrListaOptions(selectedListaId) {
  const sel = String(selectedListaId || '');
  if (typeof _listasPrecios === 'undefined' || !_listasPrecios.length) {
    return '<option value="">Base</option>';
  }
  return '<option value="">Base</option>' + _listasPrecios.map(l => 
    `<option value="${l.id}"${String(l.id) === sel ? ' selected' : ''}>${esc(l.nombre)}</option>`
  ).join('');
}

// F7/Delete elimina la fila actual; ↑/↓ mueve el foco a la misma columna de
// la fila anterior/siguiente (o a la fila de carga, al llegar al final);
// ←/→ mueve el foco entre columnas de la misma fila (cant → peso → precio).
function _rrItemKeydown(e,idx,field){

  if (e.key === 'Home') {
    e.preventDefault();
    if (field === 'precio') {
      const it = _rrItems[idx];
      if (it) {
        const el = document.querySelector(`#rr-items input[data-idx="${idx}"][data-field="precio"]`);
        _rrHistPrecioAbrir(el, it.id, idx);
      }
    }
    return;
  }

  if(e.key==='F7'||e.key==='Delete'){
    e.preventDefault();
    delItemRR(idx);
    return;
  }
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    const nextIdx=idx+(e.key==='ArrowDown'?1:-1);
    let nextEl=null;
    if(nextIdx>=0&&nextIdx<_rrItems.length){
      nextEl=document.querySelector(`#rr-items .pitem input[data-idx="${nextIdx}"][data-field="${field}"]`);
    } else if(nextIdx===_rrItems.length){
      const stagingMap={cant:'rr-cant',peso:'rr-peso',precio:'rr-precio',dto:'rr-dto'};
      nextEl=document.getElementById(stagingMap[field]||'rr-cod');
    }
    if(nextEl){nextEl.focus();nextEl.select();}
    return;
  }
  const it=_rrItems[idx];if(!it)return;
  const orden=it.esPeso?['cant','peso','precio','dto']:['cant','precio','dto'];
  const oi=orden.indexOf(field);
  const enfocar=(el)=>{if(el){el.focus();el.select();}};
  const campoItem=(i,f)=>document.querySelector(`#rr-items .pitem input[data-idx="${i}"][data-field="${f}"]`);
  // Enter / Tab: siguiente campo de la fila; desde Dto pasa a la fila de
  // abajo (o a la fila de carga, al llegar al final). Shift+Tab vuelve.
  if(e.key==='Enter'||e.key==='Tab'){
    e.preventDefault();
    if(e.shiftKey){
      if(oi>0) enfocar(campoItem(idx,orden[oi-1]));
      else if(idx>0)enfocar(campoItem(idx-1,'dto'));
      return;
    }
    if(oi<orden.length-1){enfocar(campoItem(idx,orden[oi+1]));return;}
    if(idx+1<_rrItems.length)enfocar(campoItem(idx+1,'cant'));
    else enfocar(document.getElementById('rr-cod'));
    return;
  }
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    // Solo si el cursor ya está en el extremo del texto, o el texto está todo
    // seleccionado (si no, la flecha mueve el cursor dentro del campo).
    const ini=e.target.selectionStart,fin=e.target.selectionEnd,l=e.target.value.length;
    if(e.key==='ArrowLeft'&&ini!==0)return;
    if(e.key==='ArrowRight'&&fin!==l)return;
    const oNext=oi+(e.key==='ArrowRight'?1:-1);
    if(oNext<0||oNext>=orden.length)return;
    e.preventDefault();
    enfocar(campoItem(idx,orden[oNext]));
  }
}

// ─── Historial de precio al pasar por el campo Precio ────────────────────
// Al entrar al precio de un renglón, se abre debajo un abanico con las
// últimas veces que a ESTE cliente se le facturó/presupuestó ese producto
// (fecha, remito, cantidad, precio, descuento) y la última venta del mismo
// producto a cualquier cliente. Tocando una fila se usa ese precio.
const RR_HIST_MAX = 6;

function _rrHistPrecioDatos(prodId, cliId){
  const propias = [], otras = [];
  (_remitos || []).forEach(r => {
    if (r.anulado || !r.fecha) return;
    (r.items || []).forEach(it => {
      if (it.id !== prodId) return;
      const fila = {
        fecha: String(r.fecha).slice(0, 10), remitoId: r.id, cliente: r.cliente || '',
        cant: it.esPeso || it.peso ? (it.peso || 0) : (it.cant || 0),
        un: it.esPeso || it.peso ? 'kg' : (it.un || 'un'),
        precio: +it.precio || 0, dto: +it.dto || 0
      };
      (String(r.cliente_id) === String(cliId) ? propias : otras).push(fila);
    });
  });
  const ord = (a, b) => b.fecha.localeCompare(a.fecha) || (b.remitoId - a.remitoId);
  propias.sort(ord); otras.sort(ord);
  return { propias: propias.slice(0, RR_HIST_MAX), ultimaOtro: otras[0] || null };
}

function _rrHistPrecioAbrir(input, prodId, idx){
  _rrHistPrecioCerrar(true);
  const cliId = document.getElementById('rr-cli-id')?.value;
  if (!prodId || !cliId) return;
  const { propias, ultimaOtro } = _rrHistPrecioDatos(prodId, cliId);
  const ff = f => f.split('-').reverse().join('/');
  const num = n => (Math.round(n * 100) / 100).toLocaleString('es-AR');
  const fila = (h, conCliente) => `<div class="rr-hist-row" onmousedown="event.preventDefault();_rrHistPrecioUsar(${idx},${h.precio})" title="Usar este precio">
      <span>${ff(h.fecha)}</span>
      <span>R-${String(h.remitoId).padStart(4, '0')}${conCliente ? ' · ' + esc(h.cliente) : ''}</span>
      <span>${num(h.cant)} ${esc(h.un)}</span>
      <b>${fmt(h.precio)}</b>
      <span>${h.dto ? h.dto + '%' : ''}</span>
    </div>`;
  const pop = document.createElement('div');
  pop.id = 'rr-hist-pop';
  pop.className = 'rr-hist-pop';
  pop.innerHTML = `
    <div class="rr-hist-tit">Últimas ventas a este cliente</div>
    ${propias.length ? propias.map(h => fila(h, false)).join('') : '<div class="rr-hist-vacio">Nunca se le vendió este producto a este cliente.</div>'}
    ${ultimaOtro ? `<div class="rr-hist-tit">Última venta a otro cliente</div>${fila(ultimaOtro, true)}` : ''}
    <div class="rr-hist-pie">Tocá una fila para usar ese precio</div>`;
  document.body.appendChild(pop);
  // Debajo del campo, alineado a su borde derecho; si no entra abajo, arriba
  const rc = input.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let left = Math.max(8, Math.min(rc.right - w, window.innerWidth - w - 8));
  let top = rc.bottom + 4;
  if (top + h > window.innerHeight - 8) top = Math.max(8, rc.top - h - 4);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

function _rrHistPrecioCerrar(ya){
  const quitar = () => document.getElementById('rr-hist-pop')?.remove();
  if (ya) quitar(); else setTimeout(quitar, 120);
}

function _rrHistPrecioUsar(idx, precio){
  const v = String(precio);
  if (idx >= 0) {
    if (!_rrItems[idx]) return;
    _rrItems[idx].precio = precio;
    renderItemsRR();
    const el = document.querySelector(`#rr-items input[data-idx="${idx}"][data-field="precio"]`);
    if (el) { el.focus(); el.select(); }
  } else {
    _rrStagingVals.precio = v;
    renderItemsRR();
    const el = document.getElementById('rr-precio');
    if (el) { el.focus(); el.select(); }
  }
}

function renderItemsRR(){
  const el = document.getElementById('rr-items'), tb = document.getElementById('rr-totbar');
  let sub=0, dtoT=0, tot=0;
  
  const rows = _rrItems.map((it,i)=>{
    const q = it.esPeso ? (it.peso||0) : it.cant;
    const base = it.precio * q, dtoA = base * (it.dto/100), neto = base - dtoA;
    sub += base; dtoT += dtoA; tot += neto;
    const pedidoCant = it.pedido_cant ? `<span style="color:var(--txt2);font-size:10px">(ped:${it.pedido_cant})</span>` : '';
    const codigo = _productos.find(p=>p.id===it.id)?.codigo || '';
    const badge = badgeUnidad(it.un);
    const pesoCol = it.esPeso
      ? `<input type="text" inputmode="decimal" data-idx="${i}" data-field="peso" value="${it.peso||''}" oninput="updItemRR(${i},'peso',this.value,this)" onkeydown="_rrItemKeydown(event,${i},'peso')" style="width:70px;${(it.peso||0)===0?'border-color:var(--W)':''}" placeholder="kg real" title="Peso real de balanza">`
      : `<span style="width:70px;display:inline-block;text-align:center;font-size:12px;color:var(--txt2)">—</span>`;
    return `<div class="pitem">
      <span style="width:55px;flex-shrink:0;text-align:center;font-size:11px;color:var(--txt2)">${codigo}</span>
      <span class="pnom">${esc(it.nom)} <span style="font-size:10px;color:var(--txt2);background:var(--bg2);padding:1px 6px;border-radius:4px;white-space:nowrap">${badge}</span> ${pedidoCant}</span>
      <select onchange="actualizarListaItemRR(${i},this.value)" style="width:72px;font-size:11px" title="Lista de precios para este producto">${_rrListaOptions(it.listaId)}</select>
      <input type="text" inputmode="decimal" data-idx="${i}" data-field="cant" value="${it.cant}" oninput="updItemRR(${i},'cant',this.value,this)" onkeydown="_rrItemKeydown(event,${i},'cant')" style="width:58px" title="Cantidad">
      ${pesoCol}
      <input type="text" inputmode="decimal" data-idx="${i}" data-field="precio" value="${it.precio}" oninput="updItemRR(${i},'precio',this.value,this)" onkeydown="_rrItemKeydown(event,${i},'precio')" onblur="_rrHistPrecioCerrar()" style="width:88px;text-align:right">
      <input type="text" inputmode="decimal" data-idx="${i}" data-field="dto" value="${it.dto||0}" oninput="updItemRR(${i},'dto',this.value,this)" onkeydown="_rrItemKeydown(event,${i},'dto')" style="width:42px;text-align:center" title="Descuento %">
      <span class="ptot">${q>0?fmt(neto):'—'}</span>
      <button class="btn D sm" onclick="delItemRR(${i})" title="Eliminar (F7)">🗑</button>
    </div>`;
  }).join('');
  
  const header = `<div class="fx-grid-head" style="display:flex;gap:6px;padding:2px 8px 3px;font-size:10px;font-weight:700;text-transform:uppercase">
    <span style="width:55px;text-align:center">Cód.</span>
    <span style="flex:1">Producto</span>
    <span style="width:72px;text-align:center">Lista</span>
    <span style="width:58px;text-align:center">Cant.</span>
    <span style="width:70px;text-align:center">Peso KG</span>
    <span style="width:88px;text-align:right">Precio</span>
    <span style="width:42px;text-align:center">Dto</span>
    <span style="min-width:80px;text-align:right">Subtotal</span>
    <span style="width:32px"></span>
  </div>`;
  
  // La fila de carga se muestra siempre, también al facturar una carga con
  // pesaje: el cliente puede pedir algo más al momento de armar el cajón.
  el.innerHTML = header + rows + _rrStagingRowHTML();
  
  const sinPeso = _rrItems.filter(it=>it.esPeso&&(it.peso||0)===0).length;
  if(sinPeso){
    el.innerHTML += `<div style="background:var(--WL);border-radius:6px;padding:7px 10px;font-size:12px;color:var(--W);margin-top:6px">⚠️ ${sinPeso} producto(s) por kg sin peso. Completá el peso real de la balanza.</div>`;
  }
  
  tb.style.display = _rrItems.length ? 'flex' : 'none';
  document.getElementById('rr-desglose').textContent = `Sub ${fmt(sub)}${dtoT>0?' | Dto '+fmt(dtoT):''}`;
  document.getElementById('rr-total').textContent = fmt(tot);
}

function updItemRR(i,k,v,inputEl){
  _rrItems[i][k]=parseFloat(v)||0;
  renderItemsRR();
  if(!inputEl)return;
  // Restaurar el string crudo tipeado (ej "1." antes de terminar "1.5") y el
  // cursor al final: sin esto, al reenfocar el cursor vuelve al principio y
  // el siguiente caracter tipeado se inserta ANTES de lo ya escrito.
  const el2=document.querySelector(`#rr-items input[data-idx="${i}"][data-field="${k}"]`);
  if(el2){el2.value=v;el2.focus();el2.setSelectionRange(v.length,v.length);}
}

function delItemRR(i){_rrItems.splice(i,1);renderItemsRR();}

function limpiarRR(){
  _rrItems=[];_rrProTemp=null;_rrPedidoId=null;
  _rrStagingVals={cod:'',cant:'1',peso:'',precio:'0',dto:'0'};
  document.getElementById('rr-cli-q').value='';
  document.getElementById('rr-cli-id').value='';
  const cc=document.getElementById('rr-cli-cod');if(cc){cc.value='';cc.style.borderColor='';}
  document.getElementById('rr-cli-info').style.display='none';
  document.getElementById('rr-obs').value='';
  const rcn=document.getElementById('rr-carga-num');if(rcn)rcn.value='';
  const rrn=document.getElementById('rr-rend-num');if(rrn)rrn.value='';
  const chip=document.getElementById('rr-pedido-chip');
  if(chip){chip.style.display='none';chip.innerHTML='';}

  // RESETEAR VENDEDOR AL USUARIO LOGUEADO
  const venShow = document.getElementById('rr-ven-show');
  if (venShow) venShow.textContent = usuarioActual?.nombre || 'Sin vendedor';
  
  // Reseteamos también el campo oculto rr-ven por si se usa en el remito
  const venEl = document.getElementById('rr-ven');
  if (venEl) venEl.value = usuarioActual?.nombre || '';

  renderItemsRR();
}

async function descontarStock(items){
  for(const it of items){
    if(!(it.cant>0))continue;
    const prod=_productos.find(p=>p.id===(it.id||it.producto_id));
    if(!prod)continue;
    const nuevoStock=Math.max(0,(prod.stock||0)-it.cant);
    const {error}=await sb.from('productos').update({stock:nuevoStock}).eq('id',prod.id);
    if(!error)prod.stock=nuevoStock;
  }
}

async function emitirRemitoRapido(){
  const cid=document.getElementById('rr-cli-id').value;
  if(!cid){alert('Seleccioná un cliente');return;}
  if(!_rrItems.length){alert('Agregá al menos un producto');return;}
  const sinPeso=_rrItems.filter(it=>it.esPeso&&(it.peso||0)===0).length;
  if(sinPeso){alert(`⚠️ Faltan ${sinPeso} peso(s) real(es) por cargar. Completá el peso de balanza antes de emitir — si no, ese producto se factura en $0.`);return;}
  // En modo facturar carga, este remito SIEMPRE debe venir de un pedido de
  // la carga — si no hay _rrPedidoId acá es que algo desincronizó el cliente
  // (ej. un código viejo re-buscado sin querer) y el remito no quedaría
  // vinculado a la carga. Mejor frenar que grabar mal.
  if(_facturandoCargaId&&!_rrPedidoId){
    alert('⚠️ Este cliente no quedó vinculado al pedido de la carga (puede que se haya reseleccionado por error). Salí de la carga y volvé a entrar con "Facturar con pesaje real" para retomar correctamente.');
    return;
  }
  const c=_clientes.find(x=>x.id==cid);
  let tot=0;_rrItems.forEach(it=>{const q=it.esPeso?(it.peso||0):it.cant;tot+=it.precio*q*(1-it.dto/100);});
  tot=Math.round(tot*100)/100;

  // IDEMPOTENCIA: si este remito viene de un pedido, chequear que el pedido no
  // tenga ya un remito emitido. Evita duplicados si se hizo doble toque, o si
  // se combinó "facturar con pesaje" + "emitir remitos" en la misma carga.
  if(_rrPedidoId){
    const {data:yaExiste}=await sb.from('remitos').select('id').eq('pedido_id',_rrPedidoId).maybeSingle();
    if(yaExiste){
      alert('⚠️ Este pedido ya tiene remito emitido (R-'+String(yaExiste.id).padStart(4,'0')+'). No se crea un duplicado.');
      await sb.from('pedidos').update({estado:'remitado',remito_id:yaExiste.id}).eq('id',_rrPedidoId);
      const pedMem=_pedidos.find(p=>p.id===_rrPedidoId);
      if(pedMem){pedMem.estado='remitado';pedMem.remito_id=yaExiste.id;}
      const pedMem2=_pedidosTodos.find(p=>p.id===_rrPedidoId);
      if(pedMem2){pedMem2.estado='remitado';pedMem2.remito_id=yaExiste.id;}
      limpiarRR();
      if(_facturandoCargaId)_facturarSiguientePedidoCarga();
      return null;
    }
  }

  const cargaNumVal=document.getElementById('rr-carga-num')?.value.trim();
  const rendNumVal=document.getElementById('rr-rend-num')?.value.trim();
  const {data:rem,error}=await sb.from('remitos').insert({
    cliente_id:parseInt(cid),cliente:c?.nombre||'?',localidad:c?.localidad||'',
    zona:c?.zona||'',vendedor:document.getElementById('rr-ven').value||c?.vendedor||'',
    fecha:document.getElementById('rr-fecha').value||hoyLocal(),
    items:_rrItems,total:tot,cobrado:false,saldo_pendiente:tot,
    observaciones:document.getElementById('rr-obs').value,
    direccion:c?.direccion||c?.domicilio||'',
    telefono:c?.telefono||'',
    carga_id:_facturandoCargaId||(cargaNumVal?(parseInt(cargaNumVal)||null):null),
    numero_rendicion: rendNumVal?(parseInt(rendNumVal)||null):null,
    pedido_id:_rrPedidoId||null
  }).select().single();
  if(error){alert('Error: '+error.message);return;}
  // Calcular total descuentos
  const totDescuento=_rrItems.reduce((a,it)=>{
    const q=it.esPeso?(it.peso||0):it.cant;
    const bruto=it.precio*q;
    const neto=bruto*(1-(it.dto||0)/100);
    return a+(bruto-neto);
  },0);
  // Actualizar CC cliente
  await sb.from('clientes').update({
    saldo:(c?.saldo||0)+tot,
    total_comprado:(c?.total_comprado||0)+tot,
    ultimo_remito:rem.fecha
  }).eq('id',c.id);
  // Asiento contable automático
  const {data:asiento}=await sb.from('asientos').insert({
    fecha:rem.fecha,
    descripcion:`Remito R-${String(rem.id).padStart(4,'0')} - ${c?.nombre}`,
    tipo:'VENTA',referencia_id:rem.id,referencia_tipo:'remito'
  }).select().single();
  if(asiento){
    const detalle=[
      {asiento_id:asiento.id,cuenta_cod:'11201',cuenta_nom:'Deudores por Ventas',debe:tot,haber:0},
      {asiento_id:asiento.id,cuenta_cod:'40100',cuenta_nom:'Ventas',debe:0,haber:tot+(totDescuento||0)},
    ];
    if(totDescuento>0){
      detalle.push({asiento_id:asiento.id,cuenta_cod:'50305',cuenta_nom:'Descuentos Concedidos',debe:totDescuento,haber:0});
    }
    await sb.from('asientos_detalle').insert(detalle);
  }
  await descontarStock(_rrItems);
  if(_rrPedidoId){
    const {error:errPed}=await sb.from('pedidos').update({estado:'remitado',remito_id:rem.id}).eq('id',_rrPedidoId);
    if(errPed){
      // No dejar un remito huérfano: si no se pudo marcar el pedido, se borra
      // el remito recién creado para que no aparezca después como duplicado.
      await sb.from('remitos').delete().eq('id',rem.id);
      alert('⚠️ No se pudo marcar el pedido como remitado: '+errPed.message+' — el remito fue revertido, reintentá.');
      return;
    }
    // Actualizar el estado en memoria para que _facturarSiguientePedidoCarga()
    // vea el pedido como remitado sin tener que recargar toda la lista.
    const pedMem=_pedidos.find(p=>p.id===_rrPedidoId);
    if(pedMem){pedMem.estado='remitado';pedMem.remito_id=rem.id;}
    const pedMem2=_pedidosTodos.find(p=>p.id===_rrPedidoId);
    if(pedMem2){pedMem2.estado='remitado';pedMem2.remito_id=rem.id;}
  }
  await Promise.all([cargarRemitos(),cargarClientes(),cargarProductos(),cargarPedidos()]);
  limpiarRR();
  // En modo facturar carga el foco lo maneja _facturarSiguientePedidoCarga():
  // este timer competía con esa lógica y a veces terminaba re-buscando un
  // código de cliente viejo en el campo, saltando a otro cliente por error.
  if(!_facturandoCargaId){
    setTimeout(()=>{const el=document.getElementById('rr-cli-cod');if(el){el.focus();el.select();}},80);
  }
  renderDash();renderCC();renderRemitos();
  // Guardar remito actual por si quiere imprimir después (queda en memoria,
  // no se muestra ningún botón en el aviso).
  _remActual=rem;_verTipo='remito';
  // Aviso simple de "remito grabado", sin botones. Se auto-cierra a los 3,5s.
  const num='R-'+String(rem.id).padStart(4,'0');
  const toast = document.createElement('div');
  toast.style.cssText='position:fixed;bottom:20px;right:20px;background:var(--bg);border:1px solid var(--P);border-radius:10px;padding:14px 18px;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,0.15);display:flex;flex-direction:column;gap:4px;animation:slideUpBanner .25s ease-out';
  toast.innerHTML=`
    <div style="font-weight:600;font-size:14px;color:var(--P)">✅ Remito ${num} grabado</div>
    <div style="font-size:13px;color:var(--txt2)">${esc(rem.cliente)} · ${fmt(rem.total)}</div>`;
  document.body.appendChild(toast);
  setTimeout(()=>{ if(toast.parentNode) toast.remove(); }, 3500);
  // Facturación secuencial por carga (pesaje real, cajón por cajón): avanzar
  // al siguiente pedido pendiente en vez de dejar el formulario en blanco.
  if(_facturandoCargaId)_facturarSiguientePedidoCarga();
  return rem.id;
}

// ═══════════════════════════════════════════════════════════════════════
// NOTA DE CRÉDITO (compu) — DEVOLUCIONES
// ───────────────────────────────────────────────────────────────────────
// Camino 1 "Desde la factura" (el normal): cliente → remito (o N° de
//   rendición / carga) → productos de ESE remito, al precio NETO que se
//   cobró (precio con el dto aplicado), sin pasar de lo vendido menos lo ya
//   devuelto antes. Una nota de crédito por remito.
// Camino 2 "Sin factura" (excepción): producto a mano; el precio por defecto
//   es el del último remito de ese cliente con ese producto, neto de dto. Si
//   nunca se lo vendieron, se avisa y va el precio actual.
// Cada renglón guarda remito_origen_id (null en el camino 2).
// Todo con teclado: Enter, flechas, F10 graba, F8 limpia, Fin vuelve atrás.
// ═══════════════════════════════════════════════════════════════════════
let _ncs=[], _ncItems=[], _ncProTemp=null;
let _ncModo='factura';      // 'factura' (camino 1) | 'producto' (camino 2, sin factura)
let _ncRemSel=null;         // camino 1: remito elegido
let _ncRpProds=[];          // camino 1: productos del remito elegido
let _ncRpSel=null;          // camino 1: producto del remito que se está cargando
let _ncPrecioOrigen=null;   // camino 2: remito de donde salió el precio (o null)
let _ncImputar=null;        // camino 2: remito contra el que se imputa (opcional)

async function cargarNCs(){const {data}=await sb.from('notas_credito').select('*').order('created_at',{ascending:false});_ncs=data||[];}

// ─── Cálculos compartidos (compu y celu) ────────────────────────────────
function _remItems(r){let it=r?.items;if(typeof it==='string'){try{it=JSON.parse(it);}catch(e){it=[];}}return Array.isArray(it)?it:[];}
const _remNum=id=>'R-'+String(id).padStart(4,'0');
const _fFecha=f=>(f||'').split('-').reverse().join('/');
const _r3=x=>Math.round((x||0)*1000)/1000;
// Precio unitario que efectivamente se cobró en ese renglón del remito.
function _ncNetoUnit(it){return Math.round((parseFloat(it.precio)||0)*(1-(parseFloat(it.dto)||0)/100)*100)/100;}
// Cantidad vendida en ese renglón (en los productos por kilo, el peso real).
function _ncCantVendida(it){return it.esPeso?(parseFloat(it.peso)||0):(parseFloat(it.cant)||0);}
function _ncSaldoRem(r){return r.saldo_pendiente!=null?(parseFloat(r.saldo_pendiente)||0):(parseFloat(r.total)||0);}
// Cuánto de un producto ya se devolvió contra un remito en notas de crédito
// anteriores. Las viejas sin remito_origen_id cuentan si la nota de crédito
// tenía ese remito elegido.
function _ncYaDevuelto(remId,prodId){
  let tot=0;
  (_ncs||[]).forEach(n=>{
    if(String(n.motivo||'').startsWith('ND:'))return;
    _remItems(n).forEach(it=>{
      if(String(it.id)!==String(prodId))return;
      const origen=it.remito_origen_id!=null?it.remito_origen_id:n.remito_id;
      if(origen!=null&&String(origen)===String(remId))tot+=parseFloat(it.cant)||0;
    });
  });
  return _r3(tot);
}
// Productos de un remito con lo vendido, lo ya devuelto y lo que queda.
function _ncProductosRemito(r){
  const m=new Map();
  _remItems(r).forEach(it=>{
    if(it.id==null)return;
    const k=String(it.id);
    if(!m.has(k))m.set(k,{id:it.id,nom:it.nom||'',un:it.un||'',esPeso:!!it.esPeso,vendido:0,
      neto:_ncNetoUnit(it),precio_lista:parseFloat(it.precio)||0,dto:parseFloat(it.dto)||0,iva:it.iva||21});
    m.get(k).vendido+=_ncCantVendida(it);
  });
  return [...m.values()].map(p=>{
    p.vendido=_r3(p.vendido);
    p.devuelto=_ncYaDevuelto(r.id,p.id);
    p.queda=Math.max(0,_r3(p.vendido-p.devuelto));
    return p;
  });
}
// Remitos del cliente, del más nuevo al más viejo.
function _ncRemitosCliente(cid){
  return (_remitos||[]).filter(r=>String(r.cliente_id)===String(cid)&&!r.anulado)
    .sort((a,b)=>(b.fecha||'').localeCompare(a.fecha||'')||((b.id||0)-(a.id||0)));
}
// Último precio cobrado a ese cliente por ese producto (neto de dto), o null.
function _ncUltimoPrecio(cid,prodId){
  for(const r of _ncRemitosCliente(cid)){
    const it=_remItems(r).find(x=>String(x.id)===String(prodId));
    if(it)return {neto:_ncNetoUnit(it),remito:r,precio_lista:parseFloat(it.precio)||0,dto:parseFloat(it.dto)||0};
  }
  return null;
}
// Remitos del cliente en una rendición o carga (vale cualquiera de los dos números).
function _ncRemitosPorNumero(cid,num){
  num=String(num||'').trim();if(!num)return [];
  return _ncRemitosCliente(cid).filter(r=>{
    if(String(r.numero_rendicion??'')===num||String(r.carga_id??'')===num)return true;
    const cg=r.carga_id?(_cargas||[]).find(c=>c.id===r.carga_id):null;
    return !!cg&&String(cg.numero_rendicion??'')===num;
  });
}

// ─── Lista elegible con teclado (↑ ↓ marcan, Enter elige, clic elige) ────
function _klArmar(cont,opciones,sel,alElegir,extraKey){
  const dis=opciones.map(o=>!!o.dis);
  let s=Math.min(Math.max(sel||0,0),Math.max(opciones.length-1,0));
  if(dis[s]){const libre=dis.findIndex(d=>!d);if(libre>=0)s=libre;}
  cont._kl={n:opciones.length,sel:s,dis,alElegir,extraKey};
  cont.innerHTML=opciones.map((o,i)=>`<div class="kl-op${o.dis?' dis':''}" data-i="${i}">${o.html}</div>`).join('');
  cont.onkeydown=_klKey;
  cont.onclick=e=>{const op=e.target.closest('.kl-op');if(!op||!cont._kl)return;cont._kl.sel=+op.dataset.i;_klPintar(cont);cont.focus({preventScroll:true});if(!cont._kl.dis[cont._kl.sel])cont._kl.alElegir(cont._kl.sel);};
  _klPintar(cont,true);
}
function _klVacio(cont,txt){cont._kl=null;cont.onkeydown=null;cont.innerHTML=`<div class="kl-vacio">${txt}</div>`;}
function _klPintar(cont,sinScroll){
  const k=cont._kl;if(!k)return;
  [...cont.children].forEach((d,i)=>d.classList.toggle('on',i===k.sel));
  const op=cont.children[k.sel];
  if(op&&!sinScroll){const a=op.offsetTop,b=a+op.offsetHeight;if(a<cont.scrollTop)cont.scrollTop=a;else if(b>cont.scrollTop+cont.clientHeight)cont.scrollTop=b-cont.clientHeight;}
}
function _klKey(e){
  const cont=e.currentTarget,k=cont._kl;if(!k||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();e.stopPropagation();if(!k.n)return;
    k.sel=(k.sel+(e.key==='ArrowDown'?1:-1)+k.n)%k.n;_klPintar(cont);return;
  }
  if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(k.n&&!k.dis[k.sel])k.alElegir(k.sel);return;}
  if(k.extraKey&&k.extraKey(e)){e.preventDefault();e.stopPropagation();}
}

// ─── Utilidades de la ventana ───────────────────────────────────────────
const _ncEl=id=>document.getElementById(id);
function _ncIrA(x){const el=typeof x==='string'?_ncEl(x):x;if(!el)return;el.focus();try{if(el.select&&el.tagName==='INPUT')el.select();}catch(e){}}
function _ncVisible(id){const el=_ncEl(id);return !!el&&el.getClientRects().length>0;}
function _ncEsDev(){return (_ncEl('nc-motivo')?.value||'devolucion')==='devolucion';}
function _ncCliId(){return parseInt(_ncEl('nc-cli-id')?.value)||0;}

function toggleNCItems(){
  const esDev=_ncEsDev();
  const grid=document.querySelector('#nc-sec-producto .nc-grid-items');if(grid)grid.style.display=esDev?'':'none';
  const pp=_ncEl('nc-paso-prods-dev');if(pp)pp.style.display=esDev?'':'none';
  const impWrap=_ncEl('nc-importe-wrap');if(impWrap)impWrap.style.display=esDev?'none':'block';
  if(!esDev&&_ncItems.length)_ncItems=[];
  // Anulación de un remito elegido: el importe por defecto es lo que debe de ese remito.
  const imp=_ncEl('nc-importe');
  if(imp&&!esDev&&_ncModo==='factura'&&_ncRemSel&&_ncEl('nc-motivo').value==='anulacion'&&!(parseFloat(imp.value)>0))imp.value=_ncSaldoRem(_ncRemSel);
  renderItemsNC();
}

// ─── Modo: desde la factura / sin factura ───────────────────────────────
function ncSetModo(modo){
  _ncModo=modo;const isF=modo==='factura';
  const secF=_ncEl('nc-sec-factura'),secP=_ncEl('nc-sec-producto');
  if(secF)secF.style.display=isF?'block':'none';
  if(secP)secP.style.display=isF?'none':'block';
  const bF=_ncEl('nc-modo-fac'),bP=_ncEl('nc-modo-prod');
  if(bF)bF.className=isF?'btn P sm':'btn sm';
  if(bP)bP.className=isF?'btn sm':'btn P sm';
  if(isF){if(_ncRemSel)_ncMostrarProdsRemito();else _ncMostrarRemitos();}
  _ncRenderImputacion();
}
async function _ncElegirModo(modo){
  if(modo===_ncModo)return true;
  if(_ncItems.length&&!(await _confirmar('Se borran los productos cargados en esta nota de crédito.',
      {titulo:'¿Cambiar de modo?',textoOk:'Cambiar (S)',textoCancelar:'No (N)',enterCancela:true})))return false;
  _ncItems=[];_ncRemSel=null;_ncRpSel=null;_ncImputar=null;
  renderItemsNC();ncSetModo(modo);return true;
}
function _ncModoKey(e){
  const k=e.key;
  if(k==='ArrowLeft'||k==='ArrowRight'){e.preventDefault();e.stopPropagation();_ncEl(e.target.id==='nc-modo-fac'?'nc-modo-prod':'nc-modo-fac').focus();return;}
  let modo=null;
  if(k==='Enter'||k===' ')modo=e.target.id==='nc-modo-fac'?'factura':'producto';
  else if(k==='f'||k==='F')modo='factura';
  else if(k==='s'||k==='S'||k==='p'||k==='P')modo='producto';
  if(!modo)return;
  e.preventDefault();e.stopPropagation();
  _ncElegirModo(modo).then(ok=>{if(ok)_ncFocoTrasModo();else _ncFocoModo();});
}
function _ncFocoModo(){_ncEl(_ncModo==='factura'?'nc-modo-fac':'nc-modo-prod')?.focus();}
function _ncFocoTrasModo(){
  if(!_ncCliId()){_ncIrA('nc-cli-cod');return;}
  if(_ncModo==='factura'){if(_ncRemSel)_ncFocoProductos();else _ncFocoRemitos();return;}
  if(_ncEsDev())_ncIrA('nc-cod');else _ncFinProductos();
}
// Después de los productos: imputación (sin factura) → importe → observaciones.
function _ncFinProductos(){
  if(_ncModo==='producto'&&_ncVisible('nc-imp-lista')&&_ncEl('nc-imp-lista')._kl){_ncEl('nc-imp-lista').focus();return;}
  _ncIrA(_ncVisible('nc-importe')?'nc-importe':'nc-obs-m');
}

// ─── Cliente ────────────────────────────────────────────────────────────
function _ncCliCodKey(e){
  if(e.key==='F2'){e.preventDefault();abrirBuscadorCli('nc');return;}
  if(e.key!=='Enter'&&!(e.key==='Tab'&&!e.shiftKey))return;
  e.preventDefault();
  if(e.target.value.trim())buscarCodCli('nc');else _ncIrA('nc-cli-q');
}
function _ncCliQKey(e){
  if(e.key==='F2'){e.preventDefault();abrirBuscadorCli('nc');return;}
  if(e.key!=='Enter')return;   // con la lista abierta, Enter lo maneja la lista (teclado.js)
  e.preventDefault();
  if(_ncCliId())_ncFocoModo();
}
function dropCliNC(){
  const q=(_ncEl('nc-cli-q').value||'').toLowerCase();
  const drop=_ncEl('nc-cli-drop');
  if(q.length<1){drop.style.display='none';return;}
  const m=_clientes.filter(c=>(c.nombre||'').toLowerCase().includes(q));
  drop.innerHTML=m.map(c=>`<div onmousedown="selCliNC(${c.id})"><strong>${esc(c.nombre)}</strong> <span style="color:var(--txt2);font-size:11px">Saldo: ${fmt(c.saldo)}</span></div>`).join('');
  drop.style.display=m.length?'block':'none';
}
function selCliNC(id){
  const c=_clientes.find(x=>x.id===id);if(!c)return;
  const antes=_ncCliId();
  if(antes&&antes!==id&&(_ncItems.length||_ncRemSel)){
    _ncItems=[];_ncRemSel=null;_ncRpSel=null;_ncImputar=null;renderItemsNC();
    toast('Cambió el cliente: se borraron los productos cargados','warn');
  }
  _ncEl('nc-cli-id').value=id;
  _ncEl('nc-cli-q').value=c.nombre;
  _ncEl('nc-cli-drop').style.display='none';
  const cc=_ncEl('nc-cli-cod');if(cc){cc.value=c.codigo||c.id||'';cc.style.borderColor='var(--P)';}
  if(_ncProTemp)selProNC(_ncProTemp.id);   // recalcula el precio para este cliente
  if(_ncModo==='factura'){if(!_ncRemSel)_ncMostrarRemitos();}
  _ncRenderImputacion();
}

// ─── Camino 1: remitos del cliente ──────────────────────────────────────
function _ncMostrarRemitos(lista){
  const cont=_ncEl('nc-rem-lista');if(!cont)return;
  _ncEl('nc-paso-remito').style.display='';
  _ncEl('nc-paso-prods').style.display='none';
  const cid=_ncCliId();
  if(!cid){_klVacio(cont,'Elegí primero el cliente.');return;}
  const rems=lista||_ncRemitosCliente(cid);
  _ncEl('nc-rem-filtro').textContent=lista?`Mostrando ${rems.length} remito${rems.length===1?'':'s'} de la rendición / carga · Enter en el N° vacío: todos`:'';
  if(!rems.length){_klVacio(cont,'Este cliente no tiene remitos. Para devolver igual, usá <b>Sin factura</b> (S).');return;}
  const selIdx=_ncRemSel?Math.max(0,rems.findIndex(r=>r.id===_ncRemSel.id)):0;
  _klArmar(cont,rems.map(r=>{
    const s=_ncSaldoRem(r);
    return {html:`<b style="min-width:62px">${_remNum(r.id)}</b><span style="min-width:78px">${_fFecha(r.fecha)}</span>
      <span style="flex:1;color:var(--txt2);font-size:12px">${_remItems(r).length} producto${_remItems(r).length===1?'':'s'}${r.numero_rendicion?' · Rend. #'+r.numero_rendicion:''}${r.carga_id?' · Carga '+r.carga_id:''}</span>
      <span style="min-width:90px;text-align:right;font-weight:600">${fmt(r.total)}</span>
      <span style="min-width:110px;text-align:right;font-size:12px;color:${s>0?'var(--D)':'var(--txt2)'}">${s>0?'debe '+fmt(s):'cobrado'}</span>`};
  }),selIdx,i=>_ncElegirRemito(rems[i].id),e=>{
    if(/^[0-9]$/.test(e.key)){const n=_ncEl('nc-num-rep');n.value=e.key;n.focus();return true;}
    if(e.key==='Tab'&&!e.shiftKey){_ncFinProductos();return true;}
    return false;
  });
  cont._tecFin=()=>_ncFocoModo();
}
function _ncFocoRemitos(){const c=_ncEl('nc-rem-lista');if(c&&c._kl)c.focus();else _ncIrA('nc-num-rep');}
function _ncNumRepKey(e){
  if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();_ncFocoRemitos();return;}
  if(e.key!=='Enter')return;
  e.preventDefault();e.stopPropagation();
  const num=e.target.value.trim(),cid=_ncCliId();
  if(!cid){_ncIrA('nc-cli-cod');return;}
  if(!num){_ncMostrarRemitos();_ncFocoRemitos();return;}
  const rems=_ncRemitosPorNumero(cid,num);
  if(!rems.length){toast(`Este cliente no tiene remitos en la rendición / carga ${num}`,'warn');e.target.select();return;}
  if(rems.length===1){_ncElegirRemito(rems[0].id);return;}
  _ncMostrarRemitos(rems);_ncFocoRemitos();
}
async function _ncElegirRemito(id){
  const r=(_remitos||[]).find(x=>x.id===id);if(!r)return;
  if(_ncRemSel&&_ncRemSel.id!==id&&_ncItems.length){
    const ok=await _confirmar(`Una nota de crédito es para un solo remito. Se borran los productos cargados de ${_remNum(_ncRemSel.id)}.`,
      {titulo:'¿Cambiar de remito?',textoOk:'Cambiar (S)',textoCancelar:'No (N)',enterCancela:true});
    if(!ok){_ncFocoRemitos();return;}
    _ncItems=[];renderItemsNC();
  }
  _ncRemSel=r;_ncRpSel=null;
  _ncMostrarProdsRemito();
  if(!_ncEsDev()){
    const imp=_ncEl('nc-importe');
    if(imp&&_ncEl('nc-motivo').value==='anulacion')imp.value=_ncSaldoRem(r);
    _ncIrA('nc-importe');return;
  }
  _ncFocoProductos();
}
function _ncVolverARemitos(){_ncRpSel=null;_ncMostrarRemitos();_ncFocoRemitos();}

// ─── Camino 1: productos del remito elegido ─────────────────────────────
function _ncMostrarProdsRemito(sel){
  const r=_ncRemSel;if(!r)return;
  _ncEl('nc-paso-remito').style.display='none';
  _ncEl('nc-paso-prods').style.display='';
  const s=_ncSaldoRem(r);
  _ncEl('nc-rem-cab').innerHTML=`<b>${_remNum(r.id)}</b> · ${_fFecha(r.fecha)} · total ${fmt(r.total)} · <span style="color:${s>0?'var(--D)':'var(--txt2)'}">${s>0?'debe '+fmt(s):'cobrado (la devolución queda como saldo a favor)'}</span>
    <button class="btn sm" style="margin-left:auto" onclick="_ncVolverARemitos()" title="Fin">↩ Otro remito</button>`;
  _ncRenderProdsRemito(sel);
}
function _ncRenderProdsRemito(sel){
  const cont=_ncEl('nc-rp-lista');if(!cont||!_ncRemSel)return;
  const rid=_ncRemSel.id;
  _ncRpProds=_ncProductosRemito(_ncRemSel).map(p=>{
    p.enNc=_r3(_ncItems.filter(it=>String(it.id)===String(p.id)&&String(it.remito_origen_id)===String(rid)).reduce((a,it)=>a+it.cant,0));
    p.libre=Math.max(0,_r3(p.queda-p.enNc));
    return p;
  });
  if(!_ncRpProds.length){_klVacio(cont,'Este remito no tiene productos cargados.');cont._tecFin=null;return;}
  if(sel==null){const k=cont._kl;sel=k?k.sel:0;}
  _klArmar(cont,_ncRpProds.map(p=>({dis:p.libre<=0,html:`
    <span style="flex:1"><b>${esc(p.nom)}</b></span>
    <span style="font-size:12px;color:var(--txt2)">vendido ${fmtN(p.vendido,2)} ${esc(p.un)}${p.devuelto?' · devuelto antes '+fmtN(p.devuelto,2):''}${p.enNc?' · en esta NC '+fmtN(p.enNc,2):''}</span>
    <span style="min-width:96px;text-align:right">queda <b>${fmtN(p.libre,2)}</b></span>
    <span style="min-width:120px;text-align:right;font-weight:700">${fmt(p.neto)}${p.dto?` <span style="font-size:10px;font-weight:400">(−${fmtN(p.dto,1)}%)</span>`:''}</span>`})),
    sel,i=>_ncElegirProdRemito(i),e=>{
      if(e.key==='t'||e.key==='T'){_ncDevolverTodo();return true;}
      if(e.key==='Tab'&&!e.shiftKey){_ncFinProductos();return true;}
      return false;
    });
  cont._tecFin=()=>_ncVolverARemitos();
}
function _ncFocoProductos(){const c=_ncEl('nc-rp-lista');if(c&&c._kl)c.focus();else _ncFinProductos();}
function _ncElegirProdRemito(i){
  const p=_ncRpProds[i];if(!p||p.libre<=0)return;
  _ncRpSel=p;
  const carga=_ncEl('nc-rp-carga');carga.style.display='flex';
  _ncEl('nc-rp-nom').textContent=p.nom;
  _ncEl('nc-rp-info').innerHTML=`Precio cobrado en ${_remNum(_ncRemSel.id)}: <b>${fmt(p.neto)}</b>${p.dto?` (lista ${fmt(p.precio_lista)} − ${fmtN(p.dto,1)}%)`:''} · se pueden devolver hasta <b>${fmtN(p.libre,2)} ${esc(p.un)}</b>`;
  const c=_ncEl('nc-rp-cant');
  c.max=p.libre;c.value=p.esPeso?p.libre:Math.min(1,p.libre);
  c._tecFin=()=>{_ncRpSel=null;carga.style.display='none';_ncFocoProductos();};
  _ncIrA(c);
}
function _ncRpCantKey(e){
  if(e.key!=='Enter')return;
  e.preventDefault();e.stopPropagation();
  _ncAgregarDeRemito();
}
function _ncSumarItemRemito(p,cant){
  const rid=_ncRemSel.id;
  const ex=_ncItems.find(it=>String(it.id)===String(p.id)&&String(it.remito_origen_id)===String(rid));
  if(ex)ex.cant=_r3(ex.cant+cant);
  else _ncItems.push({id:p.id,nom:p.nom,un:p.un,cant,precio:p.neto,precio_lista:p.precio_lista,dto:p.dto,iva:p.iva,esPeso:p.esPeso,remito_origen_id:rid});
}
function _ncAgregarDeRemito(){
  const p=_ncRpSel;if(!p||!_ncRemSel)return;
  const c=_ncEl('nc-rp-cant');
  const cant=_r3(parseFloat(c.value)||0);
  if(cant<=0){toast('Poné una cantidad mayor a 0','warn');_ncIrA(c);return;}
  if(cant>p.libre+1e-9){toast(`No se puede devolver más de lo vendido: quedan ${fmtN(p.libre,2)} ${p.un}`,'warn');c.value=p.libre;_ncIrA(c);return;}
  _ncSumarItemRemito(p,cant);
  _ncRpSel=null;_ncEl('nc-rp-carga').style.display='none';
  renderItemsNC();
  _ncRenderProdsRemito(_ncRpProds.indexOf(p));
  _ncFocoProductos();
}
function _ncDevolverTodo(){
  let n=0;
  _ncRpProds.forEach(p=>{if(p.libre>0){_ncSumarItemRemito(p,p.libre);n++;}});
  if(!n){toast('No queda nada por devolver en este remito','warn');return;}
  _ncRpSel=null;_ncEl('nc-rp-carga').style.display='none';
  renderItemsNC();_ncRenderProdsRemito();_ncFocoProductos();
  toast(`Se cargó todo lo que quedaba del remito (${n} producto${n===1?'':'s'})`);
}

// ─── Camino 2: sin factura (producto a mano) ────────────────────────────
function _ncCodKey(e){
  if(e.key==='F2'){e.preventDefault();abrirBuscadorPro('nc');return;}
  if(e.key!=='Enter'&&!(e.key==='Tab'&&!e.shiftKey))return;
  e.preventDefault();
  if(e.target.value.trim())buscarPorCodigoNC();else _ncIrA('nc-pro-q');
}
function _ncProQKey(e){
  if(e.key==='F2'){e.preventDefault();abrirBuscadorPro('nc');return;}
  if(e.key!=='Enter')return;   // con la lista abierta, Enter lo maneja la lista (teclado.js)
  e.preventDefault();
  if(!e.target.value.trim()){_ncFinProductos();return;}   // vacío: terminó de cargar productos
  if(_ncProTemp)_ncIrA('nc-cant');
}
function _ncCantKey(e){
  if(e.key!=='Enter')return;
  e.preventDefault();e.stopPropagation();
  if(e.ctrlKey){_ncAgregarYSeguir();return;}
  _ncIrA('nc-precio');
}
function _ncPrecioKey(e){
  if(e.key==='Home'){   // Inicio: usar el último precio cobrado de la lista
    const h=document.querySelector('#nc-historial-precio [data-precio]');
    if(h){e.preventDefault();e.stopPropagation();h.click();_ncIrA('nc-precio');}
    return;
  }
  if(e.key!=='Enter')return;
  e.preventDefault();e.stopPropagation();
  _ncAgregarYSeguir();
}
function _ncAgregarYSeguir(){
  if(!_ncProTemp&&!(_ncEl('nc-pro-q').value||'').trim()){toast('Elegí un producto (código o nombre) antes de agregarlo','warn');_ncIrA('nc-cod');return;}
  if(agregarItemNC()===false)return;
  _ncIrA('nc-cod');
}
function buscarPorCodigoNC(){
  const cod=(_ncEl('nc-cod').value||'').trim();
  if(!cod)return;
  const prod=_productos.find(p=>String(p.codigo).trim()===cod);
  if(prod){
    selProNC(prod.id);
    _ncEl('nc-cod').style.borderColor='var(--P)';
    _ncIrA('nc-cant');
  } else {
    _ncEl('nc-cod').style.borderColor='var(--D)';
  }
}
function dropProNC(){
  const q=(_ncEl('nc-pro-q').value||'').toLowerCase();
  const drop=_ncEl('nc-pro-drop');
  if(q.length<1){drop.style.display='none';_ncProTemp=null;return;}
  const m=_productos.filter(p=>(p.nombre||'').toLowerCase().includes(q)||(p.codigo||'').toString().includes(q));
  drop.innerHTML=m.map(p=>`<div onmousedown="selProNC(${p.id})"><strong>${esc(p.nombre)}</strong> <span style="color:var(--txt2);font-size:11px">${fmt(p.precio)} · stock:${p.stock||0} ${p.unidad||''}</span></div>`).join('');
  drop.style.display=m.length?'block':'none';
}
// Últimos precios COBRADOS (netos de descuento) de ese producto a ese cliente.
function _mostrarHistorialNC(prodId,cliId){
  const sec=_ncEl('nc-historial-precio');if(!sec)return;
  if(!cliId||!prodId){sec.style.display='none';return;}
  const hist=[];
  _ncRemitosCliente(cliId).forEach(r=>{
    const it=_remItems(r).find(x=>String(x.id)===String(prodId));
    if(it)hist.push({fecha:r.fecha,remito_id:r.id,neto:_ncNetoUnit(it),lista:parseFloat(it.precio)||0,dto:parseFloat(it.dto)||0,cant:_ncCantVendida(it),un:it.un||''});
  });
  if(!hist.length){sec.style.display='none';return;}
  sec.style.display='block';
  sec.innerHTML=`<div style="font-size:11px;font-weight:600;color:var(--txt2);text-transform:uppercase;margin-bottom:6px">Últimos remitos con este producto (precio cobrado) · Inicio = usar el primero</div>`+
    hist.slice(0,5).map(h=>`<div data-precio="${h.neto}" style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;background:var(--bg);border-radius:6px;margin-bottom:4px;cursor:pointer"
      onclick="_ncEl('nc-precio').value='${h.neto}';this.parentNode.querySelectorAll('[data-precio]').forEach(d=>d.style.background='var(--bg)');this.style.background='var(--PL)'">
      <span style="font-size:12px">${_remNum(h.remito_id)} · ${_fFecha(h.fecha)} · ${fmtN(h.cant,2)} ${esc(h.un)}</span>
      <span style="font-size:13px;font-weight:700;color:var(--PD)">${fmt(h.neto)}${h.dto?` <span style="font-size:10px;font-weight:400;color:var(--txt2)">(${fmt(h.lista)} − ${fmtN(h.dto,1)}%)</span>`:''} <span style="font-size:10px;color:var(--txt2)">👆 usar</span></span>
    </div>`).join('');
}
function selProNC(id){
  _ncProTemp=_productos.find(x=>x.id===id);if(!_ncProTemp)return;
  _ncEl('nc-pro-q').value=_ncProTemp.nombre;
  _ncEl('nc-pro-drop').style.display='none';
  const cp=_ncEl('nc-cod');if(cp){cp.value=_ncProTemp.codigo||_ncProTemp.id;cp.style.borderColor='var(--P)';}
  // Precio por defecto: el último que se le cobró a este cliente, neto de descuento.
  const cid=_ncCliId();
  const u=cid?_ncUltimoPrecio(cid,id):null;
  const aviso=_ncEl('nc-precio-aviso');
  _ncPrecioOrigen=u?u.remito.id:null;
  if(u){
    _ncEl('nc-precio').value=u.neto;
    aviso.className='nc-aviso';
    aviso.innerHTML=`Precio cobrado en el último remito ${_remNum(u.remito.id)} (${_fFecha(u.remito.fecha)}): <b>${fmt(u.neto)}</b>${u.dto?` = ${fmt(u.precio_lista)} − ${fmtN(u.dto,1)}%`:''}`;
  } else {
    _ncEl('nc-precio').value=_ncProTemp.precio||0;
    aviso.className='nc-aviso warn';
    aviso.innerHTML=cid
      ?`⚠️ A este cliente nunca se le vendió este producto: se usa el <b>precio actual</b> (${fmt(_ncProTemp.precio||0)}). Revisalo antes de grabar.`
      :`⚠️ Elegí el cliente para buscar el precio cobrado. Por ahora va el precio actual (${fmt(_ncProTemp.precio||0)}).`;
  }
  aviso.style.display='block';
  _mostrarHistorialNC(id,cid);
}
function agregarItemNC(){
  if(!_ncProTemp){const q=(_ncEl('nc-pro-q').value||'').toLowerCase();if(q){const p=_productos.find(p=>(p.nombre||'').toLowerCase().includes(q));if(p)selProNC(p.id);}}
  if(!_ncProTemp){toast('Elegí un producto','warn');return false;}
  const cant=_r3(parseFloat(_ncEl('nc-cant').value)||0);
  if(cant<=0){toast('Poné una cantidad mayor a 0','warn');_ncIrA('nc-cant');return false;}
  const precio=parseFloat(_ncEl('nc-precio').value)||0;
  const ex=_ncItems.find(i=>i.id===_ncProTemp.id&&i.remito_origen_id==null&&i.precio===precio);
  if(ex){ex.cant=_r3(ex.cant+cant);}
  else{_ncItems.push({id:_ncProTemp.id,nom:_ncProTemp.nombre,un:_ncProTemp.unidad||'',cant,precio,
    precio_lista:_ncProTemp.precio||0,iva:_ncProTemp.iva||21,remito_origen_id:null,precio_de_remito:_ncPrecioOrigen});}
  _ncProTemp=null;_ncPrecioOrigen=null;
  _ncEl('nc-pro-q').value='';
  _ncEl('nc-cant').value='1';
  _ncEl('nc-precio').value='0';
  const _ncc=_ncEl('nc-cod');if(_ncc){_ncc.value='';_ncc.style.borderColor='';}
  const av=_ncEl('nc-precio-aviso');if(av)av.style.display='none';
  const h=_ncEl('nc-historial-precio');if(h)h.style.display='none';
  renderItemsNC();
  return true;
}
// Imputación opcional contra un remito pendiente (solo sin factura).
function _ncRenderImputacion(){
  const wrap=_ncEl('nc-imputacion-wrap'),cont=_ncEl('nc-imp-lista');if(!wrap||!cont)return;
  const cid=_ncCliId();
  const pend=cid?_ncRemitosCliente(cid).filter(r=>!r.cobrado):[];
  if(_ncModo!=='producto'||!pend.length){wrap.style.display='none';_ncImputar=null;_klVacio(cont,'');return;}
  wrap.style.display='block';
  if(_ncImputar&&!pend.some(r=>r.id===_ncImputar))_ncImputar=null;
  const ops=[{id:null,html:'<span style="flex:1">Sin imputar</span>'}].concat(pend.map(r=>({id:r.id,
    html:`<b style="min-width:62px">${_remNum(r.id)}</b><span style="flex:1">${_fFecha(r.fecha)}</span><span style="color:var(--D);font-weight:600">debe ${fmt(_ncSaldoRem(r))}</span>`})));
  const sel=Math.max(0,ops.findIndex(o=>o.id===_ncImputar));
  _klArmar(cont,ops.map((o,i)=>({html:`<span style="width:16px">${i===sel?'✓':''}</span>`+o.html})),sel,i=>{
    _ncImputar=ops[i].id;_ncRenderImputacion();_ncIrA(_ncVisible('nc-importe')?'nc-importe':'nc-obs-m');
  });
}

// ─── Renglones de la nota de crédito ────────────────────────────────────
function _ncMaxItem(it){
  if(it.remito_origen_id==null)return Infinity;
  const r=(_remitos||[]).find(x=>x.id===it.remito_origen_id);
  const p=r&&_ncProductosRemito(r).find(x=>String(x.id)===String(it.id));
  if(!p)return it.cant;
  const otros=_ncItems.filter(o=>o!==it&&String(o.id)===String(it.id)&&String(o.remito_origen_id)===String(it.remito_origen_id)).reduce((a,o)=>a+o.cant,0);
  return Math.max(0,_r3(p.queda-otros));
}
function _ncEditarCant(i,v){
  const it=_ncItems[i];if(!it)return;
  let c=_r3(parseFloat(v)||0);
  if(c<=0){_ncQuitar(i);return;}
  const max=_ncMaxItem(it);
  if(c>max+1e-9){toast(`No se puede devolver más de lo vendido: máximo ${fmtN(max,2)} ${it.un}`,'warn');c=max;}
  it.cant=c;renderItemsNC();
  if(_ncModo==='factura'&&_ncRemSel)_ncRenderProdsRemito();
}
function _ncQuitar(i){
  _ncItems.splice(i,1);renderItemsNC();
  if(_ncModo==='factura'&&_ncRemSel)_ncRenderProdsRemito();
}
function renderItemsNC(){
  const el=_ncEl('nc-items-lista');
  const tb=_ncEl('nc-totbar');
  if(!el||!tb)return;
  if(!_ncItems.length){el.innerHTML='';tb.style.display='none';return;}
  let tot=0;
  el.innerHTML=_ncItems.map((it,i)=>{
    const subtot=it.precio*it.cant;tot+=subtot;
    return `<div class="pitem">
      <span class="pnom">${esc(it.nom)}${it.remito_origen_id!=null?` <span style="font-size:11px;color:var(--txt2)">· ${_remNum(it.remito_origen_id)}</span>`:' <span style="font-size:11px;color:var(--W)">· sin factura</span>'}</span>
      <input type="number" value="${it.cant}" min="0" step="0.01" onchange="_ncEditarCant(${i},this.value)" style="width:70px">
      <span style="color:var(--txt2);font-size:11px">${esc(it.un||'')} × ${fmt(it.precio)}</span>
      <span class="ptot">${fmt(subtot)}</span>
      <button class="btn D sm" onclick="_ncQuitar(${i})" title="Quitar">🗑</button>
    </div>`;
  }).join('');
  tb.style.display='flex';
  const totalEl=_ncEl('nc-total-show');
  if(totalEl)totalEl.textContent=fmt(Math.round(tot*100)/100);
}

// ─── Abrir ──────────────────────────────────────────────────────────────
// opts: {clienteId, remitoId} para entrar con el remito ya elegido (desde
// Rendición o Cobranza), o {clienteId, remitos:[...]} para mostrar solo esos.
function abrirNC(opts){
  opts=opts||{};
  _ncItems=[];_ncProTemp=null;_ncRemSel=null;_ncRpSel=null;_ncRpProds=[];_ncPrecioOrigen=null;_ncImputar=null;
  ['nc-cli-q','nc-pro-q','nc-obs-m','nc-num-rep'].forEach(id=>{const el=_ncEl(id);if(el)el.value='';});
  ['nc-cli-id','nc-cli-cod','nc-cod'].forEach(id=>{const el=_ncEl(id);if(el){el.value='';el.style.borderColor='';}});
  const set=(id,v)=>{const el=_ncEl(id);if(el)el.value=v;};
  set('nc-cant','1');set('nc-precio','0');set('nc-motivo','devolucion');set('nc-importe','0');set('nc-fecha-m',hoyLocal());
  ['nc-historial-precio','nc-precio-aviso','nc-rp-carga'].forEach(id=>{const el=_ncEl(id);if(el)el.style.display='none';});
  ncSetModo('factura');
  toggleNCItems();
  _ncEl('m-nc').classList.add('on');
  _ncEl('m-nc').querySelector('.mb').scrollTop=0;
  if(opts.clienteId){
    selCliNC(opts.clienteId);
    if(opts.remitoId)_ncElegirRemito(opts.remitoId);
    else if(opts.remitos)_ncMostrarRemitos(opts.remitos);
  }
  setTimeout(()=>{
    if(opts.remitoId)_ncFocoProductos();
    else if(opts.clienteId)_ncFocoRemitos();
    else _ncIrA('nc-cli-cod');
  },80);
}
// Desde Rendición: el remito de ese cliente en ese reparto ya elegido.
function abrirNCDesdeRendicion(cid,fecha){
  const rems=_ncRemitosCliente(cid).filter(r=>r.fecha===fecha);
  abrirNC({clienteId:cid,remitoId:rems.length===1?rems[0].id:null,remitos:rems.length>1?rems:null});
}

// ─── Grabar ─────────────────────────────────────────────────────────────
async function guardarNC(){
  const cid=_ncEl('nc-cli-id').value;
  if(!cid){alert('Seleccioná un cliente');return;}
  const motivo=_ncEl('nc-motivo').value;
  const c=_clientes.find(x=>x.id==cid);
  const remito_id=_ncModo==='factura'?(_ncRemSel?.id||null):(_ncImputar||null);
  if(_ncModo==='factura'&&!remito_id){alert('Elegí el remito de la devolución (o usá "Sin factura")');return;}
  let imp=0;
  if(motivo==='devolucion'){
    if(!_ncItems.length){alert('Agregá al menos un producto a devolver');return;}
    // Control final: ningún renglón puede pasar de lo vendido menos lo ya devuelto.
    for(const it of _ncItems){
      const max=_ncMaxItem(it);
      if(it.cant>max+1e-9){alert(`${it.nom}: se pueden devolver como máximo ${fmtN(max,2)} ${it.un||''} de ${_remNum(it.remito_origen_id)}.`);return;}
    }
    imp=_ncItems.reduce((a,it)=>a+it.precio*it.cant,0);
  } else {
    imp=parseFloat(_ncEl('nc-importe')?.value)||0;
    if(imp<=0){alert('Ingresá un importe');return;}
  }
  imp=Math.round(imp*100)/100;

  const {data:nc,error}=await sb.from('notas_credito').insert({
    cliente_id:parseInt(cid),cliente:c?.nombre||'?',
    fecha:_ncEl('nc-fecha-m').value,
    motivo,importe:imp,
    items:motivo==='devolucion'?_ncItems:null,
    observaciones:_ncEl('nc-obs-m').value,
    remito_id:remito_id
  }).select().single();
  if(error){alert('Error: '+error.message);return;}

  // Saldo del cliente: sin tope en 0. Si lo devuelto supera lo que debía
  // (ej. el remito ya estaba cobrado), la diferencia queda como saldo a favor.
  const saldoNuevo=c?Math.round(((c.saldo||0)-imp)*100)/100:0;
  if(c){await sb.from('clientes').update({saldo:saldoNuevo}).eq('id',c.id);}

  // Remito: baja lo que queda por cobrar de ese remito.
  if(remito_id){
    const rem=_remitos.find(r=>r.id===remito_id);
    if(rem){
      const nuevoSaldo=Math.max(0,Math.round((_ncSaldoRem(rem)-imp)*100)/100);
      await sb.from('remitos').update({saldo_pendiente:nuevoSaldo,cobrado:nuevoSaldo<=0}).eq('id',remito_id);
    }
  }

  // Devolución: vuelve el stock.
  if(motivo==='devolucion'){
    for(const it of _ncItems){
      const prod=_productos.find(p=>p.id===it.id);
      if(prod){
        await sb.from('productos').update({stock:(prod.stock||0)+it.cant}).eq('id',prod.id);
      }
    }
  }

  cerrar('m-nc');
  await Promise.all([cargarClientes(),cargarProductos(),cargarNCs(),cargarRemitos()]);
  renderCC();renderDash();actualizarDeuda();renderNCs();renderProductos();renderRemitos();
  // Si se cargó desde Cobranza, refrescar las facturas pendientes de ese cliente.
  if(document.getElementById('cob-cli-id')?.value==String(cid)&&typeof selCliCob==='function')selCliCob(parseInt(cid));
  alert(`✅ Nota de crédito emitida por ${fmt(imp)}.\nSaldo de ${c?.nombre} actualizado${saldoNuevo<0?` (queda ${fmt(-saldoNuevo)} a favor del cliente)`:''}.${remito_id?' Imputada contra '+_remNum(remito_id)+'.':''}${motivo==='devolucion'?' Stock actualizado.':''}`);
  return nc.id;
}

function verNCDetalle(id){
  const n=_ncs.find(x=>x.id===id);if(!n)return;
  const esND=(n.motivo||'').startsWith('ND:');
  const motivoTxt=esND?n.motivo.replace('ND:',''):n.motivo;
  const body=`
    <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:13px;margin-bottom:10px">
      <span>Motivo: <b>${esc(motivoTxt)||'—'}</b></span>
      ${n.remito_id?`<span>Vinculada a: <b>R-${String(n.remito_id).padStart(4,'0')}</b></span>`:''}
    </div>
    ${n.observaciones?`<div style="font-size:12px;color:var(--txt2);margin-bottom:8px">Obs: ${esc(n.observaciones)}</div>`:''}
    <div style="text-align:right;font-size:16px;font-weight:700;color:var(--PD);border-top:2px solid var(--brd);padding-top:10px">Importe: ${fmt(Math.abs(n.importe))}</div>
  `;
  popupDetalle((esND?'ND-':'NC-')+String(n.id).padStart(4,'0'),`${esc(n.cliente||'')} · ${n.fecha}`,body);
}

function imprimirNC(id){
  const n=_ncs.find(x=>x.id===id);if(!n)return;
  const esND=(n.motivo||'').startsWith('ND:');
  const nro=(esND?'ND-':'NC-')+String(n.id).padStart(4,'0');
  const motivoTxt=esND?n.motivo.replace('ND:',''):n.motivo;
  const filasItems=(n.items||[]).map(it=>`<tr><td style="padding:4px 6px;border-bottom:1px solid #eee">${esc(it.nom)}</td><td style="padding:4px 6px;border-bottom:1px solid #eee;text-align:center">${it.cant}</td><td style="padding:4px 6px;border-bottom:1px solid #eee;text-align:right">${fmt(it.precio)}</td></tr>`).join('');
  const w=window.open('','_blank');
  w.document.write(`<!DOCTYPE html><html><head><title>${nro}</title>
  <style>
    body{font-family:Arial,sans-serif;padding:30px;color:#000;max-width:500px;margin:0 auto}
    .titulo{text-align:center;border-bottom:2px solid #000;padding-bottom:10px;margin-bottom:16px}
    .empresa{font-size:18px;font-weight:bold}
    .nro{font-size:14px;color:#555}
    .row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #eee;font-size:13px}
    .row.total{font-weight:bold;font-size:15px;border-top:2px solid #000;border-bottom:none;margin-top:8px;padding-top:8px}
    @media print{button{display:none}}
  </style></head><body>
  <div class="titulo">
    <div class="empresa"> DISTRIBUIDORA LILA</div>
    <div class="nro">${esND?'NOTA DE DÉBITO':'NOTA DE CRÉDITO'} ${nro}</div>
  </div>
  <div class="row"><span><b>Fecha:</b></span><span>${n.fecha||'—'}</span></div>
  <div class="row"><span><b>Cliente:</b></span><span>${esc(n.cliente||'—')}</span></div>
  <div class="row"><span><b>Motivo:</b></span><span>${esc(motivoTxt)||'—'}</span></div>
  ${n.remito_id?`<div class="row"><span><b>Factura vinculada:</b></span><span>R-${String(n.remito_id).padStart(4,'0')}</span></div>`:''}
  ${filasItems?`<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px"><thead><tr><th style="text-align:left;padding:4px 6px;border-bottom:1px solid #000">Producto</th><th style="padding:4px 6px;border-bottom:1px solid #000">Cant.</th><th style="text-align:right;padding:4px 6px;border-bottom:1px solid #000">Precio</th></tr></thead><tbody>${filasItems}</tbody></table>`:''}
  <div class="row total"><span>IMPORTE</span><span>${fmt(Math.abs(n.importe))}</span></div>
  ${n.observaciones?`<div style="font-size:12px;color:#555;margin-top:8px">Obs: ${esc(n.observaciones)}</div>`:''}
  <div style="text-align:center;margin-top:16px"><button onclick="window.print()" style="padding:8px 20px;background:#1a7a52;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:14px">🖨️ Imprimir</button></div>
  </body></html>`);
  w.document.close();
}

function renderNCs(){
  const tbody=document.getElementById('nc-tbody');if(!tbody)return;
  const q=(document.getElementById('nc-q')?.value||'').toLowerCase();
  const data=_ncs.filter(n=>!q||(n.cliente||'').toLowerCase().includes(q)||(n.motivo||'').toLowerCase().includes(q)||(n.observaciones||'').toLowerCase().includes(q));
  if(!data.length){tbody.innerHTML=`<tr><td colspan="7"><div class="empty">${_ncs.length?'Sin resultados':'Sin notas de crédito'}</div></td></tr>`;return;}
  tbody.innerHTML=data.map(n=>`<tr data-nc-id="${n.id}">
    <td style="font-weight:600;color:var(--A)">NC-${String(n.id).padStart(4,'0')}</td>
    <td>${n.fecha}</td><td style="font-weight:500">${esc(n.cliente)}</td>
    <td><span class="b ${esc(n.motivo==='devolucion'?'bW':'bA')}">${esc(n.motivo||'')}</span></td>
    <td style="font-weight:600;color:var(--D)">${fmt(n.importe)}</td>
    <td>${esc(n.observaciones||'—')}</td>
    <td><button class="btn sm" onclick="imprimirNC(${n.id})" title="Imprimir">🖨</button></td>
  </tr>`).join('');
}

// ─── NOTA DE DÉBITO ─────────────────────────────────────────────────────
function abrirND(){
  ['nd-cli-q','nd-obs'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  ['nd-cli-id','nd-cli-cod'].forEach(id=>{const el=document.getElementById(id);if(el){el.value='';el.style.borderColor='';}});
  const imp=document.getElementById('nd-importe');if(imp)imp.value='';
  const fecha=document.getElementById('nd-fecha');if(fecha)fecha.value=hoyLocal();
  const motivo=document.getElementById('nd-motivo');if(motivo)motivo.value='interes';
  const saldo=document.getElementById('nd-cli-saldo');if(saldo)saldo.textContent='—';
  document.getElementById('m-nd').classList.add('on');
  setTimeout(()=>document.getElementById('nd-cli-cod')?.focus(),100);
}

function dropCliND(){
  const q=(document.getElementById('nd-cli-q')?.value||'').toLowerCase();
  const drop=document.getElementById('nd-cli-drop');if(!drop)return;
  if(q.length<1){drop.style.display='none';return;}
  const m=_clientes.filter(c=>(c.nombre||'').toLowerCase().includes(q));
  drop.innerHTML=m.map(c=>`<div onmousedown="selCliND(${c.id})"><strong>${esc(c.nombre)}</strong> <span style="color:var(--txt2);font-size:11px">Saldo: ${fmt(c.saldo)}</span></div>`).join('');
  drop.style.display=m.length?'block':'none';
}

function selCliND(id){
  const c=_clientes.find(x=>x.id===id);if(!c)return;
  document.getElementById('nd-cli-id').value=id;
  document.getElementById('nd-cli-q').value=c.nombre;
  document.getElementById('nd-cli-drop').style.display='none';
  const cod=document.getElementById('nd-cli-cod');if(cod){cod.value=c.codigo||c.id||'';cod.style.borderColor='var(--P)';}
  const saldo=document.getElementById('nd-cli-saldo');
  if(saldo)saldo.textContent=fmt(c.saldo||0);
  setTimeout(()=>document.getElementById('nd-importe')?.focus(),50);
}

async function guardarND(){
  const cid=document.getElementById('nd-cli-id').value;
  if(!cid){alert('Seleccioná un cliente');return;}
  const imp=parseFloat(document.getElementById('nd-importe')?.value)||0;
  if(imp<=0){alert('Ingresá un importe mayor a cero');return;}
  const c=_clientes.find(x=>x.id==cid);
  const motivo=document.getElementById('nd-motivo').value;

  const {data:nd,error}=await sb.from('notas_credito').insert({
    cliente_id:parseInt(cid),cliente:c?.nombre||'?',
    fecha:document.getElementById('nd-fecha').value,
    motivo:'ND:'+motivo,importe:-imp, // importe negativo = ND
    observaciones:document.getElementById('nd-obs').value,
    remito_id:null
  }).select().single();
  if(error){alert('Error: '+error.message);return;}

  // Incrementar saldo del cliente
  if(c){await sb.from('clientes').update({saldo:(c.saldo||0)+imp}).eq('id',c.id);}

  cerrar('m-nd');
  await Promise.all([cargarClientes(),cargarNCs()]);
  renderCC();renderDash();actualizarDeuda();renderNCs();
  alert(`✅ Nota de débito emitida por ${fmt(imp)}.\nSaldo de ${c?.nombre} aumentado en ${fmt(imp)}.`);
  return nd.id;
}

// ─── FIN COBRO MÓVIL ───

// ─── PEDIDO MÓVIL (estilo Moviler) ───
let _pmCliId=null, _pmCarrito=[], _pmMarcaActual=null, _pmProdActual=null;
let _pmMarcaAbierta = null; // {marca, key, pref} - acordeón actualmente abierto
let _pmBusquedaTexto = '';

function renderVendedorHome(){
  const saludo = document.getElementById('vh-saludo');
  const fecha = document.getElementById('vh-fecha');
  const bloques = document.getElementById('vh-bloques');
  const comCard = document.getElementById('vh-comision-card');
  
  if (saludo) saludo.textContent = 'Hola, ' + (usuarioActual?.nombre || 'usuario') + '!';
  if (fecha) fecha.textContent = new Date().toLocaleDateString('es-AR', { 
    weekday: 'long', 
    day: 'numeric', 
    month: 'long', 
    year: 'numeric' 
  });
  
  // Guardar el HTML original de vendedor una sola vez
  if (!window._vhBloquesOriginal && bloques) {
    window._vhBloquesOriginal = bloques.innerHTML;
  }
  
  // Si es repartidor → NO mostrar comisión
  if (usuarioActual?.rol === 'repartidor') {
    if (bloques) {
      bloques.innerHTML = `
        <div style="background:#fff;border-radius:20px;padding:16px;box-shadow:0 2px 16px rgba(0,0,0,.07)">
          <div style="font-size:10px;font-weight:700;color:var(--txt2);text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;padding-left:2px">
            🚚 Reparto
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button onclick="go('hoja-ruta')"
              style="display:flex;align-items:center;gap:16px;width:100%;padding:20px 22px;background:#5b21b6;color:#fff;border:none;border-radius:14px;font-size:19px;font-weight:700;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 3px 10px rgba(91,33,182,.25)">
              <span style="font-size:28px;line-height:1"></span>
              <span>Mi ruta de hoy</span>
            </button>
            <button onclick="abrirNCMovil()"
              style="display:flex;align-items:center;gap:16px;width:100%;padding:20px 22px;background:var(--W);color:#fff;border:none;border-radius:14px;font-size:19px;font-weight:700;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 3px 10px rgba(234,88,12,.25)">
              <span style="font-size:28px;line-height:1"></span>
              <span>Registrar devolución</span>
            </button>
          </div>
        </div>
        <div style="background:#fff;border-radius:20px;padding:16px;box-shadow:0 2px 16px rgba(0,0,0,.07)">
          <div style="font-size:10px;font-weight:700;color:var(--txt2);text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;padding-left:2px">
            💰 Cobro
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button onclick="go('cobranza')"
              style="display:flex;align-items:center;gap:16px;width:100%;padding:20px 22px;background:#1a6fa8;color:#fff;border:none;border-radius:14px;font-size:19px;font-weight:700;cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 3px 10px rgba(26,111,168,.25)">
              <span style="font-size:28px;line-height:1"></span>
              <span>Registrar cobro</span>
            </button>
            <button onclick="irACuentaCorriente()"
              style="display:flex;align-items:center;gap:16px;width:100%;padding:16px 22px;background:var(--PL);color:var(--PD);border:none;border-radius:12px;font-size:16px;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent">
              <span style="font-size:22px;line-height:1"></span>
              <span>Cuenta corriente</span>
            </button>
            <button onclick="irAMisCobranzas()"
              style="display:flex;align-items:center;gap:16px;width:100%;padding:16px 22px;background:#ede9fe;color:#5b21b6;border:none;border-radius:12px;font-size:16px;font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent">
              <span style="font-size:22px;line-height:1"></span>
              <span>Mis cobranzas</span>
            </button>
          </div>
        </div>
      `;
    }
    
    // Ocultar comisión para repartidores
    if (comCard) {
      comCard.style.display = 'none';
      comCard.innerHTML = '';
    }
    return;
  }
  
  // Para vendedores: restaurar bloques originales y mostrar comisión
  if (bloques && window._vhBloquesOriginal) {
    bloques.innerHTML = window._vhBloquesOriginal;
  }
  
  // Mostrar comisión usando la función de tesoreria.js
  if (comCard) {
    comCard.style.display = 'block';
    // Llamar a la función que está en tesoreria.js
    if (typeof _renderComisionCard === 'function') {
      _renderComisionCard();
    } else {
      // Fallback: mostrar un placeholder
      comCard.innerHTML = `
        <div style="background:var(--bg2);border-radius:14px;padding:14px 16px;text-align:center">
          <div style="font-size:11px;color:var(--txt2);text-transform:uppercase">Comisión estimada del mes</div>
          <div style="font-size:24px;font-weight:700;color:var(--P)" id="vh-comision-monto">$0</div>
          <div style="font-size:11px;color:var(--txt2);margin-top:2px">Actualizado al día de hoy</div>
        </div>
      `;
    }
  }
}

function abrirPedidoMovil(origen){
  _pmOrigen = origen || null;

  // Si el panel fue reemplazado con innerHTML, restaurarlo primero
  const panel = document.getElementById('p-pedido-movil');
  if (panel && window._pmPanelOriginal && !document.getElementById('pm-cli-nombre')) {
    panel.innerHTML = window._pmPanelOriginal;
  }

  // Asegurar que el header (cliente + buscadores) esté visible. Si el usuario
  // venía del resumen de un pedido anterior, el header había quedado oculto
  // y sin esto arrancaría sin nombre de cliente ni buscador.
  const _pmHeaderRestore = document.getElementById('pm-header');
  if (_pmHeaderRestore) _pmHeaderRestore.style.display = '';
  
  // Resetear estado
  _pmCliId = null;
  _pmCarrito = [];
  _pmMarcaActual = null;
  _pmProdActual = null;
  _pmClientesZonaActual = [];
  _cobZonaInput = '';
  _pmMarcaAbierta = null;
  _pmVisitoGrilla = false;
  const _pmBtnProdHdr = document.getElementById('pm-btn-productos-header');
  if (_pmBtnProdHdr) _pmBtnProdHdr.style.display = 'none';
  _pmBusquedaTexto = '';
  const busqHdrInput = document.getElementById('pm-pro-busq-header');
  if (busqHdrInput) busqHdrInput.value = '';
  const busqHdrWrap = document.getElementById('pm-pro-busq-header-wrap');
  if (busqHdrWrap) busqHdrWrap.style.display = 'none';

  // Asegurar que el botón volver esté visible al entrar de nuevo al flujo
  const _pmBtnVolver = document.getElementById('pm-btn-volver-header');
  if (_pmBtnVolver) _pmBtnVolver.style.display = '';

  // Resetear vista de zona
  const _pmPasoZona = document.getElementById('pm-paso-zona');
  if (_pmPasoZona) _pmPasoZona.style.display = 'none';
  _pmZonaActual = null;
  
  go('pedido-movil');
  
  // ─── Limpiar paso de cliente ────────────────────────────────────────
  const nomEl = document.getElementById('pm-cli-nombre');
  const saldoEl = document.getElementById('pm-cli-saldo');
  const saldoWrap = document.getElementById('pm-cli-saldo-wrap');
  const pasoCliEl = document.getElementById('pm-paso-cliente');
  const pasoProdEl = document.getElementById('pm-paso-productos');
  const pasoResEl = document.getElementById('pm-paso-resumen');

  // Estado inicial: buscador clientes visible, productos oculto
  const cliBusq = document.getElementById('pm-cli-busq-wrap');
  const proBusq = document.getElementById('pm-pro-busq-wrap');
  if (cliBusq) cliBusq.style.display = 'block';
  if (proBusq) proBusq.style.display = 'none';

  
  if (nomEl) nomEl.textContent = 'Seleccioná un cliente';
  if (saldoEl) saldoEl.textContent = '';
  if (saldoWrap) saldoWrap.style.display = 'none';
  if (pasoCliEl) pasoCliEl.style.display = 'block';
  if (pasoProdEl) {
    pasoProdEl.style.display = 'none';
    pasoProdEl.classList.remove('on');
  }
  if (pasoResEl) pasoResEl.style.display = 'none';
  
  // ─── Limpiar elementos viejos (para compatibilidad) ────────────────
  const inputZona = document.getElementById('cobm-zona-input');
  if (inputZona) inputZona.value = '';
  const sugerencias = document.getElementById('cobm-zona-sugerencias');
  if (sugerencias) {
    sugerencias.style.display = 'none';
    sugerencias.innerHTML = '';
  }
  const clientesPorZona = document.getElementById('cobm-clientes-por-zona');
  if (clientesPorZona) {
    clientesPorZona.innerHTML = '';
    clientesPorZona.style.display = 'none';
  }
  const clientesRuta = document.getElementById('cobm-clientes-ruta-hoy');
  if (clientesRuta) {
    clientesRuta.innerHTML = '';
    clientesRuta.style.display = 'none';
  }
  
  // ─── Limpiar NUEVO buscador global y resultados ────────────────────
  const busqGlobal = document.getElementById('pm-cli-busq');
  if (busqGlobal) busqGlobal.value = '';
  const resultadosBusq = document.getElementById('pm-cli-resultados-busqueda');
  if (resultadosBusq) {
    resultadosBusq.style.display = 'none';
    resultadosBusq.innerHTML = '';
  }
  
  // ─── Renderizar acordeones de zonas ────────────────────────────────
  renderClientesPorZona();
  
  // ─── Actualizar carrito ─────────────────────────────────────────────
  actualizarCarritoBar();
  
  // Limpiar buscador de clientes (header)
  const busqCli = document.getElementById('pm-cli-busq');
  if (busqCli) busqCli.value = '';
  const resCli = document.getElementById('pm-cli-busq-resultados');
  if (resCli) { resCli.style.display = 'none'; resCli.innerHTML = ''; }

  // Swipe: deslizar a la derecha = volver un paso (Resumen→Productos→Cliente)
  initSwipePedidoMovil();
}

function pmBuscarPorCod(){const cod=(document.getElementById('pm-cli-cod')?.value||'').trim();if(!cod)return;const c=_clientes.find(x=>String(x.codigo||x.id)===cod);if(c){selClienteMovil(c.id);document.getElementById('pm-cli-cod').style.borderColor='var(--P)';}else{document.getElementById('pm-cli-cod').style.borderColor='var(--D)';}}

function buscarClienteMovil(){
  const q=(document.getElementById('pm-cli-q').value||'').toLowerCase();
  const zonaFil=document.getElementById('pm-cli-zon')?.value||'';
  const lista=document.getElementById('pm-cli-lista');
  if(q.length<1&&!zonaFil){lista.innerHTML='';return;}
  const m=_clientes.filter(c=>
    ((c.nombre||'').toLowerCase().includes(q)||String(c.codigo||c.id).includes(q))
    &&(!zonaFil||c.zona===zonaFil)
  ).slice(0,12);
  lista.innerHTML=m.map(c=>`
    <div onclick="selClienteMovil(${c.id})" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--brd);cursor:pointer;background:#fff;active:background:var(--PL)">
      <div>
        <div style="font-size:15px;font-weight:600">[${c.codigo||c.id}] ${esc(c.nombre.toUpperCase())}</div>
        <div style="font-size:12px;color:var(--txt2)">${esc(c.direccion||'')} ${esc(c.localidad||'')} · Tel: ${esc(c.telefono||'—')}</div>
      </div>
      <div style="text-align:right;min-width:80px">
        <div style="font-size:14px;font-weight:700;color:${(c.saldo||0)>0?'var(--D)':'var(--P)'}">${fmt(c.saldo||0)}</div>
        <div style="font-size:10px;color:var(--txt2)">saldo</div>
      </div>
    </div>`).join('');
}

function selClienteMovil(id){
  const c = _clientes.find(x => x.id === id);
  if (!c) {
    console.error('❌ Cliente no encontrado:', id);
    return;
  }

  _pmVisitoGrilla = false;

  // Si el usuario estaba armando un pedido para otro cliente, limpiar el carrito.
  // Evita que queden productos "colgados" del cliente anterior al cambiar.
  if (_pmCliId !== null && _pmCliId !== id && _pmCarrito.length > 0) {
    _pmCarrito = [];
    actualizarCarritoBar();
  }

  console.log('✅ Cliente seleccionado:', c.nombre);
  _pmCliId = id;

  // Ocultar buscadores (el de productos solo se ve en la grilla).
  const cliBusq = document.getElementById('pm-cli-busq-wrap');
  const proBusq = document.getElementById('pm-pro-busq-wrap');
  if (cliBusq) cliBusq.style.display = 'none';
  if (proBusq) proBusq.style.display = 'none';

  // Nombre del cliente en el header.
  const nombreEl = document.getElementById('pm-cli-nombre');
  if (nombreEl) {
    nombreEl.textContent = `[${c.codigo || c.id}] ${esc(c.nombre.toUpperCase())}`;
  }

  const detalleEl = document.getElementById('pm-cli-detalle');
  if (detalleEl) {
    detalleEl.textContent = `${esc(c.localidad || '')} · ${esc(c.telefono || '')}`;
  }

  const saldoEl = document.getElementById('pm-cli-saldo');
  const saldoWrap = document.getElementById('pm-cli-saldo-wrap');
  if (saldoEl) {
    saldoEl.textContent = fmt(c.saldo || 0);
    saldoEl.style.color = (c.saldo || 0) > 0 ? '#ffb3b3' : '#b3ffcc';
  }
  if (saldoWrap) {
    saldoWrap.style.display = 'block';
  }

  // Ocultar lista de clientes y buscador.
  const listaClientes = document.getElementById('pm-cli-lista');
  if (listaClientes) {
    listaClientes.innerHTML = '';
    listaClientes.style.display = 'none';
  }
  const buscador = document.getElementById('pm-cli-buscador');
  if (buscador) {
    buscador.style.display = 'none';
  }

  // Ocultar paso de cliente.
  const pasoCliente = document.getElementById('pm-paso-cliente');
  if (pasoCliente) {
    pasoCliente.style.display = 'none';
  }

  // Pre-cargar productos en background (sin bloquear) si no están, así la
  // grilla está lista cuando el usuario toque "+ Agregar productos".
  if (!_productos || !_productos.length) {
    cargarProductos();
  }

  // Ir a "Mi pedido" (pantalla principal del pedido). Antes se iba directo
  // a la grilla de productos; ahora se muestra primero "Mi pedido".
  mostrarResumenMovil();
}

function _mostrarPasoProductosMovil() {

  // Ocultar paso de zona si quedó abierto
  const pasoZona = document.getElementById('pm-paso-zona');
  if (pasoZona) pasoZona.style.display = 'none';
  
  // Forzar altura del contenedor scrollable
  const scrollable = document.querySelector('#p-pedido-movil > div:first-child + div');
  if (scrollable) {
    scrollable.style.display = 'flex';
    scrollable.style.flexDirection = 'column';
    scrollable.style.flex = '1 1 0';
    scrollable.style.minHeight = '0';
    scrollable.style.maxHeight = '100%';
    scrollable.style.overflow = 'hidden';
  }
  
  // MOSTRAR paso de productos
  const pasoProductos = document.getElementById('pm-paso-productos');
  if (pasoProductos) {
    pasoProductos.style.display = 'flex';
    pasoProductos.style.flexDirection = 'column';
    pasoProductos.style.flex = '1 1 0';
    pasoProductos.style.minHeight = '0';
    pasoProductos.style.maxHeight = '100%';
    pasoProductos.style.overflow = 'hidden';
    pasoProductos.classList.add('on');
  }

  //  Asegurar que el buscador esté vacío y oculto
  const input = document.getElementById('pm-pro-busq');
  const resultados = document.getElementById('pm-pro-busq-resultados');
  if (input) input.value = '';
  if (resultados) {
    resultados.style.display = 'none';
    resultados.innerHTML = '';
  }
  
  // Ocultar paso de resumen
  const pasoResumen = document.getElementById('pm-paso-resumen');
  if (pasoResumen) {
    pasoResumen.style.display = 'none';
    pasoResumen.classList.remove('on');
  }
  
  // Cargar marcas con doble requestAnimationFrame para asegurar renderizado
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      cargarMarcasMovil();
      
      const marcas = document.getElementById('pm-marcas-lista');
      if (marcas) {
        marcas.style.display = 'block';
        marcas.style.flex = '1 1 0';
        marcas.style.minHeight = '0';
        marcas.style.maxHeight = '100%';
        marcas.style.overflowY = 'auto';
        marcas.style.overflowX = 'hidden';
        marcas.style.visibility = 'visible';
        marcas.style.opacity = '1';
        
        // Forzar que el padre también tenga altura
        const parent = marcas.parentElement;
        if (parent) {
          parent.style.flex = '1 1 0';
          parent.style.minHeight = '0';
          parent.style.maxHeight = '100%';
          parent.style.overflow = 'hidden';
        }
      }
      
      console.log('✅ Marcas renderizadas, cantidad de productos:', _productos?.length || 0);
    });
  });

  // El paso de productos se retrocede con swipe (initSwipePedidoMovil).
  // Ocultamos el botón "← Volver" del header para dejarlo más limpio.
  const btnVolver = document.getElementById('pm-btn-volver-header');
  if (btnVolver) btnVolver.style.display = 'none';
}

async function verSaldoMovil(){
  const c=_clientes.find(x=>x.id===_pmCliId);if(!c)return;

  let modal=document.getElementById('pm-saldo-modal');
  if(!modal){
    modal=document.createElement('div');
    modal.id='pm-saldo-modal';
    modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:2000;display:flex;align-items:flex-end;justify-content:center';
    modal.onclick=function(e){if(e.target===modal)modal.remove();};
    document.body.appendChild(modal);
  }

  modal.innerHTML=`<div style="background:var(--bg);border-radius:16px 16px 0 0;width:100%;max-width:480px;max-height:85vh;overflow-y:auto">
    <div style="padding:14px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <div style="font-size:15px;font-weight:700;color:var(--PD)">${esc(c.nombre)}</div>
        <button onclick="document.getElementById('pm-saldo-modal').remove()" style="background:none;border:none;font-size:22px;cursor:pointer;color:var(--txt2)">✕</button>
      </div>
      <div style="background:var(--PL);border-radius:10px;padding:12px;margin-bottom:14px;text-align:center">
        <div style="font-size:11px;color:var(--PD);font-weight:600;text-transform:uppercase">Saldo actual</div>
        <div style="font-size:28px;font-weight:700;color:var(--PD)">${fmt(c.saldo||0)}</div>
      </div>
      <div style="font-size:12px;font-weight:600;color:var(--txt2);text-transform:uppercase;margin-bottom:8px">Últimos 2 meses</div>
      <div id="cc-movil-lista">Cargando...</div>
    </div>
    <div style="padding:0 14px 16px">
      <button onclick="document.getElementById('pm-saldo-modal').remove()" style="width:100%;padding:12px;background:var(--PD);color:#fff;border:none;border-radius:8px;font-size:14px;cursor:pointer">Cerrar</button>
    </div>
  </div>`;
  modal.style.display='flex';

  const desde=new Date();desde.setMonth(desde.getMonth()-2);
  const desdeStr=desde.toISOString().split('T')[0];

  const [{data:remitos},{data:cobros}]=await Promise.all([
    sb.from('remitos').select('fecha,total,numero,saldo_pendiente,cobrado').eq('cliente_id',c.id).gte('fecha',desdeStr).order('fecha',{ascending:false}).limit(40),
    sb.from('cobros').select('fecha,importe,forma').eq('cliente_id',c.id).gte('fecha',desdeStr).order('fecha',{ascending:false}).limit(40),
  ]);

  const movs=[
    ...(remitos||[]).map(r=>({fecha:r.fecha,tipo:'remito',desc:'Remito #'+(r.numero||r.id),importe:r.total,cobrado:r.cobrado})),
    ...(cobros||[]).map(co=>({fecha:co.fecha,tipo:'cobro',desc:'Cobro '+co.forma,importe:co.importe})),
  ].sort((a,b)=>b.fecha.localeCompare(a.fecha));

  const lista=document.getElementById('cc-movil-lista');
  if(!lista)return;
  if(!movs.length){
    lista.innerHTML='<div style="color:var(--txt2);text-align:center;padding:20px">Sin movimientos en los últimos 2 meses</div>';
    return;
  }
  lista.innerHTML=movs.map(m=>{
    const esCobro=m.tipo==='cobro';
    const color=esCobro?'var(--G)':'var(--D)';
    const signo=esCobro?'−':'+';
    const badge=!esCobro&&!m.cobrado?'<span style="font-size:10px;background:#fff3e0;color:#e65100;padding:2px 6px;border-radius:4px;margin-left:4px">pendiente</span>':
      (!esCobro?'<span style="font-size:10px;background:#e8f5e9;color:#2e7d32;padding:2px 6px;border-radius:4px;margin-left:4px">✓ cobrado</span>':''  );
    return `<div style="display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:0.5px solid var(--brd)">
      <div>
        <div style="font-size:14px;font-weight:600">${esc(m.desc)}${badge}</div>
        <div style="font-size:11px;color:var(--txt2)">${m.fecha}</div>
      </div>
      <div style="font-size:16px;font-weight:700;color:${color}">${signo}${fmt(m.importe)}</div>
    </div>`;
  }).join('');
}

// ── Catálogo móvil agrupado por marca (acordeón) ──
// Se usa igual al tomar el pedido y al editarlo, para que el vendedor vea
// siempre el mismo orden. Antes al editar se mostraba una lista plana en el
// orden crudo de la base, que se leía como desordenada.
function _pmMarcaDe(p){ return p.proveedor_nom||p.rubro||'OTROS'; }

// Items ya cargados: en edición son los del pedido; si no, el carrito nuevo.
function _pmItemsActuales(){ return _editPedMovil?_editPedMovil.items:_pmCarrito; }

function _pmRenderMarcas(cont, pref) {
  if (!cont) return;
  const items = _pmItemsActuales() || [];
  const marcas = [...new Set(_productos.filter(p => p.activo !== false).map(_pmMarcaDe).filter(Boolean))].sort();
  
  cont.innerHTML = marcas.map(m => {
    const key = m.replace(/[^a-zA-Z0-9]/g, '_');
    const enCarrito = items.filter(x => {
      const prod = _productos.find(p => p.id === x.id);
      return prod && _pmMarcaDe(prod) === m;
    });
    
    // Badge con ID para poder actualizarlo individualmente
    const badge = enCarrito.length > 0
      ? `<span id="${pref}-badge-${key}" style="background:var(--P);color:#fff;border-radius:12px;padding:2px 8px;font-size:11px;font-weight:700">${enCarrito.length} ✓</span>`
      : `<span id="${pref}-badge-${key}" style="display:none;background:var(--P);color:#fff;border-radius:12px;padding:2px 8px;font-size:11px;font-weight:700"></span>`;
    
    return `<div>
      <div onclick="toggleMarcaMovil('${m.replace(/'/g, "\\'")}', '${key}', '${pref}')" 
        style="display:flex;justify-content:space-between;align-items:center;padding:16px 14px;border-bottom:1px solid var(--brd);cursor:pointer;background:var(--P);color:#fff;">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:16px;font-weight:700">${m}</span>
          ${badge}
        </div>
        <span id="${pref}-chevron-${key}" style="color:#fff;font-size:20px;font-weight:300">›</span>
      </div>
      <div id="${pref}-prods-${key}" style="display:none;background:var(--bg2)"></div>
    </div>`;
  }).join('');
}

function cargarMarcasMovil(){
  _pmRenderMarcas(document.getElementById('pm-marcas-lista'),'pm');
}

function toggleMarcaMovil(marca, key, pref) {
  pref = pref || 'pm';
  const div = document.getElementById(pref + '-prods-' + key);
  const chev = document.getElementById(pref + '-chevron-' + key);
  if (!div) return;
  const open = div.style.display !== 'none';
  
  if (open) {
    // Cerrar
    div.style.display = 'none';
    if (chev) chev.textContent = '›';
    // Si esta era la marca abierta, limpiarla
    if (_pmMarcaAbierta && _pmMarcaAbierta.key === key && _pmMarcaAbierta.pref === pref) {
      _pmMarcaAbierta = null;
    }
  } else {
    // Abrir: renderizar productos y recordar marca abierta
    _pmRenderProductosEnAcordeon(marca, key, pref);
    div.style.display = 'block';
    if (chev) chev.textContent = '⌄';
    _pmMarcaAbierta = { marca, key, pref };
    div.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function abrirPopupMovil(prodId){
  const p=_productos.find(x=>x.id===prodId);if(!p)return;
  _pmProdActual=p;
  // En modo edición buscar en _editPedMovil.items; en modo nuevo en _pmCarrito
  const existente=_editPedMovil
    ? _editPedMovil.items.find(x=>x.id===prodId)
    : _pmCarrito.find(x=>x.id===prodId);
  document.getElementById('pm-popup-nombre').textContent=p.nombre;
  const _lpPrecioLista=_pmCliId?getPrecioParaCliente(p.id,_pmCliId):null;
  const _lpPrecioBase=p.precio||0;
  const _lpPrecioMostrar=_lpPrecioLista!=null?_lpPrecioLista:_lpPrecioBase;
  const _lpListaNom=_pmCliId&&getListaCliente(_pmCliId)?(_listasPrecios.find(l=>l.id==getListaCliente(_pmCliId))?.nombre||''):'';
  const _siPop=_stockInfo(p);
  document.getElementById('pm-popup-precio').innerHTML=fmt(_lpPrecioMostrar)+' <span style="color:var(--txt2)">'+(p.unidad||'')+'</span>'+(_lpListaNom?` <span style="font-size:11px;background:var(--PL);color:var(--PD);border-radius:4px;padding:1px 5px">${esc(_lpListaNom)}</span>`:'')+`<div style="font-size:13px;font-weight:${_siPop.peso};color:${_siPop.color};margin-top:4px">${_siPop.txt}</div>`;
  document.getElementById('pm-cant').value=existente?existente.cant:1;
  document.getElementById('pm-dto').value=existente?existente.dto:(p.descuento||0);
  // En modo edición ocultar el backdrop del sheet para evitar doble oscurecimiento
  if(_editPedMovil){
    const bd=document.getElementById('epm-backdrop');
    if(bd)bd.style.opacity='0';
  }
  document.getElementById('pm-popup-bg').style.display='flex';
  setTimeout(()=>document.getElementById('pm-cant').select(),50);
}

function cerrarPopupMovil(){
  document.getElementById('pm-popup-bg').style.display='none';
  _pmProdActual=null;
  // Restaurar backdrop del bottom sheet si estamos en modo edición
  if(_editPedMovil){
    const bd=document.getElementById('epm-backdrop');
    if(bd)bd.style.opacity='1';
  }
}

function pmCantidad(delta){
  const inp=document.getElementById('pm-cant');
  const v=Math.max(0,parseFloat(inp.value||0)+delta*0.5);
  inp.value=Math.round(v*10)/10;
}

function agregarAlCarrito(){
  if(!_pmProdActual) return;
  
  // Guardar referencia del producto ANTES de cerrar el popup
  const prodActual = _pmProdActual;
  const prodId = prodActual.id;
  
  const cant = parseFloat(document.getElementById('pm-cant').value) || 0;
  const dto = parseFloat(document.getElementById('pm-dto').value) || 0;
  const _ppLista = _pmCliId ? getPrecioParaCliente(prodId, _pmCliId) : null;
  const precio = _ppLista != null ? _ppLista : (prodActual?.precio || 0);

  if(_editPedMovil){
    // Modo edición
    cerrarPopupMovil();
    const idx = _editPedMovil.items.findIndex(x => x.id === prodId);
    if(cant <= 0){
      if(idx >= 0) _editPedMovil.items.splice(idx, 1);
    } else {
      const _precioLP = _pmCliId ? getPrecioParaCliente(prodId, _pmCliId) : null;
      const item = {
        id: prodId,
        nom: prodActual.nombre,
        un: prodActual.unidad || 'un',
        cant,
        precio: _precioLP != null ? _precioLP : (prodActual.precio || 0),
        dto,
        iva: prodActual.iva || 21
      };
      if(idx >= 0) _editPedMovil.items[idx] = item;
      else _editPedMovil.items.push(item);
    }
    const busq = document.getElementById('epm-busq');
    if(busq) busq.value = '';
    renderEditPedidoMovil();
    filtrarAgregarMovil();
    return;
  }

  // Modo nuevo pedido
  if(cant <= 0){
    _pmCarrito = _pmCarrito.filter(x => x.id !== prodId);
  } else {
    const neto = precio * cant * (1 - dto/100);
    const idx = _pmCarrito.findIndex(x => x.id === prodId);
    const item = {
      id: prodId,
      nom: prodActual.nombre,
      precio,
      cant,
      dto,
      un: prodActual.unidad || '',
      neto
    };
    if(idx >= 0) _pmCarrito[idx] = item;
    else _pmCarrito.push(item);
  }
  
  cerrarPopupMovil();
  actualizarCarritoBar();
  
  // ✅ Actualizar badge de la marca y re-renderizar el acordeón abierto
  // (usando prodId guardado, no _pmProdActual que ya es null)
  _pmActualizarBadgeMarca(prodId);
  if (_pmMarcaAbierta) {
    _pmRenderProductosEnAcordeon(_pmMarcaAbierta.marca, _pmMarcaAbierta.key, _pmMarcaAbierta.pref);
  }
}

function actualizarCarritoBar(){
  // La barra flotante con botones ya no existe: el resumen se abre
  // deslizando a la izquierda desde la lista de productos, y el botón
  // de confirmar vive en el footer sticky del resumen.
  // La función queda como no-op por compatibilidad: varias partes del
  // flujo la siguen llamando (agregarAlCarrito, limpiarCobMovil, etc.)
  // y no queremos tocar cada llamador.
}

function mostrarResumenMovil(){
  const pasoProd  = document.getElementById('pm-paso-productos');
  const pasoRes   = document.getElementById('pm-paso-resumen');
  const pasoCli   = document.getElementById('pm-paso-cliente');
  const pasoZona  = document.getElementById('pm-paso-zona');
  const header    = document.getElementById('pm-header');

  // Ocultar info del cliente y saldo: en la grilla no van
  const cliInfoHdr = document.getElementById('pm-cli-info-header');
  if (cliInfoHdr) cliInfoHdr.style.display = 'none';
  const saldoWrap = document.getElementById('pm-cli-saldo-wrap');
  if (saldoWrap) saldoWrap.style.display = 'none';

  // Ocultar todos los pasos que no son el resumen
  if (pasoCli)  pasoCli.style.display  = 'none';
  if (pasoZona) pasoZona.style.display = 'none';
  if (pasoProd) { pasoProd.style.display = 'none'; pasoProd.classList.remove('on'); }
  if (pasoRes)  pasoRes.style.display  = 'flex';
  const pasoInfo = document.getElementById('pm-paso-cliente-info');
  if (pasoInfo) pasoInfo.style.display = 'none';
  

  // Header visible con nombre + botón "+Productos" (sin buscadores)
  if (header) header.style.display = '';
  const cliBusq = document.getElementById('pm-cli-busq-wrap');
  if (cliBusq) cliBusq.style.display = 'none';
  const proBusq = document.getElementById('pm-pro-busq-wrap');
  if (proBusq) proBusq.style.display = 'none';
  const btnProdHdr = document.getElementById('pm-btn-productos-header');
  if (btnProdHdr) btnProdHdr.style.display = 'block';

  // Buscador de productos: visible en "Mi pedido", oculto en grilla y cliente
  const busqHdrWrap = document.getElementById('pm-pro-busq-header-wrap');
  if (busqHdrWrap) busqHdrWrap.style.display = 'flex';
  // Limpiar el input y el filtro al volver a "Mi pedido"
  _pmBusquedaTexto = '';
  const busqHdrInput = document.getElementById('pm-pro-busq-header');
  if (busqHdrInput) busqHdrInput.value = '';
  // Ocultar el buscador viejo de la grilla (ya no se usa)
  const proBusqViejo = document.getElementById('pm-pro-busq-wrap');
  if (proBusqViejo) proBusqViejo.style.display = 'none';

  const tot = _pmCarrito.reduce((a,x) => a + x.neto, 0);
  const hayItems = _pmCarrito.length > 0;

  const vacio      = document.getElementById('pm-resumen-vacio');
  const totalWrap  = document.getElementById('pm-resumen-total-wrap');
  const btnConfWrap = document.getElementById('pm-btn-confirmar-wrap');
  if (vacio)      vacio.style.display      = hayItems ? 'none' : 'block';
  if (totalWrap)  totalWrap.style.display  = hayItems ? 'block' : 'none';
  if (btnConfWrap) btnConfWrap.style.display = hayItems ? 'block' : 'none';

  const itemsEl = document.getElementById('pm-resumen-items');
  if (itemsEl) {
    itemsEl.innerHTML = hayItems ? _pmCarrito.map((x, index) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 0;border-bottom:1px solid var(--brd);">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:17px;">${esc(x.nom)}</div>
          <div style="color:var(--txt2);font-size:14px;margin-top:3px;">${x.cant} ${x.un} × ${fmt(x.precio)}${x.dto>0?' − '+x.dto+'%':''}</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
          <div style="font-weight:700;color:var(--PD);font-size:17px;">${fmt(x.neto)}</div>
          <button onclick="eliminarProductoResumen(${index})" 
            style="background:var(--DL);color:var(--D);border:none;border-radius:8px;width:42px;height:42px;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;"
            title="Eliminar producto">✕</button>
        </div>
      </div>
    `).join('') : '';
  }

  if (totalWrap) document.getElementById('pm-resumen-total').textContent = fmt(tot);
}

function eliminarProductoResumen(index) {
  _pmCarrito.splice(index, 1);
  actualizarCarritoBar();
  // Siempre nos quedamos en "Mi pedido", incluso si el carrito quedó vacío.
  mostrarResumenMovil();
}

function volverProductosMovil(){
  const pasoProd = document.getElementById('pm-paso-productos');
  const pasoRes  = document.getElementById('pm-paso-resumen');
  const header   = document.getElementById('pm-header');
  if (pasoProd) { pasoProd.style.display = 'flex'; pasoProd.classList.add('on'); }
  if (pasoRes)  pasoRes.style.display = 'none';
  if (header)   header.style.display = '';

  _pmVisitoGrilla = true;

  // Ocultar el buscador del header (solo va en "Mi pedido") y el +Productos
  const busqHdrWrap = document.getElementById('pm-pro-busq-header-wrap');
  if (busqHdrWrap) busqHdrWrap.style.display = 'none';
  const btnProdHdr = document.getElementById('pm-btn-productos-header');
  if (btnProdHdr) btnProdHdr.style.display = 'none';

  // Ocultar el buscador viejo de la grilla (ya no se usa)
  const proBusqViejo = document.getElementById('pm-pro-busq-wrap');
  if (proBusqViejo) proBusqViejo.style.display = 'none';

  // Resetear búsqueda al entrar: acá queremos ver los acordeones
  _pmBusquedaTexto = '';

  if (!_productos || !_productos.length) {
    const cont = document.getElementById('pm-marcas-lista');
    if (cont) cont.innerHTML = '<div style="padding:20px;text-align:center;color:var(--txt2)">Cargando productos...</div>';
    cargarProductos().then(() => _pmRenderGrillaProductos());
  } else {
    _pmRenderGrillaProductos();
  }
}

// Toma lo que el usuario escribió en el buscador del header, lo deja como
// filtro activo y navega a la grilla de productos mostrando los resultados.
function pmBuscarProductosHeader(){
  const input = document.getElementById('pm-pro-busq-header');
  const q = (input?.value || '').trim().toLowerCase();
  _pmBusquedaTexto = q;

  // Ir a la grilla (mismo destino que volverProductosMovil, sin tocar
  // _pmVisitoGrilla porque ya se setea al visitar la grilla normalmente).
  const pasoRes  = document.getElementById('pm-paso-resumen');
  const pasoProd = document.getElementById('pm-paso-productos');
  const header   = document.getElementById('pm-header');
  if (pasoRes)  pasoRes.style.display = 'none';
  if (pasoProd) { pasoProd.style.display = 'flex'; pasoProd.classList.add('on'); }
  if (header)   header.style.display = '';
  _pmVisitoGrilla = true;

  // Ocultar el buscador del header y el +Productos (estamos en la grilla)
  const busqHdrWrap = document.getElementById('pm-pro-busq-header-wrap');
  if (busqHdrWrap) busqHdrWrap.style.display = 'none';
  const btnProdHdr = document.getElementById('pm-btn-productos-header');
  if (btnProdHdr) btnProdHdr.style.display = 'none';

  // Ocultar el buscador viejo de la grilla si quedó visible
  const proBusqViejo = document.getElementById('pm-pro-busq-wrap');
  if (proBusqViejo) proBusqViejo.style.display = 'none';

  _pmRenderGrillaProductos();
}

// Renderiza el contenido de la grilla: si hay búsqueda activa (_pmBusquedaTexto
// no vacío) muestra la lista plana de coincidencias; si no, los acordeones
// por marca de siempre.
function _pmRenderGrillaProductos(){
  const cont = document.getElementById('pm-marcas-lista');
  if(!cont) return;

  const q = _pmBusquedaTexto;
  if(!q){
    cargarMarcasMovil();
    return;
  }

  const coincidencias = _productos.filter(p => p.activo !== false &&
    ((p.nombre||'').toLowerCase().includes(q) || String(p.codigo||'').includes(q))
  );

  if(!coincidencias.length){
    cont.innerHTML = '<div style="padding:30px 16px;text-align:center;color:var(--txt2);font-size:15px;">No hay productos que coincidan con la búsqueda</div>';
    return;
  }

  const items = _pmItemsActuales() || [];
  cont.innerHTML = coincidencias.map(p => {
    const enCarrito = items.find(x => x.id === p.id);
    const si = _stockInfo(p);
    return `<div onclick="abrirPopupMovil(${p.id})"
      style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--brd);cursor:pointer;background:${enCarrito?'var(--PL)':'#fff'}">
      <div style="flex:1;min-width:0;">
        <div style="font-size:15px;font-weight:${enCarrito?'700':'500'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.nombre)}</div>
        <div style="font-size:11px;color:var(--txt2);">${esc(p.proveedor_nom||'')} · Cód: ${esc(String(p.codigo||p.id))}</div>
        <div style="font-size:12px;color:${si.color};font-weight:${si.peso};">${si.txt}</div>
        ${enCarrito?`<div style="font-size:11px;color:var(--P);font-weight:600;">✓ ${enCarrito.cant} ${p.unidad||''} en pedido</div>`:''}
      </div>
      <div style="text-align:right;flex-shrink:0;margin-left:10px;">
        <div style="font-size:15px;font-weight:700;color:var(--PD);">${fmt(p.precio)}</div>
        <div style="font-size:10px;color:var(--txt2);">${p.unidad||''}</div>
      </div>
    </div>`;
  }).join('');
}

async function confirmarPedidoMovil(){
  if(!_pmCliId){alert('Seleccioná un cliente');return;}
  if(!_pmCarrito.length){alert('Agregá al menos un producto');return;}
  
  const c = _clientes.find(x => x.id === _pmCliId);
  const tot = _pmCarrito.reduce((a,x) => a + x.neto, 0);
  const items = _pmCarrito.map(x => ({
    id: x.id,
    nom: x.nom,
    precio: x.precio,
    cant: x.cant,
    dto: x.dto,
    un: x.un
  }));
  
  // Valores seguros (por si el resumen está cerrado)
  const visita = document.getElementById('pm-visita')?.value || 'pedido tomado';
  const obs = document.getElementById('pm-obs')?.value || '';
  
  const {error} = await sb.from('pedidos').insert({
    cliente_id: _pmCliId,
    cliente: c?.nombre || '?',
    localidad: c?.localidad || '',
    zona: c?.zona || '',
    vendedor: usuarioActual?.nombre || '',
    fecha: hoyLocal(),
    items,
    total: tot,
    estado: 'pendiente',
    visita,
    observaciones: obs
  });
  
  if(error){alert('Error: ' + error.message);return;}
  
  await cargarPedidos();
  renderDash();
  
  // Mostrar pantalla de confirmación
  mostrarConfirmacionMovil('pedido', c?.nombre, _pmCarrito.length + ' productos · ' + fmt(tot));
}

// Destino de "Cargar otro cobro" después de confirmar un cobro desde el celu.
//   · Repartidor → "Mi ruta de hoy" (es lo que está trabajando en la calle).
//   · Vendedor   → "Cobranza" (lista de clientes por zona), porque no
//                  maneja hoja de ruta.
function irACargarOtroCobro(){
  if(usuarioActual?.rol === 'repartidor') go('hoja-ruta');
  else go('cobranza');
}

function mostrarConfirmacionMovil(tipo, cliente, detalle, cobId){
  const panel = document.getElementById('p-pedido-movil');
  if (!panel) return;
  
  const esCobranza = tipo === 'cobro';
  
  // Navegar al panel ANTES de crear el overlay. Esto es importante porque
  // go() limpia overlays huérfanos al principio: si llamáramos go() después
  // de crear el overlay, lo borraría. Moviéndolo al principio, go() limpia
  // lo viejo y después creamos el nuevo.
  go('pedido-movil');
  
  // ─── Crear contenedor de confirmación (si no existe) ──────────────
  let confirmDiv = document.getElementById('pm-confirmacion-overlay');
  if (!confirmDiv) {
    confirmDiv = document.createElement('div');
    confirmDiv.id = 'pm-confirmacion-overlay';
    confirmDiv.style.cssText = `
      position:absolute; inset:0; z-index:100; 
      background:var(--bg); 
      display:flex; align-items:center; justify-content:center;
      padding:20px;
      overflow-y:auto;
    `;
    // Asegurar que el panel tenga position:relative para que el overlay se posicione correctamente
    if (!panel.style.position || panel.style.position === 'static') {
      panel.style.position = 'relative';
    }
    panel.appendChild(confirmDiv);
  }
  
  // ─── Rellenar contenido ─────────────────────────────────────────────
  confirmDiv.innerHTML = `
    <div style="max-width:480px; width:100%;">
      <div style="text-align:center;padding:30px 0 20px;">
        <div style="font-size:48px;">✅</div>
        <div style="font-size:18px;font-weight:700;color:var(--P);margin-top:10px;">
          ${esCobranza ? 'Cobro confirmado' : 'Pedido confirmado'}
        </div>
        <div style="font-size:15px;font-weight:600;margin-top:8px;">${cliente}</div>
        <div style="font-size:13px;color:var(--txt2);margin-top:4px;">${detalle}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${esCobranza && cobId ? `
          <button onclick="_cerrarConfirmacionMovil(); verCobroDetalle(${cobId});" 
            style="width:100%;padding:14px;background:var(--P);color:#fff;border:none;border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;">
            📋 Ver resumen
          </button>
        ` : ''}
        <button onclick="_cerrarConfirmacionMovil(); ${esCobranza ? 'irACargarOtroCobro()' : 'resetYNuevoPedido()'}"  
          style="width:100%;padding:14px;background:${esCobranza ? 'var(--bg2)' : 'var(--P)'};color:${esCobranza ? 'var(--PD)' : '#fff'};border:${esCobranza ? '2px solid var(--P)' : 'none'};border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;">
          ${esCobranza ? '💰 Cargar otro cobro' : '🆕 Nuevo pedido'}
        </button>
        <button onclick="_cerrarConfirmacionMovil(); ${esCobranza ? 'go(\'cobranza\');setTimeout(()=>cobmAbrirMisCobranzas(),50);setTimeout(()=>cobmSetPeriodo(\'dia\'),80)' : 'verMisPedidosHoy()'}" 
          style="width:100%;padding:14px;background:var(--bg2);color:var(--PD);border:2px solid var(--P);border-radius:10px;font-size:15px;font-weight:600;cursor:pointer;">
          ${esCobranza ? '📊 Ver mis cobros de hoy' : '📋 Ver mis pedidos de hoy'}
        </button>
        <button onclick="_cerrarConfirmacionMovil(); go('vendedor-home')" 
          style="width:100%;padding:12px;background:transparent;color:var(--txt2);border:1px solid var(--brd);border-radius:10px;font-size:14px;cursor:pointer;">
          🏠 Volver al inicio
        </button>
      </div>
    </div>
  `;
  
  confirmDiv.style.display = 'flex';
}

// Elimina el overlay de confirmación (si existe). Se llama desde los botones
// de la confirmación ANTES de navegar, para que el overlay no quede huérfano
// dentro de #p-pedido-movil y termine tapando otras pantallas.
function _cerrarConfirmacionMovil(){
  document.getElementById('pm-confirmacion-overlay')?.remove();
}

function verCobranzaHoy(){
  go('cobranza-hoy');
  const hoy = hoyLocal();
  const nombre = (usuarioActual?.nombre||'').toLowerCase();
  const vendedor = (usuarioActual?.vendedor||'').toLowerCase();

  // Admin y usuarios con esAdmin ven todos; vendedores/repartidores solo los suyos
  const esAdmin = usuarioActual?.esAdmin || usuarioActual?.rol==='admin' || usuarioActual?.rol_original==='admin';
  const cobrosHoy = _cobros.filter(c => {
    if(c.fecha !== hoy) return false;
    if(esAdmin) return true;
    const cv = (c.vendedor||'').toLowerCase();
    return cv === nombre || (vendedor && cv === vendedor);
  });

  // Título
  const tit = document.getElementById('cob-hoy-titulo');
  if(tit) tit.textContent = new Date().toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'});

  // Totales
  const total = cobrosHoy.reduce((a,c)=>a+(c.importe||0),0);
  const elTot = document.getElementById('cob-hoy-total');
  const elCant = document.getElementById('cob-hoy-cantidad');
  if(elTot) elTot.textContent = fmt(total);
  if(elCant) elCant.textContent = cobrosHoy.length;

  // Formas de pago
  const ef = cobrosHoy.reduce((a,c)=>a+(c.efectivo||0),0);
  const tr = cobrosHoy.reduce((a,c)=>a+(c.transferencia||0),0);
  const ch = cobrosHoy.reduce((a,c)=>a+(c.cheque_terceros||0),0);
  const elFormas = document.getElementById('cob-hoy-formas');
  if(elFormas){
    let html = '<div style="display:flex;gap:8px;flex-wrap:wrap">';
    if(ef>0) html+=`<div style="flex:1;background:#e8f5e9;border-radius:8px;padding:8px 12px;text-align:center"><div style="font-size:11px;color:#2e7d32">💵 Efectivo</div><div style="font-size:16px;font-weight:700;color:#1a7a52">${fmt(ef)}</div></div>`;
    if(tr>0) html+=`<div style="flex:1;background:#e3f2fd;border-radius:8px;padding:8px 12px;text-align:center"><div style="font-size:11px;color:#1565c0">🏦 Transf.</div><div style="font-size:16px;font-weight:700;color:#1a5fa8">${fmt(tr)}</div></div>`;
    if(ch>0) html+=`<div style="flex:1;background:var(--WL);border-radius:8px;padding:8px 12px;text-align:center"><div style="font-size:11px;color:var(--W)">📋 Cheque</div><div style="font-size:16px;font-weight:700;color:var(--W)">${fmt(ch)}</div></div>`;
    if(!ef&&!tr&&!ch) html+='<div style="color:var(--txt2);font-size:13px;padding:8px">Sin cobros registrados hoy</div>';
    html += '</div>';
    elFormas.innerHTML = html;
  }

  // Lista
  const elLista = document.getElementById('cob-hoy-lista');
  if(elLista){
    if(!cobrosHoy.length){
      elLista.innerHTML='<div class="empty">Sin cobros hoy</div>';
    } else {
      elLista.innerHTML = cobrosHoy.map(c=>{
        const formas=[];
        if(c.efectivo>0)formas.push('Ef:'+fmt(c.efectivo));
        if(c.transferencia>0)formas.push('Tr:'+fmt(c.transferencia));
        if(c.cheque_terceros>0)formas.push('Ch:'+fmt(c.cheque_terceros));
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--brd)">
          <div>
            <div style="font-size:14px;font-weight:600">${esc(c.cliente)}</div>
            <div style="font-size:11px;color:var(--txt2)">${formas.join(' · ')||c.forma||'—'}</div>
          </div>
          <div style="font-size:16px;font-weight:700;color:var(--P)">${fmt(c.importe)}</div>
        </div>`;
      }).join('');
    }
  }
}

// Actualización en vivo: al volver a llamar esto, vuelve a pedir los cobros
// a Supabase (por si Alexis/Franco cargó uno nuevo desde el celu) y repinta
// sin recargar la página ni pedir login de nuevo.
registrarRefresco('cobranza-hoy', async()=>{ await cargarCobros(); verCobranzaHoy(); });

function resetYNuevoPedido(){
  // Eliminar overlay de confirmación si existe
  const overlay = document.getElementById('pm-confirmacion-overlay');
  if (overlay) overlay.remove();
  
  // Resto del código de reset (si tienes alguna lógica extra)
  // Si tu resetYNuevoPedido ya llama a abrirPedidoMovil, que así sea.
  // La versión actual que tengas debe funcionar.
  abrirPedidoMovil();
}

// Para el modal de nuevo pedido (PC y móvil)

/**
 * Busca cliente por código desde el campo de código en el modal de pedido
 * Redirige a buscarCodCli() que ya existe.
 */
function buscarCliPorCodigo(pfx) {
  buscarCodCli(pfx);
}

/**
 * Busca producto por código desde el campo de código en el modal de pedido
 * Redirige a buscarCodPro() asumiendo el prefijo 'np'.
 */
function buscarPorCodigo() {
  buscarCodPro('np');
}

/**
 * Recalcula y actualiza el total del pedido cuando se modifica el descuento
 * Llama a renderItems() para actualizar toda la interfaz.
 */
function calcItem() {
  renderItems();
}

// estado temporal de edición de pedido móvil
let _editPedMovil = null;
let _pmOrigen = null;   // 'mis-pedidos' si vino del listado de Mis pedidos, null si no

 // {id, items:[...]}
function detalleMovilHTML(p){
  const items = p.items || [];
  if(!items.length) return '<div style="color:var(--txt2);font-size:16px;padding:8px 0">Sin productos</div>';
  let tot = 0;
  const rows = items.map(it=>{
    const neto = it.precio * it.cant * (1 - (it.dto||0)/100);
    tot += neto;
    return `<div style="display:flex;align-items:center;min-height:52px;padding:10px 0;border-bottom:1px solid var(--brd);gap:8px">
      <div style="flex:1;min-width:0">
        <div style="font-size:16px;font-weight:600;line-height:1.3">${esc(it.nom)}</div>
        <div style="font-size:14px;color:var(--txt2);margin-top:2px">${fmt(it.precio)} × ${fmtN(it.cant,2)} ${it.un||'un'}${it.dto?` · ${it.dto}% dto`:''}</div>
      </div>
      <div style="font-size:17px;font-weight:700;color:var(--P);flex-shrink:0">${fmt(neto)}</div>
    </div>`;
  }).join('');
  const obs = p.observaciones || p.obs;
  return `<div>${rows}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0 4px;font-size:18px;font-weight:700">
      <span style="color:var(--txt2);font-size:14px">Total</span>
      <span style="color:var(--P)">${fmt(tot)}</span>
    </div>
    ${obs?`<div style="font-size:14px;color:var(--txt2);padding:6px 0">📝 ${esc(obs)}</div>`:''}`;
}

function verMisPedidosHoy(){
  const hoy = hoyLocal();
  const misPedidos = _pedidos.filter(p =>
    p.vendedor === usuarioActual?.nombre && p.fecha === hoy
  ).sort((a,b) => b.id - a.id);
  
  const panel = document.getElementById('p-pedido-movil');
  if (!panel) return;
  
  const stBadge = s => s==='pendiente'
    ? `<span style="background:var(--WL);color:var(--W);border-radius:20px;padding:2px 8px;font-size:12px;font-weight:600">Pendiente</span>`
    : s==='en_carga'
    ? `<span style="background:var(--AL);color:var(--A);border-radius:20px;padding:2px 8px;font-size:12px;font-weight:600">En carga</span>`
    : s==='remitado'
    ? `<span style="background:var(--PL);color:var(--PD);border-radius:20px;padding:2px 8px;font-size:12px;font-weight:600">Remitado</span>`
    : '';
  
  panel.innerHTML = `
    <div style="height:100%; overflow-y:auto; -webkit-overflow-scrolling:touch; padding:14px;">
      <div style="max-width:520px; margin:0 auto; padding-bottom:20px;">
        
        <!-- Header -->
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
          <button onclick="go('vendedor-home')" 
            style="background:none;border:none;font-size:22px;cursor:pointer;padding:8px;min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ←
          </button>
          <div style="flex:1;min-width:0;">
            <h2 style="font-size:17px;font-weight:700;color:var(--PD);margin:0;">📋 Mis pedidos de hoy</h2>
            <div style="font-size:13px;color:var(--txt2);">${misPedidos.length} pedido${misPedidos.length!==1?'s':''} · ${hoy}</div>
          </div>
          <button onclick="abrirPedidoMovil('mis-pedidos')" 
            style="background:var(--P);color:#fff;border:none;border-radius:10px;padding:10px 16px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;-webkit-tap-highlight-color:transparent;flex-shrink:0;">
            +Nuevo
          </button>
        </div>
        
        <!-- Lista de pedidos -->
        ${misPedidos.length ? misPedidos.map(p => `
          <div style="background:var(--bg);border:1.5px solid var(--brd);border-radius:12px;margin-bottom:10px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.06);">
            <div onclick="toggleDetallePedMovil(${p.id})" style="display:flex;justify-content:space-between;align-items:center;padding:14px;cursor:pointer;border-left:4px solid var(--P);">
              <div style="flex:1;min-width:0;">
                <div style="font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.cliente)}</div>
                <div style="font-size:13px;color:var(--txt2);margin-top:3px;">${p.items?.length||0} productos · ${esc(p.localidad||'')}${p.visita?' · '+p.visita:''}</div>
                <div style="margin-top:5px;">${stBadge(p.estado)}</div>
              </div>
              <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;margin-left:12px;flex-shrink:0;">
                <div style="font-size:19px;font-weight:700;color:var(--P);">${fmt(p.total)}</div>
                <span id="ped-mov-chevron-${p.id}" style="font-size:18px;color:var(--txt2);transition:transform 0.2s;">▼</span>
              </div>
            </div>
            <div id="ped-mov-det-${p.id}" style="display:none;border-top:1px solid var(--brd);">
              <div id="ped-mov-det-inner-${p.id}" style="padding:14px 16px;">
                ${detalleMovilHTML(p)}
              </div>
              ${p.estado==='pendiente' ? `
                <div style="display:flex;gap:8px;padding:10px 14px;border-top:1px solid var(--brd);">
                  <button onclick="event.stopPropagation();editarPedidoMovil(${p.id})" 
                    style="flex:2;min-height:52px;background:var(--AL);color:var(--A);border:1.5px solid var(--A);border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">
                    ✏️ Editar
                  </button>
                  <button onclick="event.stopPropagation();elimPedidoMovil(${p.id})" 
                    style="flex:1;min-height:52px;background:var(--DL);color:var(--D);border:1.5px solid var(--D);border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;">
                    🗑
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('') : `
          <div style="text-align:center;color:var(--txt2);padding:40px 20px;font-size:15px;">
            Sin pedidos cargados hoy
          </div>
        `}
        
      </div>
    </div>
  `;
  
  go('pedido-movil');
}

function toggleDetallePedMovil(id){
  const det=document.getElementById('ped-mov-det-'+id);
  const chev=document.getElementById('ped-mov-chevron-'+id);
  if(!det)return;
  const open=det.style.display==='none';
  det.style.display=open?'block':'none';
  if(chev)chev.style.transform=open?'rotate(180deg)':'rotate(0deg)';
}

async function elimPedidoMovil(id){
  if(!await _confirmar('¿Eliminar este pedido?', {titulo:'Eliminar pedido', textoOk:'Eliminar'}))return;
  await sb.from('pedidos').delete().eq('id',id);
  await cargarPedidos();
  verMisPedidosHoy();
  toast('Pedido eliminado');
}

// ── Edición de pedido en la vista móvil — bottom sheet ──
function editarPedidoMovil(pedId){
  const p = _pedidos.find(x => x.id === pedId);
  if (!p) return;
  
  // DETECTAR SI ES PC (vista escritorio)
  const esPC = usuarioActual?.vista === 'escritorio' || !usuarioActual?.vista;
  
  if (esPC) {
    // ─── MODO PC: abrir modal #m-pedido ───
    editarPedidoPC(p);
    return;
  }
  
  // ─── MODO MÓVIL: bottom sheet ───
    _editPedMovil = {
    id: pedId,
    items: JSON.parse(JSON.stringify(p.items || [])),
    _original: JSON.stringify((p.items || []).map(it => ({
      id: it.id, cant: it.cant, precio: it.precio, dto: it.dto || 0
    })))
  };
  const cl = document.getElementById('epm-sheet-cliente');
  if (cl) cl.textContent = p.cliente || '';
  const busq = document.getElementById('epm-busq');
  if (busq) busq.value = '';
  const drop = document.getElementById('epm-drop');
  if (drop) drop.style.display = 'none';
  renderEditPedidoMovil();
  abrirBottomSheetEditar();
  _initSwipeCerrarSheetEdit();
  setTimeout(() => {
    const b = document.getElementById('epm-busq');
    if (b) { b.value = ''; filtrarAgregarMovil(); }
  }, 350);
}

function editarPedidoPC(p) {
  console.log('📝 Editando pedido PC:', p.id, p.cliente);
  
  // Limpiar estado anterior
  _items = [];
  _proTemp = null;
  
  // Llenar campos del modal
  const cli = _clientes.find(c => c.id === p.cliente_id);
  if (cli) {
    selCli(cli.id);
    document.getElementById('np-cli-id').value = cli.id;
  } else {
    document.getElementById('np-cli-q').value = p.cliente || '';
  }
  document.getElementById('np-ven').value = p.vendedor || '';
  document.getElementById('np-obs').value = p.observaciones || p.obs || '';
  document.getElementById('np-fecha').value = p.fecha || hoyLocal();
  document.getElementById('np-visita').value = p.visita || '';
  
  // Cargar items del pedido
  console.log('📦 Items del pedido:', p.items);
  _items = (p.items || []).map(it => ({
    id: it.id || it.producto_id,
    nom: it.nom || it.nombre || it.producto_nom || 'Producto',
    un: it.un || it.unidad || '',
    cant: it.cant || it.cantidad || 1,
    precio: it.precio || it.p || 0,
    dto: it.dto || it.descuento || 0,
    iva: it.iva || 21
  }));
  
  console.log('📦 Items cargados en _items:', _items.length);
  
  // Guardar ID del pedido para actualizar en lugar de crear uno nuevo
  document.getElementById('np-edit-id').value = p.id;
  
  // Abrir el modal ANTES de renderizar para asegurar que el contenedor existe
  document.getElementById('m-pedido').classList.add('on');
  
  // Renderizar items (ahora el modal está visible)
  renderItems();
  
  // Asegurar que la lista esté visible y el botón toggle correcto
  setTimeout(() => {
    const lista = document.getElementById('np-items-lista');
    const btn = document.getElementById('np-toggle-items');
    if (lista) {
      lista.style.display = '';
      lista.classList.remove('collapsed');
    }
    if (btn) btn.innerHTML = '▼ Ocultar';
  }, 50);
}

function abrirBottomSheetEditar(){
  const backdrop=document.getElementById('epm-backdrop');
  const sheet=document.getElementById('epm-sheet');
  if(!backdrop||!sheet)return;
  backdrop.style.opacity='1';
  backdrop.style.pointerEvents='all';
  sheet.style.transform='translateY(0)';
  document.body.style.overflow='hidden';
}

function cerrarBottomSheetEditar(){
  const backdrop=document.getElementById('epm-backdrop');
  const sheet=document.getElementById('epm-sheet');
  if(!backdrop||!sheet)return;
  backdrop.style.opacity='0';
  backdrop.style.pointerEvents='none';
  sheet.style.transform='translateY(100%)';
  document.body.style.overflow='';
}

function renderEditPedidoMovil(){
  const {items}=_editPedMovil;
  const filas = items.map((it, i) => `
    <div style="display:flex;align-items:center;min-height:56px;padding:10px 0;border-bottom:1px solid var(--brd);gap:8px">
      <div style="flex:1;min-width:0">
        <div style="font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--txt)">${esc(it.nom)}</div>
        <div style="font-size:12px;color:var(--txt2)">${fmt(it.precio)}</div>
      </div>
      <input type="number" inputmode="decimal" value="${it.cant}" min="0" step="0.5"
        onchange="_editPedMovil.items[${i}].cant=parseFloat(this.value)||0;actualizarTotalEditMovil()"
        style="width:72px;height:46px;font-size:19px;font-weight:700;text-align:center;border:2px solid var(--P);border-radius:8px;padding:0 4px;color:var(--PD)">
      <span style="font-size:13px;color:var(--txt2);min-width:26px;text-align:left">${it.un||'un'}</span>
      <button onclick="_editPedMovil.items.splice(${i},1);renderEditPedidoMovil()"
        style="min-width:42px;min-height:42px;background:var(--DL);color:var(--D);border:none;border-radius:8px;font-size:17px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0">
        ✕
      </button>
    </div>`).join('');
  const epmItems=document.getElementById('epm-items');
  if(epmItems)epmItems.innerHTML=filas||'<div style="padding:12px 0;font-size:13px;color:var(--txt2)">Sin productos. Buscá arriba para agregar.</div>';
  // Actualizar contador del header
  const lbl=document.getElementById('epm-items-label');
  if(lbl)lbl.textContent=items.length?`${items.length} producto${items.length>1?'s':''} en el pedido`:'Pedido vacío';
  actualizarTotalEditMovil();
}

function actualizarTotalEditMovil(){
  const el=document.getElementById('epm-total');if(!el)return;
  const tot=(_editPedMovil.items||[]).reduce((s,it)=>s+it.precio*it.cant*(1-(it.dto||0)/100),0);
  el.textContent='Total: '+fmt(tot);
}

function filtrarAgregarMovil(){
  const q = (document.getElementById('epm-busq')?.value || '').toLowerCase().trim();
  const drop = document.getElementById('epm-drop');
  if (!drop) return;

  // Sin texto: no mostramos nada. En edición el vendedor ya sabe qué
  // buscar, no necesita el listado completo de marcas.
  if (!q) { drop.style.display = 'none'; drop.innerHTML = ''; return; }

  const todos = _productos.filter(p => p.activo !== false);
  const res = todos.filter(p =>
    (p.nombre || '').toLowerCase().includes(q) ||
    (p.codigo || '').toString().includes(q) ||
    (p.linea || '').toLowerCase().includes(q)
  );

  if (!res.length) { drop.style.display = 'none'; drop.innerHTML = ''; return; }

  drop.innerHTML = res.map(p => {
    const enEdit = _editPedMovil?.items.find(x => x.id === p.id);
    const sub = [p.linea, p.rubro].filter(Boolean).join(' · ');
    const si = _stockInfo(p);
    return `<div onclick="abrirPopupMovil(${p.id})"
      style="padding:12px 14px;border-bottom:1px solid var(--brd);cursor:pointer;min-height:52px;display:flex;align-items:center;gap:10px;background:${enEdit ? 'var(--PL)' : ''}">
      <div style="flex:1;min-width:0">
        <div style="font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.nombre)}</div>
        ${sub ? `<div style="font-size:11px;color:var(--txt2)">${esc(sub)}</div>` : ''}
        <div style="font-size:12px;color:${si.color};font-weight:${si.peso}">${si.txt}</div>
        ${enEdit ? `<div style="font-size:12px;color:var(--P);font-weight:600">✓ ${enEdit.cant} ${p.unidad || ''} en pedido</div>` : ''}
      </div>
      <div style="text-align:right;flex-shrink:0">
        <div style="font-size:14px;font-weight:700;color:var(--PD)">${fmt(p.precio)}</div>
        ${p.unidad ? `<div style="font-size:11px;color:var(--txt2)">${p.unidad}</div>` : ''}
      </div>
    </div>`;
  }).join('');
  drop.style.display = 'block';
}

async function guardarEditPedidoMovil(){
  const {id,items}=_editPedMovil;
  const filtrados=items.filter(it=>it.cant>0);
  if(!filtrados.length){toast('Agregá al menos un producto','err');return;}

  // Comparar contra el estado original: si el usuario no cambió nada,
  // cerrar el sheet sin guardar ni mostrar toast. Evita el falso
  // "Pedido actualizado" cuando solo deslizó hacia abajo para cerrar.
  const actual = JSON.stringify(filtrados.map(it => ({
    id: it.id, cant: it.cant, precio: it.precio, dto: it.dto || 0
  })));
  if (actual === _editPedMovil._original) {
    cerrarBottomSheetEditar();
    _editPedMovil = null;
    return;
  }

  let tot=0;filtrados.forEach(it=>{tot+=it.precio*it.cant*(1-(it.dto||0)/100);});
  tot=Math.round(tot*100)/100;
  const {error}=await sb.from('pedidos').update({items:filtrados,total:tot}).eq('id',id);
  if(error){toast('Error al guardar','err');return;}
  cerrarBottomSheetEditar();
  _editPedMovil=null;
  await cargarPedidos();
  toast('✅ Pedido actualizado');
  verMisPedidosHoy();
  setTimeout(()=>{
    const det=document.getElementById('ped-mov-det-'+id);
    const chev=document.getElementById('ped-mov-chevron-'+id);
    if(det)det.style.display='block';
    if(chev)chev.style.transform='rotate(180deg)';
  },50);
}

function cancelarEditPedidoMovil(){
  _editPedMovil=null;
  cerrarBottomSheetEditar();
  limpiarBuscadorProductosMovil();
}

// ─── LIMPIAR FILTROS DE REMITOS ───
function limpiarFiltrosRemitos() {
  document.getElementById('rem-q').value = '';
  document.getElementById('rem-est').value = '';
  document.getElementById('rem-fd').value = '';
  document.getElementById('rem-fh').value = '';
  document.getElementById('rem-f-total').value = '';
  renderRemitos();
}

// ─── CERRAR PEDIDO Y VOLVER AL ORIGEN ─────────────────────────────────

function cerrarPedidoYVolver() {
  // Cerrar el modal
  cerrar('m-pedido');
  
  // Verificar el origen
  const origen = sessionStorage.getItem('origenPedido');
  
  if (origen === 'clientes') {
    // Limpiar el origen
    sessionStorage.removeItem('origenPedido');
    // Volver a la pestaña de clientes
    go('clientes');
    setTimeout(() => renderClientes(), 100);
  } else {
    // Comportamiento por defecto: ir a pedidos
    go('pedidos');
    setTimeout(() => renderPedidos(), 100);
  }
}

// ─── GUARDAR PEDIDO Y VOLVER AL ORIGEN ────────────────────────────────

async function guardarPedidoYVolver() {
  const cid = document.getElementById('np-cli-id').value;
  if (!cid) { alert('Seleccioná un cliente'); return; }
  if (!_items.length) { alert('Agregá al menos un producto'); return; }
  
  const c = _clientes.find(x => x.id == cid);
  let tot = 0;
  _items.forEach(it => { tot += it.precio * it.cant * (1 - it.dto / 100); });
  
  const editId = document.getElementById('np-edit-id').value;
  
  const obj = {
    cliente_id: parseInt(cid),
    cliente: c?.nombre || '?',
    localidad: c?.localidad || '',
    zona: c?.zona || '',
    vendedor: document.getElementById('np-ven').value || c?.vendedor || '',
    fecha: document.getElementById('np-fecha').value || hoyLocal(),
    observaciones: document.getElementById('np-obs').value || '',
    visita: document.getElementById('np-visita').value || null,
    items: _items,
    total: Math.round(tot * 100) / 100
  };
  
  let error;
  if (editId) {
    // Edición: actualizar pedido existente
    const { error: err } = await sb.from('pedidos').update(obj).eq('id', editId);
    error = err;
  } else {
    // Nuevo pedido
    const { error: err } = await sb.from('pedidos').insert({ ...obj, estado: 'pendiente' });
    error = err;
  }
  
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  
  // Limpiar campo oculto
  document.getElementById('np-edit-id').value = '';
  
  cerrar('m-pedido');
  await cargarPedidos();
  renderPedidos();
  renderDash();
  go('pedidos');
  toast(editId ? '✅ Pedido actualizado' : '✅ Pedido creado');
}

// ─── NOTA DE CRÉDITO - MÓVIL ──────────────────────────────────────────────

let _ncmItems = [];
let _ncmProTemp = null;
let _ncmCliTemp = null;
let _ncmProdsDisponibles = []; // productos del remito elegido que se pueden devolver
let _ncmRemSel = null;         // remito elegido: primero el remito, después sus productos

// ─── ABRIR NOTA DE CRÉDITO MÓVIL ──────────────────────────────────────

function abrirNCMovil() {
  go('nc-movil');
  _ncmItems = [];
  _ncmProTemp = null;
  _ncmCliTemp = null;
  _ncmProdsDisponibles = [];
  _ncmRemSel = null;
  
  // Cliente
  document.getElementById('ncm-cli-q').value = '';
  document.getElementById('ncm-cli-cod').value = '';
  document.getElementById('ncm-cli-id').value = '';
  document.getElementById('ncm-cli-info').style.display = 'none';
  document.getElementById('ncm-cli-lista').style.display = 'none';
  
  // Productos disponibles (oculto hasta elegir cliente)
  document.getElementById('ncm-prods-section').style.display = 'none';
  document.getElementById('ncm-pro-q').value = '';
  document.getElementById('ncm-prods-lista').innerHTML = '';
  
  // Aviso sin remitos
  document.getElementById('ncm-sin-remitos').style.display = 'none';
  
  // Motivo
  document.getElementById('ncm-motivo').value = 'devolucion';
  
  // Items
  renderItemsNCM();
  actualizarTotalNCM();
  
  _initSwipeCancelarNC();
}

// Swipe derecha en Registrar devolución: avisa y cancela si hay algo cargado.
function _initSwipeCancelarNC() {
  const panel = document.getElementById('p-nc-movil');
  if (!panel || panel.dataset.swipeOn) return;
  panel.dataset.swipeOn = '1';
  habilitarSwipe(
    panel,
    () => {},                          // swipe izq: nada
    () => _ncIntentarCancelar()        // swipe der: cancelar
  );
}

// Pregunta si cancelar la NC. Si no hay nada cargado, sale directo.
function _ncIntentarCancelar() {
  const tieneDatos = (_ncmItems && _ncmItems.length > 0)
    || (document.getElementById('ncm-cli-id')?.value || '')
    || (document.getElementById('ncm-cli-q')?.value || '')
    || (document.getElementById('ncm-pro-q')?.value || '');

  if (!tieneDatos) {
    go('vendedor-home');
    return;
  }
  if (confirm('¿Cancelar esta devolución? Se va a perder todo lo cargado.')) {
    go('vendedor-home');
  }
}

// ─── BUSCADOR DE CLIENTES ──────────────────────────────────────────────

function buscarClienteNCM() {
  const q = document.getElementById('ncm-cli-q').value.toLowerCase().trim();
  const lista = document.getElementById('ncm-cli-lista');
  
  if (q.length < 1) {
    lista.style.display = 'none';
    lista.innerHTML = '';
    return;
  }
  
  const res = _clientes.filter(c => 
    (c.nombre || '').toLowerCase().includes(q) || 
    String(c.codigo || c.id).includes(q)
  ).slice(0, 12);
  
  if (!res.length) {
    lista.style.display = 'block';
    lista.innerHTML = '<div style="padding:14px;color:var(--txt2);text-align:center;">❌ Sin resultados</div>';
    posicionarDropdownNCM('ncm-cli-q', 'ncm-cli-lista');
    return;
  }
  
  lista.innerHTML = res.map(c => `
    <div onclick="seleccionarClienteNCM(${c.id})"
      style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--brd);cursor:pointer;"
      onmouseover="this.style.background='var(--bg2)'" 
      onmouseout="this.style.background='transparent'">
      <div>
        <div style="font-weight:600;font-size:14px;">${esc(c.nombre)}</div>
        <div style="font-size:12px;color:var(--txt2);">${esc(c.localidad || '')} ${c.codigo ? '· #' + c.codigo : ''}</div>
      </div>
      <div style="font-size:14px;font-weight:700;color:${(c.saldo||0)>0?'var(--D)':'var(--P)'}">${fmt(c.saldo||0)}</div>
    </div>
  `).join('');
  
  lista.style.display = 'block';
  posicionarDropdownNCM('ncm-cli-q', 'ncm-cli-lista');
}

function ncmBuscarPorCod() {
  const cod = document.getElementById('ncm-cli-cod').value.trim();
  if (!cod) return;
  const c = _clientes.find(x => String(x.codigo || x.id) === cod);
  if (c) {
    seleccionarClienteNCM(c.id);
    document.getElementById('ncm-cli-cod').style.borderColor = 'var(--P)';
  } else {
    document.getElementById('ncm-cli-cod').style.borderColor = 'var(--D)';
  }
}

function ncmConfirmarCod() {
  ncmBuscarPorCod();
}

function seleccionarClienteNCM(id) {
  const c = _clientes.find(x => x.id === id);
  if (!c) return;
  
  _ncmCliTemp = c;
  document.getElementById('ncm-cli-id').value = id;
  document.getElementById('ncm-cli-q').value = c.nombre;
  document.getElementById('ncm-cli-cod').value = c.codigo || c.id || '';
  document.getElementById('ncm-cli-lista').style.display = 'none';
  
  // Info cliente
  document.getElementById('ncm-cli-nombre').textContent = c.nombre;
  document.getElementById('ncm-cli-detalle').textContent = `${esc(c.localidad || '')} · ${esc(c.telefono || '—')}`;
  const saldoEl = document.getElementById('ncm-cli-saldo');
  saldoEl.textContent = `Saldo: ${fmt(c.saldo || 0)}`;
  saldoEl.style.color = (c.saldo || 0) > 0 ? 'var(--D)' : 'var(--P)';
  document.getElementById('ncm-cli-info').style.display = 'block';
  
  // Cargar productos comprados
  _ncmCargarProductosCliente(id);
}

// Devolución desde la factura: primero se elige el remito (del más nuevo al
// más viejo) y después sus productos, al precio NETO que se cobró en ese
// remito y sin pasar de lo vendido menos lo ya devuelto. Una nota de crédito
// por remito (mismos cálculos que la compu: _ncProductosRemito en esta hoja).
function _ncmCargarProductosCliente(clienteId) {
  _ncmRemSel = null;
  _ncmProdsDisponibles = [];
  const rems = _ncRemitosCliente(clienteId);
  const prodsSection = document.getElementById('ncm-prods-section');
  const sinRemitos = document.getElementById('ncm-sin-remitos');
  if (!rems.length) {
    prodsSection.style.display = 'none';
    sinRemitos.style.display = 'block';
    sinRemitos.innerHTML = '⚠️ Este cliente no tiene remitos registrados.<br>Sin un remito no se puede saber qué precio se le cobró: cargá la devolución desde la compu ("Sin factura").';
    return;
  }
  prodsSection.style.display = 'block';
  sinRemitos.style.display = 'none';
  document.getElementById('ncm-pro-q').value = '';
  _renderProductosNCMDisponibles('');
}

// Elige el remito. Si ya había productos de otro remito, pregunta antes.
function _ncmElegirRemito(remId) {
  const r = (_remitos || []).find(x => x.id === remId);
  if (!r) return;
  if (_ncmRemSel && _ncmRemSel.id !== remId && _ncmItems.length) {
    if (!confirm(`Una nota de crédito es para un solo remito. Se borran los productos cargados de ${_remNum(_ncmRemSel.id)}. ¿Seguir?`)) return;
    _ncmItems = [];
    renderItemsNCM();
    actualizarTotalNCM();
  }
  _ncmRemSel = r;
  _ncmActualizarDisponibles();
  document.getElementById('ncm-pro-q').value = '';
  _renderProductosNCMDisponibles('');
}

function _ncmVolverARemitos() {
  _ncmRemSel = null;
  document.getElementById('ncm-pro-q').value = '';
  _renderProductosNCMDisponibles('');
}

// Productos del remito elegido: cantidadDisponible = vendido − ya devuelto antes.
function _ncmActualizarDisponibles() {
  _ncmProdsDisponibles = _ncmRemSel ? _ncProductosRemito(_ncmRemSel).map(p => ({
    id: p.id, nom: p.nom, un: p.un || 'un', esPeso: p.esPeso, iva: p.iva,
    cantidadDisponible: p.queda, vendido: p.vendido, devuelto: p.devuelto,
    precio: p.neto, precio_lista: p.precio_lista, dto: p.dto,
    remitoOrigenId: _ncmRemSel.id, remitoOrigenFecha: _ncmRemSel.fecha
  })) : [];
}

// Lista: sin remito elegido muestra los remitos; con remito, sus productos.
function _renderProductosNCMDisponibles(filtro) {
  const lista = document.getElementById('ncm-prods-lista');
  if (!lista) return;
  const q = (filtro || '').toLowerCase().trim();
  const fila = 'display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--brd);';

  if (!_ncmRemSel) {
    const cid = document.getElementById('ncm-cli-id').value;
    const rems = _ncRemitosCliente(cid).filter(r => !q || _remNum(r.id).toLowerCase().includes(q)
      || String(r.id).includes(q) || _fFecha(r.fecha).includes(q) || String(r.numero_rendicion ?? '') === q);
    document.getElementById('ncm-pro-q').placeholder = 'Filtrar remitos (N°, fecha o rendición)...';
    lista.innerHTML = rems.length ? '<div style="padding:8px 14px;font-size:12px;color:var(--txt2);">1) Elegí el remito de la devolución</div>' + rems.map(r => {
      const s = _ncSaldoRem(r);
      return `<div onclick="_ncmElegirRemito(${r.id})" style="${fila}cursor:pointer;">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:14px;">${_remNum(r.id)} · ${_fFecha(r.fecha)}</div>
          <div style="font-size:11px;color:var(--txt2);margin-top:2px;">${_remItems(r).length} productos${r.numero_rendicion ? ' · Rend. #' + r.numero_rendicion : ''}</div>
        </div>
        <div style="text-align:right;flex-shrink:0;margin-left:10px;">
          <div style="font-size:13px;font-weight:700;">${fmt(r.total)}</div>
          <div style="font-size:11px;color:${s > 0 ? 'var(--D)' : 'var(--txt2)'};">${s > 0 ? 'debe ' + fmt(s) : 'cobrado'}</div>
        </div>
      </div>`;
    }).join('') : '<div style="padding:16px;text-align:center;color:var(--txt2);font-size:13px;">Sin remitos que coincidan</div>';
    return;
  }

  document.getElementById('ncm-pro-q').placeholder = 'Filtrar productos...';
  const cab = `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--PL);border-bottom:1px solid var(--brd);">
    <div style="font-size:13px;"><b>${_remNum(_ncmRemSel.id)}</b> · ${_fFecha(_ncmRemSel.fecha)}</div>
    <button onclick="_ncmVolverARemitos()" style="background:#fff;border:1.5px solid var(--P);color:var(--P);border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;">↩ Otro remito</button>
  </div>`;
  const prods = q ? _ncmProdsDisponibles.filter(p => (p.nom || '').toLowerCase().includes(q)) : _ncmProdsDisponibles;
  if (!prods.length) {
    lista.innerHTML = cab + '<div style="padding:16px;text-align:center;color:var(--txt2);font-size:13px;">Sin productos que coincidan</div>';
    return;
  }
  lista.innerHTML = cab + prods.map(p => {
    const yaAgregado = _ncmItems.find(it => String(it.id) === String(p.id));
    const restante = _r3(p.cantidadDisponible - (yaAgregado?.cant || 0));
    const sinRestante = restante <= 0;
    return `<div ${sinRestante ? '' : `onclick="_ncmAgregarProducto(${p.id})"`}
      style="${fila}cursor:${sinRestante ? 'default' : 'pointer'};${sinRestante ? 'opacity:0.55;' : ''}">
      <div style="flex:1;min-width:0;">
        <div style="font-weight:600;font-size:14px;color:var(--txt);">${esc(p.nom)}</div>
        <div style="font-size:11px;color:var(--txt2);margin-top:2px;">Vendido: ${fmtN(p.vendido,2)} ${esc(p.un)}${p.devuelto ? ' · ya devuelto: ' + fmtN(p.devuelto,2) : ''} · queda ${fmtN(p.cantidadDisponible,2)}</div>
        ${yaAgregado ? `<div style="font-size:11px;color:var(--P);font-weight:600;margin-top:2px;">✓ ${fmtN(yaAgregado.cant,2)} ${esc(p.un)} en la devolución</div>` : ''}
      </div>
      <div style="text-align:right;flex-shrink:0;margin-left:10px;">
        <div style="font-size:13px;font-weight:700;color:var(--PD);">${fmt(p.precio)}</div>
        ${p.dto ? `<div style="font-size:10px;color:var(--txt2);">${fmt(p.precio_lista)} − ${fmtN(p.dto,1)}%</div>` : ''}
        <div style="font-size:16px;color:${sinRestante ? 'var(--txt2)' : 'var(--P)'};margin-top:2px;font-weight:700;">${sinRestante ? '—' : '+'}</div>
      </div>
    </div>`;
  }).join('');
}

function filtrarProductosNCM() {
  _renderProductosNCMDisponibles(document.getElementById('ncm-pro-q')?.value || '');
}

// Agrega el producto con toda la cantidad que queda (vendido − ya devuelto),
// al precio neto cobrado en el remito. La cantidad se puede bajar desde la
// lista de items.
function _ncmAgregarProducto(prodId) {
  const p = _ncmProdsDisponibles.find(x => String(x.id) === String(prodId));
  if (!p) return;

  const yaAgregado = _ncmItems.find(it => String(it.id) === String(p.id));
  const restante = _r3(p.cantidadDisponible - (yaAgregado?.cant || 0));
  if (restante <= 0) {
    alert('Ya agregaste toda la cantidad que se puede devolver de este remito');
    return;
  }

  if (yaAgregado) {
    yaAgregado.cant = p.cantidadDisponible;
  } else {
    _ncmItems.push({
      id: p.id,
      nom: p.nom,
      un: p.un,
      cant: p.cantidadDisponible,
      precio: p.precio,              // neto: precio con el dto que se aplicó en el remito
      precio_lista: p.precio_lista,
      dto: p.dto,
      iva: p.iva,
      esPeso: p.esPeso,
      remito_origen_id: p.remitoOrigenId
    });
  }

  _renderProductosNCMDisponibles(document.getElementById('ncm-pro-q')?.value || '');
  renderItemsNCM();
  actualizarTotalNCM();
}
// ─── POSICIONAR DROPDOWN ──────────────────────────────────────────────

function posicionarDropdownNCM(inputId, listaId) {
  const input = document.getElementById(inputId);
  const lista = document.getElementById(listaId);
  if (!input || !lista || lista.style.display === 'none') return;
  
  const rect = input.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  
  const espacioAbajo = viewportHeight - rect.bottom - 10;
  const espacioArriba = rect.top - 10;
  const alturaMax = Math.min(260, Math.max(150, Math.max(espacioAbajo, espacioArriba) - 20));
  
  const usarArriba = espacioAbajo < 160 && espacioArriba > espacioAbajo;
  
  lista.style.position = 'fixed';
  lista.style.top = usarArriba ? 'auto' : (rect.bottom + 6) + 'px';
  lista.style.bottom = usarArriba ? (viewportHeight - rect.top + 8) + 'px' : 'auto';
  lista.style.left = Math.max(10, rect.left) + 'px';
  lista.style.width = Math.min(rect.width, viewportWidth - 20) + 'px';
  lista.style.maxHeight = alturaMax + 'px';
  lista.style.overflowY = 'auto';
  lista.style.zIndex = '99999';
  lista.style.background = '#fff';
  lista.style.border = '2px solid var(--P)';
  lista.style.borderRadius = '12px';
  lista.style.boxShadow = '0 8px 32px rgba(0,0,0,0.18)';
  lista.style.padding = '4px 0';
  lista.style.WebkitOverflowScrolling = 'touch';
}

// ─── BUSCADOR DE PRODUCTOS ─────────────────────────────────────────────

function buscarProductoNCM() {
  const q = document.getElementById('ncm-pro-q').value.toLowerCase().trim();
  const lista = document.getElementById('ncm-pro-lista');
  
  if (q.length < 1) {
    lista.style.display = 'none';
    lista.innerHTML = '';
    return;
  }
  
  const res = _productos.filter(p => 
    p.activo !== false &&
    ((p.nombre || '').toLowerCase().includes(q) || 
     String(p.codigo || p.id).includes(q))
  ).slice(0, 12);
  
  if (!res.length) {
    lista.style.display = 'block';
    lista.innerHTML = '<div style="padding:14px;color:var(--txt2);text-align:center;">❌ Sin resultados</div>';
    posicionarDropdownNCM('ncm-pro-q', 'ncm-pro-lista');
    return;
  }
  
  lista.innerHTML = res.map(p => {
    const si = _stockInfo(p);
    return `
      <div onclick="seleccionarProductoNCM(${p.id})"
        style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--brd);cursor:pointer;"
        onmouseover="this.style.background='var(--bg2)'" 
        onmouseout="this.style.background='transparent'">
        <div>
          <div style="font-weight:600;font-size:14px;">${esc(p.nombre)}</div>
          <div style="font-size:12px;color:${si.color};font-weight:${si.peso};">${si.txt}</div>
        </div>
        <div style="font-size:14px;font-weight:700;color:var(--PD);">${fmt(p.precio)}</div>
      </div>
    `;
  }).join('');
  
  lista.style.display = 'block';
  posicionarDropdownNCM('ncm-pro-q', 'ncm-pro-lista');
}

function ncmBuscarProPorCod() {
  const cod = document.getElementById('ncm-pro-cod').value.trim();
  if (!cod) return;
  const p = _productos.find(x => String(x.codigo || x.id) === cod);
  if (p) {
    seleccionarProductoNCM(p.id);
    document.getElementById('ncm-pro-cod').style.borderColor = 'var(--P)';
  } else {
    document.getElementById('ncm-pro-cod').style.borderColor = 'var(--D)';
  }
}

function ncmConfirmarProCod() {
  ncmBuscarProPorCod();
}

function seleccionarProductoNCM(id) {
  const p = _productos.find(x => x.id === id);
  if (!p) return;
  
  _ncmProTemp = p;
  document.getElementById('ncm-pro-q').value = p.nombre;
  document.getElementById('ncm-pro-cod').value = p.codigo || p.id || '';
  document.getElementById('ncm-pro-lista').style.display = 'none';
  
  // Cargar precio automáticamente
  const precio = getPrecioParaCliente(p.id, parseInt(document.getElementById('ncm-cli-id').value) || 0);
  document.getElementById('ncm-precio').value = precio || p.precio || 0;
  document.getElementById('ncm-cant').value = '1';
  
  // Poner foco en cantidad
  setTimeout(() => document.getElementById('ncm-cant').focus(), 100);
}

// ─── AGREGAR ITEM ──────────────────────────────────────────────────────

function agregarItemNCM() {
  if (!_ncmProTemp) {
    alert('Seleccioná un producto primero');
    return;
  }
  
  const cant = parseFloat(document.getElementById('ncm-cant').value) || 0;
  if (cant <= 0) {
    alert('Ingresá una cantidad válida');
    return;
  }
  
  const precio = parseFloat(document.getElementById('ncm-precio').value) || 0;
  if (precio <= 0) {
    alert('Ingresá un precio válido');
    return;
  }
  
  const existing = _ncmItems.find(x => x.id === _ncmProTemp.id);
  if (existing) {
    existing.cant += cant;
  } else {
    _ncmItems.push({
      id: _ncmProTemp.id,
      nom: _ncmProTemp.nombre,
      un: _ncmProTemp.unidad || 'un',
      cant: cant,
      precio: precio
    });
  }
  
  // Limpiar campos y mantener el producto seleccionado
  document.getElementById('ncm-cant').value = '1';
  // No limpiar el producto para poder agregar más del mismo
  
  renderItemsNCM();
  actualizarTotalNCM();
  
  setTimeout(() => document.getElementById('ncm-cant').focus(), 100);
}

// ─── RENDER ITEMS ──────────────────────────────────────────────────────

function renderItemsNCM() {
  const el = document.getElementById('ncm-items-lista');
  if (!el) return;
  
  if (!_ncmItems.length) {
    el.innerHTML = '';
    return;
  }
  
  el.innerHTML = _ncmItems.map((it, i) => {
    const max = _ncmProdsDisponibles.find(p => p.id === it.id)?.cantidadDisponible || it.cant;
    return `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#fff;border-radius:10px;margin-bottom:6px;border:1.5px solid var(--brd);">
      <div style="flex:1;min-width:0;">
        <div style="font-weight:600;font-size:14px;">${esc(it.nom)}</div>
        <div style="font-size:12px;color:var(--txt2);">${fmt(it.precio)} × </div>
      </div>
      <input type="number" value="${it.cant}" min="0.01" max="${max}" step="0.5" inputmode="decimal"
        onchange="_ncmEditarCantidad(${i}, this.value)"
        style="width:80px;height:40px;font-size:16px;font-weight:700;text-align:center;border:2px solid var(--P);border-radius:8px;padding:0 6px;color:var(--PD);margin:0 8px;">
      <span style="font-size:13px;color:var(--txt2);min-width:26px;">${it.un}</span>
      <button onclick="eliminarItemNCM(${i})" 
        style="margin-left:8px;background:var(--DL);color:var(--D);border:none;border-radius:8px;padding:6px 10px;font-size:16px;cursor:pointer;min-width:38px;min-height:38px;">✕</button>
    </div>`;
  }).join('');
}

function _ncmEditarCantidad(idx, valor) {
  const it = _ncmItems[idx];
  if (!it) return;
  const cant = parseFloat(valor) || 0;
  if (cant <= 0) {
    // Reusar la función que ya existe
    eliminarItemNCM(idx);
    // Refrescar la lista de disponibles para que se vea el ✓ actualizado
    _renderProductosNCMDisponibles(document.getElementById('ncm-pro-q')?.value || '');
    return;
  }
  const max = _ncmProdsDisponibles.find(p => p.id === it.id)?.cantidadDisponible || it.cant;
  if (cant > max) {
    alert(`Máximo disponible: ${fmtN(max, 2)} ${it.un}`);
    it.cant = max;
  } else {
    it.cant = cant;
  }
  renderItemsNCM();
  actualizarTotalNCM();
}

function eliminarItemNCM(i) {
  _ncmItems.splice(i, 1);
  renderItemsNCM();
  actualizarTotalNCM();
  // Refrescar lista de productos disponibles para reflejar que ya no está en el carrito
  if (typeof _renderProductosNCMDisponibles === 'function') {
    _renderProductosNCMDisponibles(document.getElementById('ncm-pro-q')?.value || '');
  }
}

// ─── ACTUALIZAR TOTAL ─────────────────────────────────────────────────

function actualizarTotalNCM() {
  const total = _ncmItems.reduce((a, it) => a + it.precio * it.cant, 0);
  document.getElementById('ncm-total').textContent = fmt(total);
}

// ─── EMITIR NOTA DE CRÉDITO ──────────────────────────────────────────

async function emitirNCMovil() {
  const cid = document.getElementById('ncm-cli-id').value;
  if (!cid) { alert('Seleccioná un cliente'); return; }
  if (!_ncmItems.length) { alert('Agregá al menos un producto a devolver'); return; }
  
  const c = _clientes.find(x => x.id == cid);
  const total = Math.round(_ncmItems.reduce((a, it) => a + it.precio * it.cant, 0) * 100) / 100;
  const motivo = document.getElementById('ncm-motivo').value || 'devolucion';
  const remId = _ncmRemSel?.id || null;
  // Control final: ningún renglón puede pasar de lo vendido menos lo ya devuelto.
  if (_ncmRemSel) {
    const prods = _ncProductosRemito(_ncmRemSel);
    for (const it of _ncmItems) {
      const p = prods.find(x => String(x.id) === String(it.id));
      if (p && it.cant > p.queda + 1e-9) { alert(`${it.nom}: se pueden devolver como máximo ${fmtN(p.queda, 2)} ${it.un || ''}`); return; }
    }
  }
  
  const lineas = _ncmItems.slice(0, 5).map(it => `  • ${it.cant} ${it.un||'un'} — ${it.nom}`);
  if (_ncmItems.length > 5) lineas.push(`  • ... y ${_ncmItems.length - 5} más`);
  const msg = `¿Emitir nota de crédito?\n\nCliente: ${c?.nombre||''}\nMotivo: ${motivo}\nMonto: ${fmt(total)}\n\nProductos:\n${lineas.join('\n')}`;
  if (!confirm(msg)) return;
  
  const { data: nc, error } = await sb.from('notas_credito').insert({
    cliente_id: parseInt(cid),
    cliente: c?.nombre || '?',
    fecha: hoyLocal(),
    motivo: motivo,
    importe: total,
    items: _ncmItems,
    observaciones: '',
    remito_id: remId,
    vendedor: usuarioActual?.nombre || '',
    carga_id: _cargaActivaHoy?.id || null
  }).select().single();

  if (error) { alert('Error al emitir nota de crédito: ' + error.message); return; }

  // Saldo del cliente: sin tope en 0. Si el remito ya estaba cobrado, la
  // devolución queda como saldo a favor del cliente.
  if (c) {
    await sb.from('clientes').update({ saldo: Math.round(((c.saldo || 0) - total) * 100) / 100 }).eq('id', c.id);
  }
  // Remito: baja lo que queda por cobrar de ese remito.
  if (_ncmRemSel) {
    const nuevoSaldo = Math.max(0, Math.round((_ncSaldoRem(_ncmRemSel) - total) * 100) / 100);
    await sb.from('remitos').update({ saldo_pendiente: nuevoSaldo, cobrado: nuevoSaldo <= 0 }).eq('id', _ncmRemSel.id);
  }
  
  // Devolver stock
  for (const it of _ncmItems) {
    const prod = _productos.find(p => p.id === it.id);
    if (prod) {
      await sb.from('productos').update({ stock: (prod.stock || 0) + it.cant }).eq('id', prod.id);
    }
  }
  
  // Recargar
  await Promise.all([cargarClientes(), cargarNCs(), cargarRemitos(), cargarProductos()]);
  renderNCs();
  renderDash();
  
  mostrarConfirmacionNC('devolucion', c?.nombre, fmt(total));
}

// ─── CONFIRMACIÓN ──────────────────────────────────────────────────────

function mostrarConfirmacionNC(tipo, cliente, total) {
  // Eliminar cualquier overlay previo por las dudas
  document.getElementById('pm-nc-confirm')?.remove();

  const ov = document.createElement('div');
  ov.id = 'pm-nc-confirm';
  ov.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9999',
    'background:var(--bg)',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'padding:30px 20px',
    'text-align:center',
    '-webkit-tap-highlight-color:transparent'
  ].join(';');

  ov.innerHTML = `
    <div style="font-size:56px;margin-bottom:16px;">✅</div>
    <div style="font-size:20px;font-weight:700;color:var(--P);">Nota de crédito emitida</div>
    <div style="font-size:16px;font-weight:600;margin-top:8px;">${esc(cliente)}</div>
    <div style="font-size:18px;font-weight:700;color:var(--P);margin-top:4px;">${total}</div>
    <div style="font-size:13px;color:var(--txt2);margin-top:4px;">El saldo del cliente fue actualizado</div>
    <div style="display:flex;flex-direction:column;gap:10px;width:100%;max-width:400px;margin-top:24px;">
      <button onclick="document.getElementById('pm-nc-confirm').remove(); go('vendedor-home');" 
        style="width:100%;padding:16px;background:var(--P);color:#fff;border:none;border-radius:12px;font-size:16px;font-weight:600;cursor:pointer;">
        🏠 Volver al inicio
      </button>
      <button onclick="document.getElementById('pm-nc-confirm').remove(); abrirNCMovil();" 
        style="width:100%;padding:16px;background:var(--bg2);color:var(--txt);border:2px solid var(--brd);border-radius:12px;font-size:16px;font-weight:600;cursor:pointer;">
        📋 Nueva devolución
      </button>
    </div>
  `;

  document.body.appendChild(ov);
}

// ─── FILTRAR CLIENTES DENTRO DE UNA ZONA (PEDIDO MÓVIL) ──────────────

// Variable global para guardar los clientes de la zona seleccionada
let _pmClientesZonaActual = [];

function mostrarClientesZonaConBuscador(clientes) {
  const lista = document.getElementById('pm-cli-lista');
  const buscador = document.getElementById('pm-cli-buscador');
  const filtroInput = document.getElementById('pm-cli-filtro');
  
  if (!lista) return;
  
  // Guardar los clientes de la zona
  _pmClientesZonaActual = clientes;
  
  // Si no hay clientes, mostrar mensaje
  if (!clientes.length) {
    lista.innerHTML = `
      <div style="padding:20px;text-align:center;color:var(--txt2);font-size:14px;">
        No hay clientes en esta zona
      </div>
    `;
    if (buscador) buscador.style.display = 'none';
    return;
  }
  
  // Ordenar clientes
  clientes.sort((a,b) => (a.nombre||'').localeCompare(b.nombre||''));
  
  // Si hay más de 10 clientes, mostrar el buscador
  if (clientes.length > 10) {
    if (buscador) buscador.style.display = 'block';
    if (filtroInput) filtroInput.value = '';
  } else {
    if (buscador) buscador.style.display = 'none';
  }
  
  // Renderizar clientes
  renderizarClientesZona(clientes);
}

function renderizarClientesZona(clientes) {
  const lista = document.getElementById('pm-cli-lista');
  if (!lista) return;
  
  if (!clientes.length) {
    lista.innerHTML = `
      <div style="padding:20px;text-align:center;color:var(--txt2);font-size:14px;">
        No hay clientes que coincidan con el filtro
      </div>
    `;
    return;
  }
  
  lista.innerHTML = clientes.map(c => `
    <div onclick="selClienteMovil(${c.id})" 
      style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--brd);cursor:pointer;background:#fff;active:background:var(--PL);transition:background 0.15s;"
      onmouseover="this.style.background='var(--bg2)'" 
      onmouseout="this.style.background='#fff'">
      <div>
        <div style="font-size:15px;font-weight:600;">[${c.codigo||c.id}] ${esc(c.nombre.toUpperCase())}</div>
        <div style="font-size:12px;color:var(--txt2);">${esc(c.direccion||'')} ${esc(c.localidad||'')} · Tel: ${esc(c.telefono||'—')}</div>
      </div>
      <div style="text-align:right;min-width:80px;">
        <div style="font-size:14px;font-weight:700;color:${(c.saldo||0)>0?'var(--D)':'var(--P)'}">${fmt(c.saldo||0)}</div>
        <div style="font-size:10px;color:var(--txt2);">saldo</div>
      </div>
    </div>
  `).join('');
}

function filtrarClientesZona() {
  const filtro = document.getElementById('pm-cli-filtro');
  if (!filtro) return;
  
  const termino = filtro.value.toLowerCase().trim();
  const lista = document.getElementById('pm-cli-lista');
  if (!lista) return;
  
  // Si no hay clientes guardados, no hacer nada
  if (!_pmClientesZonaActual || !_pmClientesZonaActual.length) {
    lista.innerHTML = '<div style="padding:20px;text-align:center;color:var(--txt2);font-size:14px;">Primero seleccioná una zona</div>';
    return;
  }
  
  // Si no hay término de búsqueda, mostrar todos los clientes de la zona
  if (!termino) {
    renderizarClientesZona(_pmClientesZonaActual);
    return;
  }
  
  // Filtrar clientes por nombre o código
  const filtrados = _pmClientesZonaActual.filter(c => 
    (c.nombre || '').toLowerCase().includes(termino) ||
    String(c.codigo || c.id).includes(termino)
  );
  
  renderizarClientesZona(filtrados);
}

// Al retroceder desde la lista de productos del pedido móvil, si hay
// items en el carrito preguntar antes de descartar. Devuelve:
//   · true  → ya volvió (o no había nada que confirmar)
//   · false → el usuario canceló, hay que quedarse en el paso de productos
// Si confirma, limpia el carrito y vuelve a la lista de clientes de la
// localidad elegida (o al listado general de zonas si no eligió una).
function _pmIntentarVolverDeProductos(){
  // Sin items: vuelve directo, como antes.
  if(_pmCarrito.length === 0){
    volverHeaderPedidoMovil();
    return true;
  }
  // Con items: preguntar antes de descartar.
  const cant = _pmCarrito.length;
  const ok = confirm(
    '⚠️ Tenés ' + cant + ' producto' + (cant!==1?'s':'') + ' sin confirmar.\n\n' +
    '¿Querés descartar el pedido y volver a la lista de clientes?'
  );
  if(!ok) return false;  // canceló: quedarse en productos
  // Confirmó: limpiar carrito y volver.
  _pmCarrito = [];
  _pmProdActual = null;
  cerrarPopupMovil();          // por si el popup de cantidad quedó abierto
  actualizarCarritoBar();      // oculta la barra flotante
  volverHeaderPedidoMovil();   // vuelve a la localidad o al listado de zonas
  return true;
}

// Cancela el pedido actual: si hay items pide confirmación, después
// limpia el carrito y vuelve al paso de elegir cliente (o la localidad
// desde donde se abrió).
function _pmCancelarPedido(){
  const cant = _pmCarrito.length;
  const msg = cant === 0
    ? '¿Querés cancelar el pedido y volver a elegir cliente?'
    : '⚠️ Vas a cancelar el pedido con ' + cant + ' producto' + (cant!==1?'s':'') + ' sin confirmar.\n\n' +
      '¿Querés descartarlo y volver a elegir cliente?';

  if(!confirm(msg)) return false;

  _pmCarrito = [];
  _pmProdActual = null;
  cerrarPopupMovil();
  actualizarCarritoBar();
  _pmVolverAClientes();
  return true;
}

// ─── Ficha cliente (pantalla completa) ─────────────────────
function pmAbrirClienteInfo(){
  const pasoRes  = document.getElementById('pm-paso-resumen');
  const pasoProd = document.getElementById('pm-paso-productos');
  const pasoCli  = document.getElementById('pm-paso-cliente');
  const pasoZona = document.getElementById('pm-paso-zona');
  const pasoInfo = document.getElementById('pm-paso-cliente-info');
  const header   = document.getElementById('pm-header');

  if (pasoRes)  pasoRes.style.display  = 'none';
  if (pasoProd) { pasoProd.style.display = 'none'; pasoProd.classList.remove('on'); }
  if (pasoCli)  pasoCli.style.display  = 'none';
  if (pasoZona) pasoZona.style.display = 'none';
  if (pasoInfo) pasoInfo.style.display = 'flex';
  // Header oculto: la ficha tiene su propio título y toda la info ahí adentro.
  if (header) header.style.display = 'none';

  _pmRenderFichaCliente();
}

function pmCerrarClienteInfo(){ mostrarResumenMovil(); }

function _pmRenderFichaCliente(){
  const c = _clientes.find(x => x.id === _pmCliId);
  if (!c) return;
  const datos    = document.getElementById('pm-ficha-datos');
  const saldoDiv = document.getElementById('pm-ficha-saldo');
  const movsDiv  = document.getElementById('pm-ficha-movs');
  if (!datos || !saldoDiv || !movsDiv) return;

  const dias = diasDesde(c.ultimo_remito);
  const zona = _zonas.find(z => z.codigo === c.zona)?.descripcion || c.zona || '—';
  const saldo = c.saldo || 0;

  datos.innerHTML = `
    <div class="card" style="margin-bottom:12px;padding:14px;">
      <div style="font-size:18px;font-weight:700;color:var(--PD);margin-bottom:2px;">${esc(c.nombre)}</div>
      <div style="font-size:12px;color:var(--txt2);margin-bottom:10px;">[${esc(c.codigo||c.id)}]</div>
      <div style="display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px;">
        <span style="color:var(--txt2)">Dirección</span><span>${esc(c.direccion||'—')}</span>
        <span style="color:var(--txt2)">Localidad</span><span>${esc(c.localidad||'—')}</span>
        <span style="color:var(--txt2)">Zona</span><span>${esc(zona)}</span>
        <span style="color:var(--txt2)">Teléfono</span><span>${esc(c.telefono||'—')}</span>
        <span style="color:var(--txt2)">Vendedor</span><span>${esc(c.vendedor||'—')}</span>
        <span style="color:var(--txt2)">Cond. pago</span><span>${c.condicion_pago?c.condicion_pago+' días':'Contado'}</span>
        <span style="color:var(--txt2)">Descuento</span><span>${c.descuento||0}%</span>
        ${dias!==null?`<span style="color:var(--txt2)">Último rem.</span><span>hace ${dias}d</span>`:''}
      </div>
    </div>`;

  saldoDiv.innerHTML = `
    <div style="background:${saldo>0?'var(--DL)':'var(--PL)'};border-radius:12px;padding:16px;margin-bottom:16px;text-align:center;">
      <div style="font-size:11px;color:${saldo>0?'var(--D)':'var(--PD)'};font-weight:700;text-transform:uppercase;letter-spacing:.5px;">Saldo actual</div>
      <div style="font-size:32px;font-weight:700;color:${saldo>0?'var(--D)':'var(--PD)'};margin-top:4px;">${fmt(saldo)}</div>
      <div style="font-size:11px;color:var(--txt2);margin-top:4px;">${saldo>0?'Lo que debe el cliente':'Sin deuda pendiente'}</div>
    </div>`;

  movsDiv.innerHTML = '<div style="text-align:center;padding:20px;color:var(--txt2);font-size:13px">Cargando movimientos...</div>';
  _pmCargarMovimientosFicha(c.id);
}

async function _pmCargarMovimientosFicha(clienteId){
  const movsDiv = document.getElementById('pm-ficha-movs');
  if (!movsDiv) return;

  const desde = new Date();
  desde.setMonth(desde.getMonth() - 2);
  const desdeStr = desde.toISOString().split('T')[0];

  try {
    const [r1, r2, r3] = await Promise.all([
      sb.from('remitos').select('id,fecha,total,cobrado,anulado').eq('cliente_id', clienteId).gte('fecha', desdeStr).order('fecha',{ascending:false}),
      sb.from('cobros').select('id,fecha,importe,forma,estado_rendicion').eq('cliente_id', clienteId).gte('fecha', desdeStr).order('fecha',{ascending:false}),
      sb.from('notas_credito').select('id,fecha,importe,motivo').eq('cliente_id', clienteId).gte('fecha', desdeStr).order('fecha',{ascending:false}),
    ]);

    const remitos = (r1.data||[]).filter(x=>!x.anulado).slice(0,5);
    const cobros  = (r2.data||[]).slice(0,5);
    const ncs     = (r3.data||[]).slice(0,5);

    const movs = [
      ...remitos.map(r=>({fecha:r.fecha, tipo:'remito', desc:'Remito R-'+String(r.id).padStart(4,'0'), importe:r.total, cobrado:r.cobrado})),
      ...cobros.map(co=>({fecha:co.fecha, tipo:'cobro', desc:'Cobro '+co.forma, importe:co.importe, pendiente: co.estado_rendicion==='pendiente'})),
      ...ncs.map(n=>({fecha:n.fecha, tipo:'nc', desc:'NC '+(n.motivo||''), importe:Math.abs(n.importe)})),
    ].sort((a,b)=>b.fecha.localeCompare(a.fecha));

    if (!movs.length){
      movsDiv.innerHTML = '<div style="text-align:center;padding:20px;color:var(--txt2);font-size:13px">Sin movimientos en los últimos 2 meses</div>';
      return;
    }

    movsDiv.innerHTML = `
      <div style="font-size:11px;font-weight:700;color:var(--txt2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px;">Últimos movimientos</div>
      ${movs.map(m=>{
        const esEntrada = m.tipo==='cobro' || m.tipo==='nc';
        const color = esEntrada ? 'var(--P)' : 'var(--D)';
        const signo = esEntrada ? '−' : '+';
        let badge = '';
        if (m.tipo==='remito' && !m.cobrado) badge = '<span style="font-size:10px;background:#fff3e0;color:#e65100;padding:2px 6px;border-radius:4px;margin-left:6px">pendiente</span>';
        else if (m.tipo==='remito' && m.cobrado) badge = '<span style="font-size:10px;background:#e8f5e9;color:#2e7d32;padding:2px 6px;border-radius:4px;margin-left:6px">✓ cobrado</span>';
        else if (m.tipo==='cobro' && m.pendiente) badge = '<span style="font-size:10px;background:#fff3e0;color:#e65100;padding:2px 6px;border-radius:4px;margin-left:6px">s/validar</span>';
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:11px 0;border-bottom:0.5px solid var(--brd)">
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.desc)}${badge}</div>
            <div style="font-size:11px;color:var(--txt2);">${m.fecha}</div>
          </div>
          <div style="font-size:15px;font-weight:700;color:${color};flex-shrink:0;margin-left:10px;">${signo}${fmt(m.importe)}</div>
        </div>`;
      }).join('')}
      <div style="font-size:11px;color:var(--txt2);text-align:center;padding:12px 0;">Mostrando últimos 5 de cada tipo · para más detalle usá Cuentas corrientes</div>`;
  } catch (e) {
    console.error('[ficha]', e);
    movsDiv.innerHTML = '<div style="text-align:center;padding:20px;color:var(--D);font-size:13px">No se pudieron cargar los movimientos</div>';
  }
}

// Vuelve al paso de elegir cliente. Si el pedido se abrió desde una
// localidad (pm-paso-zona), vuelve a esa localidad; si no, al listado
// general de localidades.
function _pmVolverAClientes(){
  const pasoRes  = document.getElementById('pm-paso-resumen');
  if(pasoRes) pasoRes.style.display = 'none';
  const pasoProd = document.getElementById('pm-paso-productos');
  if(pasoProd){ pasoProd.style.display = 'none'; pasoProd.classList.remove('on'); }

  const header = document.getElementById('pm-header');
  if(header) header.style.display = '';
  const btnProdHdr = document.getElementById('pm-btn-productos-header');
  if(btnProdHdr) btnProdHdr.style.display = 'none';
  const cliBusq = document.getElementById('pm-cli-busq-wrap');
  if(cliBusq) cliBusq.style.display = 'block';
  const proBusq = document.getElementById('pm-pro-busq-wrap');
  if(proBusq) proBusq.style.display = 'none';
  const cliInfoHdr = document.getElementById('pm-cli-info-header');
  if (cliInfoHdr) cliInfoHdr.style.display = '';
  const busqHdrWrap = document.getElementById('pm-pro-busq-header-wrap');
  if (busqHdrWrap) busqHdrWrap.style.display = 'none';
  const busqHdrInput = document.getElementById('pm-pro-busq-header');
  if (busqHdrInput) busqHdrInput.value = '';
  _pmBusquedaTexto = '';

  _pmVisitoGrilla = false;
  const pasoInfoReset = document.getElementById('pm-paso-cliente-info');
  if (pasoInfoReset) pasoInfoReset.style.display = 'none';

  // Reset del nombre / saldo en el header
  const nombreEl = document.getElementById('pm-cli-nombre');
  if(nombreEl) nombreEl.textContent = 'Seleccioná un cliente';
  const detalleEl = document.getElementById('pm-cli-detalle');
  if(detalleEl) detalleEl.textContent = '';
  const saldoWrap = document.getElementById('pm-cli-saldo-wrap');
  if(saldoWrap) saldoWrap.style.display = 'none';

  _pmCliId = null;

  // Vista correcta según cómo llegó
  const pasoZona = document.getElementById('pm-paso-zona');
  const pasoCli  = document.getElementById('pm-paso-cliente');
  if(_pmZonaActual){
    if(pasoZona) pasoZona.style.display = 'block';
    if(pasoCli)  pasoCli.style.display  = 'none';
    pmRenderZonaClientes('');
  } else {
    if(pasoZona) pasoZona.style.display = 'none';
    if(pasoCli)  pasoCli.style.display  = 'block';
    renderClientesPorZona();
  }

  // Limpiar buscador del header
  const busqCli = document.getElementById('pm-cli-busq');
  if(busqCli) busqCli.value = '';
  const resCli = document.getElementById('pm-cli-busq-resultados');
  if(resCli){ resCli.style.display = 'none'; resCli.innerHTML = ''; }
}

// Modificar la función que se ejecuta al seleccionar una zona en pedido
// Reemplazar la parte del modo pedido en seleccionarZonaUniversal()

function volverHeaderPedidoMovil() {
  // Si estamos en la vista de una localidad → volver al listado de zonas
  const pasoZona = document.getElementById('pm-paso-zona');
  if (pasoZona && pasoZona.style.display !== 'none') {
    pmVolverAZonas();
    return;
  }

  const pasoProductos = document.getElementById('pm-paso-productos');
  const pasoCliente = document.getElementById('pm-paso-cliente');

  const enProductos = pasoProductos &&
                      pasoProductos.style.display !== 'none' &&
                      pasoProductos.classList.contains('on');

  if (enProductos) {
    // Si vino de una localidad, volver a esa localidad
    if (_pmZonaActual) { pmAbrirZona(_pmZonaActual); return; }

    pasoProductos.style.display = 'none';
    pasoProductos.classList.remove('on');
    if (pasoCliente) pasoCliente.style.display = 'block';

    const cliBusq = document.getElementById('pm-cli-busq-wrap');
    const proBusq = document.getElementById('pm-pro-busq-wrap');
    if (cliBusq) cliBusq.style.display = 'block';
    if (proBusq) proBusq.style.display = 'none';

    const busqCli = document.getElementById('pm-cli-busq');
    if (busqCli) busqCli.value = '';
    const resCli = document.getElementById('pm-cli-busq-resultados');
    if (resCli) { resCli.style.display = 'none'; resCli.innerHTML = ''; }

    const nombreEl = document.getElementById('pm-cli-nombre');
    if (nombreEl) nombreEl.textContent = 'Seleccioná un cliente';
    const detalleEl = document.getElementById('pm-cli-detalle');
    if (detalleEl) detalleEl.textContent = '';
    const saldoEl = document.getElementById('pm-cli-saldo');
    if (saldoEl) saldoEl.textContent = '';
    const saldoWrap = document.getElementById('pm-cli-saldo-wrap');
    if (saldoWrap) saldoWrap.style.display = 'none';

    _pmCliId = null;
    _pmClientesZonaActual = [];
    _cobZonaInput = '';

    const carritoBar = document.getElementById('pm-carrito-bar');
    if (carritoBar) carritoBar.style.display = 'none';

    // Al volver de Productos a Cliente, mostrar de nuevo el botón volver
    const btnVolver = document.getElementById('pm-btn-volver-header');
    if (btnVolver) btnVolver.style.display = '';

    renderClientesPorZona();
    return;
  }

  // Si el usuario llegó desde "Mis pedidos" (botón + Nuevo pedido), volver ahí
  if (_pmOrigen === 'mis-pedidos') {
    _pmOrigen = null;
    verMisPedidosHoy();
    return;
  }

  go('vendedor-home');
}

function toggleItemsPedido() {
  const lista = document.getElementById('np-items-lista');
  const btn = document.getElementById('np-toggle-items');
  if (!lista || !btn) return;
  
  const isHidden = lista.style.display === 'none';
  lista.style.display = isHidden ? '' : 'none';
  btn.innerHTML = isHidden ? '▼ Ocultar' : '▶ Mostrar';
}

// ─── BADGE PARA UNIDAD DE MEDIDA ───
function badgeUnidad(unidad) {
  if (!unidad) return '📦 Un';
  const u = unidad.toLowerCase().trim();
  const esPeso = ['kg','kilo','kilos','k','kilogramo','kilogramos'].includes(u);
  return esPeso ? '⚖️ Kg' : '📦 ' + unidad.charAt(0).toUpperCase() + unidad.slice(1);
}

function filtrarProductosMovil() {
  const input = document.getElementById('pm-pro-busq');
  const resultados = document.getElementById('pm-pro-busq-resultados');
  const marcasLista = document.getElementById('pm-marcas-lista');
  if (!input || !resultados || !marcasLista) return;
  
  const q = input.value.toLowerCase().trim();
  
  // Si no hay búsqueda, ocultar resultados y mostrar marcas
  if (!q) {
    resultados.style.display = 'none';
    resultados.innerHTML = '';
    marcasLista.style.display = 'block';
    // Recargar marcas (para que no quede vacío)
    cargarMarcasMovil();
    return;
  }
  
  // Buscar productos que coincidan
  const coincidencias = _productos.filter(p => 
    p.activo !== false &&
    ((p.nombre || '').toLowerCase().includes(q) || 
     String(p.codigo || '').includes(q))
  );
  
  if (!coincidencias.length) {
    resultados.style.display = 'block';
    resultados.innerHTML = '<div style="padding:16px;text-align:center;color:var(--txt2);font-size:14px;">❌ No hay productos que coincidan</div>';
    marcasLista.style.display = 'none';
    return;
  }
  
  // Mostrar resultados en una lista plana
  resultados.style.display = 'block';
  marcasLista.style.display = 'none';
  resultados.innerHTML = coincidencias.map(p => {
    const si = _stockInfo(p);
    const enCarrito = _pmCarrito.find(x => x.id === p.id);
    return `
      <div onclick="abrirPopupMovil(${p.id})" 
        style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--brd);cursor:pointer;background:${enCarrito?'var(--PL)':'var(--bg)'};min-height:56px;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.nombre)}</div>
          <div style="font-size:11px;color:var(--txt2);">${esc(p.proveedor_nom || '')} · Cód: ${p.codigo || p.id}</div>
          <div style="font-size:11px;color:${si.color};font-weight:${si.peso};">${si.txt}</div>
          ${enCarrito ? `<div style="font-size:11px;color:var(--P);font-weight:600;">✓ ${enCarrito.cant} en pedido</div>` : ''}
        </div>
        <div style="text-align:right;flex-shrink:0;margin-left:10px;">
          <div style="font-size:15px;font-weight:700;color:var(--PD);">${fmt(p.precio)}</div>
          <div style="font-size:10px;color:var(--txt2);">${p.unidad || ''}</div>
        </div>
      </div>
    `;
  }).join('');
}

function limpiarBuscadorProductosMovil() {
  const input = document.getElementById('pm-pro-busq');
  const resultados = document.getElementById('pm-pro-busq-resultados');
  const marcasLista = document.getElementById('pm-marcas-lista');
  
  if (input) {
    input.value = '';
    input.blur(); // opcional: quita el foco para cerrar el teclado
  }
  if (resultados) {
    resultados.style.display = 'none';
    resultados.innerHTML = '';
  }
  if (marcasLista) {
    marcasLista.style.display = 'block';
  }
  // Recargar marcas para que reflejen el carrito actualizado
  cargarMarcasMovil();
}

/**
 * Recalcula y actualiza el total de la Nota de Crédito
 * Se llama desde el input de precio de producto en el modal de NC.
 */
function calcNCItem() {
  // Re-renderizar la lista de items de la NC
  renderItemsNC();
}

function renderClientesPorZona() {
  const contenedor = document.getElementById('pm-zonas-lista');
  const busqueda = document.getElementById('pm-cli-busq');
  if (!contenedor) return;

  // Si hay búsqueda global activa, no pisar los acordeones
  if (busqueda && busqueda.value.trim().length > 0) return;

  const clientesActivos = _clientes.filter(c => c.activo !== false);
  const zonasMap = {};
  clientesActivos.forEach(c => {
    const zona = c.zona || 'Sin zona';
    if (!zonasMap[zona]) zonasMap[zona] = [];
    zonasMap[zona].push(c);
  });

  const zonasOrdenadas = Object.keys(zonasMap).sort((a, b) => a.localeCompare(b));

  if (!zonasOrdenadas.length) {
    contenedor.innerHTML = '<div class="empty">No hay clientes cargados</div>';
    return;
  }

  contenedor.innerHTML = `<div style="display:flex; flex-direction:column; gap:12px;">${zonasOrdenadas.map(zona => {
    const clientes = zonasMap[zona].sort((a, b) => a.nombre.localeCompare(b.nombre));
    const zonaDisplay = zona === 'Sin zona' ? '🌍 Sin zona' : (nombreZona(zona) || zona);
    const zonaJsSafe = zona.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `
      <div class="zona-item" onclick="pmAbrirZona('${zonaJsSafe}')"
        style="display:flex; justify-content:space-between; align-items:center; padding:14px; background:var(--bg2); border:1.5px solid #000; border-radius:12px; cursor:pointer; user-select:none; -webkit-tap-highlight-color:transparent; gap:14px; transition:background 0.15s;"
        onmouseover="this.style.background='var(--PL)'" onmouseout="this.style.background='var(--bg2)'">
        <div style="flex:1; min-width:0; font-weight:700; font-size:15px; color:var(--txt); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">🗺 ${esc(zonaDisplay)}</div>
        <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
          <span class="b bP" style="font-size:10px;">${clientes.length}</span>
          <span style="font-size:18px; color:var(--P); font-weight:700; line-height:1; transition:transform 0.2s;">›</span>
        </div>
      </div>
    `;
  }).join('')}</div>`;
}

function toggleZonaAcordeon(header) {
  const clientesDiv = header.nextElementSibling;
  const chevron = header.querySelector('.zona-chevron');
  if (!clientesDiv) return;
  const isOpen = clientesDiv.style.display === 'block';
  clientesDiv.style.display = isOpen ? 'none' : 'block';
  if (chevron) chevron.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(90deg)';
}

function filtrarClientesPorZonaGlobal() {
  const input = document.getElementById('pm-cli-busq');
  if (!input) return;
  const q = input.value.trim().toLowerCase();

  // ¿Estamos en la vista de una localidad? Entonces el header filtra clientes
  // de esa localidad. Si no, filtra el listado general de zonas.
  const pasoZona = document.getElementById('pm-paso-zona');
  const enZona = pasoZona && pasoZona.style.display !== 'none';

  if (enZona) {
    pmRenderZonaClientes(q);
    return;
  }

  const contenedor = document.getElementById('pm-zonas-lista');
  const resultadosBusq = document.getElementById('pm-cli-busq-resultados');
  if (!contenedor || !resultadosBusq) return;

  if (q.length === 0) {
    contenedor.style.display = 'block';
    resultadosBusq.style.display = 'none';
    resultadosBusq.innerHTML = '';
    renderClientesPorZona();
    return;
  }

  const clientesActivos = _clientes.filter(c => c.activo !== false);
  const coincidencias = clientesActivos.filter(c =>
    (c.nombre || '').toLowerCase().includes(q) ||
    String(c.codigo || '').includes(q) ||
    (c.localidad || '').toLowerCase().includes(q)
  );

  contenedor.style.display = 'none';

  if (!coincidencias.length) {
    resultadosBusq.style.display = 'block';
    resultadosBusq.innerHTML = '<div style="padding:20px; text-align:center; color:var(--txt2);">❌ No se encontraron clientes</div>';
    return;
  }

  resultadosBusq.style.display = 'block';
  resultadosBusq.innerHTML = coincidencias.map(c => `
    <div onclick="selClienteMovil(${c.id})" 
      style="display:flex; justify-content:space-between; align-items:center; padding:12px 14px; border-bottom:1px solid var(--brd); cursor:pointer; background:#fff;"
      onmouseover="this.style.background='var(--bg2)'" onmouseout="this.style.background='#fff'">
      <div>
        <div style="font-size:14px; font-weight:600;">${esc(c.nombre)}</div>
        <div style="font-size:12px; color:var(--txt2);">${esc(c.localidad||'')} ${c.telefono ? '· '+c.telefono : ''}</div>
      </div>
      <div style="font-size:14px; font-weight:700; color:${(c.saldo||0)>0?'var(--D)':'var(--P)'};">${fmt(c.saldo||0)}</div>
    </div>
  `).join('');
}

// ─── RENDERIZAR PRODUCTOS DENTRO DE UN ACORDEÓN ───
function _pmRenderProductosEnAcordeon(marca, key, pref) {
  const div = document.getElementById(`${pref}-prods-${key}`);
  if (!div) return;
  const items = _pmItemsActuales() || [];
  const prods = _productos.filter(p => _pmMarcaDe(p) === marca && p.activo !== false);
  div.innerHTML = prods.map(p => {
    const enCarrito = items.find(x => x.id === p.id);
    const si = _stockInfo(p);
    return `<div onclick="abrirPopupMovil(${p.id})" 
      style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid var(--brd);cursor:pointer;background:${enCarrito?'var(--PL)':'#fff'};border-left:${enCarrito?'4px solid var(--P)':'4px solid transparent'}">
      <div style="flex:1">
        <div style="font-size:15px;font-weight:${enCarrito?'700':'500'}">${esc(p.nombre)}</div>
        <div style="font-size:12px;color:${si.color};font-weight:${si.peso};margin-top:2px">${si.txt}</div>
        ${enCarrito?`<div style="font-size:12px;color:var(--P);font-weight:600">✓ ${enCarrito.cant} ${p.unidad||''} en pedido</div>`:''}
      </div>
      <div style="text-align:right;margin-left:12px">
        <div style="font-size:15px;font-weight:700;color:var(--PD)">${fmt(p.precio||0)}</div>
        <div style="width:30px;height:30px;border-radius:50%;background:var(--P);color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;margin-left:auto;margin-top:2px">+</div>
      </div>
    </div>`;
  }).join('') || `<div style="padding:14px 18px;color:var(--txt2);font-size:13px">Sin productos</div>`;
}

// ─── ACTUALIZAR BADGE DEL ACORDEÓN DE UNA MARCA ───
function _pmActualizarBadgeMarca(prodId) {
  const prod = _productos.find(p => p.id === prodId);
  if (!prod) return;
  const marca = _pmMarcaDe(prod);
  const key = marca.replace(/[^a-zA-Z0-9]/g, '_');
  const badgeEl = document.getElementById(`pm-badge-${key}`);
  if (!badgeEl) return;
  const items = _pmItemsActuales() || [];
  const enCarrito = items.filter(x => {
    const p = _productos.find(pp => pp.id === x.id);
    return p && _pmMarcaDe(p) === marca;
  });
  if (enCarrito.length > 0) {
    badgeEl.textContent = `${enCarrito.length} ✓`;
    badgeEl.style.display = 'inline-block';
  } else {
    badgeEl.textContent = '';
    badgeEl.style.display = 'none';
  }
}


// =====================================================
// SWIPE ENTRE PANTALLAS (estilo Moviler) — código genérico
// Distribuidora Lila
// =====================================================
// Qué hace: detecta cuando el vendedor desliza el dedo hacia la
// izquierda o derecha sobre un contenedor, y dispara una función
// para "avanzar" o "retroceder" de pantalla — igual que en Moviler,
// donde no hay botón "Siguiente", se cambia deslizando.
//
// No depende de nada (sin librerías), va directo en cualquier
// archivo js/ existente. Pegar esto al final del archivo donde
// esté la lógica de "venta móvil" (probablemente js/ventas.js).
// =====================================================

// Umbral mínimo de arrastre horizontal para que cuente como swipe
// (en píxeles). Si el dedo se movió menos que esto, no pasa nada
// (para no confundir con un scroll vertical accidental).
const SWIPE_UMBRAL_PX = 70;

// Cuánto más horizontal que vertical tiene que ser el movimiento
// para contar como swipe de cambio de pantalla, y no un scroll
// de lista. 1.5 = el movimiento horizontal debe ser al menos
// 1.5 veces el vertical.
const SWIPE_RATIO_MIN = 1.5;

/**
 * Engancha detección de swipe horizontal sobre un elemento.
 *
 * @param {HTMLElement} elemento   El contenedor donde se escucha el gesto
 *                                 (ej: el div que envuelve el paso actual del pedido).
 * @param {Function} onSwipeIzq   Se llama cuando el dedo se arrastra hacia la
 *                                 izquierda (avanzar de pantalla: Cliente → Items → Resumen).
 * @param {Function} onSwipeDer   Se llama cuando el dedo se arrastra hacia la
 *                                 derecha (retroceder de pantalla).
 */
function habilitarSwipe(elemento, onSwipeIzq, onSwipeDer) {
  let startX = 0, startY = 0, startT = 0, ignorar = false;

  elemento.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    startT = Date.now();
    // Si el dedo arrancó sobre un campo de texto (buscador, cantidad),
    // es para mover el cursor / seleccionar, no para cambiar de pantalla.
    ignorar = !!(e.target && e.target.closest && e.target.closest('input, textarea, select'));
  }, { passive: true });

  elemento.addEventListener('touchend', (e) => {
    if (ignorar) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    const dt = Date.now() - startT;

    const distanciaHorizontal = Math.abs(dx);
    const distanciaVertical = Math.abs(dy);

    // Filtro 1: tiene que superar el umbral mínimo
    if (distanciaHorizontal < SWIPE_UMBRAL_PX) return;

    // Filtro 2: tiene que ser claramente más horizontal que vertical
    // (si no, es un scroll de lista, no un cambio de pantalla)
    if (distanciaHorizontal < distanciaVertical * SWIPE_RATIO_MIN) return;

    // Filtro 3: que no haya sido demasiado lento (600ms es generoso)
    if (dt > 600) return;

    // El gesto ya fue de ESTE contenedor: que no lo procese también un
    // contenedor padre con su propio swipe (ej: #pm-paso-zona está
    // dentro de #p-pedido-movil). Sin esto, un mismo deslizamiento
    // dispara dos navegaciones seguidas.
    e.stopPropagation();

    if (dx < 0) {
      onSwipeIzq && onSwipeIzq();   // deslizó hacia la izquierda → avanzar
    } else {
      onSwipeDer && onSwipeDer();   // deslizó hacia la derecha → retroceder
    }
  }, { passive: true });
}

// Engancha swipe derecho sobre un panel completo: al deslizar hacia la
// derecha, vuelve a vendedor-home. Se usa en paneles que no tienen
// pasos internos (NC móvil, Hoja de ruta): un solo swipe alcanza para
// volver. Se engancha una sola vez por contenedor (dataset.swipeOn).
function _initSwipeVolverHome(panelId){
  const panel = document.getElementById(panelId);
  if (!panel || panel.dataset.swipeOn) return;
  panel.dataset.swipeOn = '1';
  habilitarSwipe(
    panel,
    () => {},                        // swipe izq: no aplica
    () => go('vendedor-home')        // swipe der: volver al home
  );
}

// ─────────────────────────────────────────────────────────────
// Swipe del pedido móvil — carrusel completo, como Moviler:
//   izquierda (avanzar):  Productos → Resumen
//   derecha   (volver):   Resumen → Productos → Cliente/Zona → Home
// Si el usuario eligió al cliente desde una localidad, el retroceso
// desde Productos vuelve a esa localidad, no al listado de zonas.
// La vista de zona (#pm-paso-zona) tiene su propio swipe
// (initSwipeZonaPedido) y NO llega hasta acá gracias al
// stopPropagation de habilitarSwipe().
// ─────────────────────────────────────────────────────────────
function initSwipePedidoMovil() {
  const cont = document.getElementById('p-pedido-movil');
  if (!cont || cont.dataset.swipeOn) return;
  cont.dataset.swipeOn = '1';

  const visible = (id) => {
    const el = document.getElementById(id);
    return !!el && getComputedStyle(el).display !== 'none';
  };
  const irAHome = () => {
    if (_pmOrigen === 'mis-pedidos') { _pmOrigen = null; verMisPedidosHoy(); }
    else { go('vendedor-home'); }
  };

  habilitarSwipe(
    cont,
    // ── swipe izquierda (avanzar) ──
    () => {
      if (visible('pm-paso-cliente-info')) {
        // Ficha cliente → volver a Mi pedido
        pmCerrarClienteInfo();
      } else if (visible('pm-paso-resumen')) {
        // Mi pedido → grilla (solo si ya la visitó antes)
        if (_pmVisitoGrilla) volverProductosMovil();
      }
    },
    // ── swipe derecha (retroceder) ──
    () => {
      if (visible('pm-paso-resumen')) {
        // Mi pedido → abrir Ficha cliente
        pmAbrirClienteInfo();
      } else if (visible('pm-paso-productos')) {
        // Grilla → volver a Mi pedido
        mostrarResumenMovil();
      } else if (visible('pm-paso-cliente')) {
        irAHome();
      } else if (!document.getElementById('pm-paso-cliente')) {
        irAHome();
      }
    }
  );
}

// Llamar initSwipePedidoMovil() una vez, al final de la función que
// abre la pantalla de pedido móvil (abrirPedidoMovil(), en ventas.js
// — buscar esa función ahí y agregar la llamada al final).

// =====================================================
// APLICADO A COBRANZA MÓVIL (código real, ya con los ids
// verdaderos de tesoreria.js — esto sí es copy-paste directo)
// =====================================================
// A diferencia de Pedido, Cobranza NO es un wizard simétrico:
// avanzar (de "elegir cliente" a "cargar cobro") ya pasa solo al
// tocar un cliente de la lista. Lo que faltaba era volver para atrás
// deslizando, en vez de depender solo del botón.

function initSwipeCobranza() {
  // Paso cobro (cargando forma/importe): swipe derecha vuelve a elegir cliente
  const pasoCobro = document.getElementById('cobm-paso-cobro');
  if (pasoCobro && !pasoCobro.dataset.swipeOn) {
    pasoCobro.dataset.swipeOn = '1';
    habilitarSwipe(
      pasoCobro,
      () => {},
      () => cobmVolverAcciones()
    );
  }

  // Paso cliente (listado de zonas): swipe derecha vuelve al home
  const pasoCli = document.getElementById('cobm-paso-cliente');
  if (pasoCli && !pasoCli.dataset.swipeOn) {
    pasoCli.dataset.swipeOn = '1';
    habilitarSwipe(
      pasoCli,
      () => {},
      () => go('vendedor-home')
    );
  }
}

// Llamar initSwipeCobranza() una vez, al abrir la pantalla de cobranza
// móvil (por ejemplo, junto a donde ya se llama initDropdownCobMovil()).

// ═══════════════════════════════════════════════════════════
// VISTA DE ZONA (reemplaza el acordeón inline)
// ═══════════════════════════════════════════════════════════
let _pmZonaActual = null;

function pmAbrirZona(codigoZona) {
  _pmZonaActual = codigoZona;

  let pasoZona = document.getElementById('pm-paso-zona');
  if (!pasoZona) {
    pasoZona = document.createElement('div');
    pasoZona.id = 'pm-paso-zona';
    pasoZona.style.cssText = 'display:none; height:100%; overflow-y:auto; padding:12px 14px 20px; -webkit-overflow-scrolling:touch;';
    const pasoCli = document.getElementById('pm-paso-cliente');
    if (pasoCli && pasoCli.parentNode) {
      pasoCli.parentNode.insertBefore(pasoZona, pasoCli.nextSibling);
    }
  }

  const zonaTitulo = codigoZona === 'Sin zona' ? 'Sin zona' : (nombreZona(codigoZona) || codigoZona);

  pasoZona.innerHTML = `
    <div style="margin-bottom:14px;">
      <div style="font-size:11px; color:var(--txt2); font-weight:600; text-transform:uppercase; letter-spacing:0.5px;">Localidad</div>
      <div style="font-size:19px; font-weight:700; color:var(--PD); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(zonaTitulo)}</div>
    </div>
    <div id="pm-zona-lista"></div>
  `;

  // Ocultar pasos que puedan estar visibles si venimos desde Productos o
  // Resumen (swipe derecha). Sin esto, se vería la vista de zona debajo de
  // los productos porque el panel es el mismo.
  const pasoProductos = document.getElementById('pm-paso-productos');
  if (pasoProductos) { pasoProductos.style.display = 'none'; pasoProductos.classList.remove('on'); }
  const pasoResumen = document.getElementById('pm-paso-resumen');
  if (pasoResumen) pasoResumen.style.display = 'none';

  const pasoCli = document.getElementById('pm-paso-cliente');
  if (pasoCli) pasoCli.style.display = 'none';
  pasoZona.style.display = 'block';

  // Preparar el buscador del header para que filtre solo esta localidad
  const busq = document.getElementById('pm-cli-busq');
  if (busq) {
    busq.value = '';
    busq.placeholder = `🔍 Buscar en ${zonaTitulo}...`;
  }
  const resultados = document.getElementById('pm-cli-busq-resultados');
  if (resultados) { resultados.style.display = 'none'; resultados.innerHTML = ''; }

  pmRenderZonaClientes('');

  // En la vista de localidad el botón volver sigue siendo útil (vuelve a
  // zonas), así que lo aseguramos visible.
  const btnVolverZona = document.getElementById('pm-btn-volver-header');
  if (btnVolverZona) btnVolverZona.style.display = '';

  initSwipeZonaPedido();
}

function pmRenderZonaClientes(filtro) {
  const lista = document.getElementById('pm-zona-lista');
  if (!lista) return;
  const q = (filtro || '').trim().toLowerCase();

  let clientes = _clientes.filter(c => c.activo !== false && (c.zona || 'Sin zona') === _pmZonaActual);

  if (q) {
    clientes = clientes.filter(c =>
      (c.nombre || '').toLowerCase().includes(q) ||
      String(c.codigo || '').includes(q) ||
      (c.telefono || '').includes(q)
    );
  }

  clientes.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

  if (!clientes.length) {
    lista.innerHTML = '<div style="padding:24px 16px; text-align:center; color:var(--txt2); font-size:14px;">'
      + (q ? '❌ No hay clientes que coincidan con la búsqueda' : 'No hay clientes en esta localidad')
      + '</div>';
    return;
  }

  lista.innerHTML = clientes.map(c => `
    <div onclick="selClienteMovil(${c.id})"
      style="display:flex; justify-content:space-between; align-items:center; padding:14px 16px; border-bottom:1px solid var(--brd); cursor:pointer; background:#fff;"
      onmouseover="this.style.background='var(--bg2)'" onmouseout="this.style.background='#fff'">
      <div style="flex:1; min-width:0;">
        <div style="font-size:15px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">[${c.codigo || c.id}] ${esc(c.nombre.toUpperCase())}</div>
        <div style="font-size:12px; color:var(--txt2); margin-top:2px;">${esc(c.direccion || '')}${c.direccion && c.localidad ? ' · ' : ''}${esc(c.localidad || '')}${c.telefono ? ' · Tel: ' + esc(c.telefono) : ''}</div>
      </div>
      <div style="text-align:right; min-width:80px; flex-shrink:0; margin-left:10px;">
        <div style="font-size:15px; font-weight:700; color:${(c.saldo || 0) > 0 ? 'var(--D)' : 'var(--P)'};">${fmt(c.saldo || 0)}</div>
        <div style="font-size:10px; color:var(--txt2);">saldo</div>
      </div>
    </div>
  `).join('');
}


function pmVolverAZonas() {
  _pmZonaActual = null;
  const pasoZona = document.getElementById('pm-paso-zona');
  const pasoCli = document.getElementById('pm-paso-cliente');
  if (pasoZona) pasoZona.style.display = 'none';
  if (pasoCli) pasoCli.style.display = 'block';

  // Restaurar el placeholder del buscador y limpiar cualquier texto
  const busq = document.getElementById('pm-cli-busq');
  if (busq) {
    busq.value = '';
    busq.placeholder = '🔍 Buscar cliente por nombre o código...';
  }
  const resultados = document.getElementById('pm-cli-busq-resultados');
  if (resultados) { resultados.style.display = 'none'; resultados.innerHTML = ''; }

  renderClientesPorZona();
}

// Swipe derecho en la vista de zona = volver al listado de localidades.
// Se engancha una sola vez por contenedor (dataset.swipeOn evita duplicarlo).
function initSwipeZonaPedido() {
  const pasoZona = document.getElementById('pm-paso-zona');
  if (!pasoZona || pasoZona.dataset.swipeOn) return;
  pasoZona.dataset.swipeOn = '1';
  habilitarSwipe(
    pasoZona,
    () => {},          // swipe izq: no hace nada (no hay paso siguiente acá)
    () => pmVolverAZonas()  // swipe der = volver a la lista de zonas
  );
}

// Swipe vertical hacia abajo en el sheet de edición de pedido: guarda los
// cambios, cierra el sheet y vuelve a "Mis pedidos de hoy" con el acordeón
// del pedido editado abierto (mismo efecto que apretar "Guardar cambios").
// No se dispara si el gesto arranca sobre un input/textarea/select, ni
// dentro de la lista scrollable si esa lista no está arriba de todo.
function _initSwipeCerrarSheetEdit() {
  const sheet = document.getElementById('epm-sheet');
  if (!sheet || sheet.dataset.swipeDownOn) return;
  sheet.dataset.swipeDownOn = '1';

  let startX = 0, startY = 0, startT = 0, valido = false;

  sheet.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    startT = Date.now();
    // Ignorar si arranca sobre un input (ahí el usuario quiere escribir)
    const enInput = !!(e.target && e.target.closest && e.target.closest('input, textarea, select'));
    // Ignorar si arranca dentro de la lista scrollable y esa lista no
    // está arriba de todo (es scroll, no cerrar)
    let listaArriba = true;
    const lista = document.getElementById('epm-items');
    if (lista && e.target.closest && e.target.closest('#epm-items') && lista.parentElement) {
      listaArriba = lista.parentElement.scrollTop <= 1;
    }
    valido = !enInput && listaArriba;
  }, { passive: true });

  sheet.addEventListener('touchend', (e) => {
    if (!valido) return;
    const t = e.changedTouches[0];
    const dy = t.clientY - startY;
    const dx = t.clientX - startX;
    const dt = Date.now() - startT;
    // Filtros: mínimo 80px, claramente más vertical que horizontal,
    // y que no haya sido muy lento.
    if (Math.abs(dy) < 80) return;
    if (Math.abs(dy) < Math.abs(dx) * 1.5) return;
    if (dt > 800) return;
    if (dy > 0) guardarEditPedidoMovil();
  }, { passive: true });
}