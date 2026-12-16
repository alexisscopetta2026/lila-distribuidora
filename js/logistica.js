// ─── LOGÍSTICA: cargas, remitos (despacho), hoja de ruta ───
let _carNombreSugerido='';

async function cargarRemitos() {
  let all = [];
  let from = 0;
  const pageSize = 1000;
  let hasMore = true;

  while (hasMore) {
    const result = await q(
      sb
        .from('remitos')
        .select('*')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1),
      'remitos (página ' + (Math.floor(from / pageSize) + 1) + ')'
    );

    if (result === null) {
      _remitos = [];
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

  _remitos = all;
}

async function cargarCargas(){const {data}=await sb.from('cargas').select('*').order('created_at',{ascending:false});_cargas=data||[];}

// ─── CARGAS ───
function mostrarNuevaCarga(){
  document.getElementById('carga-vista-lista').style.display='none';
  document.getElementById('carga-vista-nueva').style.display='flex';
  // Mostrar el botón de refresco (solo aplica a la vista nueva)
  actualizarVisibilidadBotonRefresco('carga');
  const fecha=document.getElementById('car-fecha');
  if(fecha)fecha.value=hoyLocal();
  // Por defecto, mostrar solo los pedidos cargados HOY. Si quieren ver los de
  // días anteriores, cambian las fechas o tocan "Ver todos".
  const fFd=document.getElementById('car-fil-fd');
  const fFh=document.getElementById('car-fil-fh');
  if(fFd&&!fFd.value)fFd.value=hoyLocal();
  if(fFh&&!fFh.value)fFh.value=hoyLocal();
  const nomEl=document.getElementById('car-nombre');
  if(nomEl)nomEl.value='';
  _carNombreSugerido='';
  // Poblar filtros
  const zonas=[...new Set(_pedidos.filter(p=>p.estado==='pendiente').map(p=>p.zona||'').filter(Boolean))].sort();
  const locs=[...new Set(_pedidos.filter(p=>p.estado==='pendiente').map(p=>p.localidad||'').filter(Boolean))].sort();
  const vens=[...new Set(_pedidos.filter(p=>p.estado==='pendiente').map(p=>p.vendedor||'').filter(Boolean))].sort();
  const selZ=document.getElementById('car-fil-zona');
  selZ.innerHTML='<option value="">Todas las zonas</option>'+zonas.map(z=>`<option value="${z}">${nombreZona(z)}</option>`).join('');
  const selL=document.getElementById('car-fil-loc');
  selL.innerHTML='<option value="">Todas las localidades</option>'+locs.map(l=>`<option value="${l}">${l}</option>`).join('');
  const selV=document.getElementById('car-fil-ven');
  selV.innerHTML='<option value="">Todos</option>'+vens.map(v=>`<option value="${v}">${v}</option>`).join('');
  loadPedsCarga();
}

function ocultarNuevaCarga(){
  document.getElementById('carga-vista-lista').style.display='flex';
  document.getElementById('carga-vista-nueva').style.display='none';
  // Ocultar el botón de refresco (la lista de cargas no auto-refresca)
  actualizarVisibilidadBotonRefresco('carga');
}

async function abrirCarga(){ mostrarNuevaCarga(); }

function selAllPeds(val){
  document.querySelectorAll('#car-items-lista input[type=checkbox]').forEach(c=>c.checked=val);
  actualizarResumenCarga();
}

function actualizarResumenCarga(){
  const chks=[...document.querySelectorAll('#car-items-lista input[type=checkbox]:checked')];
  const pedIds=chks.map(c=>parseInt(c.value));
  const peds=_pedidos.filter(p=>pedIds.includes(p.id));
  const tot=peds.reduce((a,p)=>a+(p.total||0),0);
  const el=document.getElementById('car-resumen');
  if(el)el.innerHTML=`<b>${peds.length}</b> pedidos seleccionados · Total: <b style="color:var(--PD)">${fmt(tot)}</b>`;
  // Sugerir nombre de carga según la zona, si todos los pedidos seleccionados son de la misma
  const zonasSel=[...new Set(peds.map(p=>p.zona||'').filter(Boolean))];
  const sugerido=zonasSel.length===1?nombreZona(zonasSel[0]):'';
  const nomEl=document.getElementById('car-nombre');
  if(nomEl&&(nomEl.value===''||nomEl.value===_carNombreSugerido))nomEl.value=sugerido;
  _carNombreSugerido=sugerido;
}

async function loadPedsCarga(){
  const zona=document.getElementById('car-fil-zona')?.value||'';
  const loc=document.getElementById('car-fil-loc')?.value||'';
  const ven=document.getElementById('car-fil-ven')?.value||'';
  const fd=document.getElementById('car-fil-fd')?.value||'';
  const fh=document.getElementById('car-fil-fh')?.value||'';
  const pends=_pedidos.filter(p=>
    p.estado==='pendiente'&&
    (!zona||p.zona===zona)&&
    (!loc||(p.localidad||'')=== loc)&&
    (!ven||(p.vendedor||'').toLowerCase()===(ven).toLowerCase())&&
    (!fd||(p.fecha||'')>=fd)&&
    (!fh||(p.fecha||'')<=fh)
  ).sort((a,b)=>(a.zona||'').localeCompare(b.zona||'')||(a.localidad||'').localeCompare(b.localidad||''));
  const el=document.getElementById('car-items-lista');
  if(!el)return;
  if(!pends.length){el.innerHTML='<div class="empty">Sin pedidos pendientes con esos filtros</div>';actualizarResumenCarga();return;}
  el.innerHTML=pends.map(p=>{
    const c=_clientes.find(x=>x.id===p.cliente_id);
    return `<div style="display:flex;align-items:center;gap:6px;padding:4px 8px;border-bottom:1px solid var(--brd);font-size:12px">
      <input type="checkbox" id="chk-${p.id}" value="${p.id}" checked onchange="actualizarResumenCarga()" style="width:18px;height:18px;cursor:pointer;flex-shrink:0">
      <label for="chk-${p.id}" style="flex:1;cursor:pointer;line-height:1.3">
        <span style="font-weight:600">${esc(p.cliente)}</span>
        <span style="color:var(--txt2);font-size:11px;margin-left:8px">${esc(p.localidad||'')} · ${(_zonas.find(z=>z.codigo===p.zona)?.descripcion||p.zona)||''} · ${esc(p.vendedor||'—')} · ${p.fecha}</span>
        ${c?.direccion?`<span style="color:var(--txt2);font-size:11px;margin-left:8px">📍 ${esc(c.direccion)}</span>`:''}
      </label>
    </div>`;
  }).join('');
  actualizarResumenCarga();
}

// Actualización en vivo: cuando se arma una carga nueva, cada 25s (o al
// tocar 🔄) se vuelven a pedir los pedidos pendientes a Supabase para ver
// en tiempo real los que van llegando desde los vendedores.
// Preserva los checkboxes que el usuario ya marcó/desmarcó manualmente.
registrarRefresco('carga', async()=>{
  const vistaNueva = document.getElementById('carga-vista-nueva');
  if(!vistaNueva || vistaNueva.style.display === 'none') return;
  // Guardar estado actual de los checkboxes (marcados y desmarcados).
  const estadoPrevio = {};
  document.querySelectorAll('#car-items-lista input[type=checkbox]').forEach(c=>{
    estadoPrevio[c.value] = c.checked;
  });
  // Recargar pedidos desde Supabase y re-renderizar la lista.
  await cargarPedidos();
  await loadPedsCarga();
  // Restaurar el estado previo a los pedidos que ya existían (los nuevos
  // que aparezcan después del refresh vienen marcados por defecto).
  document.querySelectorAll('#car-items-lista input[type=checkbox]').forEach(c=>{
    if(c.value in estadoPrevio) c.checked = estadoPrevio[c.value];
  });
  actualizarResumenCarga();
});

async function guardarCarga(){
  const chks=[...document.querySelectorAll('#car-items-lista input[type=checkbox]:checked')];
  if(!chks.length){alert('Seleccioná al menos un pedido');return;}
  const pedIds=chks.map(c=>parseInt(c.value));
  const peds=_pedidos.filter(p=>pedIds.includes(p.id));
  const tot=peds.reduce((a,p)=>a+p.total,0);
  const ven=document.getElementById('car-chofer')?.value||'';
  const fecha=document.getElementById('car-fecha')?.value||hoyLocal();
  const nombre=document.getElementById('car-nombre')?.value.trim()||ven||'';
  ocultarNuevaCarga();
  
  const {data:carga,error}=await sb.from('cargas').insert({
    fecha,vendedor:ven,pedidos:pedIds,total:tot,estado:'armando',nombre
  }).select().single();
  if(error){alert('Error: '+error.message);return;}
  
  //ACTUALIZAR PEDIDOS CON carga_id (número entero)
  for(const pid of pedIds){
    await sb.from('pedidos').update({ 
      estado: 'en_carga',
      carga_id: carga.id   // carga.id es INTEGER
    }).eq('id', pid);
  }
  
  cerrar('m-carga');
  await Promise.all([cargarCargas(),cargarPedidos()]);
  renderCargas();
  renderPedidos();
  renderDash();
}

function renderCargas(){
  const el=document.getElementById('carga-lista');
  const q=(document.getElementById('car-q')?.value||'').toLowerCase();
  const fd=document.getElementById('car-fd')?.value||'';
  const fh=document.getElementById('car-fh')?.value||'';
  const ven=document.getElementById('car-ven')?.value||'';
  const est=document.getElementById('car-est')?.value||'';
  // Filtro de vendedor: solo los que efectivamente tienen cargas (no todos los de _clientes)
  poblarSelectValores('car-ven',_cargas.map(cg=>(cg.vendedor||'').trim()));
  let cargas=_cargas.filter(cg=>{
    if(est&&cg.estado!==est)return false;
    if(fd&&(cg.fecha||'')<fd)return false;
    if(fh&&(cg.fecha||'')>fh)return false;
    if(ven&&(cg.vendedor||'').trim()!==ven)return false;
    if(q){
      const nom=(cg.nombre||'').toLowerCase();
      const peds=_pedidos.filter(p=>(cg.pedidos||[]).includes(p.id));
      const cliMatch=peds.some(p=>(p.cliente||'').toLowerCase().includes(q));
      if(!nom.includes(q)&&!cliMatch&&!String(cg.id).includes(q))return false;
    }
    return true;
  }).sort((a,b)=>b.id-a.id);
  if(!cargas.length){
    const esSoloHoy = fd===hoyLocal() && fh===hoyLocal() && !q && !ven && !est;
    el.innerHTML='<div class="empty">'+(esSoloHoy
      ? 'Sin cargas para hoy.<br><span style="font-size:11px;color:var(--txt2)">Cambiá las fechas para ver otros días, o creá una con "+ Nueva carga".</span>'
      : 'Sin cargas'+(q||fd||fh||ven||est?' para los filtros seleccionados':'')
    )+'</div>';
    return;
  }
  el.innerHTML=cargas.map(cg=>{
    const peds=_pedidos.filter(p=>(cg.pedidos||[]).includes(p.id));
    const fechaFmt=cg.fecha?cg.fecha.split('-').reverse().join('/'):'—';
    // Detectar si hay remitos vinculados a esta carga
    // Detectar si hay remitos vinculados a esta carga
    const pedIds=(cg.pedidos||[]);
    const remsCarga=_remitos.filter(r=>pedIds.includes(r.pedido_id)||r.carga_id===cg.id);
    // Fallback: remitos del mismo día y vendedor si no hay por pedido_id
    let remsDisp=remsCarga.length>0?remsCarga:
      (cg.fecha&&cg.vendedor?_remitos.filter(r=>r.fecha===cg.fecha&&(r.vendedor||'').toLowerCase()===(cg.vendedor||'').toLowerCase()):[]);
    // Deduplicar por pedido_id (conservar el más viejo). Los remitos sin
    // pedido_id (emitidos sueltos) se conservan todos con clave única.
    {
      const porPedido={};
      remsDisp.forEach(r=>{
        if(r.pedido_id==null){porPedido['_'+r.id]=r;return;}
        if(!porPedido[r.pedido_id]||r.id<porPedido[r.pedido_id].id){porPedido[r.pedido_id]=r;}
      });
      remsDisp=Object.values(porPedido);
    }
    const tieneRemitos=remsDisp.length>0;
    // Avance de la facturación: cuántos pedidos de la carga ya tienen remito.
    // Sirve para retomar una carga que quedó a la mitad (corte de luz, etc.):
    // "Facturar con pesaje" sigue solo con los pendientes.
    const pedsCarga=_pedidosDeCarga(cg.id);
    const nRemitados=pedsCarga.filter(p=>p.estado==='remitado'||p.remito_id).length;
    const nPend=pedsCarga.length-nRemitados;
    const aMedias=cg.estado==='lista'&&nRemitados>0&&nPend>0;
    return `<div class="ccard">
      <div class="ccard-h">
        <div>
          <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap">
            <span class="ccard-num" style="font-size:16px">Carga #${cg.id}</span>
            <span class="ccard-fecha" style="font-size:16px">📅 ${fechaFmt}</span>
            ${cg.nombre?`<span class="ccard-nm" style="font-size:16px">${esc(cg.nombre)}</span>`:''}
            ${cg.vendedor?`<span class="ccard-nm" style="font-size:16px">— ${esc(cg.vendedor)}</span>`:''}
          </div>
          <div class="ccard-sub">${(cg.pedidos||[]).length} pedidos · ${esc(peds.slice(0,6).map(p=>p.cliente).join(' · '))}${peds.length>6?` · +${peds.length-6} más`:''}</div>
        </div>
        <div style="text-align:right"><div class="ccard-tot">${fmt(cg.total)}</div><span class="b ${cg.estado==='armando'?'bW':cg.estado==='lista'?'bA':cg.estado==='emitida'?'bP':'bP'}">${cg.estado}</span>${aMedias?`<div style="margin-top:4px"><span class="b bW" title="Quedó a la mitad: tocá 'Seguir facturando' para continuar con los pendientes">⏸ ${nRemitados} de ${pedsCarga.length} remitidos</span></div>`:''}</div>
      </div>
      <div class="ccard-acts">
        ${(cg.estado==='armando' || cg.estado==='lista') ? `<button class="btn P sm" onclick="editarCarga(${cg.id})">✏️ Editar</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>✏️ Editar</button>`}
        
        ${cg.estado==='armando' ? `<button class="btn P sm" onclick="marcarLista(${cg.id})">✓ Marcar lista</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>✓ Marcar lista</button>`}
        
        ${cg.estado==='lista' ? `<button class="btn A sm" onclick="emitirRemitos(${cg.id})">📄 Emitir remitos</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>📄 Emitir remitos</button>`}
        
        ${cg.estado==='lista' ? `<button class="btn P sm" onclick="facturarCargaConPesaje(${cg.id})" title="${aMedias?'Retoma con los pedidos que todavía no tienen remito':'Cargar el peso real de cada cajón y emitir el remito uno por uno'}">⚖️ ${aMedias?`Seguir facturando (${nPend} pendiente${nPend!==1?'s':''})`:'Facturar con pesaje'}</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>⚖️ Facturar con pesaje</button>`}
        
        <button class="btn sm" onclick="resumenCarga(${cg.id})">📋 Resumen</button>
        
        ${tieneRemitos ? `<button class="btn A sm" onclick="imprimirRemitosCarga(${cg.id})">🖨️ Remitos (${remsDisp.length})</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>🖨️ Remitos (0)</button>`}
        
        ${cg.estado==='emitida' ? `<button class="btn sm" onclick="_generarHojaRutaParaCarga(${cg.id}).then(()=>toast('✅ Hoja de ruta regenerada para esta carga.'))" title="Crea/completa la hoja de ruta con todos los pedidos de esta carga (útil si algunos no aparecían en Rendición)">🔗 Hoja de ruta</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>🔗 Hoja de ruta</button>`}
        
        ${cg.estado==='armando' ? `<button class="btn D sm" onclick="eliminarCarga(${cg.id})" title="Eliminar carga y devolver pedidos">🗑 Eliminar</button>` : `<button class="btn sm" style="opacity:0.5;cursor:default;" disabled>🗑 Eliminar</button>`}
      </div>
    </div>`;
  }).join('');
}

function imprimirRemitosCarga(cargaId){
  const cg=_cargas.find(x=>x.id===cargaId);if(!cg)return;
  const pedIds=(cg.pedidos||[]);
  let rems=_remitos.filter(r=>pedIds.includes(r.pedido_id)||r.carga_id===cg.id);
  // Fallback: misma fecha y vendedor
  if(!rems.length&&cg.fecha&&cg.vendedor){
    rems=_remitos.filter(r=>r.fecha===cg.fecha&&(r.vendedor||'').toLowerCase()===(cg.vendedor||'').toLowerCase());
  }
  // Deduplicar: por id (por si acaso) y por pedido_id (conservar el más viejo).
  rems=[...new Map(rems.map(r=>[r.id,r])).values()];
  {
    const porPedido={};
    rems.forEach(r=>{
      if(r.pedido_id==null){porPedido['_'+r.id]=r;return;}
      if(!porPedido[r.pedido_id]||r.id<porPedido[r.pedido_id].id){porPedido[r.pedido_id]=r;}
    });
    rems=Object.values(porPedido);
  }
  if(!rems.length){alert('No hay remitos emitidos para esta carga todavía.');return;}

  rems=rems.slice().sort((a,b)=>(a.localidad||'').localeCompare(b.localidad||'')||(a.cliente||'').localeCompare(b.cliente||''));
  const totalGeneral=rems.reduce((a,r)=>a+(r.total||0),0);
  const titulo=(cg.nombre||'Carga #'+cg.id);

  const bloques=rems.map((r,i)=>{
    const cli=_clientes.find(x=>String(x.id)===String(r.cliente_id))||_clientes.find(x=>(x.nombre||"").toLowerCase()===(r.cliente||"").toLowerCase())||_clientes.find(x=>(r.cliente||"").toLowerCase().includes((x.nombre||"").toLowerCase().split(" ")[0]))||{};
    const dir=r.lugar_entrega||r.direccion||cli.direccion||cli.domicilio||'';
    const tel=r.telefono||cli.telefono||cli.celular||cli.tel||"";
    let tot=0;
    const filas=(r.items||[]).map(it=>{
      const neto=it.precio*it.cant*(1-(it.dto||0)/100);tot+=neto;
      // Mismo criterio que el remito individual y el resumen de carga:
      // separar Kg de Cant. El peso real está en it.peso; fallback a it.cant
      // para items viejos sin it.peso cargado.
      const esKg = it.esPeso || (it.un||'').toLowerCase()==='kg';
      const peso = esKg ? (it.peso || it.cant || 0) : 0;
      return '<tr>'
        +'<td style="padding:4px 7px;border:1px solid #ccc">'+esc(it.nom)+'</td>'
        +'<td style="padding:4px 7px;border:1px solid #ccc;text-align:center">'+it.cant+'</td>'
        +'<td style="padding:4px 7px;border:1px solid #ccc;text-align:center">'+(esKg?fmtN(peso,2):'—')+'</td>'
        +'<td style="padding:4px 7px;border:1px solid #ccc;text-align:right">'+fmt(it.precio)+'</td>'
        +((it.dto||0)>0?'<td style="padding:4px 7px;border:1px solid #ccc;text-align:center">'+it.dto+'%</td>':'<td style="padding:4px 7px;border:1px solid #ccc;text-align:center">—</td>')
        +'<td style="padding:4px 7px;border:1px solid #ccc;text-align:right;font-weight:600">'+fmt(neto)+'</td>'
        +'</tr>';
    }).join('');
    return '<div style="margin-bottom:16px;page-break-inside:avoid;border:1px solid #ccc;border-radius:4px;overflow:hidden">'
      +'<div style="background:#1a7a52;color:#fff;padding:6px 10px;display:flex;justify-content:space-between;align-items:center">'
        +'<span style="font-weight:700;font-size:13px">'+(i+1)+'. R-'+String(r.id).padStart(4,'0')+' — '+esc(r.cliente)+'</span>'
        +'<span style="font-size:11px;font-weight:400">'+(dir?esc(dir)+' · ':'')+esc(r.localidad)+(tel?' · 📞 '+esc(tel):'')+'</span>'
      +'</div>'
      +'<table style="width:100%;border-collapse:collapse;font-size:12px">'
        +'<thead><tr style="background:#e8f5e9">'
          +'<th style="padding:4px 7px;border:1px solid #ccc;text-align:left">Producto</th>'
          +'<th style="padding:4px 7px;border:1px solid #ccc;text-align:center;width:60px">Cant.</th>'
          +'<th style="padding:4px 7px;border:1px solid #ccc;text-align:center;width:60px">Kg</th>'
          +'<th style="padding:4px 7px;border:1px solid #ccc;text-align:right;width:80px">P.Unit</th>'
          +'<th style="padding:4px 7px;border:1px solid #ccc;text-align:center;width:45px">Dto</th>'
          +'<th style="padding:4px 7px;border:1px solid #ccc;text-align:right;width:90px">Total</th>'
        +'</tr></thead>'
        +'<tbody>'+filas+'</tbody>'
      +'</table>'
      +'<div style="display:flex;justify-content:space-between;padding:5px 10px;background:#fafafa;border-top:1px solid #ccc;font-size:12px">'
        +(r.observaciones?'<span style="color:#555">Obs: '+esc(r.observaciones)+'</span>':'<span></span>')
        +'<span style="font-weight:700;color:#1a7a52">Total: '+fmt(tot)+'</span>'
      +'</div>'
    +'</div>';
  }).join('');

  const resumen=rems.map((r,i)=>{
    const cli=_clientes.find(x=>String(x.id)===String(r.cliente_id))||{};
    const dir=r.lugar_entrega||r.direccion||cli.direccion||'';
    return '<tr style="'+(i%2===0?'':'background:#f9f9f9')+'">'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:center;color:#777;font-size:11px">'+(i+1)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-size:11px;color:#555">R-'+String(r.id).padStart(4,'0')+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-weight:600">'+esc(r.cliente)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-size:11px;color:#555">'+esc(dir)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-size:11px">'+esc(r.localidad)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:right;font-weight:600">'+fmt(r.total)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:center">☐</td>'
    +'</tr>';
  }).join('');

  const w=window.open('','_blank');
  w.document.write('<!DOCTYPE html><html><head><title>Remitos — '+titulo+'</title>'
    +'<style>body{font-family:Arial,sans-serif;padding:15px;color:#000;font-size:12px;margin:0}'
    +'@page{size:A4 portrait;margin:10mm}@media print{.no-print{display:none}}'
    +'</style></head><body>'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1a7a52;padding-bottom:8px;margin-bottom:14px">'
      +'<div>'
        +'<div style="font-size:16px;font-weight:700;color:#1a7a52">DISTRIBUIDORA LILA</div>'
        +'<div style="font-size:13px;font-weight:600;margin-top:2px">'+titulo+'</div>'
        +'<div style="font-size:12px;margin-top:2px"><b>Fecha:</b> '+cg.fecha+' &nbsp;&nbsp; <b>Vendedor:</b> '+(cg.vendedor||'—')+'</div>'
      +'</div>'
      +'<div style="text-align:right;font-size:11px;color:#777">'
        +'<div>'+rems.length+' remitos</div>'
        +'<div style="font-size:15px;font-weight:700;color:#1a7a52;margin-top:4px">'+fmt(totalGeneral)+'</div>'
      +'</div>'
    +'</div>'
    +'<div style="font-weight:600;font-size:13px;margin-bottom:6px;color:#1a7a52">📋 Resumen</div>'
    +'<table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px">'
      +'<thead><tr style="background:#e8e8e8">'
        +'<th style="padding:5px 7px;border:1px solid #ccc;width:28px;text-align:center">Nro</th>'
        +'<th style="padding:5px 7px;border:1px solid #ccc;width:55px">Remito</th>'
        +'<th style="padding:5px 7px;border:1px solid #ccc;text-align:left">Cliente</th>'
        +'<th style="padding:5px 7px;border:1px solid #ccc;text-align:left">Dirección</th>'
        +'<th style="padding:5px 7px;border:1px solid #ccc;text-align:left">Localidad</th>'
        +'<th style="padding:5px 7px;border:1px solid #ccc;text-align:right;width:90px">Total</th>'
        +'<th style="padding:5px 7px;border:1px solid #ccc;text-align:center;width:35px">✓</th>'
      +'</tr></thead>'
      +'<tbody>'+resumen+'</tbody>'
      +'<tfoot><tr style="background:#e8f5e9;font-weight:700">'
        +'<td colspan="5" style="padding:6px 7px;border:1px solid #ccc;text-align:right">TOTAL</td>'
        +'<td style="padding:6px 7px;border:1px solid #ccc;text-align:right;color:#1a7a52;font-size:14px">'+fmt(totalGeneral)+'</td>'
        +'<td style="border:1px solid #ccc"></td>'
      +'</tr></tfoot>'
    +'</table>'
    +'<div style="font-weight:600;font-size:13px;margin-bottom:8px;color:#1a7a52">📄 Detalle por cliente</div>'
    +bloques
    +'</body></html>');
  w.document.close();
}

function editarCarga(id){
  const cg=_cargas.find(x=>x.id===id);if(!cg)return;
  document.getElementById('ec-id').value=id;
  document.getElementById('ec-nombre').value=cg.nombre||'';
  document.getElementById('ec-fecha').value=cg.fecha||'';
  document.getElementById('ec-ven').value=cg.vendedor||'';
  document.getElementById('m-editar-carga').classList.add('on');
}

async function guardarEditarCarga(){
  const id=parseInt(document.getElementById('ec-id').value);
  const nombre=document.getElementById('ec-nombre').value;
  const fecha=document.getElementById('ec-fecha').value;
  const vendedor=document.getElementById('ec-ven').value;
  await sb.from('cargas').update({nombre,fecha,vendedor}).eq('id',id);
  cerrar('m-editar-carga');
  await cargarCargas();renderCargas();
}

async function marcarLista(id){
  await sb.from('cargas').update({estado:'lista'}).eq('id',id);
  await cargarCargas();renderCargas();
}

async function eliminarCarga(id){
  const cg=_cargas.find(x=>x.id===id);if(!cg)return;
  if(cg.estado!=='armando'){toast('Solo se pueden eliminar cargas en estado "armando"');return;}
  if(!await _confirmar('¿Eliminar esta carga? Los pedidos vuelven a estado pendiente.', {titulo:'Eliminar carga', textoOk:'Eliminar'}))return;
  for(const pid of (cg.pedidos||[])){await sb.from('pedidos').update({estado:'pendiente',carga_id:null}).eq('id',pid);}
  await sb.from('cargas').delete().eq('id',id);
  await Promise.all([cargarCargas(),cargarPedidos()]);
  renderCargas();renderPedidos();renderDash();
  toast('Carga eliminada — pedidos devueltos a pendiente');
}

let _emitiendoRemitos=false;

async function emitirRemitos(cargaId){
  // Guard antidoble-toque: si ya está corriendo, no arranca de nuevo.
  if(_emitiendoRemitos){toast('Ya se están emitiendo remitos para esta carga...','warn');return;}
  const cg=_cargas.find(x=>x.id===cargaId);if(!cg)return;
  _emitiendoRemitos=true;

  // Feedback visual: deshabilitar y cambiar el texto del botón mientras corre
  document.querySelectorAll(`button[onclick*="emitirRemitos(${cargaId})"]`).forEach(b=>{
    b.dataset.txtOriginal=b.textContent;
    b.textContent='⏳ Emitiendo...';
    b.disabled=true;
  });

  try{
    const peds=_pedidos.filter(p=>(cg.pedidos||[]).includes(p.id)&&p.estado!=='remitado'&&!p.remito_id);
    if(!peds.length){toast('Todos los pedidos de esta carga ya tienen remito.');return;}
    const hoy=hoyLocal();

    // Acumular totales por cliente
    const acumCliente={};
    for(const p of peds){acumCliente[p.cliente_id]=(acumCliente[p.cliente_id]||{total:0,comprado:0,fecha:hoy});acumCliente[p.cliente_id].total+=p.total;acumCliente[p.cliente_id].comprado+=p.total;}

    for(const p of peds){
      // IDEMPOTENCIA: consultar la base. Si este pedido ya tiene remito (por
      // doble toque, pesaje + lote, o cualquier otra vía), salteamos la
      // creación y nos aseguramos de que el pedido quede marcado como remitado.
      const {data:yaExiste}=await sb.from('remitos').select('id').eq('pedido_id',p.id).maybeSingle();
      if(yaExiste){
        await sb.from('pedidos').update({estado:'remitado',remito_id:yaExiste.id}).eq('id',p.id);
        // No sumar al acumCliente: el saldo ya se sumó cuando se creó el remito original
        delete acumCliente[p.cliente_id];
        continue;
      }

      const c=_clientes.find(x=>x.id===p.cliente_id);
      const {data:rem,error:errRem}=await sb.from('remitos').insert({
        pedido_id:p.id,cliente_id:p.cliente_id,cliente:p.cliente,localidad:p.localidad,
        zona:p.zona,vendedor:p.vendedor,fecha:hoy,
        items:p.items,total:p.total,cobrado:false,saldo_pendiente:p.total,
        direccion:c?.direccion||c?.domicilio||'',telefono:c?.telefono||'',
        carga_id:cg.id
      }).select().single();

      if(errRem){
        console.error('[emitirRemitos] Error al insertar remito para pedido',p.id,errRem);
        delete acumCliente[p.cliente_id];
        continue;
      }

      // Actualizar pedido
      await sb.from('pedidos').update({
        estado:'remitado',
        remito_id:rem.id
      }).eq('id',p.id);

      await descontarStock(p.items||[]);

      // Asiento contable
      const totDesc=(p.items||[]).reduce((a,it)=>{const bruto=it.precio*it.cant;return a+(bruto-bruto*(1-(it.dto||0)/100));},0);
      const {data:asiento}=await sb.from('asientos').insert({
        fecha:rem.fecha,descripcion:`Remito R-${String(rem.id).padStart(4,'0')} - ${esc(p.cliente)}`,
        tipo:'VENTA',referencia_id:rem.id,referencia_tipo:'remito'
      }).select().single();
      if(asiento){
        const det=[
          {asiento_id:asiento.id,cuenta_cod:'11201',cuenta_nom:'Deudores por Ventas',debe:p.total,haber:0},
          {asiento_id:asiento.id,cuenta_cod:'40100',cuenta_nom:'Ventas',debe:0,haber:p.total+(totDesc||0)},
        ];
        if(totDesc>0)det.push({asiento_id:asiento.id,cuenta_cod:'50305',cuenta_nom:'Descuentos Concedidos',debe:totDesc,haber:0});
        await sb.from('asientos_detalle').insert(det);
      }
    }

    // Actualizar saldo de cada cliente — solo de los que efectivamente
    // recibieron remito nuevo (los salteados se borraron del acumulador).
    for(const [cliId,ac] of Object.entries(acumCliente)){
      const c=_clientes.find(x=>x.id==cliId);
      await _releer('clientes',[c]);
      if(c)await sb.from('clientes').update({saldo:(c.saldo||0)+ac.total,total_comprado:(c.total_comprado||0)+ac.comprado,ultimo_remito:hoy}).eq('id',c.id);
    }

    // Marcar carga como emitida
    await sb.from('cargas').update({estado:'emitida'}).eq('id',cargaId);
    await cargarTodo();
    await _generarHojaRutaParaCarga(cargaId);
    renderCargas();renderRemitos();renderDash();
    toast(`${peds.length} remito(s) procesado(s).`);go('remitos');
  } finally {
    _emitiendoRemitos=false;
    document.querySelectorAll(`button[onclick*="emitirRemitos(${cargaId})"]`).forEach(b=>{
      if(b.dataset.txtOriginal){b.textContent=b.dataset.txtOriginal;delete b.dataset.txtOriginal;}
      b.disabled=false;
    });
  }
}

// ─── Facturación secuencial de una carga con peso real ────────────────────
// Cajón por cajón: carga el pedido en Remito Rápido (con el peso a
// completar), y al emitir avanza solo al siguiente pendiente de la carga.
let _facturandoCargaId = null;

function facturarCargaConPesaje(cargaId){
  _facturandoCargaId = cargaId;
  _facturarSiguientePedidoCarga();
}

function _pedidosDeCarga(cargaId){
  const cg=_cargas.find(x=>x.id===cargaId);if(!cg)return [];
  // Una carga mezcla pedidos de varios vendedores — usar _pedidosTodos (sin
  // el filtro por vendedor propio de _pedidos) para no perder clientes.
  const fuente=(_pedidosTodos&&_pedidosTodos.length)?_pedidosTodos:_pedidos;
  return (cg.pedidos||[]).map(pid=>fuente.find(p=>p.id===pid)).filter(Boolean);
}

function _pedidosPendientesDeCarga(cargaId){
  return _pedidosDeCarga(cargaId).filter(p=>p.estado!=='remitado'&&!p.remito_id);
}

function _facturarSiguientePedidoCarga(){
  const cg=_cargas.find(x=>x.id===_facturandoCargaId);
  if(!cg){_facturandoCargaId=null;return;}
  const peds=_pedidosPendientesDeCarga(cg.id);
  if(!peds.length){
    toast(`✅ Terminaste de facturar la carga #${cg.id} con pesaje real.`);
    _facturandoCargaId=null;
    _renderCargaSidebar();
    // Marcar la carga como emitida — igual que hace emitirRemitos() en el
    // flujo en lote. Sin esto, el celu del repartidor (que solo busca
    // cargas con estado 'emitida') nunca la encontraba.
    sb.from('cargas').update({estado:'emitida'}).eq('id',cg.id).then(async()=>{
      await cargarPedidos();
      await cargarCargas();
      await _generarHojaRutaParaCarga(cg.id);
      renderPedidos();
      renderCargas();
    });
    go('carga');
    return;
  }
  const ped=peds[0];
  go('remito-rapido');
  limpiarRR();
  selCliRR(ped.cliente_id);
  cargarItemsDePedido(ped.id);
  _renderCargaSidebar(ped.id);
    // Si la carga ya tiene número de rendición asignado, precargarlo para que
  // el remito quede vinculado automáticamente. Si no, queda vacío (manual).
  const rrn=document.getElementById('rr-rend-num');
  if(rrn && cg.numero_rendicion) rrn.value = cg.numero_rendicion;
  // Foco al primer campo de peso a completar (o al primero de la lista si
  // no hay ninguno por kg) — único punto que mueve el foco en este modo.
  setTimeout(()=>{
    const f=document.querySelector('#rr-items .pitem input[data-field="peso"]')
      ||document.querySelector('#rr-items .pitem input[data-field="cant"]');
    if(f){f.focus();f.select();}
  },150);
}

// Panel lateral de progreso: título "Carga Nº X · nombre · fecha" + tabla
// Código | Nombre | Remito | Importe (✅ remitado clickeable para ver el
// remito, ► el actual, sin marca los pendientes) + total acumulado al pie.
function _renderCargaSidebar(pedidoActualId){
  const wrap=document.getElementById('rr-carga-sidebar');
  const limpiarBtn=document.getElementById('rr-btn-limpiar');
  const cargaNumWrap=document.getElementById('rr-carga-num-wrap');
  if(!wrap)return;
  if(!_facturandoCargaId){
    wrap.style.display='none';
    if(limpiarBtn)limpiarBtn.style.display='';
    if(cargaNumWrap)cargaNumWrap.style.display='';
    return;
  }
  const cg=_cargas.find(x=>x.id===_facturandoCargaId);
  if(!cg){wrap.style.display='none';return;}
  wrap.style.display='flex';
  if(limpiarBtn)limpiarBtn.style.display='none';
  if(cargaNumWrap)cargaNumWrap.style.display='none';
  const fechaFmt=cg.fecha?cg.fecha.split('-').reverse().join('/'):'';
  document.getElementById('rr-carga-sidebar-titulo').textContent=`🚚 Carga Nº ${cg.id}${esc(cg.nombre?' · '+cg.nombre:'')}${fechaFmt?' · '+fechaFmt:''}`;
  const peds=_pedidosDeCarga(cg.id);
  const lista=document.getElementById('rr-carga-sidebar-lista');
  let totalAcum=0;
  lista.innerHTML=peds.map(p=>{
    const remitado=p.estado==='remitado'&&p.remito_id;
    const esActual=p.id===pedidoActualId;
    const icono=remitado?'✅':(esActual?'►':'');
    const c=_clientes.find(x=>x.id===p.cliente_id);
    const rem=remitado?_remitos.find(r=>r.id===p.remito_id):null;
    const importe=remitado?(rem?.total??p.total??0):null;
    if(remitado)totalAcum+=importe||0;
    const clickAttr=remitado?` onclick="verRemito(${p.remito_id})" style="cursor:pointer"`:'';
    return `<div${clickAttr} style="display:flex;gap:4px;align-items:center;padding:4px 4px;border-radius:6px;font-size:11px;margin-bottom:1px;${esActual?'background:var(--PL);font-weight:700':''}">
      <span style="width:14px;flex-shrink:0;text-align:center">${icono}</span>
      <span style="width:34px;flex-shrink:0;color:var(--txt2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(codEnt(c))}</span>
      <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${remitado?'color:var(--txt2)':''}">${esc(p.cliente)}</span>
      <span style="width:48px;text-align:center;font-size:10px;color:var(--P);flex-shrink:0">${remitado?'R-'+String(p.remito_id).padStart(4,'0'):''}</span>
      <span style="width:56px;text-align:right;flex-shrink:0">${importe!=null?fmt(importe):''}</span>
    </div>`;
  }).join('');
  const totalEl=document.getElementById('rr-carga-sidebar-total');
  if(totalEl)totalEl.innerHTML=`<span>Total facturado</span><span>${fmt(totalAcum)}</span>`;
}

async function cancelarFacturarCarga(){
  _facturandoCargaId=null;
  _renderCargaSidebar();
  // Refrescar el estado de los pedidos: si quedaron algunos remitados en la
  // base por el pesaje parcial, que _pedidos lo refleje antes de la próxima
  // acción (evita que un "Emitir remitos" posterior vea pendientes viejos).
  await cargarPedidos();
  renderPedidos();
  toast('Facturación por carga cancelada — podés seguir emitiendo remitos sueltos.');
}

function resumenCarga(id){
  const cg=_cargas.find(x=>x.id===id);if(!cg)return;
  _cargaActual=cg;_verTipo='carga';
  const peds=_pedidos.filter(p=>(cg.pedidos||[]).includes(p.id));
  const totalGeneral=peds.reduce((a,p)=>a+p.total,0);
  document.getElementById('m-ver-title').textContent='Carga #'+cg.id+' — '+cg.vendedor;
  const _mvp=document.getElementById('m-ver-print');
  if(_mvp){_mvp.textContent='🖨 Hoja de carga';_mvp.onclick=imprimirHojaCarga;_mvp.style.display='inline-flex';}
  const _mvp2=document.getElementById('m-ver-print2');
  if(_mvp2){_mvp2.textContent='🖨 Hoja de ruta';_mvp2.onclick=imprimirHojaRuta;_mvp2.style.display='inline-flex';}
  const _anu=document.getElementById('m-ver-anular');if(_anu)_anu.style.display='none';
  document.getElementById('m-ver-body').innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
      <div style="font-size:12px;color:var(--txt2)">${cg.fecha} · ${peds.length} paradas · Vendedor: <b>${esc(cg.vendedor||'—')}</b></div>
      <div style="font-size:18px;font-weight:700;color:var(--P)">${fmt(totalGeneral)}</div>
    </div>

    <div style="font-weight:600;font-size:13px;margin-bottom:8px;color:var(--PD)">📦 Hoja de carga — por cliente:</div>

    ${peds.map((p,i)=>{
      const c=_clientes.find(x=>x.id===p.cliente_id);
      return `
      <div style="border:1px solid var(--brd);border-radius:8px;margin-bottom:12px;overflow:hidden">
        <div style="background:var(--PL);padding:8px 12px;display:flex;justify-content:space-between;align-items:center">
          <div>
            <span style="font-weight:700;font-size:14px">${i+1}. ${esc(p.cliente)}</span>
            <span style="color:var(--PD);font-size:11px;margin-left:6px;font-weight:600">Cód: ${esc((codEnt(c)||'—'))}</span>
            <span style="color:var(--txt2);font-size:12px;margin-left:8px">${c?.direccion||'—'} · ${esc(p.localidad||'')}</span>
          </div>
          <span style="font-weight:700;color:var(--PD)">${fmt(p.total)}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="background:var(--bg2)">
            <th style="padding:6px 10px;text-align:left;border-bottom:1px solid var(--brd)">Producto</th>
            <th style="padding:6px 10px;text-align:right;border-bottom:1px solid var(--brd)">Cant.</th>
            <th style="padding:6px 10px;text-align:left;border-bottom:1px solid var(--brd)">Unidad</th>
            <th style="padding:6px 10px;text-align:right;border-bottom:1px solid var(--brd)">Kg</th>
          </tr></thead>
          <tbody>
            ${(p.items||[]).map(it=>{
              // Peso real del item (solo aplica a productos por kg). Fallback
              // a it.cant para items viejos sin it.peso.
              const esKg = it.esPeso || (it.un||'').toLowerCase()==='kg';
              const peso = esKg ? (it.peso || it.cant || 0) : 0;
              return `<tr>
                <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd)">${esc(it.nom)}</td>
                <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);text-align:right;font-weight:700">${fmtN(it.cant,2)}</td>
                <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);color:var(--txt2)">${it.un||''}</td>
                <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);text-align:right;font-weight:600">${esKg?fmtN(peso,2):'—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
    }).join('')}

    <div style="font-weight:600;font-size:13px;margin-bottom:8px;margin-top:4px;color:var(--PD)">🗺️ Hoja de ruta — resumen:</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <thead><tr style="background:var(--bg2)">
        <th style="padding:7px 10px;text-align:center;border-bottom:1px solid var(--brd);width:32px">Nro</th>
        <th style="padding:7px 10px;text-align:left;border-bottom:1px solid var(--brd)">Cliente</th>
        <th style="padding:7px 10px;text-align:left;border-bottom:1px solid var(--brd)">Dirección</th>
        <th style="padding:7px 10px;text-align:left;border-bottom:1px solid var(--brd)">Localidad</th>
        <th style="padding:7px 10px;text-align:right;border-bottom:1px solid var(--brd)">Total</th>
        <th style="padding:7px 10px;text-align:center;border-bottom:1px solid var(--brd)">☐</th>
      </tr></thead>
      <tbody>
        ${peds.map((p,i)=>{
          const c=_clientes.find(x=>x.id===p.cliente_id);
          return `<tr style="${i%2===0?'':'background:var(--bg2)'}">
            <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);text-align:center;font-weight:700;color:var(--txt2)">${i+1}</td>
            <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);font-weight:600">${esc(p.cliente)}</td>
            <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);color:var(--txt2);font-size:12px">${c?.direccion||'—'}</td>
            <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);color:var(--txt2)">${esc(p.localidad||'')}</td>
            <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);text-align:right;font-weight:600;color:var(--P)">${fmt(p.total)}</td>
            <td style="padding:7px 10px;border-bottom:0.5px solid var(--brd);text-align:center">☐</td>
          </tr>`;
        }).join('')}
        <tr style="background:var(--PL);font-weight:700">
          <td colspan="4" style="padding:8px 10px;border-top:2px solid var(--brd)">TOTAL</td>
          <td style="padding:8px 10px;border-top:2px solid var(--brd);text-align:right;color:var(--PD);font-size:15px">${fmt(totalGeneral)}</td>
          <td style="border-top:2px solid var(--brd)"></td>
        </tr>
      </tbody>
    </table>
    ${peds.length?`<div style="margin-top:10px;font-size:11px;color:var(--txt2)">Pedidos: #${peds.map(p=>p.id).join(', #')}</div>`:''}
  `;
  _rutaDetalle('m-ver',null);   // la carga no tiene dirección propia: queda la de la pantalla
  document.getElementById('m-ver').classList.add('on');
}

// ─── REMITOS ───
function renderRemitos(){
  // Dos casilleros: Cliente (código o nombre) y N° de remito (filtros en app.js).
  const okCli=filtroCliente(document.getElementById('rem-q').value);
  const okNro=filtroNumero(document.getElementById('rem-nro')?.value);
  const est=document.getElementById('rem-est').value;
  const fd=document.getElementById('rem-fd')?.value||'';
  const fh=document.getElementById('rem-fh')?.value||'';
  const fNro=document.getElementById('rem-f-nro')?.value||'';
  const fFecha=document.getElementById('rem-f-fecha')?.value||'';
  const fCli=document.getElementById('rem-f-cli')?.value||'';
  const fLoc=document.getElementById('rem-f-loc')?.value||'';
  const fItems=document.getElementById('rem-f-items')?.value||'';
  const fTotal=document.getElementById('rem-f-total')?.value||'';
  let data=_remitos.filter(r=>{
    if(r.anulado)return false;
    if(!okCli(r.cliente_id,r.cliente)||!okNro(r.id))return false;
    if(est==='parcial'){if(!(r.saldo_pendiente>0&&r.saldo_pendiente<r.total&&!r.cobrado))return false;}
    else if(est!==''&&String(r.cobrado)!==est)return false;
    if(fd&&r.fecha<fd)return false;
    if(fh&&r.fecha>fh)return false;
    if(!matchFiltroCol('R-'+String(r.id).padStart(4,'0'),fNro))return false;
    if(!matchFiltroCol(r.fecha,fFecha))return false;
    if(!matchFiltroCol(r.cliente,fCli))return false;
    if(!matchFiltroCol(r.localidad,fLoc))return false;
    if(!matchFiltroCol((r.items||[]).length,fItems))return false;
    if(!matchFiltroCol(r.total,fTotal))return false;
    return true;
  });
  const tot=data.length,sl=data.slice((_remPg-1)*PP,_remPg*PP);
  const tbody=document.getElementById('rem-tbody');
  tbody.innerHTML=sl.length?sl.map(r=>{
    const parcial=!r.cobrado&&r.saldo_pendiente>0&&r.saldo_pendiente<r.total;
    const cobBadge=r.cobrado?'<span class="b bP">Cobrado</span>':parcial?`<span class="b bW" title="Saldo: ${fmt(r.saldo_pendiente)}">Parcial</span>`:'<span class="b" style="background:var(--bg2);color:var(--txt2)">Pendiente</span>';
    return `<tr>
    <td style="font-weight:600;color:var(--P)">${lk('remito/'+r.id,'R-'+String(r.id).padStart(4,'0'))}</td>
    <td>${r.fecha}</td><td style="font-weight:500">${esc(r.cliente)}</td><td>${esc(r.localidad||'')}</td>
    <td>${(r.items||[]).length}</td><td style="font-weight:600">${fmt(r.total)}</td>
    <td>${cobBadge}</td>
    <td>${r.factura_arca?`<span class="b bA" title="${r.nro_arca||''}" style="cursor:pointer">✅ ${r.nro_arca||'ARCA'}</span>`:`<button class="btn sm" style="font-size:11px" onclick="marcarARCA(${r.id})">+ ARCA</button>`}</td>
    <td>
      <button class="btn sm" onclick="verRemito(${r.id})">👁</button>
      <button class="btn sm" onclick="impRem(${r.id})">🖨️</button>
      ${!r.cobrado?`<button class="btn sm" style="background:var(--G);color:#fff;font-size:11px" onclick="cobrarRemito(${r.id})">💵 Cobrar</button>`:''}
    </td>
  </tr>`;}).join(''):'<tr><td colspan="9"><div class="empty">Sin remitos</div></td></tr>';
  pag('rem-pg',tot,_remPg,p=>{_remPg=p;renderRemitos();});
}

async function marcarARCA(id){
  const nro=prompt('Número de comprobante ARCA (opcional):');
  if(nro===null)return; // canceló
  await sb.from('remitos').update({factura_arca:true, nro_arca:nro||''}).eq('id',id);
  await cargarRemitos();renderRemitos();
}

let _remActual=null;

let _verTipo='remito';

 // 'remito' o 'carga'
let _cargaActual=null;

function verRemito(id){
  const r=_remitos.find(x=>x.id===id);if(!r)return;
  _remActual=r;_verTipo='remito';
  document.getElementById('m-ver-title').textContent='Remito R-'+String(r.id).padStart(4,'0')+' — '+r.cliente;
  const _p2=document.getElementById('m-ver-print2');if(_p2){_p2.style.display='none';}
  const _p=document.getElementById('m-ver-print');
  if(_p){_p.textContent='🖨️ Imprimir remito';_p.onclick=()=>imprimirRemito();_p.style.display='inline-flex';}
  const _an=document.getElementById('m-ver-anular');
  if(_an){_an.style.display=(!r.cobrado&&!r.anulado)?'inline-flex':'none';}
  document.getElementById('m-ver-body').innerHTML=detalleHTML(r,true);
  _rutaDetalle('m-ver','remito/'+r.id);
  document.getElementById('m-ver').classList.add('on');
}

async function anularRemito(){
  if(!_remActual)return;
  const r=_remActual;
  await _releer('remitos',[r]);
  if(r.anulado){toast('Este remito ya estaba anulado','err');return;}
  if(r.cobrado){toast('No se puede anular un remito ya cobrado','err');return;}
  if(!confirm(`¿Anular Remito R-${String(r.id).padStart(4,'0')} de ${esc(r.cliente)}?\nSe revertirá el saldo del cliente.`))return;
  await sb.from('remitos').update({anulado:true}).eq('id',r.id);
  const c=_clientes.find(x=>x.id===r.cliente_id);
  await _releer('clientes',[c]);
  if(c){const ns=Math.max(0,(c.saldo||0)-r.total);const nc=Math.max(0,(c.total_comprado||0)-r.total);await sb.from('clientes').update({saldo:ns,total_comprado:nc}).eq('id',c.id);}
  if(r.pedido_id)await sb.from('pedidos').update({estado:'pendiente',remito_id:null}).eq('id',r.pedido_id);
  cerrar('m-ver');
  await Promise.all([cargarRemitos(),cargarClientes(),cargarPedidos()]);
  renderRemitos();renderCC();renderDash();renderPedidos();
  toast('Remito anulado — saldo del cliente revertido');
}

function impRem(id){verRemito(id);imprimirRemito();}

function imprimirHojaCarga(){
  const cg=_cargaActual;
  if(!cg){alert('No hay carga activa');return;}
  const peds=_pedidos.filter(p=>(cg.pedidos||[]).includes(p.id));
  const fecha=cg.fecha||hoyLocal();
  const vendedor=cg.vendedor||'—';
  const zonasTxt=[...new Set(peds.map(p=>p.localidad||nombreZona(p.zona)||'').filter(Boolean))].join(', ')||'—';

  const bloques = peds.map((p,i)=>{
    const c = _clientes.find(x=>x.id==p.cliente_id)||{};
    const codCliente = codEnt(c);
    const filasProd = (p.items || []).map((it, j) => {
      const esPeso = (it.un || '').toLowerCase() === 'kg';
      const peso = it.peso || (esPeso ? it.cant : 0);
      return `
        <tr style="border-bottom:1px solid #000;">
          <td style="padding:10px 8px;text-align:center;width:40px;">${j + 1}</td>
          <td style="padding:10px 8px;text-align:center;width:60px;">${fmtN(it.cant, 2)}</td>
          <td style="padding:10px 8px;text-align:left;">${esc(it.nom)}</td>
          <td style="padding:10px 8px;text-align:center;width:90px;">${esPeso ? fmtN(peso, 2) + ' kg' : ''}</td>
        </tr>
      `;
    }).join('');

    return '<div style="margin-bottom:12px;page-break-inside:avoid;border:1.5px solid #000;padding:5px 7px">'
      +'<div style="font-weight:900;font-size:13px;border-bottom:1.5px solid #000;padding-bottom:3px;margin-bottom:1px">'+(i+1)+' — '+esc(p.cliente)+' ('+codCliente+') — '+esc(p.localidad||c.localidad||'—')+'</div>'
      +'<div style="font-size:10px;margin-bottom:4px">Vendedor: '+esc(vendedor)+'&nbsp;&nbsp;&nbsp;&nbsp;Carga #'+cg.id+'</div>'
      + '<table style="width:100%;border-collapse:collapse;font-size:11px;margin-top:4px;">'
      +   '<thead>'
      +     '<tr style="background:#f0f0f0;border-bottom:2px solid #000;">'
      +       '<th style="padding:4px 8px;text-align:center;width:40px;">Nro</th>'
      +       '<th style="padding:4px 8px;text-align:center;width:60px;">Cant.</th>'
      +       '<th style="padding:4px 8px;text-align:left;">Producto</th>'
      +       '<th style="padding:4px 8px;text-align:center;width:70px;">Peso</th>'
      +     '</tr>'
      +   '</thead>'
      +   '<tbody>'
      +     filasProd
      +   '</tbody>'
      + '</table>'
    +'</div>';
  }).join('');

  const w=window.open('','_blank');
  w.document.write('<!DOCTYPE html><html><head><title>Hoja de Carga #'+cg.id+'</title>'
    +'<style>'
    +'*{box-sizing:border-box}'
    +'body{font-family:Arial,sans-serif;padding:0;color:#000;font-size:11px;margin:0}'
    +'@page{size:A4 portrait;margin:6mm}'
    +'@media print{.no-print{display:none}*{color:#000!important;background:#fff!important}}'
    +'.hc-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px;position:relative}'
    +'.hc-grid::after{content:"";position:absolute;top:0;bottom:0;left:50%;border-left:1.5px solid #000}'
    +'</style></head><body>'
    +'<div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #000;padding-bottom:5px;margin-bottom:8px">'
      +'<div style="font-size:14px;font-weight:900">DISTRIBUIDORA LILA — Hoja de Carga #'+cg.id+(cg.nombre?' · '+cg.nombre:'')+'</div>'
      +'<div style="font-size:11px"><b>Repartidor:</b> '+esc(vendedor)+' &nbsp; <b>Fecha de reparto:</b> '+fecha+' &nbsp; <b>Zona/localidad:</b> '+zonasTxt+' &nbsp; <b>'+peds.length+' parada'+(peds.length===1?'':'s')+'</b></div>'
    +'</div>'
    +'<div class="hc-grid">'+bloques+'</div>'
    +'<div class="no-print" style="text-align:center;margin-top:16px">'
      +'<button onclick="window.print()" style="padding:8px 24px;background:#1a7a52;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px">🖨️ Imprimir</button>'
    +'</div>'
    +'</body></html>');
  w.document.close();
}

function imprimirHojaRuta(){
  const cg=_cargaActual;
  if(!cg){alert('No hay carga activa');return;}
  const peds=_pedidos.filter(p=>(cg.pedidos||[]).includes(p.id));
  const totalGeneral=peds.reduce((a,p)=>a+p.total,0);
  const fecha=cg.fecha||hoyLocal();
  const vendedor=cg.vendedor||'—';

  const filas=peds.map((p,i)=>{
    const c=_clientes.find(x=>x.id==p.cliente_id)||{};
    const dir=c.direccion||p.localidad||'—';
    const loc=p.localidad||c.localidad||'';
    const tel=c.telefono||c.celular||'';
    const rem=_remitos.find(r=>r.pedido_id===p.id||r.id===p.remito_id);
    const nroRem=rem?'R-'+String(rem.id).padStart(4,'0'):'';
    return '<tr style="'+(i%2===0?'':'background:#f9f9f9')+'">'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:center;font-size:11px;color:#777">'+(i+1)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-weight:600">'+(codEnt(c))+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-weight:600">'+esc(p.cliente)
        +'<div style="font-size:10px;color:#555;font-weight:400">'+(tel?'📞 '+esc(tel):'')+'</div></td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-weight:700;color:#1a7a52;text-align:center">'+nroRem+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-size:11px;color:#555">'+esc(dir)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;font-size:11px">'+esc(loc)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:center;font-size:11px">'+((c.zona||p.zona)?nombreZona(c.zona||p.zona):'')+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:right;font-weight:600">'+fmt(p.total)+'</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;text-align:center">☐</td>'
      +'<td style="padding:5px 7px;border:1px solid #ccc;min-width:80px"></td>'
      +'</tr>';
  }).join('');

  const w=window.open('','_blank');
  w.document.write('<!DOCTYPE html><html><head><title>Hoja de Ruta — Carga #'+cg.id+'</title>'
    +'<style>'
    +'body{font-family:Arial,sans-serif;padding:15px;color:#000;font-size:12px;margin:0}'
    +'table{width:100%;border-collapse:collapse}'
    +'th{background:#e8e8e8;padding:5px 7px;border:1px solid #ccc;font-size:11px;text-align:left}'
    +'@page{size:A4 landscape;margin:8mm}'
    +'@media print{.no-print{display:none}}'
    +'</style></head><body>'
    // Header
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1a7a52;padding-bottom:8px;margin-bottom:10px">'
      +'<div>'
        +'<div style="font-size:16px;font-weight:700;color:#1a7a52">DISTRIBUIDORA LILA</div>'
        +'<div style="font-size:12px;margin-top:3px"><b>Repartidor:</b> '+esc(vendedor)+'</div>'
        +'<div style="font-size:12px"><b>Fecha de reparto:</b> '+fecha+' &nbsp;&nbsp; <b>Carga #:</b> '+cg.id+'</div>'
      +'</div>'
      +'<div style="text-align:right;font-size:12px">'
        +'<div>Salida: ____________</div>'
        +'<div style="margin-top:6px">Llegada: ____________</div>'
        +'<div style="margin-top:6px">Página: 1</div>'
      +'</div>'
    +'</div>'
    // Tabla
    +'<table>'
      +'<thead><tr>'
        +'<th style="width:30px;text-align:center">Nro</th>'
        +'<th style="width:45px">Cód</th>'
        +'<th style="min-width:140px">Cliente</th>'
        +'<th style="width:70px">Remito</th>'
        +'<th style="min-width:130px">Dirección</th>'
        +'<th style="width:80px">Localidad</th>'
        +'<th style="width:40px;text-align:center">Zona</th>'
        +'<th style="width:90px;text-align:right">Importe</th>'
        +'<th style="width:35px;text-align:center">✓</th>'
        +'<th style="min-width:90px">Observaciones</th>'
      +'</tr></thead>'
      +'<tbody>'+filas+'</tbody>'
      +'<tfoot><tr style="background:#e8f5e9;font-weight:700">'
        +'<td colspan="7" style="padding:6px 7px;border:1px solid #ccc;text-align:right">TOTAL</td>'
        +'<td style="padding:6px 7px;border:1px solid #ccc;text-align:right;color:#1a7a52;font-size:14px">'+fmt(totalGeneral)+'</td>'
        +'<td colspan="2" style="border:1px solid #ccc;padding:6px 7px">'+peds.length+' paradas</td>'
      +'</tr></tfoot>'
    +'</table>'
    +'<div class="no-print" style="text-align:center;margin-top:16px">'
      +'<button onclick="window.print()" style="padding:8px 24px;background:#1a7a52;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px">🖨️ Imprimir</button>'
    +'</div>'
    +'</body></html>');
  w.document.close();
}

function imprimirRemito(autoPrint){
  autoPrint = autoPrint === true;
  const d=_remActual;
  if(!d){alert('No hay remito activo');return;}
  const num='R-'+String(d.id).padStart(4,'0');
  const cli=_clientes.find(x=>String(x.id)===String(d.cliente_id))||
            _clientes.find(x=>String(x.codigo)===String(d.cliente_id))||{};
  const dir=d.lugar_entrega||d.direccion||cli.direccion||cli.domicilio||'';
  const tel=d.telefono||cli.telefono||cli.celular||'';
  const condPago=d.condicion_pago??cli.condicion_pago;
  const condTexto=condPago?condPago+' días':'Contado';
  let sub=0,dtoT=0,tot=0;
  const rows = (d.items||[]).map(it=>{
    const prod=_productos.find(p=>p.id===it.id||p.nombre===it.nom)||{};
    const base=it.precio*it.cant, dtoA=base*((it.dto||0)/100), neto=base-dtoA;
    sub+=base; dtoT+=dtoA; tot+=neto;
    // Detectar si es por kg por dos vías: el flag explícito it.esPeso (nuevo)
    // o la unidad it.un (fallback para items viejos). El peso real está en
    // it.peso; si por algún motivo no está cargado, caemos a it.cant.
    const esKg = it.esPeso || (it.un||'').toLowerCase()==='kg';
    const peso = esKg ? (it.peso || it.cant || 0) : 0;
    return '<tr>'
      + '<td style="padding:5px 6px;border:1px solid #ccc;text-align:center;font-size:10px;color:#666">'+(prod.codigo||'—')+'</td>'
      + '<td style="padding:5px 6px;border:1px solid #ccc;font-size:11px">'+esc(it.nom)+'</td>' 
      + '<td style="padding:5px 6px;border:1px solid #ccc;text-align:center;font-size:11px;white-space:nowrap">'+fmtN(it.cant,2)+'</td>'
      + '<td style="padding:5px 6px;border:1px solid #ccc;text-align:center;font-size:11px">'+(esKg?fmtN(peso,2):'—')+'</td>'
      + '<td style="padding:5px 6px;border:1px solid #ccc;text-align:right;font-size:11px">'+fmt(it.precio)+'</td>'
      + '<td style="padding:5px 6px;border:1px solid #ccc;text-align:center;font-size:11px">'+((it.dto||0)||'—')+(it.dto?'%':'')+'</td>'
      + '<td style="padding:5px 6px;border:1px solid #ccc;text-align:right;font-weight:600;font-size:11px">'+fmt(neto)+'</td>'
      + '</tr>';
  }).join('');

  const bloque=(etiqueta)=>`
    <div style="padding:10px 0 8px 0;min-height:48%">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2.5px solid #1a7a52;padding-bottom:8px;margin-bottom:10px">
        <div>
          <div style="font-size:15px;font-weight:800;color:#1a7a52">Distribuidora Lila</div>
          <div style="font-size:9px;color:#888;margin-top:2px">Distribución mayorista</div>
        </div>
        <div style="text-align:center;flex:1;padding:0 10px">
          <div style="font-size:22px;font-weight:800;color:#1a7a52;letter-spacing:1px">${num}</div>
          <div style="font-size:10px;color:#fff;font-weight:700;background:#1a7a52;padding:3px 12px;border-radius:12px;display:inline-block;margin-top:3px;letter-spacing:.5px">${etiqueta}</div>
        </div>
        <div style="text-align:right;min-width:110px">
          <div style="font-size:12px;font-weight:700">${d.fecha}</div>
          ${d.vendedor?`<div style="font-size:11px;color:#1a7a52;font-weight:600;margin-top:2px">Vendedor: ${esc(d.vendedor)}</div>`:''}
          <div style="font-size:10px;color:#555;margin-top:2px">Cond.: <b>${condTexto}</b></div>
        </div>
      </div>
      <div style="background:#f4f8f6;border:1.5px solid #c8e6d5;border-radius:5px;padding:8px 12px;margin-bottom:10px">
        <div style="font-weight:700;font-size:13px;color:#1a1a1a">${esc(d.cliente)}</div>
        ${dir?'<div style="color:#555;font-size:10px;margin-top:3px">📍 '+esc(dir)+'</div>':''}
        <div style="color:#666;font-size:10px;margin-top:2px">${esc(d.localidad||'')}${d.zona?' · Zona '+(_zonas.find(z=>z.codigo===d.zona)?.descripcion||d.zona):''}${tel?' · Tel: '+esc(tel):''}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:8px;table-layout:fixed">
        <colgroup>
          <col style="width:46px"><col><col style="width:58px"><col style="width:44px"><col style="width:70px"><col style="width:42px"><col style="width:74px">
        </colgroup>
        <thead><tr style="background:#e8f5ef">
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:center">Código</th>
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:left">Producto</th>
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:center">Cant.</th>
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:center">Kg</th>
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:right">P.Unit</th>
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:center">Dto %</th>
          <th style="padding:5px 6px;border:1px solid #b2d8c4;font-size:10px;text-align:right">Total</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="text-align:right;border-top:1.5px solid #ccc;padding-top:6px;margin-top:2px">
        <div style="font-size:11px;color:#555">Total sin descuento: <b>${fmt(sub)}</b></div>
        ${dtoT>0?'<div style="font-size:11px;color:#b05000">Descuento: <b>− '+fmt(dtoT)+'</b></div>':''}
        <div style="font-size:16px;font-weight:800;color:#1a7a52;margin-top:4px">Neto a pagar: ${fmt(tot)}</div>
      </div>
      ${esc((d.observaciones||d.obs)?'<div style="font-size:10px;color:#555;border-top:1px solid #ddd;padding-top:5px;margin-top:6px">Obs: '+(d.observaciones||d.obs)+'</div>':'')}
      <div style="margin-top:10px;display:flex;justify-content:space-between;font-size:10px;color:#555;border-top:1px solid #ddd;padding-top:8px">
        <span>Firma: ___________________________</span>
        <span>Aclaración: ___________________________</span>
      </div>
    </div>`;

  // Si autoPrint=true (F8 → Grabar e imprimir), la ventana dispara el
  // print automáticamente al terminar de cargar. Si no, queda el botón
  // "🖨️ Imprimir" para que el usuario decida.
  const autoScript = autoPrint
    ? '<script>window.addEventListener("load",function(){setTimeout(function(){try{window.print();}catch(e){}},300);});<\/script>'
    : '';

  const w=window.open('','_blank');
  w.document.write(`<!DOCTYPE html><html><head><title>${num}</title>
    <style>
      *{box-sizing:border-box}
      body{font-family:Arial,sans-serif;margin:0;padding:8mm;color:#000}
      @page{size:A4 portrait;margin:8mm}
      @media print{.no-print{display:none}body{padding:0}}
      .pagina{width:100%;display:flex;flex-direction:column;min-height:calc(100vh - 16mm)}
      .corte{border-top:1.5px dashed #aaa;margin:8px 0;text-align:center;font-size:9px;color:#aaa;letter-spacing:3px;padding:2px 0}
    </style></head><body>
    <div class="pagina">
      ${bloque('ORIGINAL — CLIENTE')}
      <div class="corte">✂ &nbsp;&nbsp; CORTAR &nbsp;&nbsp; ✂</div>
      ${bloque('DUPLICADO — EMPRESA')}
    </div>
    <div class="no-print" style="text-align:center;margin-top:14px">
      <button onclick="window.print()" style="padding:9px 28px;background:#1a7a52;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600">🖨️ Imprimir</button>
    </div>
    ${autoScript}
    </body></html>`);
  w.document.close();
}

function imprimirHojaRutaGrupal(){
  const fecha=document.getElementById('rem-grupo-fecha').value;
  const ven=(document.getElementById('rem-grupo-ven').value||'').toLowerCase().trim();
  if(!fecha){alert('Seleccioná una fecha');return;}
  let rems=_remitos.filter(r=>r.fecha===fecha);
  if(ven)rems=rems.filter(r=>(r.vendedor||'').toLowerCase().includes(ven));
  if(!rems.length){alert('No hay remitos para esa fecha'+(ven?' y vendedor':''));return;}

  // Deduplicar: 1) por ID, 2) por cliente+items+total (duplicados lógicos con distinto ID)
  rems=[...new Map(rems.map(r=>[r.id,r])).values()];
  {const seen=new Set();rems=rems.filter(r=>{const k=String(r.cliente_id||r.cliente)+'|'+(r.items||[]).length+'|'+r.total;return seen.has(k)?false:(seen.add(k),true);});}
  // Ordenar por localidad y cliente
  rems=rems.slice().sort((a,b)=>(a.localidad||'').localeCompare(b.localidad||'')||(a.cliente||'').localeCompare(b.cliente||''));
  const totalGeneral=rems.reduce((a,r)=>a+(r.total||0),0);
  const vendedorTitulo=ven||[...new Set(rems.map(r=>r.vendedor||'').filter(Boolean))].join(', ')||'—';

  // Bloques detalle por remito
  const bloques=rems.map((r,i)=>{
    const cli=_clientes.find(x=>String(x.id)===String(r.cliente_id))||_clientes.find(x=>(x.nombre||'').toLowerCase()===(r.cliente||'').toLowerCase())||{};
    const dir=r.lugar_entrega||r.direccion||cli.direccion||cli.domicilio||'';
    const tel=r.telefono||cli.telefono||cli.celular||'';
    let tot=0;
    const filas=(r.items||[]).map(it=>{
      const neto=it.precio*it.cant*(1-(it.dto||0)/100);tot+=neto;
      return '<tr>'
        +'<td style="padding:3px 6px;border:1px solid #ccc;font-size:11px">'+esc(it.nom)+'</td>'
        +'<td style="padding:3px 6px;border:1px solid #ccc;text-align:center;font-size:11px;white-space:nowrap">'+it.cant+' '+(it.un||'')+'</td>'
        +'<td style="padding:3px 6px;border:1px solid #ccc;text-align:right;font-size:11px">'+fmt(it.precio)+'</td>'
        +((it.dto||0)>0?'<td style="padding:3px 6px;border:1px solid #ccc;text-align:center;font-size:11px">'+it.dto+'%</td>':'<td style="padding:3px 6px;border:1px solid #ccc;text-align:center;color:#aaa;font-size:11px">—</td>')
        +'<td style="padding:3px 6px;border:1px solid #ccc;text-align:right;font-weight:600;font-size:11px">'+fmt(neto)+'</td>'
        +'</tr>';
    }).join('');
    const obs=r.observaciones||'';
    return '<div style="margin-bottom:12px;page-break-inside:avoid;border:1.5px solid #ccc;border-radius:4px;overflow:hidden">'
      +'<div style="background:#1a7a52;color:#fff;padding:5px 9px;display:flex;justify-content:space-between;align-items:center">'
        +'<span style="font-weight:700;font-size:12px">'+(i+1)+'. R-'+String(r.id).padStart(4,'0')+' — '+esc(r.cliente)+'</span>'
        +'<span style="font-size:10px;font-weight:400;opacity:0.9">'+(dir?esc(dir)+' · ':'')+esc(r.localidad)+(tel?' · '+esc(tel):'')+'</span>'
      +'</div>'
      +'<table style="width:100%;border-collapse:collapse;table-layout:fixed">'
        +'<colgroup><col><col style="width:70px"><col style="width:68px"><col style="width:34px"><col style="width:72px"></colgroup>'
        +'<thead><tr style="background:#e8f5e9">'
          +'<th style="padding:3px 6px;border:1px solid #ccc;text-align:left;font-size:11px">Producto</th>'
          +'<th style="padding:3px 6px;border:1px solid #ccc;text-align:center;font-size:11px">Cant.</th>'
          +'<th style="padding:3px 6px;border:1px solid #ccc;text-align:right;font-size:11px">P.Unit</th>'
          +'<th style="padding:3px 6px;border:1px solid #ccc;text-align:center;font-size:11px">Dto</th>'
          +'<th style="padding:3px 6px;border:1px solid #ccc;text-align:right;font-size:11px">Total</th>'
        +'</tr></thead>'
        +'<tbody>'+filas+'</tbody>'
      +'</table>'
      +'<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 9px;background:#fafafa;border-top:1px solid #ccc;font-size:11px;gap:12px">'
        +'<span style="color:#444;flex:1">Obs: '+(obs?esc(obs):'<span style="color:#bbb">___________________________________</span>')+'</span>'
        +'<span style="white-space:nowrap">Cobrado: <b>$_______________</b></span>'
        +'<span style="font-weight:700;color:#1a7a52;white-space:nowrap">Total: '+fmt(tot)+'</span>'
      +'</div>'
    +'</div>';
  }).join('');

  // Tabla resumen
  const resumen=rems.map((r,i)=>{
    const cli=_clientes.find(x=>String(x.id)===String(r.cliente_id))||{};
    const dir=r.lugar_entrega||r.direccion||cli.direccion||'';
    return '<tr style="'+(i%2===0?'':'background:#f9f9f9')+'">'
      +'<td style="padding:4px 6px;border:1px solid #ccc;text-align:center;color:#777;font-size:10px">'+(i+1)+'</td>'
      +'<td style="padding:4px 6px;border:1px solid #ccc;font-size:10px;color:#555;white-space:nowrap">R-'+String(r.id).padStart(4,'0')+'</td>'
      +'<td style="padding:4px 6px;border:1px solid #ccc;font-weight:600;font-size:11px">'+esc(r.cliente)+'</td>'
      +'<td style="padding:4px 6px;border:1px solid #ccc;font-size:10px;color:#555">'+esc(dir)+'</td>'
      +'<td style="padding:4px 6px;border:1px solid #ccc;font-size:10px">'+esc(r.localidad)+'</td>'
      +'<td style="padding:4px 6px;border:1px solid #ccc;text-align:right;font-weight:600;font-size:11px">'+fmt(r.total)+'</td>'
      +'<td style="padding:4px 6px;border:1px solid #ccc;font-size:11px">$___________</td>'
    +'</tr>';
  }).join('');

  const w=window.open('','_blank');
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Hoja de Ruta — '+fecha+'</title>'
    +'<style>'
    +'*{box-sizing:border-box}'
    +'body{font-family:Arial,sans-serif;padding:10mm;color:#000;font-size:11px;margin:0;line-height:1.3}'
    +'@page{size:A4 portrait;margin:10mm}'
    +'@media print{.no-print{display:none}body{padding:0}}'
    +'</style></head><body>'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1a7a52;padding-bottom:6px;margin-bottom:10px">'
      +'<div>'
        +'<div style="font-size:15px;font-weight:700;color:#1a7a52">DISTRIBUIDORA LILA — Hoja de Ruta</div>'
        +'<div style="font-size:11px;margin-top:2px"><b>Fecha:</b> '+fecha+' &nbsp; <b>Vendedor:</b> '+vendedorTitulo+' &nbsp; <b>Paradas:</b> '+rems.length+'</div>'
      +'</div>'
      +'<div style="text-align:right">'
        +'<div style="font-size:13px;font-weight:700;color:#1a7a52">'+fmt(totalGeneral)+'</div>'
        +'<div style="font-size:10px;color:#777">total general</div>'
      +'</div>'
    +'</div>'
    +'<div style="font-weight:700;font-size:11px;margin-bottom:4px;color:#1a7a52">RESUMEN</div>'
    +'<table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:12px;table-layout:fixed">'
      +'<colgroup><col style="width:24px"><col style="width:46px"><col><col style="width:110px"><col style="width:80px"><col style="width:72px"><col style="width:90px"></colgroup>'
      +'<thead><tr style="background:#e8e8e8">'
        +'<th style="padding:4px 5px;border:1px solid #ccc;text-align:center">Nro</th>'
        +'<th style="padding:4px 5px;border:1px solid #ccc">Remito</th>'
        +'<th style="padding:4px 5px;border:1px solid #ccc;text-align:left">Cliente</th>'
        +'<th style="padding:4px 5px;border:1px solid #ccc;text-align:left">Dirección</th>'
        +'<th style="padding:4px 5px;border:1px solid #ccc;text-align:left">Localidad</th>'
        +'<th style="padding:4px 5px;border:1px solid #ccc;text-align:right">Total</th>'
        +'<th style="padding:4px 5px;border:1px solid #ccc;text-align:left">Cobrado $</th>'
      +'</tr></thead>'
      +'<tbody>'+resumen+'</tbody>'
      +'<tfoot><tr style="background:#e8f5e9;font-weight:700">'
        +'<td colspan="5" style="padding:5px 6px;border:1px solid #ccc;text-align:right;font-size:11px">TOTAL GENERAL</td>'
        +'<td style="padding:5px 6px;border:1px solid #ccc;text-align:right;color:#1a7a52;font-size:13px">'+fmt(totalGeneral)+'</td>'
        +'<td style="border:1px solid #ccc"></td>'
      +'</tr></tfoot>'
    +'</table>'
    +'<div style="font-weight:700;font-size:11px;margin-bottom:6px;color:#1a7a52">DETALLE POR CLIENTE</div>'
    +bloques
    +'<div style="border-top:2px solid #1a7a52;margin-top:10px;padding-top:6px;text-align:right;font-size:13px;font-weight:700;color:#1a7a52">TOTAL GENERAL: '+fmt(totalGeneral)+'</div>'
    +'<div class="no-print" style="text-align:center;margin-top:16px">'
      +'<button onclick="window.print()" style="padding:8px 24px;background:#1a7a52;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px">Imprimir</button>'
    +'</div>'
    +'</body></html>');
  w.document.close();
}

// ─── Pool de clientes para el repartidor ─────────────────────────────────────
let _hrClientesHoy = null;

// Carga/reparto activo del repartidor para hoy (o null si no tiene ninguna carga emitida hoy)
let _cargaActivaHoy = null;

 // null = no cargado, [] = cargado sin ruta, [ids] = ruta del día
async function cargarHojaRutaRepartidor(fechaSel){
  if(usuarioActual?.rol!=='repartidor'&&usuarioActual?.rol!=='vendedor'){_hrClientesHoy=null;_cargaActivaHoy=null;return;}
  const hoy=hoyLocal();
  const nombre=usuarioActual.nombre||'';
  const {data}=await sb.from('hoja_ruta').select('cliente_id').eq('fecha',hoy).ilike('vendedor',nombre);
  const ids=(data||[]).map(r=>r.cliente_id).filter(Boolean);
  _hrClientesHoy=ids.length?ids:[];

  // Cargas candidatas filtradas por la FECHA QUE EL USUARIO TIENE SELECCIONADA
  // en "Mi ruta", no por el día real de hoy. Si la fecha seleccionada es HOY,
  // además incluimos las emitidas de los últimos 3 días (para no perder de vista
  // la carga de anoche apenas pasa la medianoche mientras se sigue cobrando).
  // Si es otra fecha (pasada o futura), solo las exactas de ese día.
  const fecha = fechaSel || document.getElementById('hr-fecha-mia')?.value || hoy;
  let cargasFiltradas;
  if(fecha === hoy){
    const desdeCarga = hoyLocalOffset(-3);
    cargasFiltradas = (_cargas||[]).filter(c=>c.estado==='emitida' && c.fecha>=desdeCarga && c.fecha<=hoy);
  } else {
    cargasFiltradas = (_cargas||[]).filter(c=>c.estado==='emitida' && c.fecha===fecha);
  }
  _cargasHoyCandidatas = cargasFiltradas.sort((a,b)=>b.id-a.id);
  if(_cargasHoyCandidatas.length===1) _cargaActivaHoy=_cargasHoyCandidatas[0];
  else if(!_cargasHoyCandidatas.some(c=>c.id===_cargaActivaHoy?.id)) _cargaActivaHoy=null;

  _renderRutaBadge(ids.length);
}

let _cargasHoyCandidatas=[];

function _renderRutaBadge(cantClientesRuta){
  const badge=document.getElementById('cobm-ruta-badge');
  if(!badge)return;

  // El badge solo se muestra cuando es imprescindible: 2 o más cargas
  // emitidas hoy y el usuario todavía no eligió cuál está repartiendo.
  // Sin este selector, los cobros quedarían vinculados a la carga
  // equivocada o sin carga_id.
  //
  // En los demás casos se oculta por completo:
  //   · 0 cargas → el cobro va con carga_id null, es normal
  //   · 1 carga  → cargarHojaRutaRepartidor() ya la auto-asigna
  //   · 2+ pero ya elegida → no hay nada que preguntar
  if (_cargasHoyCandidatas.length < 2 || _cargaActivaHoy) {
    badge.style.display = 'none';
    badge.innerHTML = '';
    if (typeof mostrarClientesDeRutaHoy === 'function') mostrarClientesDeRutaHoy();
    return;
  }

  badge.innerHTML = `
    <div style="font-weight:700;margin-bottom:6px;font-size:13px">🚚 ¿Qué carga estás repartiendo?</div>
    <div style="display:flex;flex-direction:column;gap:5px">
      ${_cargasHoyCandidatas.map(c=>`<button onclick="elegirCargaActiva(${c.id})" style="text-align:left;padding:8px 12px;border-radius:8px;border:1.5px solid var(--P);background:#fff;color:var(--P);font-weight:600;font-family:inherit;cursor:pointer;font-size:13px">Carga #${c.id}${esc(c.nombre?' · '+c.nombre:'')}</button>`).join('')}
    </div>`;
  badge.style.display = 'block';

  if (typeof mostrarClientesDeRutaHoy === 'function') mostrarClientesDeRutaHoy();
}

function elegirCargaActiva(cargaId){
  _cargaActivaHoy=_cargasHoyCandidatas.find(c=>c.id===cargaId)||null;
  _renderRutaBadge((_hrClientesHoy||[]).length);
}

async function cargarGastosReparto(){
  const {data}=await sb.from('gastos_reparto').select('*').order('created_at',{ascending:false});
  _gastosReparto=data||[];
}

// Carga rápida de gastos de reparto (celu, "Mi ruta") — un botón por preset,
// importe con teclado numérico, todo en 2 toques.
function hrAbrirGasto(concepto){
  const body=`<div class="fg"><label>Importe</label><input type="number" inputmode="decimal" id="hrg-imp" placeholder="0" style="width:100%;font-size:20px;font-weight:700;text-align:center" autofocus></div>
    <div class="fg" style="margin-top:8px"><label>Proveedor (opcional)</label><input id="hrg-prov" style="width:100%" placeholder="Ej: YPF, gomería Pérez..."></div>
    <button class="btn P" style="width:100%;margin-top:14px;min-height:48px;font-size:15px" onclick="hrGuardarGasto('${concepto}')">✓ Guardar gasto</button>`;
  popupDetalle('⛽ '+concepto,'',body);
  setTimeout(()=>document.getElementById('hrg-imp')?.focus(),50);
}

async function hrGuardarGasto(concepto){
  const imp=parseFloat(document.getElementById('hrg-imp')?.value)||0;
  if(imp<=0){alert('Ingresá el importe');return;}
  const prov=document.getElementById('hrg-prov')?.value.trim()||'';
  const fecha=document.getElementById('hr-fecha-mia')?.value||hoyLocal();
  const vendedor=usuarioActual?.nombre||'';
  const {error}=await sb.from('gastos_reparto').insert({fecha,vendedor,concepto,proveedor:prov,importe:imp,carga_id:_cargaActivaHoy?.id||null});
  document.getElementById('detalle-popup')?.remove();
  if(error){alert('Error al guardar: '+error.message);return;}
  await cargarGastosReparto();
  _renderGastosHoy();
}

async function hrEliminarGasto(id){
  if(!await _confirmar('¿Eliminar este gasto?', {titulo:'Eliminar gasto', textoOk:'Eliminar'}))return;
  await sb.from('gastos_reparto').delete().eq('id',id);
  await cargarGastosReparto();
  _renderGastosHoy();
}

function _renderGastosHoy(){
  const fecha=document.getElementById('hr-fecha-mia')?.value||hoyLocal();
  const vendedor=usuarioActual?.nombre||'';
  const gastos=(_gastosReparto||[]).filter(g=>g.fecha===fecha&&(g.vendedor||'').toLowerCase()===vendedor.toLowerCase());
  const total=gastos.reduce((a,g)=>a+(g.importe||0),0);

  // Total dentro del bloque colapsable
  const totalEl=document.getElementById('hr-mia-gastos-total');
  if(totalEl)totalEl.textContent=fmt(total);

  // Texto del botón: siempre lleva el total si hay gastos, y el verbo "cerrar" según estado
  const btn=document.getElementById('hr-mia-btn-gastos');
  if(btn){
    const abierto=document.getElementById('hr-mia-gastos-body')?.style.display==='block';
    const totalTxt=total>0?` (${fmt(total)})`:'';
    btn.textContent = abierto
      ? `✕ Cerrar gastos${totalTxt}`
      : `⛽ Gastos de hoy${totalTxt}`;
  }

  // Lista de gastos del día (dentro del bloque)
  const listaEl=document.getElementById('hr-mia-gastos-lista');
  if(listaEl){
    listaEl.innerHTML=gastos.map(g=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:12px;color:var(--txt2)">
      <span>${esc(g.concepto)}${esc(g.proveedor?' · '+g.proveedor:'')}</span>
      <span style="display:flex;align-items:center;gap:6px"><b style="color:var(--txt)">${fmt(g.importe)}</b><button onclick="hrEliminarGasto(${g.id})" style="background:none;border:none;color:var(--D);cursor:pointer;font-size:14px;padding:2px 4px">✕</button></span>
    </div>`).join('');
  }
}

// ─── Hoja de ruta móvil: acordeones de cargas + buscador ──────────────────

// HTML de la lista de paradas de una carga (reutilizado por el acordeón y por
// la vista de carga única elegida).
function _hrPedidosDeCargaHTML(cargaId){
  const peds = _pedidosDeCarga(cargaId);
  if(!peds.length) return '<div style="padding:20px;text-align:center;color:var(--txt2);font-size:13px">Sin paradas cargadas</div>';
  return peds.map((p,i)=>{
    const rem = p.remito_id ? _remitos.find(r=>r.id===p.remito_id) : null;
    const cobrado = rem?.cobrado;
    const cli = _clientes.find(x=>x.id===p.cliente_id);
    return `<div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:${cobrado?'var(--PL)':'var(--bg)'};border-bottom:1px solid var(--brd)">
      <div style="font-size:20px;font-weight:700;min-width:36px;text-align:center;color:${cobrado?'var(--P)':'var(--txt2)'}">${cobrado?'✓':i+1}</div>
      <div onclick="hrIrACobrar(${p.cliente_id})" style="flex:1;min-width:0;cursor:pointer">
        <div style="font-weight:700;font-size:14px;${cobrado?'text-decoration:line-through;color:var(--txt2)':''}">${esc(p.cliente)}</div>
        ${(cli?.direccion||p.localidad) ? `<div style="font-size:11px;color:var(--txt2);margin-top:2px">${esc([cli?.direccion,p.localidad].filter(Boolean).join(' · '))}</div>` : ''}
        ${cli?.telefono ? `<a href="tel:${esc(cli.telefono.replace(/\D/g,''))}" onclick="event.stopPropagation()" style="display:inline-flex;align-items:center;gap:4px;margin-top:4px;font-size:12px;color:var(--P);font-weight:600;text-decoration:none">📞 ${esc(cli.telefono)}</a>` : ''}
      </div>
      <div onclick="hrIrACobrar(${p.cliente_id})" style="font-size:12px;color:var(--P);text-align:right;flex-shrink:0;font-weight:700;cursor:pointer;padding:6px 4px">${cobrado?'Cobrar<br>de nuevo':'💵 Cobrar'}</div>
    </div>`;
  }).join('');
}

// Acordeón de UNA carga: header clickeable + lista de paradas (colapsable).
function _hrAcordeonCargaHTML(c, abierto){
  const peds = _pedidosDeCarga(c.id);
  const total = peds.length;
  const fechaFmt = c.fecha ? c.fecha.split('-').reverse().join('/') : '';
  const titulo = `🚚 Carga #${c.id}${c.nombre ? ' · '+esc(c.nombre) : ''}`;
  const subtitulo = `${total} parada${total!==1?'s':''}${fechaFmt?' · '+fechaFmt:''}`;
  return `<div class="carga-acordeon" data-carga-id="${c.id}" style="border:1.5px solid var(--brd);border-radius:12px;margin-bottom:8px;overflow:hidden;background:#fff">
    <div onclick="hrToggleCargaAcordeon(${c.id})" style="display:flex;justify-content:space-between;align-items:center;padding:14px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent">
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:15px">${titulo}</div>
        <div style="font-size:12px;color:var(--txt2);margin-top:2px">${subtitulo}</div>
      </div>
      <span class="carga-chevron" style="font-size:16px;color:var(--txt2);transition:transform 0.2s;transform:${abierto?'rotate(90deg)':'rotate(0deg)'}">▶</span>
    </div>
    <div class="carga-pedidos" style="display:${abierto?'block':'none'};border-top:1px solid var(--brd)">${_hrPedidosDeCargaHTML(c.id)}</div>
  </div>`;
}

// Abrir/cerrar acordeón. Single-open: al abrir uno se cierran los otros.
// Al abrir, se setea _cargaActivaHoy para que un cobro quede vinculado a esta carga.
function hrToggleCargaAcordeon(cargaId){
  const cont = document.querySelector(`.carga-acordeon[data-carga-id="${cargaId}"]`);
  if(!cont) return;
  const pedidos = cont.querySelector('.carga-pedidos');
  const chev = cont.querySelector('.carga-chevron');
  if(!pedidos) return;

  const abierto = pedidos.style.display !== 'none';
  if(abierto){
    pedidos.style.display = 'none';
    if(chev) chev.style.transform = 'rotate(0deg)';
    return;
  }
  // Cerrar todos los demás
  document.querySelectorAll('.carga-acordeon .carga-pedidos').forEach(p=>{p.style.display='none';});
  document.querySelectorAll('.carga-acordeon .carga-chevron').forEach(ch=>{ch.style.transform='rotate(0deg)';});
  // Abrir este
  pedidos.style.display = 'block';
  if(chev) chev.style.transform = 'rotate(90deg)';
  // Setear como carga activa: si el usuario cobra desde acá, queda vinculado bien.
  _cargaActivaHoy = _cargasHoyCandidatas.find(c=>c.id===cargaId) || null;
}

// Filtro del buscador: filtra las cargas candidatas por nombre o número.
// Si queda 1 sola, la muestra abierta directo. Si no hay coincidencias, avisa.
function hrFiltrarCargas(){
  const input = document.getElementById('hr-mia-carga-busq');
  const lista = document.getElementById('hr-mia-cargas-lista');
  if(!input || !lista) return;
  const q = (input.value||'').toLowerCase().trim();

  let cargas = _cargasHoyCandidatas;
  if(q){
    cargas = cargas.filter(c=>{
      const nombre = (c.nombre||'').toLowerCase();
      const num = String(c.id);
      return nombre.includes(q) || num.includes(q);
    });
  }

  if(!cargas.length){
    lista.innerHTML = '<div style="padding:20px;text-align:center;color:var(--txt2);font-size:14px">❌ Sin coincidencias</div>';
    return;
  }

  // Un solo resultado: mostrarlo ya abierto, para no pedir otro toque.
  if(q && cargas.length === 1){
    _cargaActivaHoy = cargas[0];
    lista.innerHTML = _hrAcordeonCargaHTML(cargas[0], true);
    return;
  }

  lista.innerHTML = cargas.map(c=>_hrAcordeonCargaHTML(c,false)).join('');
}

// Vista de "una carga ya elegida": header con botón cambiar + lista de paradas.
function _hrRenderPedidosDeCargaActiva(){
  const c = _cargaActivaHoy;
  if(!c) return '';
  const hayMasDeUna = _cargasHoyCandidatas.length > 1;
  const header = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px">
    <div style="font-size:13px;color:var(--txt2);font-weight:600">🚚 Carga #${c.id}${c.nombre?' · '+esc(c.nombre):''}</div>
    ${hayMasDeUna?`<button onclick="_cargaActivaHoy=null;hrVerMiRuta()" style="background:none;border:none;color:var(--P);font-size:13px;cursor:pointer;font-weight:600;padding:4px 8px;font-family:inherit;-webkit-tap-highlight-color:transparent">‹ cambiar carga</button>`:''}
  </div>`;
  return header + _hrPedidosDeCargaHTML(c.id);
}

// ─── HOJA DE RUTA ──────────────────────────────────────────────
let _hrRuta = [];

 // array de {cliente_id, nombre, direccion, telefono, zona, orden, visitado}
function hrTab(tab){
  document.getElementById('hr-panel-admin').style.display=tab==='admin'?'':'none';
  document.getElementById('hr-panel-mia').style.display=tab==='mia'?'':'none';
  const base='flex:1;min-height:48px;padding:10px 14px;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;-webkit-tap-highlight-color:transparent;border:1.5px solid ';
  const activo=base+'var(--P);background:var(--P);color:#fff';
  const inactivo=base+'var(--brd);background:var(--bg);color:var(--txt)';
  document.getElementById('hr-tab-admin').style.cssText=tab==='admin'?activo:inactivo;
  document.getElementById('hr-tab-mia').style.cssText=tab==='mia'?activo:inactivo;
  if(tab==='mia') hrVerMiRuta();
}

function hrInit(){
  const hoy = hoyLocal();
  document.getElementById('hr-fecha').value = hoy;
  document.getElementById('hr-fecha-mia').value = hoy;

  // Resetear bloques colapsables (arrancan cerrados al entrar)
  const buscador=document.getElementById('hr-mia-buscador');
  if(buscador) buscador.style.display='none';
  const btnAgregar=document.getElementById('hr-mia-btn-agregar');
  if(btnAgregar) btnAgregar.textContent='+ Agregar cliente sobre la marcha';
  const gastosBody=document.getElementById('hr-mia-gastos-body');
  if(gastosBody) gastosBody.style.display='none';

  // DETECTAR ROL
  const esAdmin = usuarioActual?.esAdmin || usuarioActual?.rol === 'admin' || usuarioActual?.rol_original === 'admin';
  const esMovil = usuarioActual?.vista === 'movil' || usuarioActual?.rol === 'vendedor' || usuarioActual?.rol === 'repartidor';
  
  const panelAdmin = document.getElementById('hr-panel-admin');
  const panelMia = document.getElementById('hr-panel-mia');
  const btnVolver = document.getElementById('hr-btn-volver');
  
  // Si es repartidor o vendedor en móvil → mostrar "Mi ruta"
  if (usuarioActual?.rol === 'repartidor' || (usuarioActual?.rol === 'vendedor' && esMovil)) {
    if (panelAdmin) panelAdmin.style.display = 'none';
    if (panelMia) panelMia.style.display = 'block';
    
    if (btnVolver) {
      btnVolver.style.display = 'flex';
      btnVolver.style.alignItems = 'center';
    }
    
    // Swipe derecha → vuelve a vendedor-home (engancha una sola vez)
    _initSwipeVolverHome('p-hoja-ruta');
    
    hrVerMiRuta();
    return;
  }
  
  // Si es admin (escritorio) → mostrar "Armar ruta"
  if (esAdmin && !esMovil) {
    if (panelAdmin) panelAdmin.style.display = 'block';
    if (panelMia) panelMia.style.display = 'none';
    if (btnVolver) btnVolver.style.display = 'none';
    
    // Poblar vendedores
    const sel = document.getElementById('hr-vendedor');
    const vens = [...new Set(_clientes.map(c => c.vendedor || '').filter(Boolean))].sort();
    sel.innerHTML = '<option value="">— Todos —</option>' + vens.map(v => `<option value="${v}">${v}</option>`).join('');
    
    hrCargarRuta();
    return;
  }

  _initSwipeVolverHome('p-hoja-ruta');
  
  //  Fallback: mostrar admin por defecto
  if (panelAdmin) panelAdmin.style.display = 'block';
  if (panelMia) panelMia.style.display = 'none';
  if (btnVolver) btnVolver.style.display = 'none';
  hrCargarRuta();
}

async function hrCargarRuta(){
  const fecha = document.getElementById('hr-fecha').value;
  const vend = document.getElementById('hr-vendedor').value;
  if(!fecha) return;
  const q = sb.from('hoja_ruta').select('*').eq('fecha', fecha);
  if(vend) q.eq('vendedor', vend);
  const {data} = await q.order('orden');
  _hrRuta = (data||[]).map(r=>({...r, visitado: r.visitado||false}));
  hrRenderLista();
  const cerrada=_hrRuta.length>0&&_hrRuta.every(r=>r.cerrada);
  const numRend=_hrRuta.find(r=>r.numero_rendicion)?.numero_rendicion;
  const badge=document.getElementById('hr-estado-badge');
  if(badge)badge.innerHTML=cerrada?`<span class="b bP">🔒 Cerrada${numRend?' — Rendición #'+numRend:''}</span>`:_hrRuta.length?'<span class="b bW">🔓 Abierta</span>':'';
}

function hrRenderLista(){
  const el = document.getElementById('hr-lista-ruta');
  if(!_hrRuta.length){
    el.innerHTML='<div class="empty">Sin clientes en la ruta. Agregá clientes con el botón de arriba.</div>';
    return;
  }
  el.innerHTML = _hrRuta.map((r,i)=>`
    <div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--bg2);border-radius:10px;margin-bottom:6px;${r.visitado?'opacity:0.5':''}">
      <span style="font-size:18px;font-weight:700;color:var(--txt2);min-width:24px">${i+1}</span>
      <div style="flex:1;min-width:0">
        <div style="font-weight:600;font-size:14px">${esc(r.nombre)}</div>
        <div style="font-size:11px;color:var(--txt2)">${esc(r.direccion||'')}${esc(r.localidad?' · '+r.localidad:'')}${r.zona?' · '+(_zonas.find(z=>z.codigo===r.zona)?.descripcion||r.zona):''}</div>
        ${r.telefono?`<div style="font-size:11px;color:var(--P)">${esc(r.telefono)}</div>`:''}
      </div>
      <div style="display:flex;gap:4px;flex-shrink:0">
        <!-- Botón Subir: siempre visible, deshabilitado si es el primero -->
        <button class="btn sm" onclick="hrMover(${i},-1)" ${i===0?'disabled':''} title="${i===0?'Ya está en el primer lugar':'Mover hacia arriba'}">↑</button>
        
        <!-- Botón Bajar: siempre visible, deshabilitado si es el último -->
        <button class="btn sm" onclick="hrMover(${i},1)" ${i===_hrRuta.length-1?'disabled':''} title="${i===_hrRuta.length-1?'Ya está en el último lugar':'Mover hacia abajo'}">↓</button>
        
        <button class="btn D sm" onclick="hrEliminar(${i})">✕</button>
      </div>
    </div>
  `).join('');
}

function hrAgregarCliente(){
  const w = document.getElementById('hr-buscador-wrap');
  w.style.display = w.style.display==='none'?'':'none';
  if(w.style.display!=='none'){document.getElementById('hr-cli-q').value='';hrFiltrarClientes();setTimeout(()=>document.getElementById('hr-cli-q').focus(),100);}
}

function hrFiltrarClientes(){
  const q=(document.getElementById('hr-cli-q').value||'').toLowerCase();
  const drop = document.getElementById('hr-cli-drop');
  const idsEnRuta = new Set(_hrRuta.map(r=>r.cliente_id));
  const res = (q?buscarEnt(_clientes,q,{extra:['zona','localidad']}):_clientes).filter(c=>!idsEnRuta.has(c.id)).slice(0,30);
  drop.style.display = 'block';
  drop.innerHTML = res.length ? res.map(c=>`
    <div style="padding:8px 12px;cursor:pointer;border-bottom:0.5px solid var(--brd)" onmousedown="hrSelCli(${c.id})">
      <div style="font-weight:600;font-size:13px">${codTag(c)}${esc(c.nombre)}</div>
      <div style="font-size:11px;color:var(--txt2)">${esc(c.direccion||'')}${esc(c.localidad?' · '+c.localidad:'')}${c.zona?' · '+(_zonas.find(z=>z.codigo===c.zona)?.descripcion||c.zona):''} ${esc(c.telefono?'· '+c.telefono:'')}</div>
    </div>`).join('') : '<div style="padding:10px;color:var(--txt2);font-size:13px">Sin resultados</div>';
}

function hrSelCli(id){
  if(_hrRuta.length&&_hrRuta.every(r=>r.cerrada)){alert('Esta hoja de ruta ya está cerrada y no se pueden agregar más clientes.');return;}
  const c = _clientes.find(x=>x.id===id);if(!c)return;
  _hrRuta.push({cliente_id:c.id,nombre:c.nombre,direccion:c.direccion||'',localidad:c.localidad||'',zona:c.zona||'',telefono:c.telefono||'',vendedor:document.getElementById('hr-vendedor').value||'',orden:_hrRuta.length+1,visitado:false,fecha:document.getElementById('hr-fecha').value});
  document.getElementById('hr-cli-drop').style.display='none';
  document.getElementById('hr-buscador-wrap').style.display='none';
  hrRenderLista();
}

function hrMover(i, dir){
  if(i+dir<0||i+dir>=_hrRuta.length)return;
  [_hrRuta[i],_hrRuta[i+dir]]=[_hrRuta[i+dir],_hrRuta[i]];
  hrRenderLista();
}

function hrEliminar(i){_hrRuta.splice(i,1);hrRenderLista();}

async function hrGuardarRuta(){
  const fecha = document.getElementById('hr-fecha').value;
  const vend = document.getElementById('hr-vendedor').value;
  if(!fecha){alert('Seleccioná una fecha');return;}
  if(_hrRuta.length&&_hrRuta.every(r=>r.cerrada)){alert('Esta hoja de ruta ya está cerrada (tiene rendición generada) y no se puede modificar.');return;}
  // Borrar la ruta anterior de ese día y vendedor
  const dq = sb.from('hoja_ruta').delete().eq('fecha',fecha);
  if(vend) dq.eq('vendedor',vend);
  await dq;
  if(_hrRuta.length){
    const rows = _hrRuta.map((r,i)=>({...r,orden:i+1,fecha,vendedor:vend||r.vendedor}));
    const {error} = await sb.from('hoja_ruta').insert(rows);
    if(error){alert('Error al guardar: '+error.message);return;}
  }
  alert('Ruta guardada ✓');
  hrCargarRuta();
}

async function hrCerrarYGenerarRendicion(){
  const fecha = document.getElementById('hr-fecha').value;
  const vend = document.getElementById('hr-vendedor').value;
  if(!fecha){alert('Seleccioná una fecha');return;}
  if(!_hrRuta.length){alert('No hay clientes cargados en esta hoja de ruta');return;}
  if(_hrRuta.every(r=>r.cerrada)){alert('Esta hoja de ruta ya está cerrada.');return;}
  if(!confirm(`¿Cerrar la hoja de ruta de ${vend||'(todos)'} del ${fecha} y generar su rendición?\nLos cobros de estos clientes quedarán listos para aprobar en Rendición.`))return;
  const num=await _proximoNumeroRendicion();
  const dq=sb.from('hoja_ruta').update({cerrada:true,numero_rendicion:num,cerrado_por:usuarioActual?.nombre||''}).eq('fecha',fecha);
  if(vend)dq.eq('vendedor',vend);
  const {error}=await dq;
  if(error){alert('Error al cerrar: '+error.message);return;}
  const clienteIds=_hrRuta.map(r=>r.cliente_id);
  for(const cid of clienteIds){
    await sb.from('cobros').update({numero_rendicion:num}).eq('cliente_id',cid).eq('fecha',fecha).is('numero_rendicion',null);
  }
  // Los gastos de reparto cargados ese día (por ese vendedor) quedan bajo la misma rendición.
  const gq=sb.from('gastos_reparto').update({numero_rendicion:num}).eq('fecha',fecha).is('numero_rendicion',null);
  if(vend)gq.eq('vendedor',vend);
  await gq;
  // Las cargas de esa fecha (y vendedor, si se especificó) también quedan
  // vinculadas a la rendición. Se usa LOWER() para evitar que un cambio de
  // mayúsculas en el nombre del vendedor rompa el match.
  let cq = sb.from('cargas').update({numero_rendicion:num}).eq('fecha',fecha).is('numero_rendicion',null);
  if(vend) cq = cq.ilike('vendedor', vend);
  await cq;
  await Promise.all([cargarCobros(),cargarGastosReparto(),cargarCargas()]);
  alert(`✅ Hoja de ruta cerrada — Rendición #${num} generada.`);
  hrCargarRuta();
}

// Devuelve el mensaje correcto según si la fecha seleccionada es hoy o no.
// Un mismo texto ("Sin clientes asignados para hoy") no aplica si el usuario
// está parado en otra fecha del calendario.
function _hrMensajeVacio(fecha){
  const hoy = hoyLocal();
  if(fecha === hoy) return 'Sin clientes asignados para hoy';
  return 'Sin cargas ni clientes para esa fecha';
}

// Avanza (delta=+1) o retrocede (delta=-1) un día la fecha de "Mi ruta"
// y recarga la vista. Parsea el valor del input manualmente en vez de usar
// new Date('YYYY-MM-DD') para evitar el corrimiento de zona horaria (UTC vs
// local) que haría cambiar de día en algunos navegadores.
function hrCambiarDia(delta){
  const inp = document.getElementById('hr-fecha-mia');
  if(!inp || !inp.value) return;
  const [y,m,d] = inp.value.split('-').map(Number);
  if(!y || !m || !d) return;
  const fecha = new Date(y, m-1, d);
  fecha.setDate(fecha.getDate() + delta);
  const pad = n => String(n).padStart(2,'0');
  inp.value = `${fecha.getFullYear()}-${pad(fecha.getMonth()+1)}-${pad(fecha.getDate())}`;
  hrVerMiRuta();
}

let _hrMiaRutaActual = [];

async function hrVerMiRuta(){
  const fecha = document.getElementById('hr-fecha-mia').value;
  const vend = usuarioActual?.nombre||'';
  if(!fecha) return;

  // Gastos de reparto
  _renderGastosHoy();

  // Obtener la hoja de ruta del día
  const q = sb.from('hoja_ruta').select('*').eq('fecha', fecha);
  if(vend) q.eq('vendedor', vend);
  const {data} = await q.order('orden');
  const ruta = data||[];
  _hrMiaRutaActual = ruta;

  // Verificar si está cerrada
  const cerrada = ruta.length>0 && ruta.every(r=>r.cerrada);
  const btnAgregar = document.getElementById('hr-mia-btn-agregar');
  if(btnAgregar) btnAgregar.style.display = cerrada?'none':'';
  if(cerrada){
    const buscador=document.getElementById('hr-mia-buscador');
    if(buscador) buscador.style.display='none';
  }

  const el = document.getElementById('hr-mia-lista');

  // FILTRO: ocultar visitados (por defecto activado)
  const ocultarVisitados = document.getElementById('hr-ocultar-visitados')?.checked !== false;
  let rutaFiltrada = ruta;
  if (ocultarVisitados) rutaFiltrada = ruta.filter(r => !r.visitado);

  // Traer cargas emitidas con esa fecha (una sola vez, se usa en varios casos)
  await cargarHojaRutaRepartidor(fecha);
  const cargasDelDia = _cargasHoyCandidatas;
  const headerCerrada = cerrada?'<div style="font-size:12px;color:var(--txt2);margin-bottom:8px">🔒 Ruta cerrada — ya se generó su rendición</div>':'';

  // Caso A: NO hay ruta NI cargas
  if(!ruta.length && !cargasDelDia.length){
    el.innerHTML=`<div class="empty">${_hrMensajeVacio(fecha)}</div>`;
    return;
  }

  // Caso B: NO hay ruta pero SÍ hay cargas (comportamiento actual, sin cambios)
  if(!ruta.length && cargasDelDia.length){
    if(cargasDelDia.length===1 && !_cargaActivaHoy) _cargaActivaHoy = cargasDelDia[0];
    if(_cargaActivaHoy){
      el.innerHTML = _hrRenderPedidosDeCargaActiva();
      return;
    }
    el.innerHTML = `
      <div style="margin-bottom:10px">
        <input type="text" id="hr-mia-carga-busq" placeholder="🔍 Buscar carga por nombre o número..."
          style="width:100%;padding:12px 14px;border:2px solid var(--P);border-radius:10px;font-size:15px;font-family:inherit;box-sizing:border-box"
          oninput="hrFiltrarCargas()">
      </div>
      <div id="hr-mia-cargas-lista">${cargasDelDia.map(c=>_hrAcordeonCargaHTML(c,false)).join('')}</div>`;
    return;
  }

  // Caso C: hay ruta pero TODOS visitados (filtro activado)
  if(ocultarVisitados && rutaFiltrada.length === 0 && ruta.length > 0){
    const msgFecha = fecha === hoyLocal() ? 'de hoy' : 'de esa fecha';
    el.innerHTML = `<div class="empty">✅ Todos los clientes ${msgFecha} ya fueron visitados.</div>`;
    return;
  }

  // Caso D: hay ruta con clientes pendientes.

  // Sub-caso D1: NO hay cargas emitidas con esa fecha → lista plana como antes.
  if(!cargasDelDia.length){
    el.innerHTML = headerCerrada + rutaFiltrada.map(_hrRenderClienteRuta).join('');
    return;
  }

  // Sub-caso D2: SÍ hay cargas → agrupar clientes de la hoja por carga.
  // Cada cliente se asigna a la carga que tiene un pedido suyo. Los que no
  // pertenecen a ninguna van al bloque "Sin carga asignada".
  const clienteACarga = {};
  cargasDelDia.forEach(c=>{
    (_pedidosDeCarga(c.id)||[]).forEach(p=>{ clienteACarga[p.cliente_id] = c.id; });
  });
  const porCarga = {};
  const sueltos = [];
  cargasDelDia.forEach(c=>{ porCarga[c.id] = []; });
  rutaFiltrada.forEach(r=>{
    const cid = clienteACarga[r.cliente_id];
    if(cid && porCarga[cid]) porCarga[cid].push(r);
    else sueltos.push(r);
  });

  // 1 sola carga: acordeón abierto por defecto. El header es clickeable, así
  // el usuario puede colapsarlo y ver el bloque "Sin carga asignada" sin
  // tener que scrollear. Seteamos _cargaActivaHoy para vincular cobros.
  if(cargasDelDia.length===1){
    const c = cargasDelDia[0];
    _cargaActivaHoy = c;
    // Si hay clientes sueltos, arranca cerrada para que el bloque "Sin carga"
    // quede visible sin scrollear. Si no hay sueltos, abierta como antes.
    const abrirPorDefecto = sueltos.length === 0;
    el.innerHTML = headerCerrada
      + _hrAcordeonConClientes(c, porCarga[c.id]||[], abrirPorDefecto)
      + (sueltos.length ? _hrRenderBloqueSueltos(sueltos) : '');
    return;
  }

  // 2+ cargas: si el usuario ya eligió una, mostrar sus clientes + el botón
  // "‹ cambiar carga" para volver al listado de acordeones.
  if(_cargaActivaHoy){
    const cAct = _cargaActivaHoy;
    const clientesAct = porCarga[cAct.id] || [];
    el.innerHTML = headerCerrada
      + `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px">
          <div style="font-size:13px;color:var(--txt2);font-weight:600">🚚 Carga #${cAct.id}${cAct.nombre?' · '+esc(cAct.nombre):''}</div>
          <button onclick="_cargaActivaHoy=null;hrVerMiRuta()" style="background:none;border:none;color:var(--P);font-size:13px;cursor:pointer;font-weight:600;padding:4px 8px;font-family:inherit;-webkit-tap-highlight-color:transparent">‹ cambiar carga</button>
        </div>`
      + (clientesAct.length ? clientesAct.map(_hrRenderClienteRuta).join('') : '<div style="padding:20px;text-align:center;color:var(--txt2);font-size:13px">Sin clientes pendientes en esta carga</div>')
      + (sueltos.length ? _hrRenderBloqueSueltos(sueltos) : '');
    return;
  }

  // 2+ cargas sin elegir: acordeones cerrados + buscador + bloque de sueltos al final.
  el.innerHTML = headerCerrada + `
    <div style="margin-bottom:10px">
      <input type="text" id="hr-mia-carga-busq" placeholder="🔍 Buscar carga por nombre o número..."
        style="width:100%;padding:12px 14px;border:2px solid var(--P);border-radius:10px;font-size:15px;font-family:inherit;box-sizing:border-box"
        oninput="hrFiltrarCargas()">
    </div>
    <div id="hr-mia-cargas-lista">
      ${cargasDelDia.map(c=>_hrAcordeonConClientes(c, porCarga[c.id]||[], false)).join('')}
      ${sueltos.length ? _hrRenderBloqueSueltos(sueltos) : ''}
    </div>`;
}

// ─── Helpers del render de Mi Ruta ────────────────────────────────────────

// Render de UN cliente de la hoja de ruta. Estilo de lista compacta: sin
// esquinas redondeadas ni margen entre filas, separadas por una línea fina.
// Pensado para que los clientes queden "todos juntos" dentro del acordeón.
function _hrRenderClienteRuta(r, i){
  const idx = (typeof i === 'number') ? i : '';
  return `<div style="display:flex;align-items:center;gap:10px;padding:12px 14px;background:${r.visitado?'var(--PL)':'#fff'};border-bottom:1px solid var(--brd)">
    <div onclick="hrMarcarVisitado(${r.id},${!r.visitado})" title="Tocar para marcar visitado sin cobrar"
      style="font-size:20px;font-weight:700;min-width:36px;min-height:36px;display:flex;align-items:center;justify-content:center;text-align:center;color:${r.visitado?'var(--P)':'var(--txt2)'};cursor:pointer;-webkit-tap-highlight-color:transparent">
      ${r.visitado?'✓':idx}
    </div>
    <div onclick="hrIrACobrar(${r.cliente_id})" style="flex:1;min-width:0;cursor:pointer">
      <div style="font-weight:700;font-size:15px;${r.visitado?'text-decoration:line-through;color:var(--txt2)':''}">${esc(r.nombre)}</div>
      ${r.direccion||r.localidad?`<div style="font-size:12px;color:var(--txt2);margin-top:2px">${esc([r.direccion,r.localidad].filter(Boolean).join(' · '))}</div>`:''}
      ${r.telefono?`<a href="tel:${esc(r.telefono.replace(/\D/g,''))}" onclick="event.stopPropagation()"
        style="display:inline-flex;align-items:center;gap:4px;margin-top:4px;font-size:12px;color:var(--P);font-weight:600;text-decoration:none">
        📞 ${esc(r.telefono)}</a>`:''}
    </div>
    <div onclick="hrIrACobrar(${r.cliente_id})" style="font-size:12px;color:var(--P);text-align:right;flex-shrink:0;font-weight:700;cursor:pointer;padding:6px 4px">
      ${r.visitado?'Cobrar<br>de nuevo':'💵 Cobrar'}
    </div>
  </div>`;
}

// Bloque "Sin carga asignada": clientes de la hoja que no pertenecen a ninguna
// carga emitida. Mismo estilo de lista plana que el resto.
function _hrRenderBloqueSueltos(sueltos){
  return `<div style="margin-top:14px;border:1.5px solid var(--brd);border-radius:12px;overflow:hidden;background:#fff">
    <div style="background:var(--bg2);padding:10px 14px;border-bottom:1px solid var(--brd)">
      <div style="font-size:11px;font-weight:700;color:var(--txt2);text-transform:uppercase;letter-spacing:.5px">📦 Sin carga asignada</div>
    </div>
    ${sueltos.map(_hrRenderClienteRuta).join('')}
  </div>`;
}

// Acordeón de carga con clientes explícitos (los de la hoja de ruta ya
// filtrados). Se usa solo en el caso D2 (hoja + cargas). Es primo del
// _hrAcordeonCargaHTML que ya existe (ese busca los pedidos directo).
function _hrAcordeonConClientes(c, clientes, abierto){
  const total = clientes.length;
  const titulo = `🚚 Carga #${c.id}${c.nombre ? ' · '+esc(c.nombre) : ''}`;
  const subtitulo = `${total} parada${total!==1?'s':''}`;
  return `<div class="carga-acordeon" data-carga-id="${c.id}" style="border:1.5px solid var(--brd);border-radius:12px;margin-bottom:8px;overflow:hidden;background:#fff">
    <div onclick="hrToggleCargaAcordeonConClientes(${c.id})" style="display:flex;justify-content:space-between;align-items:center;padding:14px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;background:var(--bg2)">
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:15px">${titulo}</div>
        <div style="font-size:12px;color:var(--txt2);margin-top:2px">${subtitulo}</div>
      </div>
      <span class="carga-chevron" style="font-size:16px;color:var(--txt2);transition:transform 0.2s;transform:${abierto?'rotate(90deg)':'rotate(0deg)'}">▶</span>
    </div>
    <div class="carga-pedidos" style="display:${abierto?'block':'none'}">
      ${clientes.length ? clientes.map(_hrRenderClienteRuta).join('') : '<div style="padding:16px;text-align:center;color:var(--txt2);font-size:13px">Sin clientes pendientes</div>'}
    </div>
  </div>`;
}

// Toggle para el acordeón con clientes explícitos. Mismo comportamiento que
// hrToggleCargaAcordeon (single-open, setea _cargaActivaHoy).
function hrToggleCargaAcordeonConClientes(cargaId){
  const cont = document.querySelector(`.carga-acordeon[data-carga-id="${cargaId}"]`);
  if(!cont) return;
  const pedidos = cont.querySelector('.carga-pedidos');
  const chev = cont.querySelector('.carga-chevron');
  if(!pedidos) return;
  const abierto = pedidos.style.display !== 'none';
  if(abierto){
    pedidos.style.display = 'none';
    if(chev) chev.style.transform = 'rotate(0deg)';
    return;
  }
  document.querySelectorAll('.carga-acordeon .carga-pedidos').forEach(p=>{p.style.display='none';});
  document.querySelectorAll('.carga-acordeon .carga-chevron').forEach(ch=>{ch.style.transform='rotate(0deg)';});
  pedidos.style.display = 'block';
  if(chev) chev.style.transform = 'rotate(90deg)';
  _cargaActivaHoy = _cargasHoyCandidatas.find(c=>c.id===cargaId) || null;
}

async function hrMarcarVisitado(id, visitado){
  await sb.from('hoja_ruta').update({visitado}).eq('id',id);
  hrVerMiRuta();
}

// Salta directo a cobrarle a este cliente desde su tarjeta en "Mi ruta".
function hrIrACobrar(clienteId){
  go('cobranza');
  setTimeout(()=>selClienteCobMovil(clienteId),50);
}

// Si el cliente cobrado tiene una parada sin visitar en la ruta de hoy, se tilda sola.
async function hrMarcarVisitadoPorCliente(clienteId){
  const hoy=hoyLocal();
  const vend=usuarioActual?.nombre||'';
  const {data}=await sb.from('hoja_ruta').select('id').eq('fecha',hoy).eq('cliente_id',clienteId).eq('vendedor',vend).eq('visitado',false);
  if(data&&data.length) await sb.from('hoja_ruta').update({visitado:true}).in('id',data.map(x=>x.id));
}

// Un cobro hecho desde el flujo de carga (sin hoja de ruta armada a mano)
// generaba un huérfano en Rendición → "Cobros sin hoja de ruta". Esto crea
// la fila de hoja_ruta que falta, para que quede integrado normalmente.
async function _asegurarHojaRutaParaCobro(clienteId,fecha,vendedor,visitado=true){
  const {data:existe}=await sb.from('hoja_ruta').select('id').eq('fecha',fecha).eq('cliente_id',clienteId).eq('vendedor',vendedor);
  if(existe&&existe.length)return;
  const c=_clientes.find(x=>x.id===clienteId);if(!c)return;
  const {data:actuales}=await sb.from('hoja_ruta').select('orden').eq('fecha',fecha).eq('vendedor',vendedor);
  const maxOrden=(actuales||[]).reduce((m,r)=>Math.max(m,r.orden||0),0);
  await sb.from('hoja_ruta').insert({
    cliente_id:c.id,nombre:c.nombre,direccion:c.direccion||'',localidad:c.localidad||'',
    zona:c.zona||'',telefono:c.telefono||'',vendedor,orden:maxOrden+1,visitado,fecha
  });
}

// Al emitir una carga (en lote o con pesaje), generar la hoja de ruta para
// TODOS sus pedidos de una — así en Rendición/Mi ruta se ve la lista
// completa (cobrado o no), no solo los que ya tienen un cobro cargado.
async function _generarHojaRutaParaCarga(cargaId){
  const cg=_cargas.find(x=>x.id===cargaId);if(!cg)return;
  // Usar la fecha de HOY (no la "fecha de reparto" de la carga): los cobros
  // ya cargados quedan fechados con el día real en que se cobraron, que
  // puede no coincidir con la fecha de reparto planeada al armar la carga.
  // Si no coinciden, esto generaba un grupo nuevo separado en vez de sumarse
  // a la hoja de ruta donde ya están los cobros.
  const fecha=hoyLocal();
  const peds=_pedidosDeCarga(cargaId);
  for(const p of peds){
    const vend=(p.vendedor||cg.vendedor||'').trim();
    if(!vend)continue;
    await _asegurarHojaRutaParaCobro(p.cliente_id,fecha,vend,false);
  }
  await cargarHojaRutaTodas();
}

// ─── Agregar cliente sobre la marcha (vista móvil del repartidor/vendedor) ──
function hrMiRutaAgregarToggle(){
  const w=document.getElementById('hr-mia-buscador');if(!w)return;
  const btn=document.getElementById('hr-mia-btn-agregar');
  const abrir=w.style.display==='none';
  w.style.display=abrir?'block':'none';
  if(btn) btn.textContent = abrir ? '✕ Cerrar buscador' : '+ Agregar cliente sobre la marcha';
  if(abrir){
    document.getElementById('hr-mia-cli-q').value='';
    hrMiRutaFiltrar();
    setTimeout(()=>document.getElementById('hr-mia-cli-q')?.focus(),100);
  }
}

// ─── Gastos de hoy: toggle colapsable ──────────────────────────────────────
function hrMiRutaGastosToggle(){
  const body=document.getElementById('hr-mia-gastos-body');if(!body)return;
  const abrir=body.style.display==='none';
  body.style.display=abrir?'block':'none';
  // Actualizar el texto del botón con el estado actual (y el total si hay)
  _renderGastosHoy();
}

function hrMiRutaFiltrar(){
  const q=(document.getElementById('hr-mia-cli-q')?.value||'').toLowerCase();
  const drop=document.getElementById('hr-mia-cli-drop');if(!drop)return;
  if(q.length<1){drop.style.display='none';return;}
  const idsEnRuta=new Set(_hrMiaRutaActual.map(r=>r.cliente_id));
  const res=buscarEnt(_clientes,q).filter(c=>!idsEnRuta.has(c.id)).slice(0,15);
  drop.innerHTML=res.length?res.map(c=>`
    <div onmousedown="hrMiRutaAgregarCliente(${c.id})" style="padding:12px 14px;cursor:pointer;border-bottom:0.5px solid var(--brd)">
      <div style="font-weight:600;font-size:14px">${codTag(c)}${esc(c.nombre)}</div>
      <div style="font-size:12px;color:var(--txt2)">${esc(c.direccion||'')}${esc(c.localidad?' · '+c.localidad:'')}</div>
    </div>`).join(''):'<div style="padding:12px;color:var(--txt2);font-size:13px">Sin resultados</div>';
  drop.style.display='block';
}

async function hrMiRutaAgregarCliente(clienteId){
  const c=_clientes.find(x=>x.id===clienteId);if(!c)return;
  const fecha=document.getElementById('hr-fecha-mia').value;
  const vend=usuarioActual?.nombre||'';
  if(_hrMiaRutaActual.length&&_hrMiaRutaActual.every(r=>r.cerrada)){
    alert('Esta hoja de ruta ya fue cerrada, no se pueden agregar más clientes.');
    return;
  }
  const ordenMax=_hrMiaRutaActual.reduce((m,r)=>Math.max(m,r.orden||0),0);
  const {error}=await sb.from('hoja_ruta').insert({
    cliente_id:c.id,nombre:c.nombre,direccion:c.direccion||'',localidad:c.localidad||'',
    zona:c.zona||'',telefono:c.telefono||'',vendedor:vend,orden:ordenMax+1,visitado:false,fecha
  });
  if(error){alert('Error al agregar cliente: '+error.message);return;}
  document.getElementById('hr-mia-cli-drop').style.display='none';
  document.getElementById('hr-mia-buscador').style.display='none';
  hrVerMiRuta();
}

/**
 * Botón "+ Agregar producto" en la vista de nueva carga (Cargas)
 * Actualmente los productos se agregan seleccionando pedidos, no manualmente.
 * Esta función muestra un mensaje informativo.
 */
function carAgregarItem() {
  toast('📋 Los productos se agregan seleccionando pedidos de la lista superior.', 'info', 3000);
}