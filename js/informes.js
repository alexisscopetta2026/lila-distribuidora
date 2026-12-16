// ─── INFORMES: dashboard, reportes, comparativos, stock, gerencial ───

// ─── HELPERS DE FEEDBACK VISUAL PARA IMPORTACIONES ─────────────────────
// Muestra el estado de una importación con formato llamativo. Se usa
// tanto en importarMayores() como en importarResultadoProducto().
// tipo: 'loading' | 'ok' | 'warn' | 'err' | ''
function _setImportStatus(elId, tipo, msg){
  const el = document.getElementById(elId);
  if(!el) return;
  const estilos = {
    loading: { bg:'#fff8e6', border:'#e6c300', color:'#7a5a00',
      icon:'<span style="display:inline-block;width:18px;height:18px;border:2.5px solid #7a5a00;border-top-color:transparent;border-radius:50%;animation:girar .7s linear infinite;vertical-align:middle;margin-right:10px"></span>' },
    ok:      { bg:'#e8f5ef', border:'#1a7a52', color:'#0f5438', icon:'<span style="font-size:20px;margin-right:8px">✅</span>' },
    warn:    { bg:'#fff8e6', border:'#c47a00', color:'#7a5a00', icon:'<span style="font-size:18px;margin-right:8px">⚠️</span>' },
    err:     { bg:'#fdecea', border:'#c0392b', color:'#c0392b', icon:'<span style="font-size:18px;margin-right:8px">❌</span>' },
    '':      { bg:'transparent', border:'transparent', color:'', icon:'' }
  };
  const e = estilos[tipo] !== undefined ? estilos[tipo] : estilos[''];
  if(!msg && tipo === ''){
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = 'block';
  el.style.background = e.bg;
  el.style.border = '2px solid ' + e.border;
  el.style.color = e.color;
  el.style.padding = '14px 18px';
  el.style.borderRadius = '10px';
  el.style.fontWeight = '600';
  el.style.fontSize = '15px';
  el.style.lineHeight = '1.4';
  el.innerHTML = e.icon + msg;
}

// Bloquea/desbloquea un botón mientras corre una operación larga.
// Mientras está bloqueado, le pone un texto distinto ("⏳ Procesando...")
// para que se vea claro que está trabajando.
function _bloquearBoton(btn, bloqueado, textoCargando){
  if(!btn) return;
  if(bloqueado){
    if(!btn.dataset.txtOrig) btn.dataset.txtOrig = btn.textContent;
    btn.disabled = true;
    btn.textContent = textoCargando || '⏳ Procesando...';
    btn.style.opacity = '0.75';
    btn.style.cursor = 'wait';
  } else {
    btn.disabled = false;
    if(btn.dataset.txtOrig) btn.textContent = btn.dataset.txtOrig;
    btn.style.opacity = '';
    btn.style.cursor = '';
  }
}

// ─── CONSTANTES PARA MOVIMIENTOS DE MAYORES ───
const CUENTAS_MAYORES = [
  '11201 Deudores por Ventas',
  '21101 Proveedores',
  '11101 Caja',
  '11102 Banco Macro Cta. Cte.'
];
// Cuentas que TIENEN que venir en el mayor de cada mes (se avisa si falta
// alguna). Se busca por código, así no importa si el nombre cambia un poco.
const CUENTAS_MAYORES_OBLIGATORIAS = {
  '11101': 'Caja',
  '11102': 'Banco Macro Cta. Cte.',
  '11104': 'Valores a Depositar',
  '11201': 'Deudores por Ventas',
  '21101': 'Proveedores',
  '50203': 'Combustible y Lubricante',
  '50305': 'Descuentos Realizados'
};
// Hojas del Excel que son cuentas: empiezan con el código (ej. "11101 Caja",
// "40100-00001 Lacteos"). Se guardan TODAS, no solo las 4 de arriba.
function _hojasCuentaMayor(workbook){
  // Tolerar espacios/tabs al inicio del nombre. A veces al copiar/pegar
  // pestañas en Excel quedan con un espacio adelante (" 40100 Lácteos")
  // y eso hacía que el nombre no matcheara.
  return workbook.SheetNames.filter(n => /^\s*\d{5}/.test(String(n)));
}

// ─── MÓDULO GERENCIAL ───
// Permitir scroll sobre los canvas de Chart.js
document.addEventListener('DOMContentLoaded', function() {
  document.addEventListener('wheel', function(e) {
    const body = document.querySelector('.body');
    if(body && e.target && e.target.tagName === 'CANVAS') {
      body.scrollTop += e.deltaY;
      e.preventDefault();
    }
  }, {passive: false});
});

let _gerData = null;

let _gerVista = 'saldo';

let _gerDetalleChart = null;

let _gerCharts = {};

function procesarGerencial() {
  const status = document.getElementById('ger-status');
  status.textContent = 'Procesando archivos...';
  const avisosMes = [];

  // Helper para detectar mes desde el NOMBRE del archivo (respaldo, solo si
  // no se pudo leer la fecha real de adentro — ver detectarMesDesdeContenido).
  function detectarMesPorNombre(nombre) {
    const n = nombre.toLowerCase();
    if(n.includes('enero') || n.includes('_01_') || n.includes('31-01') || n.includes('31_01')) return 'Ene';
    if(n.includes('febrero') || n.includes('_02_') || n.includes('28-02') || n.includes('29-02')) return 'Feb';
    if(n.includes('marzo') || n.includes('_03_') || n.includes('31-03') || n.includes('31_03')) return 'Mar';
    if(n.includes('abril') || n.includes('_04_') || n.includes('30-04')) return 'Abr';
    if(n.includes('mayo') || n.includes('_05_') || n.includes('31-05')) return 'May';
    if(n.includes('junio') || n.includes('_06_') || n.includes('13-06') || n.includes('30-06')) return 'Jun';
    return null;
  }

  // Detecta el mes leyendo la fecha real que imprime el propio reporte de
  // FoxPro en sus primeras filas (ej. "Desde Fecha 01/01/2026 Hasta Fecha..."
  // o "DESDE 01/02/2026 HASTA..."). Mucho más confiable que el nombre del
  // archivo: FoxPro nombra los archivos como "resultado 2026 01.xlsx" (con
  // espacios, sin "enero" ni guiones), que antes no matcheaba ningún patrón
  // del nombre y todo caía mal etiquetado como "Jun" sin ningún aviso.
  const MESES3 = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  function detectarMesDesdeContenido(data) {
    const texto = data.slice(0,15).map(r=>r.join(' ')).join(' ');
    const fechas = texto.match(/\d\d\/\d\d\/\d{4}/g);
    if (!fechas || !fechas.length) return null;
    const mm = parseInt(fechas[0].split('/')[1]);
    return MESES3[mm-1] || null;
  }
  function detectarMes(nombre, data) {
    const porContenido = detectarMesDesdeContenido(data);
    if (porContenido) return porContenido;
    const porNombre = detectarMesPorNombre(nombre);
    if (porNombre) return porNombre;
    avisosMes.push(nombre);
    return 'Jun';
  }

  const filesResult = document.getElementById('ger-files-result').files;
  const filesVentas = document.getElementById('ger-files-ventas').files;
  const filesSaldos = document.getElementById('ger-files-saldos').files;

  if (!filesResult.length && !filesVentas.length && !filesSaldos.length) {
    status.textContent = 'Cargá al menos un archivo.';
    return;
  }

  const readXLSX = (file) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const wb = XLSX.read(e.target.result, {type:'binary'});
      const ws = wb.Sheets[wb.SheetNames[0]];
      resolve({ name: file.name, data: XLSX.utils.sheet_to_json(ws, {header:1, defval:''}) });
    };
    reader.readAsBinaryString(file);
  });

  Promise.all([
    ...Array.from(filesResult).map(readXLSX),
    ...Array.from(filesVentas).map(readXLSX),
    ...Array.from(filesSaldos).map(readXLSX),
  ]).then(results => {
    const resultFiles = results.slice(0, filesResult.length);
    const ventasFiles = results.slice(filesResult.length, filesResult.length + filesVentas.length);
    const saldosFiles = results.slice(filesResult.length + filesVentas.length);

    // productosPorMes guarda cada producto separado por mes (lo que se
    // guarda en la base); productos es el acumulado de todos los meses
    // cargados en esta pasada (lo que usan los gráficos para mostrar
    // "Top productos" de todo el período a la vista).
    _gerData = { meses: {}, clientes: {}, productos: {}, productosPorMes: {} };

    // Procesar resultados (productos) — filas útiles desde fila 11 (índice 10)
    // Estructura: col0=cod, col1=articulo, col2=cant, col3=kilos, col4=ventaNeta, col5=costo, col6=diferencia
    resultFiles.forEach(f => {
      const mesKey = detectarMes(f.name, f.data);
      if(!_gerData.meses[mesKey]) _gerData.meses[mesKey] = {venta:0,costo:0,margen:0};
      if(!_gerData.productosPorMes[mesKey]) _gerData.productosPorMes[mesKey] = {};
      f.data.forEach((row,i) => {
        if(i < 10) return; // saltear encabezados
        const cod = row[0];
        if(!cod || isNaN(parseFloat(cod))) return;
        const art = String(row[1]||'').trim();
        const venta = parseFloat(row[4]) || 0;
        const costo = parseFloat(row[5]) || 0;
        const margen = parseFloat(row[6]) || 0;
        if(!art || art.length < 2 || venta <= 0) return;
        _gerData.meses[mesKey].venta += venta;
        _gerData.meses[mesKey].costo += costo;
        _gerData.meses[mesKey].margen += margen;
        if(!_gerData.productosPorMes[mesKey][art]) _gerData.productosPorMes[mesKey][art] = {venta:0,margen:0};
        _gerData.productosPorMes[mesKey][art].venta += venta;
        _gerData.productosPorMes[mesKey][art].margen += margen;
        if(!_gerData.productos[art]) _gerData.productos[art] = {venta:0,margen:0};
        _gerData.productos[art].venta += venta;
        _gerData.productos[art].margen += margen;
      });
    });

    // Procesar ventas por cliente — filas útiles desde fila 7 (índice 6)
    // Estructura: col0=codigo, col1=cliente, col2=venta
    ventasFiles.forEach(f => {
      const mesKey = detectarMes(f.name, f.data);
      f.data.forEach((row,i) => {
        if(i < 6) return;
        const cod = parseInt(row[0]);
        if(!cod || isNaN(cod)) return;
        const nombre = String(row[1]||'').trim();
        const venta = parseFloat(row[2]) || 0;
        if(!nombre || venta <= 0) return;
        if(!_gerData.clientes[cod]) _gerData.clientes[cod] = {nombre, ventas:{}, saldos:{}};
        _gerData.clientes[cod].ventas[mesKey] = venta;
      });
    });

    // Procesar saldos — filas útiles desde fila 5 (índice 4)
    // Estructura: col0=codigo, col1=cliente, col2=direccion, col3=localidad, col4=saldo
    saldosFiles.forEach(f => {
      const mesKey = detectarMes(f.name, f.data);
      f.data.forEach((row,i) => {
        if(i < 4) return;
        const cod = parseInt(row[0]);
        if(!cod || isNaN(cod)) return;
        const nombre = String(row[1]||'').trim();
        const saldo = parseFloat(row[4]) || 0;
        if(!nombre) return;
        if(!_gerData.clientes[cod]) _gerData.clientes[cod] = {nombre, ventas:{}, saldos:{}};
        _gerData.clientes[cod].saldos[mesKey] = saldo;
      });
    });

    const avisoMes = avisosMes.length ? ` ⚠️ No se pudo leer el mes de: ${avisosMes.join(', ')} — se asumió Junio, revisar.` : '';
    status.textContent = `✓ Procesado: ${resultFiles.length} archivos de resultados, ${ventasFiles.length} de ventas, ${saldosFiles.length} de saldos. Guardando en base de datos...${avisoMes}`;
    renderGerencial();
    guardarGerencialSupabase(_gerData).then(() => {
      status.textContent = `✓ Procesado y guardado en base de datos. ${resultFiles.length} resultados, ${ventasFiles.length} ventas, ${saldosFiles.length} saldos.${avisoMes}`;
    }).catch(e => {
      status.textContent = `✓ Procesado. Error al guardar: ${e.message}`;
    });
  });
}

// Guarda reemplazando SOLO los meses que trae esta carga (y solo en la
// tabla que corresponda a cada tipo de archivo) — así subir únicamente el
// mes nuevo no borra los meses ya guardados antes, en ninguna de las 3
// categorías (resultados, ventas por cliente, saldos por cliente).
async function guardarGerencialSupabase(data) {
  const anio = 2026;

  const rowsResultados = [];
  const mesesResultados = new Set();
  for(const [mes, productos] of Object.entries(data.productosPorMes || {})) {
    mesesResultados.add(mes);
    for(const [art, prodData] of Object.entries(productos)) {
      rowsResultados.push({
        mes, anio, articulo: art,
        venta_neta: Math.round(prodData.venta * 100) / 100,
        costo: 0,
        margen: Math.round(prodData.margen * 100) / 100,
        pct_margen: prodData.venta > 0 ? Math.round(prodData.margen/prodData.venta*10000)/100 : 0
      });
    }
  }

  const rowsVentas = [];
  const mesesVentas = new Set();
  const rowsSaldos = [];
  const mesesSaldos = new Set();
  for(const [cod, cliData] of Object.entries(data.clientes)) {
    for(const [mes, venta] of Object.entries(cliData.ventas)) {
      if(venta > 0) { mesesVentas.add(mes); rowsVentas.push({mes, anio, codigo: parseInt(cod), cliente: cliData.nombre, venta}); }
    }
    for(const [mes, saldo] of Object.entries(cliData.saldos)) {
      if(saldo !== 0) { mesesSaldos.add(mes); rowsSaldos.push({mes, anio, codigo: parseInt(cod), cliente: cliData.nombre, saldo}); }
    }
  }

  if(mesesResultados.size) await sb.from('ger_resultados').delete().eq('anio', anio).in('mes', Array.from(mesesResultados));
  if(mesesVentas.size) await sb.from('ger_ventas_cliente').delete().eq('anio', anio).in('mes', Array.from(mesesVentas));
  if(mesesSaldos.size) await sb.from('ger_saldos_cliente').delete().eq('anio', anio).in('mes', Array.from(mesesSaldos));

  for(let i=0; i<rowsResultados.length; i+=500) await sb.from('ger_resultados').insert(rowsResultados.slice(i, i+500));
  for(let i=0; i<rowsVentas.length; i+=500) await sb.from('ger_ventas_cliente').insert(rowsVentas.slice(i, i+500));
  for(let i=0; i<rowsSaldos.length; i+=500) await sb.from('ger_saldos_cliente').insert(rowsSaldos.slice(i, i+500));
}

async function cargarGerencialSupabase() {
  const status = document.getElementById('ger-status');
  status.textContent = 'Cargando datos guardados...';

  const anio = 2026;
  const [resProds, resVentas, resSaldos] = await Promise.all([
    sb.from('ger_resultados').select('*').eq('anio', anio),
    sb.from('ger_ventas_cliente').select('*').eq('anio', anio),
    sb.from('ger_saldos_cliente').select('*').eq('anio', anio),
  ]);

  if((!resVentas.data || resVentas.data.length === 0) && (!resProds.data || resProds.data.length === 0)) {
    status.textContent = 'No hay datos guardados. Cargá los archivos del FoxPro.';
    return;
  }

  _gerData = { meses: {}, clientes: {}, productos: {} };

  // Reconstruir productos
  (resProds.data || []).forEach(r => {
    if(!_gerData.productos[r.articulo]) _gerData.productos[r.articulo] = {venta:0, margen:0};
    _gerData.productos[r.articulo].venta += parseFloat(r.venta_neta);
    _gerData.productos[r.articulo].margen += parseFloat(r.margen);
  });

  // Reconstruir ventas y meses
  (resVentas.data || []).forEach(r => {
    const mes = r.mes;
    if(!_gerData.meses[mes]) _gerData.meses[mes] = {venta:0, costo:0, margen:0};
    _gerData.meses[mes].venta += parseFloat(r.venta);
    const cod = r.codigo;
    if(!_gerData.clientes[cod]) _gerData.clientes[cod] = {nombre: r.cliente, ventas:{}, saldos:{}};
    _gerData.clientes[cod].ventas[mes] = (_gerData.clientes[cod].ventas[mes]||0) + parseFloat(r.venta);
  });

  // Reconstruir saldos
  (resSaldos.data || []).forEach(r => {
    const cod = r.codigo;
    if(!_gerData.clientes[cod]) _gerData.clientes[cod] = {nombre: r.cliente, ventas:{}, saldos:{}};
    _gerData.clientes[cod].saldos[r.mes] = parseFloat(r.saldo);
  });

  status.textContent = `✓ Datos cargados desde base de datos (${resVentas.data?.length || 0} registros de ventas).`;
  document.getElementById('ger-dashboard').style.display = 'block';
  (document.getElementById('inf-content')||document.querySelector('.body')).scrollTo({top:0, behavior:'smooth'});
  renderGerencial();
}

function renderGerencial() {
  if(!_gerData) return;
  document.getElementById('ger-dashboard').style.display = 'block';
  (document.getElementById('inf-content')||document.querySelector('.body')).scrollTo({top:0, behavior:'smooth'});

  const isDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textColor = isDark ? '#aaa' : '#777';

  // Destruir charts anteriores
  Object.values(_gerCharts).forEach(c => { try{c.destroy()}catch(e){} });
  _gerCharts = {};

  // Ordenar meses
  const ordenMeses = ['Ene','Feb','Mar','Abr','May','Jun'];
  const mesesDisp = ordenMeses.filter(m => _gerData.meses[m]);
  const ventas = mesesDisp.map(m => Math.round(_gerData.meses[m].venta/1000000*10)/10);
  const margenes = mesesDisp.map(m => Math.round(_gerData.meses[m].margen/1000000*10)/10);
  const pcts = mesesDisp.map(m => {
    const v = _gerData.meses[m].venta;
    return v > 0 ? Math.round(_gerData.meses[m].margen/v*1000)/10 : 0;
  });

  const totalVenta = ventas.reduce((a,b)=>a+b,0);
  const totalMargen = margenes.reduce((a,b)=>a+b,0);
  const pctProm = totalVenta > 0 ? Math.round(totalMargen/totalVenta*1000)/10 : 0;

  // KPIs
  document.getElementById('ger-kpis').innerHTML = `
    <div style="background:var(--bg2);border-radius:8px;padding:12px">
      <div style="font-size:11px;color:var(--txt2);margin-bottom:4px;text-transform:uppercase">Venta total</div>
      <div style="font-size:20px;font-weight:600">\$${totalVenta.toFixed(1)}M</div>
    </div>
    <div style="background:var(--bg2);border-radius:8px;padding:12px">
      <div style="font-size:11px;color:var(--txt2);margin-bottom:4px;text-transform:uppercase">Margen total</div>
      <div style="font-size:20px;font-weight:600">\$${totalMargen.toFixed(1)}M</div>
    </div>
    <div style="background:var(--bg2);border-radius:8px;padding:12px">
      <div style="font-size:11px;color:var(--txt2);margin-bottom:4px;text-transform:uppercase">Margen %</div>
      <div style="font-size:20px;font-weight:600">${pctProm}%</div>
    </div>
    <div style="background:var(--bg2);border-radius:8px;padding:12px">
      <div style="font-size:11px;color:var(--txt2);margin-bottom:4px;text-transform:uppercase">Meses cargados</div>
      <div style="font-size:20px;font-weight:600">${mesesDisp.length}</div>
    </div>`;

  // Chart ventas y márgenes
  if(document.getElementById('ger-chart-meses')) {
    _gerCharts.meses = new Chart(document.getElementById('ger-chart-meses'), {
      type:'bar',
      data:{labels:mesesDisp,datasets:[
        {label:'Venta',data:ventas,backgroundColor:'#378ADD',borderRadius:4},
        {label:'Margen',data:margenes,backgroundColor:'#1D9E75',borderRadius:4}
      ]},
      options:{responsive:true,maintainAspectRatio:false,
        plugins:{legend:{display:true,position:'bottom',labels:{font:{size:10},color:textColor,boxWidth:10}},
          tooltip:{callbacks:{label:c=>' $'+c.parsed.y.toFixed(1)+'M'}}},
        scales:{x:{ticks:{color:textColor,font:{size:11}},grid:{display:false}},
          y:{ticks:{color:textColor,font:{size:10},callback:v=>'$'+v+'M'},grid:{color:gridColor}}}}
    });
  }

  // Chart margen %
  if(document.getElementById('ger-chart-pct')) {
    _gerCharts.pct = new Chart(document.getElementById('ger-chart-pct'), {
      type:'line',
      data:{labels:mesesDisp,datasets:[{label:'Margen %',data:pcts,
        borderColor:'#639922',backgroundColor:'rgba(99,153,34,0.1)',
        borderWidth:2,pointRadius:4,pointBackgroundColor:'#639922',fill:true,tension:0.3}]},
      options:{responsive:true,maintainAspectRatio:false,
        plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' '+c.parsed.y.toFixed(1)+'%'}}},
        scales:{x:{ticks:{color:textColor,font:{size:11}},grid:{display:false}},
          y:{ticks:{color:textColor,font:{size:10},callback:v=>v+'%'},grid:{color:gridColor}}}}
    });
  }

  // Top clientes
  // El código es la clave que viene de FoxPro: se guarda para buscar por código.
  const clientesArr = Object.entries(_gerData.clientes).map(([cod,c]) => {
    const tv = Object.values(c.ventas).reduce((a,b)=>a+b,0);
    const saldoJun = c.saldos['Jun'] || c.saldos['May'] || 0;
    const promMes = tv / Math.max(Object.keys(c.ventas).length, 1);
    const ratio = promMes > 0 ? saldoJun/promMes : 0;
    return {...c, codigo:cod, total_venta:tv, saldo_jun:saldoJun, ratio};
  }).filter(c=>c.total_venta>0).sort((a,b)=>b.total_venta-a.total_venta);

  const top15 = clientesArr.slice(0,15);
  if(document.getElementById('ger-chart-clientes')) {
    _gerCharts.clientes = new Chart(document.getElementById('ger-chart-clientes'), {
      type:'bar', indexAxis:'y',
      data:{labels:top15.map(c=>c.nombre.split(' ').slice(0,2).join(' ')),
        datasets:[{label:'Venta total',data:top15.map(c=>Math.round(c.total_venta/1000)),
          backgroundColor:'#534AB7',borderRadius:3,barThickness:16}]},
      options:{responsive:true,maintainAspectRatio:false,
        plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' $'+c.parsed.x.toFixed(0)+'K'}}},
        scales:{x:{ticks:{color:textColor,font:{size:10},callback:v=>'$'+v+'K'},grid:{color:gridColor}},
          y:{ticks:{color:textColor,font:{size:10}},grid:{display:false}}}}
    });
  }

  // Alertas
  const alertas = clientesArr.filter(c=>c.ratio>=1.5 && c.total_venta>200000)
    .sort((a,b)=>b.ratio-a.ratio).slice(0,8);
  const fmt = n => n>=1000000?'$'+(n/1000000).toFixed(1)+'M':'$'+(n/1000).toFixed(0)+'K';
  document.getElementById('ger-alertas').innerHTML = alertas.map(c => {
    const col = c.ratio>=2?'#C00000':'#C55A11';
    return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:0.5px solid var(--brd)">
      <span>${esc(c.nombre.split(' ').slice(0,2).join(' '))}</span>
      <span style="color:${col};font-weight:600">${c.ratio.toFixed(1)}x</span>
    </div>`;
  }).join('') || '<div style="color:var(--txt2)">Sin alertas</div>';

  // Top saldos
  const topSaldos = clientesArr.filter(c=>c.saldo_jun>0).sort((a,b)=>b.saldo_jun-a.saldo_jun).slice(0,10);
  document.getElementById('ger-top-saldos').innerHTML = topSaldos.map(c => {
    return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:0.5px solid var(--brd)">
      <span>${esc(c.nombre.split(' ').slice(0,2).join(' '))}</span>
      <span style="color:var(--txt2)">${fmt(c.saldo_jun)}</span>
    </div>`;
  }).join('');

  // Select clientes (sin búsqueda: los 50 que más venden; con búsqueda: código o nombre)
  const sel = document.getElementById('ger-sel-cliente');
  sel._data = clientesArr;
  gerFiltrarClientes();

  // Top productos
  const topProd = Object.entries(_gerData.productos)
    .map(([art,d])=>({art,...d}))
    .filter(p=>p.venta>100000)
    .sort((a,b)=>b.venta-a.venta).slice(0,10);
  if(document.getElementById('ger-chart-prod')) {
    _gerCharts.prod = new Chart(document.getElementById('ger-chart-prod'), {
      type:'bar', indexAxis:'y',
      data:{labels:topProd.map(p=>p.art.slice(0,30)),
        datasets:[
          {label:'Venta',data:topProd.map(p=>Math.round(p.venta/1000)),backgroundColor:'#D85A30',borderRadius:3,barThickness:14},
          {label:'Margen',data:topProd.map(p=>Math.round(p.margen/1000)),backgroundColor:'#1D9E75',borderRadius:3,barThickness:14},
        ]},
      options:{responsive:true,maintainAspectRatio:false,
        plugins:{legend:{display:true,position:'bottom',labels:{font:{size:10},color:textColor,boxWidth:10}},
          tooltip:{callbacks:{label:c=>' $'+c.parsed.x.toFixed(0)+'K'}}},
        scales:{x:{ticks:{color:textColor,font:{size:10},callback:v=>'$'+v+'K'},grid:{color:gridColor}},
          y:{ticks:{color:textColor,font:{size:9}},grid:{display:false}}}}
    });
  }
}

// Detalle por cliente: el casillero busca con la búsqueda compartida
// (código exacto → empieza con → nombre). Vacío muestra los 50 que más venden.
function gerFiltrarClientes() {
  const sel = document.getElementById('ger-sel-cliente');
  if(!sel||!sel._data) return;
  const q = (document.getElementById('ger-cli-q')?.value||'').trim();
  const lista = q ? buscarEnt(sel._data, q) : sel._data.slice(0,50);
  sel.innerHTML = lista.length ? lista.map(c =>
    `<option value="${sel._data.indexOf(c)}">${esc(c.codigo||'s/c')} · ${esc(c.nombre)} — venta ${fmt(c.total_venta)} · saldo ${fmt(c.saldo_jun)} · ratio ${c.ratio.toFixed(1)}x</option>`
  ).join('') : '<option value="">Sin coincidencias</option>';
  gerUpdateDetalle();
}

function _gerCliQKey(e) {
  if(e.key==='Enter'){ e.preventDefault(); document.getElementById('ger-sel-cliente')?.focus(); }
}

function gerVista(v, btn) {
  _gerVista = v;
  document.querySelectorAll('#inf-sec-gerencial .btn.sm').forEach(b => {
    b.style.background=''; b.style.color='';
  });
  if(btn){btn.style.background='var(--P)';btn.style.color='#fff';}
  gerUpdateDetalle();
}

function gerUpdateDetalle() {
  const sel = document.getElementById('ger-sel-cliente');
  if(!sel||!sel._data) return;
  const c = sel._data[parseInt(sel.value)];
  if(!c) return;
  const isDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const gridColor = isDark?'rgba(255,255,255,0.08)':'rgba(0,0,0,0.06)';
  const textColor = isDark?'#aaa':'#777';
  const ordenMeses = ['Ene','Feb','Mar','Abr','May','Jun'];
  const mesesDisp = ordenMeses.filter(m=>c.ventas[m]||c.saldos[m]);

  if(_gerDetalleChart){try{_gerDetalleChart.destroy();}catch(e){}}

  const datasets = [];
  if(_gerVista==='saldo'||_gerVista==='ambos') {
    datasets.push({label:'Saldo',data:mesesDisp.map(m=>Math.round((c.saldos[m]||0)/1000)),
      borderColor:'#D85A30',backgroundColor:'rgba(216,90,48,0.08)',
      borderWidth:2,pointRadius:4,pointBackgroundColor:'#D85A30',fill:_gerVista==='saldo',tension:0.3});
  }
  if(_gerVista==='venta'||_gerVista==='ambos') {
    datasets.push({label:'Venta',data:mesesDisp.map(m=>Math.round((c.ventas[m]||0)/1000)),
      borderColor:'#378ADD',backgroundColor:'rgba(55,138,221,0.08)',
      borderWidth:2,pointRadius:4,pointBackgroundColor:'#378ADD',fill:_gerVista==='venta',tension:0.3,
      borderDash:_gerVista==='ambos'?[5,3]:[]});
  }

  _gerDetalleChart = new Chart(document.getElementById('ger-chart-detalle'), {
    type:'line', data:{labels:mesesDisp,datasets},
    options:{responsive:true,maintainAspectRatio:false,
      plugins:{legend:{display:datasets.length>1,position:'bottom',labels:{font:{size:10},color:textColor,boxWidth:10}},
        tooltip:{callbacks:{label:c=>' $'+c.parsed.y.toFixed(0)+'K'}}},
      scales:{x:{ticks:{color:textColor,font:{size:11}},grid:{display:false}},
        y:{ticks:{color:textColor,font:{size:10},callback:v=>'$'+v+'K'},grid:{color:gridColor}}}}
  });

  const fmt = n => n>=1000000?'$'+(n/1000000).toFixed(1)+'M':'$'+(n/1000).toFixed(0)+'K';
  document.getElementById('ger-detalle-info').textContent =
    `Venta total: ${fmt(c.total_venta)} · Saldo actual: ${fmt(c.saldo_jun)} · Ratio: ${c.ratio.toFixed(1)}x`;
}

// ─── DASHBOARD ───
function renderDash(){
  const hoy=hoyLocal();
  const pedPend=_pedidos.filter(p=>p.estado==='pendiente').length;
  const remHoy=_remitos.filter(r=>r.fecha===hoy);
  const ventaHoy=remHoy.reduce((a,r)=>a+(r.total||0),0);
  const deudaTotal=_clientes.reduce((a,c)=>a+(c.saldo>0?c.saldo:0),0);
  const vencidos=_clientes.filter(c=>{
    if((c.saldo||0)<=0)return false;
    const d=diasDesde(c.ultimo_remito);
    return d!==null&&d>(c.condicion_pago||0)+5;
  });
  document.getElementById('d-ped').textContent=pedPend;
  document.getElementById('d-venta').textContent=fmt(ventaHoy);
  document.getElementById('d-deuda').textContent=fmt(deudaTotal);
  document.getElementById('d-venc').textContent=vencidos.length;
  
  // ─── ÚLTIMOS REMITOS (con fechas alineadas) ───
  const lr=_remitos.slice(0,6);
  document.getElementById('d-rem-list').innerHTML=lr.length?lr.map(r => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd);font-size:12px;gap:8px;">
      <span style="font-weight:500;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.cliente)}</span>
      <span style="color:var(--txt2);flex-shrink:0;text-align:right;min-width:80px;">${r.fecha}</span>
      <span style="color:var(--P);font-weight:600;flex-shrink:0;text-align:right;min-width:70px;">${fmt(r.total)}</span>
    </div>
  `).join(''):'<div class="empty">Sin remitos aún</div>';
  
  // ─── CUENTAS VENCIDAS (con días alineados) ───
  document.getElementById('d-venc-list').innerHTML=vencidos.length?vencidos.slice(0,5).map(c => {
    const d=diasDesde(c.ultimo_remito);
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd);font-size:12px;gap:8px;">
        <span style="font-weight:500;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(c.nombre)}</span>
        <span class="b bD" style="flex-shrink:0;text-align:center;min-width:40px;">${d}d</span>
        <span style="color:var(--D);font-weight:600;flex-shrink:0;text-align:right;min-width:70px;">${fmt(c.saldo)}</span>
      </div>
    `;
  }).join(''):'<div class="empty">✅ Ninguna cuenta vencida</div>';
  
  renderDashCharts();
}

// ─── INFORMES ───
let _pendingInfTab=null;   // solapa pedida por la dirección (#/informes/gerencial)
function initInformes(){
  const tabIni=_pendingInfTab||'ventas';_pendingInfTab=null;
  infTab(tabIni);
  const hoy=hoyLocal();
  const hace30=new Date(Date.now()-30*864e5).toISOString().split('T')[0];
  ['inf-desde','inf-vd-desde','inf-com-desde','desc-cli-desde','desc-pro-desde','desc-ctdo-desde'].forEach(id=>{const el=document.getElementById(id);if(el&&!el.value)el.value=hace30;});
  ['inf-hasta','inf-vd-hasta','inf-com-hasta','desc-cli-hasta','desc-pro-hasta','desc-ctdo-hasta'].forEach(id=>{const el=document.getElementById(id);if(el&&!el.value)el.value=hoy;});
  ['cmgp-desde','cmgc-desde'].forEach(id=>{const el=document.getElementById(id);if(el&&!el.value)el.value=hace30;});
  ['cmgp-hasta','cmgc-hasta'].forEach(id=>{const el=document.getElementById(id);if(el&&!el.value)el.value=hoy;});
  setTimeout(()=>{const btn=document.getElementById('inf-tab-'+tabIni);if(btn)btn.focus();},50);
}

async function informeVentas(){
  const desde=document.getElementById('inf-desde').value;
  const hasta=document.getElementById('inf-hasta').value;
  const {data}=await sb.from('remitos').select('*').gte('fecha',desde).lte('fecha',hasta);
  const el=document.getElementById('inf-ventas-res');
  if(!data||!data.length){el.innerHTML='<div style="color:var(--txt2);font-size:12px">Sin remitos en ese período</div>';return;}
  const total=data.reduce((a,r)=>a+r.total,0);
  const porDia={};
  data.forEach(r=>{porDia[r.fecha]=(porDia[r.fecha]||0)+r.total;});
  el.innerHTML=`<div style="background:var(--PL);border-radius:8px;padding:10px;margin-bottom:8px;display:flex;justify-content:space-between">
    <span><b>${data.length}</b> remitos</span><span style="font-size:18px;font-weight:700;color:var(--PD)">${fmt(total)}</span>
  </div>
  <div style="font-size:12px;color:var(--txt2);margin-bottom:6px">Por día:</div>
  ${Object.entries(porDia).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,10).map(([d,t])=>`<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--brd);font-size:12px"><span>${d}</span><span style="font-weight:600">${fmt(t)}</span></div>`).join('')}`;
  renderInfVentasChart(data);
}

async function informeVendedor(){
  const desde=document.getElementById('inf-vd-desde').value;
  const hasta=document.getElementById('inf-vd-hasta').value;
  const {data}=await sb.from('remitos').select('*').gte('fecha',desde).lte('fecha',hasta);
  const el=document.getElementById('inf-vd-res');
  if(!data||!data.length){el.innerHTML='<div style="color:var(--txt2);font-size:12px">Sin remitos en ese período</div>';return;}
  const porVen={};
  data.forEach(r=>{const v=r.vendedor||'Sin asignar';if(!porVen[v])porVen[v]={total:0,cant:0};porVen[v].total+=r.total;porVen[v].cant++;});
  el.innerHTML=Object.entries(porVen).sort((a,b)=>b[1].total-a[1].total).map(([v,d])=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd);font-size:13px"><span><b>${v}</b> <span style="color:var(--txt2);font-size:11px">${d.cant} rem.</span></span><span style="font-weight:700;color:var(--P)">${fmt(d.total)}</span></div>`).join('');
}

async function informeDeuda(){
  const dias=parseInt(document.getElementById('inf-dias').value)||0;
  const data=_clientes.filter(c=>{
    if((c.saldo||0)<=0)return false;
    const d=diasDesde(c.ultimo_remito);
    return d!==null&&d>=dias;
  }).sort((a,b)=>b.saldo-a.saldo);
  const el=document.getElementById('inf-deuda-res');
  if(!data.length){el.innerHTML='<div style="color:var(--txt2);font-size:12px">Sin clientes con deuda en esos parámetros</div>';return;}
  const totalDeuda=data.reduce((a,c)=>a+c.saldo,0);
  el.innerHTML=`<div style="background:var(--DL);border-radius:8px;padding:8px 12px;margin-bottom:8px;display:flex;justify-content:space-between">
    <span><b>${data.length}</b> clientes</span><span style="font-size:16px;font-weight:700;color:var(--D)">${fmt(totalDeuda)}</span>
  </div>
  ${data.slice(0,20).map(c=>{const d=diasDesde(c.ultimo_remito);return `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--brd);font-size:12px"><span><b>${esc(c.nombre)}</b> <span style="color:var(--txt2)">${esc(c.localidad)}</span></span><span><span class="b ${d>(c.condicion_pago||0)+5?'bD':'bW'}" style="margin-right:6px">${d}d</span><b style="color:var(--D)">${fmt(c.saldo)}</b></span></div>`;}).join('')}`;
}

async function informeInactivos(){
  const dias=parseInt(document.getElementById('inf-inact').value)||30;
  const data=_clientes.filter(c=>{
    const d=diasDesde(c.ultimo_remito);
    return d===null||d>=dias;
  }).sort((a,b)=>(diasDesde(b.ultimo_remito)||9999)-(diasDesde(a.ultimo_remito)||9999));
  const el=document.getElementById('inf-inact-res');
  if(!data.length){el.innerHTML='<div style="color:var(--txt2);font-size:12px">Todos los clientes compraron recientemente</div>';return;}
  el.innerHTML=`<div style="background:var(--WL);border-radius:8px;padding:8px 12px;margin-bottom:8px"><b>${data.length}</b> clientes sin compras hace más de ${dias} días</div>
  ${data.slice(0,20).map(c=>{const d=diasDesde(c.ultimo_remito);return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--brd);font-size:12px"><span><b>${esc(c.nombre)}</b> <span style="color:var(--txt2)">${esc(c.localidad)} · ${esc(c.vendedor||'—')}</span></span><span class="b bW">${d!==null?d+'d':'nunca'}</span></div>`;}).join('')}`;
}

function informeSinCompras(){
  const dias=parseInt(document.getElementById('inf-sin').value)||30;
  const data=_clientes.filter(c=>{
    const d=diasDesde(c.ultimo_remito);
    return d===null||d>=dias;
  }).sort((a,b)=>(diasDesde(b.ultimo_remito)||9999)-(diasDesde(a.ultimo_remito)||9999));
  const el=document.getElementById('inf-sin-res');
  if(!el)return;
  if(!data.length){el.innerHTML='<div style="color:var(--txt2);font-size:12px">Todos los clientes compraron recientemente</div>';return;}
  el.innerHTML=`<div style="background:var(--WL);border-radius:8px;padding:8px 12px;margin-bottom:8px"><b>${data.length}</b> clientes sin compras hace más de ${dias} días</div>
  ${data.slice(0,50).map(c=>{const d=diasDesde(c.ultimo_remito);return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--brd);font-size:12px"><span><b>${esc(c.nombre)}</b> <span style="color:var(--txt2)">${esc(c.localidad||'')} · ${esc(c.vendedor||'—')}</span></span><span class="b bW">${d!==null?d+'d':'nunca'}</span></div>`;}).join('')}`;
}

async function informeComisiones(){
  const desde=document.getElementById('inf-com-desde').value;
  const hasta=document.getElementById('inf-com-hasta').value;
  const pctVen=parseFloat(document.getElementById('inf-com-pct-ven').value)||0;
  const pctCob=parseFloat(document.getElementById('inf-com-pct-cob').value)||0;
  const el=document.getElementById('inf-com-res');

  const [{data:rems},{data:cobs}]=await Promise.all([
    sb.from('remitos').select('vendedor,total,fecha').gte('fecha',desde).lte('fecha',hasta),
    sb.from('cobros').select('vendedor,importe,fecha').gte('fecha',desde).lte('fecha',hasta)
  ]);

  // Agrupar por vendedor
  const vens={};
  (rems||[]).forEach(r=>{
    const v=r.vendedor||'Sin asignar';
    if(!vens[v])vens[v]={ventas:0,cobranza:0};
    vens[v].ventas+=r.total||0;
  });
  (cobs||[]).forEach(c=>{
    const v=c.vendedor||'Sin asignar';
    if(!vens[v])vens[v]={ventas:0,cobranza:0};
    vens[v].cobranza+=c.importe||0;
  });

  if(!Object.keys(vens).length){el.innerHTML='<div style="color:var(--txt2);font-size:12px">Sin datos en ese período</div>';return;}

  el.innerHTML=`
    <div style="font-size:12px;color:var(--txt2);margin-bottom:8px">${desde} al ${hasta} · Ventas: ${pctVen}% · Cobranza: ${pctCob}%</div>
    ${Object.entries(vens).map(([v,d])=>{
      const comVen=d.ventas*(pctVen/100);
      const comCob=d.cobranza*(pctCob/100);
      const total=comVen+comCob;
      return `<div class="card" style="margin-bottom:8px">
        <div style="font-weight:600;font-size:14px;margin-bottom:8px">${v}</div>
        <div class="g2" style="gap:8px">
          <div style="font-size:12px">
            <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:0.5px solid var(--brd)">
              <span>Ventas</span><span style="font-weight:600">${fmt(d.ventas)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:0.5px solid var(--brd)">
              <span>Comisión ventas (${pctVen}%)</span><span style="color:var(--P);font-weight:600">${fmt(comVen)}</span>
            </div>
          </div>
          <div style="font-size:12px">
            <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:0.5px solid var(--brd)">
              <span>Cobranza</span><span style="font-weight:600">${fmt(d.cobranza)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:0.5px solid var(--brd)">
              <span>Comisión cobranza (${pctCob}%)</span><span style="color:var(--P);font-weight:600">${fmt(comCob)}</span>
            </div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;background:var(--PL);border-radius:6px;padding:8px 12px;margin-top:8px">
          <span style="font-weight:600">Total comisión</span>
          <span style="font-size:18px;font-weight:700;color:var(--PD)">${fmt(total)}</span>
        </div>
      </div>`;
    }).join('')}
  `;
}

// ─── EXPORTAR TODO ───
async function exportarTodo(){
  if(!await _confirmar('¿Exportar todos los datos a Excel/CSV?', {titulo:'Exportar datos', textoOk:'Exportar'}))return;
  await cargarTodo();
  const hoy=new Date().toLocaleDateString('es-AR').replace(/\//g,'-');
  const datos={
    [`clientes_${hoy}.csv`]:[
      ['Código','Nombre','Dirección','Localidad','Teléfono','Zona','Vendedor','Descuento%','Saldo','Cond.Pago','Total Comprado','Último Remito'],
      ..._clientes.map(c=>[c.codigo||'',c.nombre||'',c.direccion||'',c.localidad||'',c.telefono||'',c.zona||'',c.vendedor||'',c.descuento||0,c.saldo||0,c.condicion_pago||0,c.total_comprado||0,c.ultimo_remito||''])
    ].map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\n'),
    [`productos_${hoy}.csv`]:[
      ['Código','Nombre','Proveedor','Categoría','Unidad','Costo','Precio','IVA%','Dto%','Stock'],
      ..._productos.map(p=>[p.codigo||'',p.nombre||'',p.proveedor_nom||'',p.rubro||'',p.unidad||'',p.costo||0,p.precio||0,p.iva||21,p.descuento||0,p.stock||0])
    ].map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\n'),
    [`remitos_${hoy}.csv`]:[
      ['Nro','Fecha','Cliente','Localidad','Vendedor','Total','Cobrado','Saldo Pendiente'],
      ..._remitos.map(r=>['R-'+String(r.id).padStart(4,'0'),r.fecha||'',r.cliente||'',r.localidad||'',r.vendedor||'',r.total||0,r.cobrado?'SI':'NO',r.saldo_pendiente||r.total||0])
    ].map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\n'),
    [`cobros_${hoy}.csv`]:[
      ['Fecha','Cliente','Forma','Efectivo','Transferencia','Cheque','Retenciones','Total','Reparto','Vendedor'],
      ..._cobros.map(c=>[c.fecha||'',c.cliente||'',c.forma||'',c.efectivo||0,c.transferencia||0,(c.cheque_propio||0)+(c.cheque_terceros||0),(c.retencion_ganancias||0)+(c.retencion_ing_brutos||0)+(c.retencion_otras||0),c.importe||0,c.reparto||'',c.vendedor||''])
    ].map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\n'),
  };
  for(const [nombre,contenido] of Object.entries(datos)){
    const blob=new Blob(['\uFEFF'+contenido],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;a.download=nombre;
    document.body.appendChild(a);a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    await new Promise(r=>setTimeout(r,400));
  }
  alert(`✅ Exportados 4 archivos:\n• clientes (${_clientes.length})\n• productos (${_productos.length})\n• remitos (${_remitos.length})\n• cobros (${_cobros.length})\n\nAbrís cada uno con Excel.`);
}

// ─── RENDICIÓN ───
// ─── STOCK Y MERMA ───
let _conteoActual = {};

function iniciarConteo(){
  _conteoActual={};
  document.getElementById('stock-conteo-section').style.display='block';
  document.getElementById('stock-historial').style.display='none';
  document.getElementById('stock-informe').style.display='none';
  
  // Poblar proveedor selector
  const provs=[...new Set(_productos.map(p=>p.proveedor_nom).filter(Boolean))].sort();
  const sel=document.getElementById('stock-prov');
  opcionesProv(sel,provs,'Todos los proveedores');   // muestra el código del proveedor
  
  renderConteo();
}

function filtrarConteo(){renderConteo();}

function renderConteo(){
  const q=(document.getElementById('stock-q').value||'').toLowerCase();
  const cat=document.getElementById('stock-cat').value;
  const prov=document.getElementById('stock-prov').value;
  const rubro=document.getElementById('stock-rubro')?.value||'';
  // Poblar rubros dinámicamente
  const selRubro=document.getElementById('stock-rubro');
  if(selRubro && selRubro.options.length<=1){
    const rubros=[...new Set(_productos.map(p=>p.rubro||'').filter(Boolean))].sort();
    rubros.forEach(r=>{const o=document.createElement('option');o.value=r;o.textContent=r;selRubro.appendChild(o);});
  }
  
  let data=(q?buscarEnt(_productos,q):_productos).filter(p=>{   // búsqueda compartida (app.js)
    const okQ=true;
    const okC=!cat||(p.rubro||'').toUpperCase()===cat;
    const okRubro=!rubro||(p.rubro||'')===rubro;;
    const okP=!prov||(p.proveedor_nom||'')===prov;
    return okQ&&okC&&okP&&okRubro;
  });

  const tbody=document.getElementById('stock-tbody');
  tbody.innerHTML=data.map(p=>{
    const stockSistema=p.stock||0;
    const fisico=_conteoActual[p.id]!==undefined?_conteoActual[p.id]:'';
    const diff=fisico!==''?parseFloat(fisico)-stockSistema:'';
    const pctMerma=diff!==''&&stockSistema>0?((diff/stockSistema)*100).toFixed(1):'';
    const colorDiff=diff===''?'':diff<0?'color:var(--D);font-weight:600':diff>0?'color:var(--A)':'color:var(--P)';
    return `<tr>
      <td style="font-weight:500">${esc(p.nombre)}</td>
      <td style="font-size:11px;color:var(--txt2)">${esc(p.proveedor_nom||'—')}</td>
      <td>${p.unidad||''}</td>
      <td style="text-align:right;font-weight:600">${fmtN(stockSistema,2)}</td>
      <td style="text-align:center">
        <input type="number" value="${fisico}" min="0" step="0.01" placeholder="0"
          style="width:90px;padding:4px 7px;border:1px solid var(--brd);border-radius:6px;text-align:center;font-size:13px;${diff<0&&diff!==''?'border-color:var(--D)':''}"
          onchange="_conteoActual[${p.id}]=parseFloat(this.value)||0;renderConteo()">
      </td>
      <td style="text-align:right;${colorDiff}">${diff!==''?(diff>0?'+':'')+fmtN(diff,2):'—'}</td>
      <td style="text-align:right;${diff<0?'color:var(--D)':''}">${pctMerma!==''?pctMerma+'%':'—'}</td>
    </tr>`;
  }).join('');
}

function cancelarConteo(){
  _conteoActual={};
  document.getElementById('stock-conteo-section').style.display='none';
  document.getElementById('stock-historial').style.display='block';
  document.getElementById('stock-informe').style.display='none'; 
}

function verInformeStockAntes(){
  const diffs=_productos.filter(p=>_conteoActual[p.id]!==undefined).map(p=>{
    const fisico=_conteoActual[p.id];
    const sistema=p.stock||0;
    const diff=fisico-sistema;
    return {...p, fisico, sistema, diff, pctMerma: sistema>0?(diff/sistema*100):0};
  }).filter(p=>p.diff!==0).sort((a,b)=>a.diff-b.diff);

  if(!diffs.length){alert('No hay diferencias para mostrar.');return;}

  const mermas=diffs.filter(p=>p.diff<0);
  const sobrantes=diffs.filter(p=>p.diff>0);
  const totalMermaKg=mermas.reduce((a,p)=>a+Math.abs(p.diff),0);

  const el=document.getElementById('stock-informe');
  el.style.display='block';
  el.innerHTML=`
    <div class="card" style="margin-top:12px; position:relative;">
      <!-- Botón de cerrar (✕) en la esquina superior derecha -->
      <button onclick="cerrarInformeStock()" 
        style="position:absolute; top:8px; right:12px; background:none; border:none; font-size:20px; cursor:pointer; color:var(--txt2); padding:4px 8px; border-radius:6px;"
        onmouseover="this.style.background='var(--bg2)'" onmouseout="this.style.background=''"
        title="Cerrar informe">
        ✕
      </button>
      
      <div style="font-weight:600;font-size:14px;margin-bottom:12px">📊 Resumen de diferencias</div>
      
      <div class="g2" style="margin-bottom:12px">
        <div class="stat"><div class="n" style="color:var(--D)">${mermas.length}</div><div class="l">Productos con merma</div></div>
        <div class="stat"><div class="n" style="color:var(--D)">${fmtN(totalMermaKg,2)} kg/un</div><div class="l">Total merma</div></div>
      </div>
      
      ${mermas.length?`
        <div style="font-weight:600;margin-bottom:8px;color:var(--D)">⬇️ Mermas (menos de lo esperado):</div>
        <div style="max-height:300px; overflow-y:auto; border:1px solid var(--brd); border-radius:8px; margin-bottom:12px;">
          <table class="tbl" style="margin:0;">
            <thead><tr>
              <th>Producto</th>
              <th>Proveedor</th>
              <th style="text-align:right">Sistema</th>
              <th style="text-align:right">Físico</th>
              <th style="text-align:right">Diferencia</th>
              <th style="text-align:right">% Merma</th>
            </tr></thead>
            <tbody>
              ${mermas.map(p=>`
                <tr>
                  <td>${esc(p.nombre)}</td>
                  <td style="font-size:11px;color:var(--txt2)">${esc(p.proveedor_nom||'')}</td>
                  <td style="text-align:right">${fmtN(p.sistema,2)}</td>
                  <td style="text-align:right">${fmtN(p.fisico,2)}</td>
                  <td style="text-align:right;color:var(--D);font-weight:600">${fmtN(p.diff,2)}</td>
                  <td style="text-align:right;color:var(--D)">${Math.abs(p.pctMerma).toFixed(1)}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `:''}
      
      ${sobrantes.length?`
        <div style="font-weight:600;margin-bottom:8px;color:var(--A)">⬆️ Sobrantes (más de lo esperado):</div>
        <div style="max-height:300px; overflow-y:auto; border:1px solid var(--brd); border-radius:8px; margin-bottom:12px;">
          <table class="tbl" style="margin:0;">
            <thead><tr>
              <th>Producto</th>
              <th style="text-align:right">Sistema</th>
              <th style="text-align:right">Físico</th>
              <th style="text-align:right">Diferencia</th>
            </tr></thead>
            <tbody>
              ${sobrantes.map(p=>`
                <tr>
                  <td>${esc(p.nombre)}</td>
                  <td style="text-align:right">${fmtN(p.sistema,2)}</td>
                  <td style="text-align:right">${fmtN(p.fisico,2)}</td>
                  <td style="text-align:right;color:var(--A);font-weight:600">+${fmtN(p.diff,2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `:''}
      
      <!-- Botones de acción -->
      <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:12px;">
        <button class="btn A" onclick="imprimirStock()">🖨️ Imprimir informe</button>
        <button class="btn" onclick="cerrarInformeStock()" style="background:var(--bg2); border:1px solid var(--brd);">✕ Cerrar</button>
      </div>
    </div>
  `;
}

async function guardarConteo() {
  if (!Object.keys(_conteoActual).length) { alert('No ingresaste ningún stock físico.'); return; }
  
  let actualizados = 0;
  let diferenciaTotal = 0;
  
  for (const [prodId, fisico] of Object.entries(_conteoActual)) {
    const prod = _productos.find(p => p.id === parseInt(prodId));
    const sistema = prod?.stock || 0;
    const diff = fisico - sistema;
    diferenciaTotal += diff;
    
    await sb.from('productos').update({ stock: fisico }).eq('id', parseInt(prodId));
    actualizados++;
  }
  
  // Guardar el registro del conteo en el historial
  await sb.from('conteos_stock').insert({
    fecha: hoyLocal(),
    usuario: usuarioActual?.nombre || 'Sistema',
    productos_ajustados: actualizados,
    diferencia_total: diferenciaTotal
  });
  
  await cargarProductos();
  verInformeStockAntes();
  document.getElementById('stock-conteo-section').style.display = 'none';
  alert(`✅ Stock actualizado para ${actualizados} productos.`);
  renderProductos();
  cargarHistorialStock(); // Recargar historial
}

function imprimirStock(){
  const body=document.getElementById('stock-informe').innerHTML;
  const w=window.open('','_blank');
  w.document.write(`<html><head><title>Informe de Stock</title><style>body{font-family:Arial;padding:20px;font-size:13px}table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border:1px solid #ddd}th{background:#f5f5f5}@media print{button{display:none}}</style></head><body><h2>Distribuidora Lila — Informe de Stock ${new Date().toLocaleDateString('es-AR')}</h2>${body}</body></html>`);
  w.document.close();w.print();
}

// ─── NAVEGACIÓN CON FLECHAS EN BUSCADOR DE STOCK ───
let _stockIdx = -1;

function navStockBusq(e) {
  const rows = document.querySelectorAll('#stock-tbody tr');
  if (!rows.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    _stockIdx = Math.min(_stockIdx + 1, rows.length - 1);
    rows.forEach((r, i) => r.style.background = i === _stockIdx ? 'var(--PL)' : '');
    rows[_stockIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    _stockIdx = Math.max(_stockIdx - 1, 0);
    rows.forEach((r, i) => r.style.background = i === _stockIdx ? 'var(--PL)' : '');
    rows[_stockIdx]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (_stockIdx >= 0 && rows[_stockIdx]) {
      const inp = rows[_stockIdx].querySelector('input[type="number"]');
      if (inp) { inp.focus(); inp.select(); }
    }
    _stockIdx = -1;
  }
}

// ← → recorren TODAS las pestañas de la barra, en el orden en que se ven
// (se leen de la barra misma: antes había una lista fija de 5 y las demás
// quedaban afuera). De la última pasa a la primera. Si la pestaña marcada
// no entra en pantalla, la barra se corre sola para mostrarla.
function navInfTabs(e){
  const btns=[...document.querySelectorAll('#inf-tabs-bar button[id^="inf-tab-"]')].filter(b=>b.offsetParent!==null);
  const idx=btns.indexOf(document.activeElement);
  if(idx<0)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
    e.preventDefault();
    const paso=e.key==='ArrowRight'?1:-1;
    const btn=btns[(idx+paso+btns.length)%btns.length];
    btn.focus({preventScroll:true});
    btn.scrollIntoView({block:'nearest',inline:'nearest'});
    btn.click();
  }
  if(e.key==='Tab'){e.preventDefault();
    // Ir al primer campo de la sección activa
    const sec=document.querySelector('[id^="inf-sec-"]:not([style*="display: none"]):not([style*="display:none"])');
    if(sec){const first=sec.querySelector('input,button,select');if(first)first.focus();}
  }
}

function infTab(tab){
    const tabs = ['ventas','descuentos','descuentos-cliente','clientes','productos','comisiones','gerencial','comisiones2','cmg-cli','financiamiento','financiero','fondos','plazos','calce','historico','foxpro','tablero'];

  setBreadcrumbSub('inf', tab);

  tabs.forEach(t => {
    const el = document.getElementById('inf-sec-'+t);
    if (el) el.style.display = t === tab ? 'block' : 'none';
    const btn = document.getElementById('inf-tab-'+t);
    if (btn) {
      btn.style.background = t === tab ? 'var(--P)' : '';
      btn.style.color = t === tab ? '#fff' : '';
      btn.tabIndex = t === tab ? 0 : -1;
    }
  });

  if (tab === 'productos') setTimeout(() => ipInit(), 50);
  if (tab === 'gerencial') setTimeout(() => cargarGerencialSupabase(), 100);
  if (tab === 'historico') setTimeout(() => informeHistoricoChart(null, true), 150);
  if (tab === 'fondos') setTimeout(() => fonInit(false), 50);
  if (tab === 'plazos') {
    cargarPeriodosPlazos().then(() => renderPlazos());
  }
  if (tab === 'calce') {
    cargarPeriodosCalce().then(() => renderCalcePlazos());
  } 
  if (tab === 'descuentos-cliente') {
    cargarPeriodosDescuentosCliente().then(() => renderDescuentosCliente());
  }
  if (tab === 'foxpro') {
    cargarMesesFoxPro();
  }
  if (tab === 'tablero') {
    fxCargarTablero();
  }
}

function informeFinanciamiento(){
  const el=document.getElementById('inf-fin-res');
  if(!el)return;
  const provsConPlazo=_proveedores.filter(p=>p.plazo_pago_dias!=null);
  if(!provsConPlazo.length){
    el.innerHTML='<div class="empty">Ningún proveedor tiene definido el plazo de pago en días.<br>Editá los proveedores en <b>Maestros → Proveedores</b> para completar el campo "Plazo días".</div>';
    return;
  }
  // Plazo promedio clientes ponderado por total comprado
  const cliActivos=_clientes.filter(c=>(c.total_comprado||0)>0);
  const totalComp=cliActivos.reduce((a,c)=>a+(c.total_comprado||0),0);
  const plazoProm=Math.round(totalComp>0
    ?cliActivos.reduce((a,c)=>a+(c.condicion_pago||0)*(c.total_comprado||0),0)/totalComp
    :cliActivos.reduce((a,c)=>a+(c.condicion_pago||0),0)/(cliActivos.length||1));
  const plazoPmProv=Math.round(provsConPlazo.reduce((a,p)=>a+(p.plazo_pago_dias||0),0)/provsConPlazo.length);
  const balNeto=plazoPmProv-plazoProm;
  const filas=provsConPlazo.sort((a,b)=>b.plazo_pago_dias-a.plazo_pago_dias).map(p=>{
    const d=(p.plazo_pago_dias||0)-plazoProm;
    const badge=d>0?'<span class="b bP">✅ Nos financia</span>':d<0?'<span class="b bD">⚠️ Financiamos</span>':'<span class="b bW">= Equilibrio</span>';
    return `<tr>
      <td style="font-weight:600">${esc(p.nombre)}</td>
      <td style="text-align:center">${p.plazo_pago_dias}d</td>
      <td style="text-align:center">${plazoProm}d</td>
      <td style="text-align:center;font-weight:700;color:${d>0?'var(--P)':d<0?'var(--D)':'var(--txt)'}">${d>0?'+':''}${d}d</td>
      <td>${badge}</td>
    </tr>`;
  }).join('');
  el.innerHTML=`
    <div class="g2" style="margin-bottom:14px">
      <div class="stat"><div class="n">${plazoProm}d</div><div class="l">Plazo promedio a clientes (ponderado)</div></div>
      <div class="stat"><div class="n" style="color:${balNeto>=0?'var(--P)':'var(--D)'}">${balNeto>=0?'+':''}${balNeto}d</div><div class="l">Balance neto · ${balNeto>=0?'proveedores te financian':'estás financiando clientes'}</div></div>
    </div>
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Proveedor</th><th style="text-align:center">Plazo prov.</th><th style="text-align:center">Plazo clientes</th><th style="text-align:center">Diferencia</th><th>Estado</th></tr></thead>
      <tbody>${filas}</tbody>
    </table></div>
    ${provsConPlazo.length<_proveedores.length?`<div style="font-size:11px;color:var(--txt2);margin-top:8px">⚠️ ${_proveedores.length-provsConPlazo.length} proveedor(es) sin plazo definido — no incluidos en el análisis.</div>`:''}
  `;
}

async function informePrecios(){
  const el=document.getElementById('inf-prec-res');
  if(!el)return;
  el.innerHTML='<div class="loading">Calculando...</div>';

  const desde=document.getElementById('prec-desde')?.value||'';
  const hasta=document.getElementById('prec-hasta')?.value||'';
  const hoy=hoyLocal();
  const hace30=new Date(Date.now()-30*864e5).toISOString().split('T')[0];
  const fd=desde||hace30, fh=hasta||hoy;

  // Ventas del período
  const rems=_remitos.filter(r=>!r.anulado&&r.fecha>=fd&&r.fecha<=fh);
  const totalVentas=rems.reduce((a,r)=>a+(r.total||0),0);

  // Gastos fijos y variables (de localStorage _gf)
  const gfActivos=_gf.filter(g=>g.activo!==false&&g.importe>0);
  const TIPO_VARIABLE='Combustible y Lubricante';
  const totalGF=gfActivos.filter(g=>g.tipo!==TIPO_VARIABLE).reduce((a,g)=>a+g.importe,0);
  const totalGV=gfActivos.filter(g=>g.tipo===TIPO_VARIABLE).reduce((a,g)=>a+g.importe,0);
  const pctGF=totalVentas>0?(totalGF/totalVentas):0;
  const pctGV=totalVentas>0?(totalGV/totalVentas):0;
  const pctTotal=pctGF+pctGV;

  // Ventas por producto en el período
  const ventasProd={};
  rems.forEach(r=>(r.items||[]).forEach(it=>{
    const k=it.nom||(it.id?String(it.id):'?');
    if(!ventasProd[k])ventasProd[k]={importe:0,cant:0,id:it.id};
    const neto=it.precio*it.cant*(1-(it.dto||0)/100);
    ventasProd[k].importe+=neto;ventasProd[k].cant+=it.cant;
  }));

  // Construir tabla por producto
  const precCat=document.getElementById('prec-cat')?.value||'';
  const precSubcat=document.getElementById('prec-subcat')?.value||'';
  const prods=_productos.filter(p=>p.precio>0&&(!precCat||(p.rubro||'')===precCat)&&(!precSubcat||(p.linea||'')===precSubcat));
  const rows=prods.map(p=>{
    const costo=p.costo||0;const precio=p.precio||0;
    const mReal=precio>0?((precio-costo)/precio*100):0;
    const mObj=p.margen_objetivo||0;
    // Gastos imputados al producto (proporcional a ventas del producto vs total)
    const vProd=ventasProd[p.nombre]?.importe||0;
    const pctProd=totalVentas>0?(vProd/totalVentas):0;
    const gfPorProd=pctProd*totalGF+pctProd*totalGV; // $ gastos imputados
    // Costo de gastos por unidad vendida
    const cantVendida=ventasProd[p.nombre]?.cant||0;
    const gfPorUnidad=cantVendida>0?(gfPorProd/cantVendida):(precio*pctTotal);
    const costoTotal=costo+gfPorUnidad;
    const mConGastos=precio>0?((precio-costoTotal)/precio*100):0;
    const cubre=mConGastos>=0;
    const dif=Math.round((mReal-mObj)*10)/10;
    const precioSug=mObj>0&&mObj<100?Math.ceil(costo/(1-mObj/100)):0;
    const subirEn=precioSug>precio?precioSug-precio:0;
    return {p,costo,precio,mReal:Math.round(mReal*10)/10,mObj,dif,costoTotal:Math.round(costoTotal*100)/100,mConGastos:Math.round(mConGastos*10)/10,cubre,precioSug,subirEn,cantVendida,vProd};
  }).sort((a,b)=>a.dif-b.dif);

  // KPIs
  const sinMargen=rows.filter(r=>r.mReal<0).length;
  const bajoObj=rows.filter(r=>r.mReal>=0&&r.dif<-5).length;
  const cercaObj=rows.filter(r=>r.mReal>=0&&r.dif>=-5&&r.dif<0).length;
  const enObj=rows.filter(r=>r.dif>=0).length;
  const sinCostoReal=rows.filter(r=>!r.cubre).length;

  el.innerHTML=`
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:16px">
      <div class="stat"><div class="n" style="color:var(--P)">${enObj}</div><div class="l">✅ En objetivo</div></div>
      <div class="stat"><div class="n" style="color:var(--W)">${cercaObj}</div><div class="l">⚠️ Cerca (≤5%)</div></div>
      <div class="stat"><div class="n" style="color:var(--D)">${bajoObj}</div><div class="l">🔴 Bajo objetivo</div></div>
      <div class="stat"><div class="n" style="color:var(--D)">${sinMargen}</div><div class="l">📉 A pérdida</div></div>
      <div class="stat"><div class="n" style="color:${sinCostoReal>0?'var(--D)':'var(--P)'}">${sinCostoReal}</div><div class="l">🏭 No cubre gastos</div></div>
    </div>

    ${totalVentas>0?`<div class="card" style="margin-bottom:12px;background:var(--bg2)">
      <div style="font-weight:600;font-size:12px;margin-bottom:8px">📊 Gastos fijos prorrateados — período ${fd} al ${fh}</div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:12px">
        <span>Ventas período: <b>${fmt(totalVentas)}</b></span>
        <span>GF fijos/mes: <b style="color:var(--D)">${fmt(totalGF)}</b> (<b>${(pctGF*100).toFixed(1)}%</b> s/ventas)</span>
        <span>Combustible: <b style="color:var(--W)">${fmt(totalGV)}</b> (<b>${(pctGV*100).toFixed(1)}%</b>)</span>
        <span>Total carga: <b style="color:var(--D)">${(pctTotal*100).toFixed(1)}%</b> sobre precio de venta</span>
      </div>
    </div>`:'<div class="empty" style="margin-bottom:12px">Sin ventas en el período — el prorrateo de gastos no está disponible. Ajustá las fechas.</div>'}

    <div class="tbl-wrap"><table class="tbl" style="font-size:12px">
      <thead><tr>
        <th>Producto</th><th>Costo</th><th>Precio</th>
        <th>Marg. real</th><th>Marg. obj</th><th>Estado</th>
        <th>GF/unidad</th><th>Costo total</th><th>Marg. c/GF</th>
        <th>Precio sug.</th>
      </tr></thead>
      <tbody>
      ${rows.map(({p,costo,precio,mReal,mObj,dif,costoTotal,mConGastos,cubre,precioSug,subirEn,cantVendida})=>{
        const badge=mReal<0?'<span class="b bD">📉</span>':dif<-5?'<span class="b bD">🔴</span>':dif<0?'<span class="b bW">⚠️</span>':'<span class="b bP">✅</span>';
        const gfUn=cantVendida>0?Math.round((costoTotal-costo)*100)/100:(Math.round(precio*pctTotal*100)/100);
        return `<tr style="${!cubre?'background:var(--DL)':''}">
          <td style="font-weight:600">${esc(p.nombre)}</td>
          <td>${fmt(costo)}</td>
          <td style="font-weight:600">${fmt(precio)}</td>
          <td style="font-weight:700;color:${mReal<0?'var(--D)':mReal<mObj?'var(--W)':'var(--P)'}">${mReal}%</td>
          <td style="color:var(--txt2)">${mObj>0?mObj+'%':'—'}</td>
          <td>${badge} ${dif!==0&&mObj>0?`<span style="font-size:10px;color:var(--txt2)">${dif>0?'+':''}${dif}%</span>`:''}</td>
          <td style="color:var(--txt2)">${gfUn>0?fmt(gfUn):'—'}</td>
          <td style="font-weight:600;color:${!cubre?'var(--D)':'var(--txt)'}">${fmt(costoTotal)}</td>
          <td style="font-weight:700;color:${mConGastos<0?'var(--D)':mConGastos<5?'var(--W)':'var(--P)'}">${mConGastos}%</td>
          <td style="${subirEn>0?'font-weight:700;color:var(--A)':'color:var(--txt2)'}">${subirEn>0?'+'+fmt(subirEn):'OK'}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table></div>
    ${rows.some(r=>r.subirEn>0)?`
    <div class="card" style="margin-top:12px;background:var(--WL)">
      <div style="font-weight:600;font-size:13px;margin-bottom:8px">💡 Productos que necesitan ajuste de precio</div>
      ${rows.filter(r=>r.subirEn>0).map(({p,precio,precioSug,subirEn,mObj})=>`
        <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd);font-size:13px">
          <span><b>${esc(p.nombre)}</b></span>
          <span style="color:var(--txt2)">${fmt(precio)} → <b style="color:var(--P)">${fmt(precioSug)}</b> (+${fmt(subirEn)} para recuperar ${mObj}% de margen)</span>
        </div>`).join('')}
    </div>`:''}
  `;
}

function informeDescuentosPor(grupo,desdeId,hastaId,resId){
  const desde=document.getElementById(desdeId)?.value;
  const hasta=document.getElementById(hastaId)?.value;
  const res=document.getElementById(resId);
  if(!res)return;
  const rems=_remitos.filter(r=>(!desde||r.fecha>=desde)&&(!hasta||r.fecha<=hasta));
  const totales={};let totalDesc=0,totalBruto=0;
  rems.forEach(r=>{
    (r.items||[]).forEach(it=>{
      const bruto=it.precio*it.cant;
      const desc=bruto*(it.dto||0)/100;
      if(desc<=0)return;
      totalDesc+=desc;totalBruto+=bruto;
      const key=grupo==='cliente'?r.cliente||'Sin cliente':it.nom||'Sin nombre';
      totales[key]=(totales[key]||0)+desc;
    });
  });
  if(!Object.keys(totales).length){res.innerHTML='<div style="color:var(--txt2);font-style:italic">Sin descuentos en el período</div>';return;}
  const filas=Object.entries(totales).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<tr><td>${k}</td><td style="text-align:right;color:var(--D)">${fmt(v)}</td><td style="text-align:right;color:var(--txt2)">${totalBruto>0?(v/totalBruto*100).toFixed(1)+'%':'—'}</td></tr>`).join('');
  res.innerHTML=`<div style="margin-bottom:8px;display:flex;gap:14px"><div><div style="font-size:10px;color:var(--txt2)">Total</div><div style="font-size:16px;font-weight:700;color:var(--D)">${fmt(totalDesc)}</div></div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${grupo==='cliente'?'Cliente':'Producto'}</th><th style="text-align:right">Descuento</th><th style="text-align:right">% s/bruto</th></tr></thead><tbody>${filas}</tbody></table></div>`;
}

function informeDescuentosContado(){
  const desde=document.getElementById('desc-ctdo-desde')?.value;
  const hasta=document.getElementById('desc-ctdo-hasta')?.value;
  const res=document.getElementById('desc-ctdo-res');
  if(!res)return;
  const rems=_remitos.filter(r=>(!desde||r.fecha>=desde)&&(!hasta||r.fecha<=hasta));
  let totalDesc=0,totalVentas=0;
  const filas=rems.filter(r=>{
    const desc=(r.items||[]).reduce((a,it)=>a+(it.precio*it.cant*(it.dto||0)/100),0);
    return desc>0;
  }).map(r=>{
    const bruto=(r.items||[]).reduce((a,it)=>a+it.precio*it.cant,0);
    const desc=bruto-r.total;
    totalDesc+=desc;totalVentas+=bruto;
    return `<tr><td>${r.fecha}</td><td>${esc(r.cliente)}</td><td style="text-align:right">${fmt(bruto)}</td><td style="text-align:right;color:var(--D)">${fmt(desc)}</td><td style="text-align:right;color:var(--txt2)">${bruto>0?(desc/bruto*100).toFixed(1)+'%':'—'}</td></tr>`;
  }).join('');
  res.innerHTML=`<div style="margin-bottom:8px;display:flex;gap:14px"><div><div style="font-size:10px;color:var(--txt2)">Total descuentos</div><div style="font-size:16px;font-weight:700;color:var(--D)">${fmt(totalDesc)}</div></div></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Cliente</th><th style="text-align:right">Bruto</th><th style="text-align:right">Descuento</th><th style="text-align:right">%</th></tr></thead><tbody>${filas||'<tr><td colspan="5" style="text-align:center;color:var(--txt2)">Sin datos</td></tr>'}</tbody></table></div>`;
}

// ─── CMG POR PRODUCTO ───
async function informeCMGProductos(){
  const desde = document.getElementById('cmgp-desde').value;
  const hasta = document.getElementById('cmgp-hasta').value;
  const cmgCat = document.getElementById('cmgp-cat')?.value||'';
  const cmgSubcat = document.getElementById('cmgp-subcat')?.value||'';
  const el = document.getElementById('cmgp-res');
  el.innerHTML = '<div class="loading">Calculando...</div>';

  const {data:rems} = await sb.from('remitos').select('items,fecha,vendedor').gte('fecha', desde).lte('fecha', hasta);
  if(!rems || !rems.length){ el.innerHTML = '<div class="empty">Sin datos en ese período</div>'; return; }

  // Acumular por producto
  const prods = {};
  rems.forEach(r => {
    (r.items||[]).forEach(it => {
      const nom = it.nom||'Sin nombre';
      const prod = _productos.find(p => p.id === it.id || p.nombre === nom);
      if(cmgCat && (prod?.rubro||'') !== cmgCat) return;
      if(cmgSubcat && (prod?.linea||'') !== cmgSubcat) return;
      const costo = prod?.costo || 0;
      const precio = it.precio || 0;
      const cant = it.cant || 0;
      const dto = it.dto || 0;
      const venta = precio * cant * (1 - dto/100);
      const costoTotal = costo * cant;
      const cmg = venta - costoTotal;

      if(!prods[nom]) prods[nom] = {venta:0, costo:0, cmg:0, cant:0, unidad: prod?.unidad||''};
      prods[nom].venta += venta;
      prods[nom].costo += costoTotal;
      prods[nom].cmg += cmg;
      prods[nom].cant += cant;
    });
  });

  const arr = Object.entries(prods).map(([nom, d]) => ({
    nom, ...d,
    pct: d.venta > 0 ? (d.cmg / d.venta * 100) : 0
  })).sort((a,b) => b.cmg - a.cmg);

  const totalVenta = arr.reduce((a,x) => a+x.venta, 0);
  const totalCMG = arr.reduce((a,x) => a+x.cmg, 0);
  const pctTotal = totalVenta > 0 ? totalCMG/totalVenta*100 : 0;

  const sinCosto = arr.filter(x => x.costo === 0).length;

  el.innerHTML = `
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div class="stat"><div class="n">${fmt(totalVenta)}</div><div class="l">Venta total</div></div>
      <div class="stat"><div class="n" style="color:var(--D)">${fmt(totalVenta - totalCMG)}</div><div class="l">Costo total</div></div>
      <div class="stat"><div class="n" style="color:var(--P)">${fmt(totalCMG)}</div><div class="l">CMG total</div></div>
      <div class="stat"><div class="n" style="color:var(--P)">${pctTotal.toFixed(1)}%</div><div class="l">% CMG</div></div>
    </div>
    ${sinCosto > 0 ? `<div style="background:var(--WL);border-radius:6px;padding:8px 12px;font-size:12px;color:var(--W);margin-bottom:10px">⚠️ ${sinCosto} producto(s) sin costo cargado — su CMG puede ser incorrecto. Cargá el costo en el maestro de productos.</div>` : ''}
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr>
        <th>Producto</th>
        <th style="text-align:right">Cant.</th>
        <th style="text-align:right">Venta</th>
        <th style="text-align:right">Costo</th>
        <th style="text-align:right">CMG $</th>
        <th style="text-align:right">CMG %</th>
        <th style="text-align:right">% s/total</th>
      </tr></thead>
      <tbody>
        ${arr.map(x => {
          const color = x.pct >= 20 ? 'var(--P)' : x.pct >= 10 ? 'var(--W)' : 'var(--D)';
          const pctTotal2 = totalCMG > 0 ? x.cmg/totalCMG*100 : 0;
          return `<tr>
            <td style="font-weight:500">${esc(x.nom)}</td>
            <td style="text-align:right;color:var(--txt2)">${x.cant.toFixed(1)} ${x.unidad}</td>
            <td style="text-align:right">${fmt(x.venta)}</td>
            <td style="text-align:right;color:var(--txt2)">${x.costo > 0 ? fmt(x.costo) : '<span style="color:var(--W)">sin costo</span>'}</td>
            <td style="text-align:right;font-weight:600;color:${color}">${fmt(x.cmg)}</td>
            <td style="text-align:right;font-weight:700;color:${color}">${x.pct.toFixed(1)}%</td>
            <td style="text-align:right">
              <div style="display:flex;align-items:center;gap:4px;justify-content:flex-end">
                <div style="height:6px;width:${Math.max(4,Math.min(80, pctTotal2*2))}px;background:${color};border-radius:3px"></div>
                <span style="font-size:11px;color:var(--txt2)">${pctTotal2.toFixed(1)}%</span>
              </div>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
      <tfoot>
        <tr style="background:var(--PL);font-weight:700">
          <td>TOTAL</td>
          <td></td>
          <td style="text-align:right">${fmt(totalVenta)}</td>
          <td style="text-align:right">${fmt(totalVenta - totalCMG)}</td>
          <td style="text-align:right;color:var(--P)">${fmt(totalCMG)}</td>
          <td style="text-align:right;color:var(--P)">${pctTotal.toFixed(1)}%</td>
          <td></td>
        </tr>
      </tfoot>
    </table></div>`;
  renderCMGChart(arr, totalCMG);
}

// ─── CMG POR CLIENTE ───
async function informeCMGClientes(){
  const desde = document.getElementById('cmgc-desde').value;
  const hasta = document.getElementById('cmgc-hasta').value;
  const listaSimId = document.getElementById('cmgc-lista-sim')?.value||'';
  const listaSim = listaSimId?_listasPrecios.find(l=>l.id==listaSimId):null;
  const el = document.getElementById('cmgc-res');
  el.innerHTML = '<div class="loading">Calculando...</div>';

  const {data:rems} = await sb.from('remitos').select('*').gte('fecha', desde).lte('fecha', hasta);
  if(!rems || !rems.length){ el.innerHTML = '<div class="empty">Sin datos en ese período</div>'; return; }

  const clis = {};
  rems.forEach(r => {
    const cid = r.cliente_id;
    const nom = r.cliente || 'Sin nombre';
    if(!clis[cid]) clis[cid] = {nom, venta:0, costo:0, cmg:0, ventaSim:0, cmgSim:0, productos:{}, remitos:0};
    clis[cid].remitos++;

    (r.items||[]).forEach(it => {
      const prod = _productos.find(p => p.id === it.id || p.nombre === it.nom);
      const costo = prod?.costo || 0;
      const precio = it.precio || 0;
      const cant = it.cant || 0;
      const dto = it.dto || 0;
      const venta = precio * cant * (1 - dto/100);
      const costoTotal = costo * cant;
      const cmg = venta - costoTotal;
      const nomProd = it.nom || 'Sin nombre';

      clis[cid].venta += venta;
      clis[cid].costo += costoTotal;
      clis[cid].cmg += cmg;

      if(listaSim && prod){
        const precioSim = getPrecioLista(prod.id, listaSimId) || precio;
        const ventaSim = precioSim * cant * (1 - dto/100);
        clis[cid].ventaSim += ventaSim;
        clis[cid].cmgSim += ventaSim - costoTotal;
      } else {
        clis[cid].ventaSim += venta;
        clis[cid].cmgSim += cmg;
      }

      if(!clis[cid].productos[nomProd]) clis[cid].productos[nomProd] = {venta:0, costo:0, cmg:0, cant:0};
      clis[cid].productos[nomProd].venta += venta;
      clis[cid].productos[nomProd].costo += costoTotal;
      clis[cid].productos[nomProd].cmg += cmg;
      clis[cid].productos[nomProd].cant += cant;
    });
  });

  const arr = Object.entries(clis).map(([cid, d]) => ({
    cid, ...d,
    pct: d.venta > 0 ? d.cmg/d.venta*100 : 0,
    pctSim: d.ventaSim > 0 ? d.cmgSim/d.ventaSim*100 : 0
  })).sort((a,b) => b.cmg - a.cmg);

  const totalVenta = arr.reduce((a,x) => a+x.venta, 0);
  const totalCMG = arr.reduce((a,x) => a+x.cmg, 0);
  const totalCMGSim = arr.reduce((a,x) => a+x.cmgSim, 0);
  const pctTotal = totalVenta > 0 ? totalCMG/totalVenta*100 : 0;

  window._cmgcData = arr;

  const simBadge = listaSim ? `<span style="background:var(--PL);color:var(--PD);font-size:11px;border-radius:4px;padding:1px 6px;margin-left:6px">sim: ${esc(listaSim.nombre)}</span>` : '';

  const rows = arr.map((x, idx) => {
    const color = x.pct >= 20 ? 'var(--P)' : x.pct >= 10 ? 'var(--W)' : 'var(--D)';
    const colorSim = x.pctSim >= 20 ? 'var(--P)' : x.pctSim >= 10 ? 'var(--W)' : 'var(--D)';
    const diffCMG = x.cmgSim - x.cmg;
    const simCol = listaSim ? `
      <div style="text-align:right;min-width:80px">
        <div style="font-size:11px;color:var(--txt2)">CMG sim.</div>
        <div style="font-weight:700;color:${colorSim}">${fmt(x.cmgSim)}</div>
        <div style="font-size:10px;color:${diffCMG>=0?'var(--P)':'var(--D)'}">${diffCMG>=0?'+':''}${fmt(diffCMG)}</div>
      </div>` : '';
    return `<div class="cmgc-card" style="border:1px solid var(--brd);border-radius:8px;margin-bottom:8px">
      <div onclick="toggleCMGCliente(${idx},this)" style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;cursor:pointer;background:var(--bg2);border-radius:8px;user-select:none">
        <div>
          <span style="font-weight:600;font-size:13px">${esc(x.nom)}</span>
          <span style="font-size:11px;color:var(--txt2);margin-left:8px">${x.remitos} remito(s)</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;text-align:right;flex-wrap:wrap">
          <div><div style="font-size:11px;color:var(--txt2)">Venta</div><div style="font-weight:600">${fmt(x.venta)}</div></div>
          <div><div style="font-size:11px;color:var(--txt2)">Costo</div><div style="font-weight:600;color:var(--D)">${fmt(x.costo)}</div></div>
          <div><div style="font-size:11px;color:var(--txt2)">CMG</div><div style="font-weight:700;color:${color}">${fmt(x.cmg)}</div></div>
          <div><div style="font-size:11px;color:var(--txt2)">%CMG</div><div style="font-weight:700;color:${color}">${x.pct.toFixed(1)}%</div></div>
          ${simCol}
          <span class="cmgc-arrow" style="color:var(--txt2);font-size:18px;line-height:1;transition:transform .2s">▸</span>
        </div>
      </div>
      <div class="cmgc-detalle" style="display:none;border-top:1px solid var(--brd)"></div>
    </div>`;
  }).join('');

  const simTotal = listaSim ? `<div class="stat"><div class="n" style="color:var(--PD)">${fmt(totalCMGSim)}</div><div class="l">CMG simulado${simBadge}</div></div>` : '';

  el.innerHTML = `
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div class="stat"><div class="n">${arr.length}</div><div class="l">Clientes activos</div></div>
      <div class="stat"><div class="n">${fmt(totalVenta)}</div><div class="l">Venta total</div></div>
      <div class="stat"><div class="n" style="color:var(--P)">${fmt(totalCMG)}</div><div class="l">CMG total</div></div>
      <div class="stat"><div class="n" style="color:var(--P)">${pctTotal.toFixed(1)}%</div><div class="l">% CMG promedio</div></div>
      ${simTotal}
    </div>
    ${rows}`;
}

function toggleCMGCliente(idx, headerEl){
  const card = headerEl.closest('.cmgc-card');
  if(!card) return;
  const detalle = card.querySelector('.cmgc-detalle');
  const arrow = card.querySelector('.cmgc-arrow');
  if(!detalle) return;

  const open = detalle.style.display !== 'none';
  if(open){
    detalle.style.display = 'none';
    if(arrow) arrow.style.transform = '';
    headerEl.style.borderRadius = '8px';
    return;
  }

  // Construir el detalle si no está generado aún
  if(!detalle.innerHTML){
    const x = window._cmgcData && window._cmgcData[idx];
    if(!x){ detalle.style.display = 'block'; return; }
    const prods = Object.entries(x.productos).sort((a,b) => b[1].cmg - a[1].cmg);
    if(!prods.length){
      detalle.innerHTML = '<div class="empty" style="margin:12px">Sin detalle de productos</div>';
    } else {
      const filas = prods.map(([nom, d]) => {
        const pp = d.venta > 0 ? d.cmg/d.venta*100 : 0;
        const cc = pp >= 20 ? 'var(--P)' : pp >= 10 ? 'var(--W)' : 'var(--D)';
        return `<tr>
          <td style="padding:5px 8px;border-bottom:0.5px solid var(--brd);font-weight:500">${nom}</td>
          <td style="padding:5px 8px;border-bottom:0.5px solid var(--brd);text-align:right;color:var(--txt2)">${d.cant%1===0?d.cant:d.cant.toFixed(2)}</td>
          <td style="padding:5px 8px;border-bottom:0.5px solid var(--brd);text-align:right">${fmt(d.venta)}</td>
          <td style="padding:5px 8px;border-bottom:0.5px solid var(--brd);text-align:right;color:var(--D)">${fmt(d.costo)}</td>
          <td style="padding:5px 8px;border-bottom:0.5px solid var(--brd);text-align:right;font-weight:600;color:${cc}">${fmt(d.cmg)}</td>
          <td style="padding:5px 8px;border-bottom:0.5px solid var(--brd);text-align:right;color:${cc}">${pp.toFixed(1)}%</td>
        </tr>`;
      }).join('');
      detalle.innerHTML = `<div style="padding:10px 14px">
        <div style="font-size:11px;font-weight:600;color:var(--txt2);text-transform:uppercase;margin-bottom:8px">Detalle por producto (${prods.length})</div>
        <div class="tbl-wrap"><table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead><tr style="background:var(--bg2)">
            <th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--brd)">Producto</th>
            <th style="padding:5px 8px;text-align:right;border-bottom:1px solid var(--brd)">Cant.</th>
            <th style="padding:5px 8px;text-align:right;border-bottom:1px solid var(--brd)">Venta</th>
            <th style="padding:5px 8px;text-align:right;border-bottom:1px solid var(--brd)">Costo</th>
            <th style="padding:5px 8px;text-align:right;border-bottom:1px solid var(--brd)">CMG $</th>
            <th style="padding:5px 8px;text-align:right;border-bottom:1px solid var(--brd)">CMG %</th>
          </tr></thead>
          <tbody>${filas}</tbody>
        </table></div>
      </div>`;
    }
  }
  detalle.style.display = 'block';
  if(arrow) arrow.style.transform = 'rotate(90deg)';
  headerEl.style.borderRadius = '8px 8px 0 0';
}

// ─── IMPORTADOR HISTÓRICO FOXPRO ───
let _impPeriodos = { ventas: [], saldos: [], resultado: [] };

async function initImportarHistorico() {
  await cargarPeriodosImport();
  renderSelectoresPeriodo();
  renderSelectorCruzado();
  renderDashboardEvolucion('todo');
}

async function cargarPeriodosImport() {
  const [v, s, r] = await Promise.all([
    sb.from('importaciones_ventas').select('periodo').order('periodo'),
    sb.from('importaciones_saldos').select('periodo').order('periodo'),
    sb.from('importaciones_resultado').select('periodo').order('periodo'),
  ]);
  const ordCrono = (a,b) => periodoKey(a).localeCompare(periodoKey(b));
  _impPeriodos.ventas = [...new Set((v.data||[]).map(x=>x.periodo))].sort(ordCrono);
  _impPeriodos.saldos = [...new Set((s.data||[]).map(x=>x.periodo))].sort(ordCrono);
  _impPeriodos.resultado = [...new Set((r.data||[]).map(x=>x.periodo))].sort(ordCrono);
}



// Normaliza cualquier forma de escribir un período a "MM-AAAA". Devuelve null si no se puede interpretar.
// Acepta: "Mayo 2026", "05-2026", "05 2026", "5/2026", "2026-05", "05.2026"
function normalizarPeriodo(txt) {
  if (!txt) return null;
  const t = String(txt).trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // saca tildes
  const meses = {enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
  let mm = 0, aaaa = 0, m;
  if ((m = t.match(/^([a-z]+)[\s\-\/]+(\d{4})$/))) {            // "mayo 2026"
    mm = meses[m[1]] || 0; aaaa = parseInt(m[2]);
  } else if ((m = t.match(/^(\d{1,2})[\s\-\/\.]+(\d{4})$/))) {  // "05-2026", "5/2026", "05 2026"
    mm = parseInt(m[1]); aaaa = parseInt(m[2]);
  } else if ((m = t.match(/^(\d{4})[\s\-\/\.]+(\d{1,2})$/))) {  // "2026-05"
    aaaa = parseInt(m[1]); mm = parseInt(m[2]);
  }
  if (mm < 1 || mm > 12 || aaaa < 2020 || aaaa > 2035) return null;
  return String(mm).padStart(2, '0') + '-' + aaaa;
}

// Clave ordenable "AAAA-MM" para cualquier período (MM-AAAA nuevo o "Mayo 2026" legado). Lo no interpretable va al final.
function periodoKey(p) {
  const n = normalizarPeriodo(p);
  if (!n) return '9999-99 ' + String(p);
  return n.slice(3) + '-' + n.slice(0, 2);
}

// Valida que el Excel sea un ranking de VENTAS POR CLIENTE y no otro reporte (ej: ranking de productos).
function validarRankingClientes(rows) {
  const cab = rows.slice(0, 12).map(r => (r || []).join(' ').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')).join(' | ');
  // Marcadores de ranking de PRODUCTOS (reporte "resultado"): rechazar
  const marcasProducto = ['kilos', 'venta neta', 'costo', 'diferencia', '% margen', 'cantidad'];
  const encontradas = marcasProducto.filter(mk => cab.includes(mk));
  if (encontradas.length >= 2) {
    return { ok: false, motivo: 'El archivo parece un ranking de PRODUCTOS (encabezados: ' + encontradas.join(', ') + '). Elegí el tipo "Resultado / CMG por producto" o cargá el ranking de clientes correcto.' };
  }
  // Marcador esperado del ranking de clientes: "Cpra Total" / "Compra"
  if (!cab.includes('cpra') && !cab.includes('compra')) {
    return { ok: false, motivo: 'No se encontró la columna "Cpra Total" en los encabezados. Verificá que sea el ranking de ventas por cliente del FoxPro.' };
  }
  return { ok: true };
}

async function importarHistorico() {
  const fileEl = document.getElementById('imp-file');
  const tipo = document.getElementById('imp-tipo').value;
  const periodo = document.getElementById('imp-periodo').value.trim();
  const status = document.getElementById('imp-status');

  if (!fileEl.files.length) { alert('Seleccioná un archivo Excel'); return; }
  if (!tipo) { alert('Seleccioná el tipo de archivo'); return; }
  if (!periodo) { alert('Ingresá el período (ej: Mayo 2026 o 05-2026)'); return; }

  // Normalizar SIEMPRE a MM-AAAA: una sola etiqueta posible por mes
  const periodoNorm = normalizarPeriodo(periodo);
  if (!periodoNorm) {
    alert('No pude interpretar el período "' + periodo + '".\nEscribilo como "05-2026" o "Mayo 2026".');
    return;
  }

  // Si el mes ya existe para este tipo, avisar que se va a PISAR (no apilar)
  if ((_impPeriodos[tipo] || []).some(p => normalizarPeriodo(p) === periodoNorm)) {
    if (!confirm('El período ' + periodoNorm + ' ya tiene datos importados de "' + ({ventas:'Ventas por cliente',saldos:'Saldos',resultado:'Resultado/CMG'}[tipo]) + '".\n\nSe van a REEMPLAZAR por los del archivo nuevo. ¿Continuar?')) return;
  }

  const file = fileEl.files[0];
  status.textContent = 'Leyendo archivo...';
  status.style.color = 'var(--txt2)';

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const wb = XLSX.read(e.target.result, { type: 'binary' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      let registros = [];

      if (tipo === 'ventas') {
        // Rechazar archivos que no sean el ranking de ventas por cliente
        const val = validarRankingClientes(rows);
        if (!val.ok) throw new Error(val.motivo);
        // Encabezado filas 1-5, datos desde fila 6 (índice 5)
        // Columnas: Código | Descripción (cliente) | Cpra Total
        for (let i = 5; i < rows.length; i++) {
          const r = rows[i];
          const cod = String(r[0]||'').trim();
          const nombre = String(r[1]||'').trim();
          const monto = parseFloat(String(r[2]||'').replace(',','.')) || 0;
          if (!cod || !nombre || monto <= 0) continue;
          registros.push({ periodo: periodoNorm, codigo_cliente: cod, nombre_cliente: nombre, monto_vendido: monto });
        }
        if (!registros.length) throw new Error('El archivo no tiene filas válidas de clientes (Código | Cliente | Cpra Total desde la fila 6). No se importó nada.');
        // Pisar el mes: borrar la etiqueta normalizada Y cualquier variante vieja del mismo mes
        const variantes = [...new Set([periodoNorm, ...(_impPeriodos.ventas||[]).filter(p => normalizarPeriodo(p) === periodoNorm)])];
        await sb.from('importaciones_ventas').delete().in('periodo', variantes);
        const { error } = await sb.from('importaciones_ventas').insert(registros);
        if (error) throw error;

      } else if (tipo === 'saldos') {
        // Datos desde fila 3 (índice 2)
        // Columnas: Código | Cliente | Dirección | Localidad | Saldo
        for (let i = 2; i < rows.length; i++) {
          const r = rows[i];
          const cod = String(r[0]||'').trim();
          const nombre = String(r[1]||'').trim();
          const direccion = String(r[2]||'').trim();
          const localidad = String(r[3]||'').trim();
          const saldo = parseFloat(String(r[4]||'').replace(',','.')) || 0;
          if (!cod || !nombre) continue;
          registros.push({ periodo: periodoNorm, codigo_cliente: cod, nombre_cliente: nombre, direccion, localidad, saldo });
        }
        if (!registros.length) throw new Error('El archivo no tiene filas válidas de saldos. No se importó nada.');
        const variantesS = [...new Set([periodoNorm, ...(_impPeriodos.saldos||[]).filter(p => normalizarPeriodo(p) === periodoNorm)])];
        await sb.from('importaciones_saldos').delete().in('periodo', variantesS);
        const { error } = await sb.from('importaciones_saldos').insert(registros);
        if (error) throw error;

      } else if (tipo === 'resultado') {
        // Datos desde fila 12 (índice 11)
        // Columnas: Código | Descripción | Cantidad | Kilos | Venta Neta | Costo | Diferencia | % margen
        for (let i = 11; i < rows.length; i++) {
          const r = rows[i];
          const cod = String(r[0]||'').trim();
          const descripcion = String(r[1]||'').trim();
          const cantidad = parseFloat(String(r[2]||'').replace(',','.')) || 0;
          const kilos = parseFloat(String(r[3]||'').replace(',','.')) || 0;
          const venta_neta = parseFloat(String(r[4]||'').replace(',','.')) || 0;
          const costo = parseFloat(String(r[5]||'').replace(',','.')) || 0;
          const diferencia = parseFloat(String(r[6]||'').replace(',','.')) || 0;
          const pct_margen = parseFloat(String(r[7]||'').replace(',','.').replace('%','')) || 0;
          if (!cod || !descripcion || venta_neta <= 0) continue;
          registros.push({ periodo: periodoNorm, codigo_producto: cod, descripcion, cantidad, kilos, venta_neta, costo, diferencia, pct_margen });
        }
        if (!registros.length) throw new Error('El archivo no tiene filas válidas de productos. No se importó nada.');
        const variantesR = [...new Set([periodoNorm, ...(_impPeriodos.resultado||[]).filter(p => normalizarPeriodo(p) === periodoNorm)])];
        await sb.from('importaciones_resultado').delete().in('periodo', variantesR);
        const { error } = await sb.from('importaciones_resultado').insert(registros);
        if (error) throw error;
      }

      // Total importado para contrastar contra el control del FoxPro
      const campoTotal = { ventas: 'monto_vendido', saldos: 'saldo', resultado: 'venta_neta' }[tipo];
      const totalImp = registros.reduce((a, r) => a + (r[campoTotal] || 0), 0);
      status.textContent = `✅ ${registros.length} registros importados para ${periodoNorm} — Total: $${totalImp.toLocaleString('es-AR', {maximumFractionDigits: 0})} (verificá contra el control del FoxPro)`;
      status.style.color = 'var(--P)';
      document.getElementById('imp-file').value = '';

      await cargarPeriodosImport();
      renderSelectoresPeriodo();
      renderSelectorCruzado();
      renderDashboardEvolucion('todo');
      renderImpPreview(tipo, registros.slice(0, 5));

    } catch(err) {
      status.textContent = '❌ Error: ' + (err.message || JSON.stringify(err));
      status.style.color = 'var(--D)';
    }
  };
  reader.readAsBinaryString(file);
}

function renderSelectoresPeriodo() {
  const tipo = document.getElementById('imp-comp-tipo')?.value || 'ventas';
  const periodos = _impPeriodos[tipo] || [];
  const selA = document.getElementById('imp-per-a');
  const selB = document.getElementById('imp-per-b');
  if (!selA || !selB) return;

  const prevA = selA.value, prevB = selB.value;
  const opts = '<option value="">— Seleccionar —</option>' +
    periodos.map(p => `<option value="${p}">${p}</option>`).join('');
  selA.innerHTML = opts;
  selB.innerHTML = opts;

  if (periodos.length >= 2) {
    selA.value = (prevA && periodos.includes(prevA)) ? prevA : periodos[0];
    selB.value = (prevB && periodos.includes(prevB) && prevB !== selA.value) ? prevB : periodos[periodos.length - 1];
  } else if (periodos.length === 1) {
    selA.value = periodos[0];
  }
}

function renderImpPreview(tipo, rows) {
  const el = document.getElementById('imp-preview');
  if (!el || !rows.length) return;
  let headers, cells;
  if (tipo === 'ventas') {
    headers = ['Código', 'Cliente', 'Monto vendido'];
    cells = r => [r.codigo_cliente, r.nombre_cliente, fmt(r.monto_vendido)];
  } else if (tipo === 'saldos') {
    headers = ['Código', 'Cliente', 'Localidad', 'Saldo'];
    cells = r => [r.codigo_cliente, r.nombre_cliente, r.localidad, fmt(r.saldo)];
  } else {
    headers = ['Código', 'Descripción', 'Venta Neta', 'Costo', '% Margen'];
    cells = r => [r.codigo_producto, r.descripcion, fmt(r.venta_neta), fmt(r.costo), _fmtPct(r.pct_margen)];
  }
  el.innerHTML = `<div style="font-size:12px;color:var(--txt2);margin-bottom:6px">Vista previa — primeros ${rows.length} registros</div>
  <div class="tbl-wrap"><table class="tbl">
    <thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r=>`<tr>${cells(r).map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function _fmtPct(v) {
  if (!v && v !== 0) return '—';
  const n = parseFloat(v);
  return (Math.abs(n) <= 1 ? (n*100).toFixed(1) : n.toFixed(1)) + '%';
}

async function compararPeriodos() {
  const tipo = document.getElementById('imp-comp-tipo').value;
  const perA = document.getElementById('imp-per-a').value;
  const perB = document.getElementById('imp-per-b').value;
  const el = document.getElementById('imp-comp-result');

  if (!perA || !perB) { el.innerHTML = '<div class="empty">Seleccioná dos períodos para comparar</div>'; return; }
  if (perA === perB) { el.innerHTML = '<div class="empty">Los períodos deben ser distintos</div>'; return; }

  el.innerHTML = '<div class="loading">Cargando...</div>';

  const tabla = 'importaciones_' + tipo;
  const [resA, resB] = await Promise.all([
    sb.from(tabla).select('*').eq('periodo', perA),
    sb.from(tabla).select('*').eq('periodo', perB),
  ]);

  const dA = resA.data || [], dB = resB.data || [];

  if (tipo === 'ventas') _impRenderCompVentas(el, dA, perA, dB, perB);
  else if (tipo === 'saldos') _impRenderCompSaldos(el, dA, perA, dB, perB);
  else _impRenderCompResultado(el, dA, perA, dB, perB);
}

function _impRenderCompVentas(el, dA, perA, dB, perB) {
  const mapA = {}, mapB = {};
  dA.forEach(r => mapA[r.codigo_cliente] = r);
  dB.forEach(r => mapB[r.codigo_cliente] = r);
  const claves = [...new Set([...Object.keys(mapA), ...Object.keys(mapB)])].sort();
  const totalA = dA.reduce((a,r) => a + r.monto_vendido, 0);
  const totalB = dB.reduce((a,r) => a + r.monto_vendido, 0);
  const diff = totalB - totalA;
  const pct = totalA ? (diff/totalA*100) : 0;

  el.innerHTML = `
  <div class="g3" style="margin-bottom:14px">
    <div class="stat"><div class="n">${fmt(totalA)}</div><div class="l">${perA}</div></div>
    <div class="stat"><div class="n">${fmt(totalB)}</div><div class="l">${perB}</div></div>
    <div class="stat"><div class="n" style="color:${diff>=0?'var(--P)':'var(--D)'}">${diff>=0?'+':''}${fmt(diff)}</div><div class="l">${pct>=0?'+':''}${pct.toFixed(1)}% variación</div></div>
  </div>
  <div class="tbl-wrap"><table class="tbl">
    <thead><tr>
      <th>Código</th><th>Cliente</th>
      <th style="text-align:right">${perA}</th>
      <th style="text-align:right">${perB}</th>
      <th style="text-align:right">Diferencia</th>
      <th style="text-align:right">%</th>
    </tr></thead>
    <tbody>
    ${claves.map(cod => {
      const a = mapA[cod]?.monto_vendido || 0;
      const b = mapB[cod]?.monto_vendido || 0;
      if (a === 0 && b === 0) return '';
      const d = b - a;
      const p = a ? (d/a*100) : null;
      const nombre = (mapA[cod]||mapB[cod])?.nombre_cliente || '';
      return `<tr style="${d<0?'background:var(--DL)':d>0?'background:var(--PL)':''}">
        <td style="font-size:11px;color:var(--txt2)">${cod}</td>
        <td style="font-weight:500">${nombre}</td>
        <td style="text-align:right">${a?fmt(a):'—'}</td>
        <td style="text-align:right">${b?fmt(b):'—'}</td>
        <td style="text-align:right;font-weight:600;color:${d>=0?'var(--P)':'var(--D)'}">${d>=0?'+':''}${fmt(d)}</td>
        <td style="text-align:right;font-size:11px;color:var(--txt2)">${p!==null?(p>=0?'+':'')+p.toFixed(1)+'%':'nuevo'}</td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>
  <div style="font-size:11px;color:var(--txt2);margin-top:8px">${claves.filter(c=>(mapA[c]?.monto_vendido||0)+(mapB[c]?.monto_vendido||0)>0).length} clientes · Verde = subió · Rojo = bajó</div>`;
  renderImpHistChart(dA, perA, dB, perB);
}

function _impRenderCompSaldos(el, dA, perA, dB, perB) {
  const mapA = {}, mapB = {};
  dA.forEach(r => mapA[r.codigo_cliente] = r);
  dB.forEach(r => mapB[r.codigo_cliente] = r);
  const claves = [...new Set([...Object.keys(mapA), ...Object.keys(mapB)])].sort();
  const totalA = dA.reduce((a,r) => a + r.saldo, 0);
  const totalB = dB.reduce((a,r) => a + r.saldo, 0);
  const diff = totalB - totalA;

  el.innerHTML = `
  <div class="g3" style="margin-bottom:14px">
    <div class="stat"><div class="n">${fmt(totalA)}</div><div class="l">Deuda total ${perA}</div></div>
    <div class="stat"><div class="n">${fmt(totalB)}</div><div class="l">Deuda total ${perB}</div></div>
    <div class="stat"><div class="n" style="color:${diff<=0?'var(--P)':'var(--D)'}">${diff>=0?'+':''}${fmt(diff)}</div><div class="l">${diff<=0?'Deuda bajó':'Deuda subió'}</div></div>
  </div>
  <div class="tbl-wrap"><table class="tbl">
    <thead><tr>
      <th>Código</th><th>Cliente</th><th>Localidad</th>
      <th style="text-align:right">Saldo ${perA}</th>
      <th style="text-align:right">Saldo ${perB}</th>
      <th style="text-align:right">Diferencia</th>
    </tr></thead>
    <tbody>
    ${claves.map(cod => {
      const rA = mapA[cod], rB = mapB[cod];
      const sA = rA?.saldo || 0, sB = rB?.saldo || 0;
      if (sA === 0 && sB === 0) return '';
      const d = sB - sA;
      const nombre = (rA||rB)?.nombre_cliente || '';
      const loc = (rA||rB)?.localidad || '';
      return `<tr style="${d>0?'background:var(--DL)':d<0?'background:var(--PL)':''}">
        <td style="font-size:11px;color:var(--txt2)">${cod}</td>
        <td style="font-weight:500">${esc(nombre)}</td>
        <td style="font-size:12px;color:var(--txt2)">${esc(loc)}</td>
        <td style="text-align:right">${sA?fmt(sA):'—'}</td>
        <td style="text-align:right">${sB?fmt(sB):'—'}</td>
        <td style="text-align:right;font-weight:600;color:${d<=0?'var(--P)':'var(--D)'}">${d>=0?'+':''}${fmt(d)}</td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>
  <div style="font-size:11px;color:var(--txt2);margin-top:8px">Verde = saldo bajó (cobró) · Rojo = saldo subió</div>`;
}

function _impRenderCompResultado(el, dA, perA, dB, perB) {
  const mapA = {}, mapB = {};
  dA.forEach(r => mapA[r.codigo_producto] = r);
  dB.forEach(r => mapB[r.codigo_producto] = r);
  const claves = [...new Set([...Object.keys(mapA), ...Object.keys(mapB)])].sort();
  const totalVA = dA.reduce((a,r) => a+r.venta_neta, 0);
  const totalVB = dB.reduce((a,r) => a+r.venta_neta, 0);
  const totalDA = dA.reduce((a,r) => a+r.diferencia, 0);
  const totalDB = dB.reduce((a,r) => a+r.diferencia, 0);
  const diffV = totalVB - totalVA;
  const diffD = totalDB - totalDA;

  el.innerHTML = `
  <div class="g4" style="margin-bottom:14px">
    <div class="stat"><div class="n">${fmt(totalVA)}</div><div class="l">Venta neta ${perA}</div></div>
    <div class="stat"><div class="n">${fmt(totalVB)}</div><div class="l">Venta neta ${perB}</div></div>
    <div class="stat"><div class="n" style="color:${diffV>=0?'var(--P)':'var(--D)'}">${diffV>=0?'+':''}${fmt(diffV)}</div><div class="l">Δ Venta</div></div>
    <div class="stat"><div class="n" style="color:${diffD>=0?'var(--P)':'var(--D)'}">${diffD>=0?'+':''}${fmt(diffD)}</div><div class="l">Δ Margen</div></div>
  </div>
  <div class="tbl-wrap"><table class="tbl">
    <thead><tr>
      <th>Código</th><th>Descripción</th>
      <th style="text-align:right">Venta ${perA}</th><th style="text-align:right">% Mgn</th>
      <th style="text-align:right">Venta ${perB}</th><th style="text-align:right">% Mgn</th>
      <th style="text-align:right">Δ Venta</th>
    </tr></thead>
    <tbody>
    ${claves.map(cod => {
      const rA = mapA[cod], rB = mapB[cod];
      const vA = rA?.venta_neta||0, vB = rB?.venta_neta||0;
      if (vA===0 && vB===0) return '';
      const dV = vB - vA;
      const desc = (rA||rB)?.descripcion||'';
      return `<tr style="${dV<0?'background:var(--DL)':dV>0?'background:var(--PL)':''}">
        <td style="font-size:11px;color:var(--txt2)">${cod}</td>
        <td style="font-weight:500;font-size:12px">${esc(desc)}</td>
        <td style="text-align:right">${vA?fmt(vA):'—'}</td>
        <td style="text-align:right;font-size:11px;color:var(--txt2)">${rA?_fmtPct(rA.pct_margen):'—'}</td>
        <td style="text-align:right">${vB?fmt(vB):'—'}</td>
        <td style="text-align:right;font-size:11px;color:var(--txt2)">${rB?_fmtPct(rB.pct_margen):'—'}</td>
        <td style="text-align:right;font-weight:600;color:${dV>=0?'var(--P)':'var(--D)'}">${dV>=0?'+':''}${fmt(dV)}</td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>
  <div style="font-size:11px;color:var(--txt2);margin-top:8px">Verde = vendió más · Rojo = vendió menos vs ${perA}</div>`;
}

function renderSelectorCruzado() {
  const perVentas = new Set(_impPeriodos.ventas);
  const perSaldos = new Set(_impPeriodos.saldos);
  const ordCrz = (a,b) => periodoKey(a).localeCompare(periodoKey(b));
  const comunes = [...perVentas].filter(p => perSaldos.has(p)).sort(ordCrz);
  const todos = [...new Set([..._impPeriodos.ventas, ..._impPeriodos.saldos])].sort(ordCrz);
  const opciones = comunes.length ? comunes : todos;
  const sel = document.getElementById('imp-cruz-per');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">— Seleccionar —</option>' +
    opciones.map(p => {
      const aviso = !comunes.includes(p) ? ' ⚠ datos incompletos' : '';
      return `<option value="${p}"${p===prev?' selected':''}>${p}${aviso}</option>`;
    }).join('');
}

async function verVistaCruzada() {
  const periodo = document.getElementById('imp-cruz-per').value;
  const orden = document.getElementById('imp-cruz-orden').value;
  const el = document.getElementById('imp-cruz-result');
  if (!periodo) { el.innerHTML = '<div class="empty">Seleccioná un período</div>'; return; }

  el.innerHTML = '<div class="loading">Cargando...</div>';

  const [resV, resS] = await Promise.all([
    sb.from('importaciones_ventas').select('*').eq('periodo', periodo),
    sb.from('importaciones_saldos').select('*').eq('periodo', periodo),
  ]);

  const dataV = resV.data || [], dataS = resS.data || [];
  if (!dataV.length && !dataS.length) {
    el.innerHTML = '<div class="empty">No hay datos de ventas ni saldos para este período</div>';
    return;
  }

  // Normalizar nombre para join (puede que códigos difieran entre archivos)
  const normKey = n => (n||'').trim().toUpperCase().replace(/\s+/g,' ');

  // Agregar por nombre_cliente (más robusto que código que puede diferir)
  const mapV = {}, mapS = {};
  dataV.forEach(r => {
    const key = normKey(r.nombre_cliente) || r.codigo_cliente;
    if (!mapV[key]) mapV[key] = { nombre: r.nombre_cliente||'', cod: r.codigo_cliente||'', vendido: 0 };
    mapV[key].vendido += (r.monto_vendido || 0);
  });
  dataS.forEach(r => {
    const key = normKey(r.nombre_cliente) || r.codigo_cliente;
    if (!mapS[key]) mapS[key] = { nombre: r.nombre_cliente||'', cod: r.codigo_cliente||'', saldo: 0 };
    mapS[key].saldo += (r.saldo || 0);
  });

  const claves = [...new Set([...Object.keys(mapV), ...Object.keys(mapS)])];
  let filas = claves.map(key => {
    const v = mapV[key], s = mapS[key];
    const nombre = (v||s)?.nombre || key;
    const cod = (v||s)?.cod || '';
    const vendido = v?.vendido || 0;
    const saldo = s?.saldo || 0;
    const rot = vendido > 0 ? (saldo / vendido * 100) : (saldo > 0 ? 9999 : 0);
    return { cod, nombre, vendido, saldo, rot };
  });

  if (orden === 'saldo') filas.sort((a,b) => b.saldo - a.saldo);
  else if (orden === 'rot') filas.sort((a,b) => b.rot - a.rot);
  else filas.sort((a,b) => b.vendido - a.vendido);

  const totalVendido = filas.reduce((a,r) => a + r.vendido, 0);
  const totalSaldo = filas.reduce((a,r) => a + r.saldo, 0);
  const rotGlobal = totalVendido > 0 ? (totalSaldo / totalVendido * 100) : 0;
  const conRiesgo = filas.filter(r => r.rot > 70).length;

  el.innerHTML = `
  <div class="g4" style="margin-bottom:14px">
    <div class="stat"><div class="n">${fmt(totalVendido)}</div><div class="l">Total vendido</div></div>
    <div class="stat"><div class="n" style="color:var(--D)">${fmt(totalSaldo)}</div><div class="l">Saldo total adeudado</div></div>
    <div class="stat"><div class="n" style="color:${rotGlobal<30?'var(--P)':rotGlobal<70?'var(--W)':'var(--D)'}">${rotGlobal.toFixed(1)}%</div><div class="l">Rotación global</div></div>
    <div class="stat"><div class="n" style="color:${conRiesgo?'var(--D)':'var(--P)'}">${conRiesgo}</div><div class="l">Clientes en riesgo (&gt;70%)</div></div>
  </div>
  <div class="tbl-wrap"><table class="tbl">
    <thead><tr>
      <th>Código</th><th>Cliente</th>
      <th style="text-align:right">Vendido</th>
      <th style="text-align:right">Saldo</th>
      <th style="text-align:right">Rotación</th>
      <th>Estado</th>
    </tr></thead>
    <tbody>
    ${filas.map(r => {
      const rotStr = r.rot >= 9999 ? '∞' : r.rot.toFixed(1) + '%';
      const color = r.rot === 0 ? 'var(--P)' : r.rot < 30 ? 'var(--P)' : r.rot < 70 ? 'var(--W)' : 'var(--D)';
      const badge = r.rot === 0
        ? '<span class="b bP">Sin deuda</span>'
        : r.rot < 30 ? '<span class="b bP">OK</span>'
        : r.rot < 70 ? '<span class="b bW">Atención</span>'
        : '<span class="b bD">Riesgo</span>';
      const rowBg = r.rot >= 9999 || r.rot > 70 ? 'background:var(--DL)' : r.rot === 0 ? 'background:var(--PL)' : '';
      return `<tr style="${rowBg}">
        <td style="font-size:11px;color:var(--txt2)">${r.cod}</td>
        <td style="font-weight:500">${esc(r.nombre)}</td>
        <td style="text-align:right">${r.vendido ? fmt(r.vendido) : '—'}</td>
        <td style="text-align:right;font-weight:${r.saldo?'600':'400'};color:${r.saldo?'var(--D)':'var(--txt2)'}">${r.saldo ? fmt(r.saldo) : '—'}</td>
        <td style="text-align:right;font-weight:600;color:${color}">${rotStr}</td>
        <td>${badge}</td>
      </tr>`;
    }).join('')}
    </tbody>
  </table></div>
  <div style="font-size:11px;color:var(--txt2);margin-top:8px">
    Rotación = saldo ÷ vendido × 100 &nbsp;·&nbsp;
    <span style="color:var(--P)">Verde &lt;30%</span> &nbsp;·&nbsp;
    <span style="color:var(--W)">Amarillo 30–70%</span> &nbsp;·&nbsp;
    <span style="color:var(--D)">Rojo &gt;70% o sin ventas registradas</span>
  </div>`;
}

// ─── FIN TESORERÍA ──────────────────────────────────────────

// ─── GRÁFICOS DASHBOARD ─────────────────────────────────────
const _dashCharts = {};

function renderDashCharts() {
  if (typeof Chart === 'undefined') return;
  const COLORS = ['#1a7a52','#1a5fa8','#c47a00','#c0392b','#8e44ad','#16a085','#e67e22','#2980b9'];

  // Ventas últimos 6 meses
  const meses = [];
  const hoy = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    meses.push({ key, label: d.toLocaleDateString('es-AR',{month:'short',year:'2-digit'}), total: 0 });
  }
  (_remitos||[]).forEach(r => {
    const key = (r.fecha||'').substring(0, 7);
    const m = meses.find(x => x.key === key);
    if (m) m.total += (r.total || 0);
  });
  const ctxV = document.getElementById('dash-chart-ventas');
  if (ctxV) {
    _dashCharts.ventas?.destroy();
    _dashCharts.ventas = new Chart(ctxV, {
      type: 'line',
      data: {
        labels: meses.map(m => m.label),
        datasets: [{ label: 'Ventas', data: meses.map(m => m.total),
          borderColor: '#1a7a52', backgroundColor: 'rgba(26,122,82,.1)',
          tension: .3, fill: true, pointRadius: 4, pointBackgroundColor: '#1a7a52' }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { ticks: { callback: v => '$' + Math.round(v/1000) + 'k' } } }
      }
    });
  }

  // Participación por zona
  const zonas = {};
  (_remitos||[]).forEach(r => {
    const cli = (_clientes||[]).find(c => c.id === r.cliente_id);
    const z = cli?.zona || 'Sin zona';
    zonas[z] = (zonas[z] || 0) + (r.total || 0);
  });
  const zonKeys = Object.keys(zonas).sort((a,b) => zonas[b]-zonas[a]).slice(0,8);
  const zonLabels = zonKeys.map(z => z === 'Sin zona' ? z : nombreZona(z));
  const ctxZ = document.getElementById('dash-chart-zonas');
  if (ctxZ) {
    _dashCharts.zonas?.destroy();
    _dashCharts.zonas = new Chart(ctxZ, {
      type: 'doughnut',
      data: {
        labels: zonLabels,
        datasets: [{ data: zonKeys.map(z => zonas[z]),
          backgroundColor: COLORS.slice(0, zonLabels.length), borderWidth: 1 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'right', labels: { font: { size: 11 }, boxWidth: 12 } } }
      }
    });
  }
}

// ─── GRÁFICOS INFORMES ──────────────────────────────────────
const _infCharts = {};

function renderInfVentasChart(data) {
  if (typeof Chart === 'undefined' || !data?.length) return;
  const clientes = {};
  data.forEach(r => { clientes[r.cliente] = (clientes[r.cliente]||0) + (r.total||0); });
  const top10 = Object.entries(clientes).sort((a,b) => b[1]-a[1]).slice(0,10);
  const wrap = document.getElementById('inf-chart-ventas-wrap');
  if (wrap) wrap.style.display = 'block';
  const ctx = document.getElementById('inf-chart-ventas-cli');
  if (!ctx) return;
  _infCharts.ventas?.destroy();
  _infCharts.ventas = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top10.map(([n]) => n.length > 22 ? n.substring(0,22)+'…' : n),
      datasets: [{ label: 'Venta', data: top10.map(([,v]) => v),
        backgroundColor: 'rgba(26,122,82,.75)', borderColor: '#1a7a52', borderWidth: 1 }]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { ticks: { callback: v => '$' + Math.round(v/1000) + 'k' } } }
    }
  });
}

function renderCMGChart(arr, totalCMG) {
  if (typeof Chart === 'undefined' || !arr?.length) return;
  const COLORS = ['#1a7a52','#1a5fa8','#c47a00','#c0392b','#8e44ad','#16a085','#e67e22','#2980b9','#27ae60','#f39c12'];
  const top10 = arr.filter(x => x.cmg > 0).slice(0, 10);
  if (!top10.length) return;
  const wrap = document.getElementById('cmgp-chart-wrap');
  if (wrap) wrap.style.display = 'block';
  const ctx = document.getElementById('cmgp-chart');
  if (!ctx) return;
  _infCharts.cmgp?.destroy();
  _infCharts.cmgp = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: top10.map(x => x.nom.length > 25 ? x.nom.substring(0,25)+'…' : x.nom),
      datasets: [{ data: top10.map(x => Math.round(x.cmg)),
        backgroundColor: COLORS.slice(0, top10.length), borderWidth: 1 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { font: { size: 11 }, boxWidth: 12 } },
        tooltip: { callbacks: { label: c => `${c.label}: ${fmt(c.raw)} (${totalCMG>0?(c.raw/totalCMG*100).toFixed(1):'—'}%)` } }
      }
    }
  });
}

function renderImpHistChart(dA, perA, dB, perB) {
  if (typeof Chart === 'undefined') return;
  const mapA = {}, mapB = {};
  dA.forEach(r => { mapA[r.codigo_cliente] = r.monto_vendido; });
  dB.forEach(r => { mapB[r.codigo_cliente] = r.monto_vendido; });
  const allCodes = [...new Set([...Object.keys(mapA), ...Object.keys(mapB)])];
  const top10 = allCodes.sort((a,b) => ((mapA[b]||0)+(mapB[b]||0))-((mapA[a]||0)+(mapB[a]||0))).slice(0,10);
  const labels = top10.map(c => {
    const r = dA.find(x=>x.codigo_cliente===c) || dB.find(x=>x.codigo_cliente===c);
    const nom = (r?.nombre_cliente||c);
    return nom.length > 22 ? nom.substring(0,22)+'…' : nom;
  });
  const wrap = document.getElementById('imp-chart-wrap');
  if (wrap) wrap.style.display = 'block';
  const ctx = document.getElementById('imp-chart-comparacion');
  if (!ctx) return;
  _infCharts.hist?.destroy();
  _infCharts.hist = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: perA, data: top10.map(c => mapA[c]||0),
          backgroundColor: 'rgba(26,122,82,.7)', borderColor: '#1a7a52', borderWidth: 1 },
        { label: perB, data: top10.map(c => mapB[c]||0),
          backgroundColor: 'rgba(26,95,168,.7)', borderColor: '#1a5fa8', borderWidth: 1 }
      ]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'top' } },
      scales: { x: { ticks: { callback: v => '$' + Math.round(v/1000) + 'k' } } }
    }
  });
}

// ─── DASHBOARD EVOLUCIÓN HISTÓRICA ───────────────────────────
let _dashEvolChart = null;

async function renderDashboardEvolucion(filtro){
  filtro = filtro || 'todo';
  
  // Resaltar botón activo y resetear los demás
  ['2025','2026','6m','todo'].forEach(k => {
    const b = document.getElementById('dashbtn-' + k);
    if (k === filtro) {
      b.style.background = 'var(--P)';
      b.style.color = '#fff';
      b.style.borderColor = 'var(--P)';
    } else {
      b.style.background = 'var(--bg)';   // fondo del botón
      b.style.color = 'var(--txt)';       // texto oscuro
      b.style.borderColor = 'var(--brd)'; // borde gris
    }
  });
  
  const tabla = document.getElementById('dash-evol-tabla');
  const wrap = document.getElementById('dash-evol-chart-wrap');
  if(tabla) tabla.innerHTML = '<div class="loading">Cargando datos...</div>';
  if(wrap) wrap.style.display = 'block';

  try {
    // ✅ Obtener TODOS los datos con paginación
    const [resV, resS, resR] = await Promise.all([
      traerTodos('importaciones_ventas', 'periodo,monto_vendido'),
      traerTodos('importaciones_saldos', 'periodo,saldo'),
      traerTodos('importaciones_resultado', 'periodo,venta_neta,diferencia'),
    ]);

    // Aggregate by period
    const agg = {};
    const ensure = p => { if(!agg[p]) agg[p] = {periodo:p, ventas:0, saldos:0, cmg:0, venta_neta:0}; };
    (resV || []).forEach(r => { ensure(r.periodo); agg[r.periodo].ventas += (r.monto_vendido || 0); });
    (resS || []).forEach(r => { ensure(r.periodo); agg[r.periodo].saldos += (r.saldo || 0); });
    (resR || []).forEach(r => { ensure(r.periodo); agg[r.periodo].venta_neta += (r.venta_neta || 0); agg[r.periodo].cmg += (r.diferencia || 0); });

    // Orden cronológico real
    let periodos = Object.values(agg).sort((a,b) => periodoKey(a.periodo).localeCompare(periodoKey(b.periodo)));

    // Apply filter
    if(filtro === '2025') periodos = periodos.filter(p => p.periodo.includes('2025'));
    else if(filtro === '2026') periodos = periodos.filter(p => p.periodo.includes('2026'));
    else if(filtro === '6m') periodos = periodos.slice(-6);

    if(!periodos.length){
      if(tabla) tabla.innerHTML = '<div class="empty">Sin datos para el filtro seleccionado. Importá períodos primero.</div>';
      if(wrap) wrap.style.display = 'none';
      return;
    }

    // ─── Dibujar gráfico ────────────────────────────────────────────────
    if(wrap) wrap.style.display = 'block';
    
    const canvas = document.getElementById('dash-evol-chart');
    if (canvas) {
      canvas.style.touchAction = 'pan-y';
      canvas.style.pointerEvents = 'auto';
      canvas.addEventListener('wheel', function(e) {
        e.stopPropagation();
      }, { passive: true });
    }

    if(typeof Chart !== 'undefined'){
      if(_dashEvolChart){ _dashEvolChart.destroy(); _dashEvolChart = null; }
      const ctx = document.getElementById('dash-evol-chart')?.getContext('2d');
      if(ctx){
        const sets = [];
        const hasVentas = periodos.some(p => p.ventas > 0);
        const hasSaldos = periodos.some(p => p.saldos > 0);
        const hasCMG = periodos.some(p => p.cmg > 0);
        if(hasVentas) sets.push({
          label: 'Ventas',
          data: periodos.map(p => Math.round(p.ventas)),
          borderColor: '#1a7a52',
          backgroundColor: 'rgba(26,122,82,0.1)',
          tension: 0.3,
          fill: false,
          pointRadius: 5,
          pointBackgroundColor: '#1a7a52',
          pointBorderColor: '#fff',
          pointBorderWidth: 2
        });
        if(hasSaldos) sets.push({
          label: 'Saldos adeudados',
          data: periodos.map(p => Math.round(p.saldos)),
          borderColor: '#c0392b',
          backgroundColor: 'rgba(192,57,43,0.08)',
          tension: 0.3,
          fill: false,
          pointRadius: 5,
          pointBackgroundColor: '#c0392b',
          pointBorderColor: '#fff',
          pointBorderWidth: 2
        });
        if(hasCMG) sets.push({
          label: 'CMG (resultado)',
          data: periodos.map(p => Math.round(p.cmg)),
          borderColor: '#1a5fa8',
          backgroundColor: 'rgba(26,95,168,0.08)',
          tension: 0.3,
          fill: false,
          pointRadius: 5,
          pointBackgroundColor: '#1a5fa8',
          pointBorderColor: '#fff',
          pointBorderWidth: 2
        });
        
        _dashEvolChart = new Chart(ctx, {
          type: 'line',
          data: {
            labels: periodos.map(p => p.periodo),
            datasets: sets
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: { position: 'top' },
              tooltip: {
                enabled: true,
                mode: 'index',
                intersect: false,
                backgroundColor: 'rgba(0,0,0,0.85)',
                titleFont: { size: 13, weight: 'bold' },
                bodyFont: { size: 12 },
                padding: 10,
                cornerRadius: 6,
                callbacks: {
                  label: function(context) {
                    const label = context.dataset.label || '';
                    const value = context.parsed.y;
                    return label + ': $' + value.toLocaleString('es-AR');
                  },
                  afterBody: function(tooltipItems) {
                    const index = tooltipItems[0]?.dataIndex;
                    if (index !== undefined && periodos[index]) {
                      const p = periodos[index];
                      const pctCmg = p.ventas > 0 ? ((p.cmg / p.ventas) * 100) : 0;
                      return [
                        `━━━━━━━━━━━━━━━━━━━━`,
                        `💹 Margen: ${pctCmg.toFixed(1)}%`
                      ];
                    }
                    return [];
                  }
                }
              }
            },
            scales: {
              y: {
                ticks: {
                  callback: v => v >= 1e6 ? '$'+(v/1e6).toFixed(1)+'M' : v >= 1000 ? '$'+(v/1000).toFixed(0)+'k' : '$'+v
                }
              }
            },
            hover: { mode: 'index', intersect: false },
            onClick: function(event, elements) {
              if (elements.length > 0) {
                const index = elements[0].index;
                const p = periodos[index];
                if (p) {
                  const pctCmg = p.ventas > 0 ? ((p.cmg / p.ventas) * 100) : 0;
                  alert(
                    `📊 ${p.periodo}\n` +
                    `━━━━━━━━━━━━━━━━━━━━━━\n` +
                    `💰 Ventas: $${p.ventas.toLocaleString('es-AR')}\n` +
                    `📈 CMG: $${p.cmg.toLocaleString('es-AR')} (${pctCmg.toFixed(1)}%)\n` +
                    `💳 Saldos: $${p.saldos.toLocaleString('es-AR')}`
                  );
                }
              }
            }
          }
        });
      }
    }

    // ─── Tabla resumen ──────────────────────────────────────────────────
    const totalV = periodos.reduce((a,p) => a + p.ventas, 0);
    const totalS = periodos.reduce((a,p) => a + p.saldos, 0);
    const totalC = periodos.reduce((a,p) => a + p.cmg, 0);
    if(tabla){
      tabla.innerHTML = `
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Período</th><th style="text-align:right">Ventas</th><th style="text-align:right">Saldos</th><th style="text-align:right">CMG</th><th style="text-align:right">% CMG</th></tr></thead>
          <tbody>
            ${periodos.map((p,i) => {
              const pctCmg = p.ventas > 0 ? (p.cmg / p.ventas * 100) : 0;
              const prev = periodos[i-1];
              const delta = prev && prev.ventas > 0 ? Math.round((p.ventas - prev.ventas) / prev.ventas * 100) : null;
              return `<tr>
                <td style="font-weight:600">${p.periodo}</td>
                <td style="text-align:right">${p.ventas ? fmt(p.ventas) : '—'} ${delta !== null ? `<span style="font-size:10px;color:${delta>=0?'var(--P)':'var(--D)'}">${delta>0?'+':''}${delta}%</span>` : ''}</td>
                <td style="text-align:right;color:${p.saldos > 0 ? 'var(--D)' : 'var(--txt2)'}">${p.saldos ? fmt(p.saldos) : '—'}</td>
                <td style="text-align:right;color:var(--P)">${p.cmg ? fmt(p.cmg) : '—'}</td>
                <td style="text-align:right;font-weight:600;color:${pctCmg >= 20 ? 'var(--P)' : pctCmg > 0 ? 'var(--W)' : 'var(--txt2)'}">${pctCmg > 0 ? pctCmg.toFixed(1) + '%' : '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
          <tfoot><tr style="background:var(--PL);font-weight:700">
            <td>TOTAL</td>
            <td style="text-align:right">${fmt(totalV)}</td>
            <td style="text-align:right;color:var(--D)">${fmt(totalS)}</td>
            <td style="text-align:right;color:var(--P)">${fmt(totalC)}</td>
            <td style="text-align:right;color:var(--P)">${totalV > 0 ? (totalC/totalV*100).toFixed(1) + '%' : '—'}</td>
          </tr></tfoot>
        </table></div>`;
    }

  } catch (error) {
    console.error('❌ Error en renderDashboardEvolucion:', error);
    if(tabla) tabla.innerHTML = '<div class="empty">❌ Error al cargar los datos. Revisá la consola.</div>';
    if(wrap) wrap.style.display = 'none';
  }
}

// ─── GRÁFICO HISTÓRICO FOXPRO ────────────────────────────────
let _histData = null;
let _histGastos = null;

async function informeHistoricoChart(anioFiltro, forzarRecarga = false) {
  if (typeof Chart === 'undefined') return;
  const statusEl = document.getElementById('inf-hist-status');
  const set = t => { if (statusEl) statusEl.textContent = t; };

  set('Cargando datos...');

  try {
    if (forzarRecarga || !_histData || !_histGastos) {
      const [resImp, resGas] = await Promise.all([
        traerTodos('importaciones_resultado', 'periodo, venta_neta, costo, diferencia'),
        traerTodos('gastos', 'fecha, importe'),
      ]);
      _histData = resImp;
      _histGastos = resGas;
    }

    if (!_histData || !_histData.length) {
      set('Sin datos importados. Importá archivos FoxPro desde Importar Histórico.');
      return;
    }

    // ─── Gastos por mes ──────────────────────────────────────────────
    const gastosPorMes = {};
    _histGastos.forEach(g => {
      const mesRaw = (g.fecha || '').substring(0, 7);
      if (mesRaw) {
        const partes = mesRaw.split('-');
        if (partes.length === 2) {
          const mesNorm = partes[1] + '-' + partes[0];
          gastosPorMes[mesNorm] = (gastosPorMes[mesNorm] || 0) + (g.importe || 0);
        }
      }
    });

    // ─── Botones de filtro de año ────────────────────────────────────
    const años = [...new Set(_histData.map(r => (r.periodo||'').substring(0,4)).filter(Boolean))].sort();
    const añosEl = document.getElementById('inf-hist-años');
    if (añosEl) {
      añosEl.innerHTML = años.map(a =>
        `<button class="btn sm${anioFiltro === a ? ' P' : ''}" onclick="informeHistoricoChart('${a}', true)" style="font-size:11px">${a}</button>`
      ).join('');
    }
    const allBtn = document.getElementById('inf-hist-all');
    if (allBtn) {
      allBtn.style.background = anioFiltro ? '' : 'var(--P)';
      allBtn.style.color = anioFiltro ? '' : '#fff';
    }

    // ─── Filtrar y agrupar datos ────────────────────────────────────
    const datos = anioFiltro ? _histData.filter(r => (r.periodo||'').startsWith(anioFiltro)) : _histData;
    const byPer = {};
    datos.forEach(r => {
      const p = r.periodo;
      if (!p) return;
      if (!byPer[p]) byPer[p] = { venta: 0, costo: 0, cmg: 0 };
      byPer[p].venta += (r.venta_neta  || 0);
      byPer[p].costo += (r.costo       || 0);
      byPer[p].cmg   += (r.diferencia  || 0);
    });

    const periodos = Object.keys(byPer).sort();
    if (!periodos.length) {
      set('No hay datos para el año seleccionado.');
      const canvas = document.getElementById('inf-hist-chart');
      if (canvas) canvas.style.display = 'none';
      return;
    }

    const ventas = periodos.map(p => byPer[p].venta);
    const costos = periodos.map(p => byPer[p].costo);
    const cmgs   = periodos.map(p => byPer[p].cmg);
    const gastos = periodos.map(p => gastosPorMes[p] || 0);
    const netos  = periodos.map((p, i) => cmgs[i] - gastos[i]);
    const pctNeto = periodos.map((p, i) => ventas[i] > 0 ? netos[i] / ventas[i] * 100 : 0);

    // ✅ Validar si todos los datos son 0
    if (ventas.every(v => v === 0) && cmgs.every(c => c === 0)) {
      set('No hay datos con ventas o CMG > 0 para el año seleccionado.');
      const canvas = document.getElementById('inf-hist-chart');
      if (canvas) canvas.style.display = 'none';
      return;
    }

    const hayGastos = gastos.some(g => g > 0);
    const labels = periodos.map(p => {
      const [y, m] = p.split('-');
      if (!y || !m) return p;
      return new Date(+y, +m-1, 1).toLocaleDateString('es-AR', { month:'short', year:'2-digit' });
    });

    const periMin = periodos[0], periMax = periodos[periodos.length-1];
    set(`${periodos.length} período${periodos.length!==1?'s':''} · ${periMin} → ${periMax}${!hayGastos ? ' · (sin gastos registrados en Contabilidad para este rango)' : ''}`);

    // ─── Renderizar gráfico ──────────────────────────────────────────
    const ctx = document.getElementById('inf-hist-chart');
    if (!ctx) return;
    
    // Asegurar que el canvas sea visible
    ctx.style.display = 'block';
    ctx.style.width = '100%';
    ctx.style.height = '100%';
    
    ctx.style.touchAction = 'pan-y';
    ctx.style.pointerEvents = 'auto';
    ctx.addEventListener('wheel', function(e) {
      e.stopPropagation();
    }, { passive: true });
    
    // ✅ Destruir gráfico anterior
    if (_infCharts.historico) {
      _infCharts.historico.destroy();
      _infCharts.historico = null;
    }

    const pctLabel = hayGastos ? 'Resultado % (s/venta)' : 'CMG % (s/venta)';
    const pctData  = hayGastos ? pctNeto : periodos.map((p,i) => ventas[i] > 0 ? cmgs[i] / ventas[i] * 100 : 0);

    // ✅ Verificar que el canvas tenga tamaño
    console.log('📊 Canvas size:', ctx.getBoundingClientRect());

  // Detectar si hay más de un período
  const esUnicoPeriodo = periodos.length === 1;

    if (esUnicoPeriodo) {
    set('📊 Solo hay datos de un mes. Se muestra gráfico de barras.');
  } else {
    set(`${periodos.length} períodos · ${periMin} → ${periMax}`);
  }

  // Si es un único período, usar barras; si no, líneas
  const chartType = esUnicoPeriodo ? 'bar' : 'line';

  // Configurar datos según el tipo
  const datasetsConfig = [
    {
      label: 'Venta neta',
      data: ventas,
      borderColor: '#2563eb',
      backgroundColor: esUnicoPeriodo ? '#2563eb' : 'rgba(37, 99, 235, 0.1)',
      tension: 0.3,
      pointRadius: esUnicoPeriodo ? 6 : 4,
      fill: false,
      yAxisID: 'y',
      borderWidth: 2,
      pointBackgroundColor: '#2563eb',
      pointBorderColor: '#fff',
      pointBorderWidth: 1,
      barPercentage: 0.6
    },
    {
      label: 'Costo mercadería',
      data: costos,
      borderColor: '#dc2626',
      backgroundColor: esUnicoPeriodo ? '#dc2626' : 'rgba(220, 38, 38, 0.1)',
      tension: 0.3,
      pointRadius: esUnicoPeriodo ? 6 : 4,
      fill: false,
      yAxisID: 'y',
      borderWidth: 2,
      pointBackgroundColor: '#dc2626',
      pointBorderColor: '#fff',
      pointBorderWidth: 1,
      barPercentage: 0.6
    },
    {
      label: 'CMG ($)',
      data: cmgs,
      borderColor: '#16a34a',
      backgroundColor: esUnicoPeriodo ? '#16a34a' : 'rgba(22, 163, 74, 0.1)',
      tension: 0.3,
      pointRadius: esUnicoPeriodo ? 6 : 4,
      fill: false,
      yAxisID: 'y',
      borderWidth: 2,
      pointBackgroundColor: '#16a34a',
      pointBorderColor: '#fff',
      pointBorderWidth: 1,
      barPercentage: 0.6
    }
  ];

  // Si hay más de un período, agregar líneas de gastos y resultado neto
  if (!esUnicoPeriodo) {
    if (hayGastos) {
      datasetsConfig.push({
        label: 'Gastos (Contabilidad)',
        data: gastos,
        borderColor: '#8e44ad',
        backgroundColor: 'rgba(142, 68, 173, 0.1)',
        tension: 0.3,
        pointRadius: 4,
        fill: false,
        yAxisID: 'y',
        borderWidth: 2,
        borderDash: [5, 3]
      });
      datasetsConfig.push({
        label: 'Resultado neto',
        data: netos,
        borderColor: '#c47a00',
        backgroundColor: 'rgba(196,122,0,.08)',
        tension: 0.3,
        pointRadius: 5,
        fill: true,
        yAxisID: 'y',
        borderWidth: 3
      });
    }
    datasetsConfig.push({
      label: hayGastos ? 'Resultado % (s/venta)' : 'CMG % (s/venta)',
      data: pctData,
      borderColor: hayGastos ? '#c47a00' : '#888',
      tension: 0.3,
      pointRadius: 3,
      fill: false,
      yAxisID: 'y2',
      borderWidth: 1.5,
      borderDash: [6, 4]
    });
  }

  _infCharts.historico = new Chart(ctx, {
    type: chartType,  // 'bar' si es 1 período, 'line' si no
    data: {
      labels,
      datasets: datasetsConfig
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            usePointStyle: true,
            pointStyleWidth: 12,
            font: { size: 11 }
          }
        },
        tooltip: {
          callbacks: {
            label: c => c.dataset.yAxisID === 'y2'
              ? `  ${c.dataset.label}: ${c.raw.toFixed(1)}%`
              : `  ${c.dataset.label}: ${fmt(c.raw)}`
          }
        }
      },
      scales: {
        x: { grid: { color: 'rgba(0,0,0,.04)' } },
        y: {
          type: 'linear',
          position: 'left',
          ticks: {
            callback: v => '$' + (Math.abs(v) >= 1e6 ? (v/1e6).toFixed(1)+'M' : Math.round(v/1000)+'k')
          },
          grid: { color: 'rgba(0,0,0,.06)' }
        },
        y2: {
          type: 'linear',
          position: 'right',
          ticks: { callback: v => v.toFixed(0)+'%' },
          grid: { drawOnChartArea: false }
        }
      }
    }
  });

  // Forzar redimensionamiento después de la creación
  setTimeout(() => {
    if (_infCharts.historico) {
      _infCharts.historico.resize();
      _infCharts.historico.update();
    }
  }, 300);

    // ─── KPIs y tabla (sin cambios) ──────────────────────────────────
    // ... (el resto del código de KPIs y tabla se mantiene igual)

  } catch (error) {
    console.error('❌ Error en informeHistoricoChart:', error);
    set('❌ Error al cargar los datos. Revisá la consola.');
  }
}

// ─── SISTEMA DE COMISIONES ─────────────────────────────────────────────

function calcularComisiones() {
  console.log('▶ Calculando comisiones...');
  
  // 1. Obtener parámetros
  const comisionCobranza = parseFloat(document.getElementById('com-cob')?.value) || 1.0;
  const comisionBase1 = parseFloat(document.getElementById('com-base1')?.value) || 1.2;
  const comisionBase2 = parseFloat(document.getElementById('com-base2')?.value) || 1.5;
  const comisionBase3 = parseFloat(document.getElementById('com-base3')?.value) || 1.8;
  const comisionBase4 = parseFloat(document.getElementById('com-base4')?.value) || 2.2;
  const bonusMix = parseFloat(document.getElementById('com-bonus')?.value) || 0.5;
  const margenMin = parseFloat(document.getElementById('com-margen-min')?.value) || 17;
  
  // 2. Obtener período (mes actual)
  const hoy = hoyLocal();
  const mesActual = hoy.substring(0, 7); // "2026-08"
  const desde = mesActual + '-01';
  const hasta = hoy;
  
  console.log('Período:', desde, '→', hasta);
  
  // 3. Filtrar cobros validados del mes
  const cobrosMes = _cobros.filter(c => 
    c.estado_rendicion === 'validado' &&
    c.fecha >= desde &&
    c.fecha <= hasta
  );
  
  console.log('Cobros del mes:', cobrosMes.length);
  
  // 4. Agrupar por vendedor
  const porVendedor = {};
  cobrosMes.forEach(c => {
    const vendedor = c.vendedor || 'Sin asignar';
    if (!porVendedor[vendedor]) {
      porVendedor[vendedor] = { 
        cobrado: 0, 
        ventas: 0, 
        count: 0,
        remitos: []
      };
    }
    porVendedor[vendedor].cobrado += c.importe || 0;
    porVendedor[vendedor].count++;
  });
  
  // 5. Agregar ventas (remitos) del mes
  const remitosMes = _remitos.filter(r => 
    r.fecha >= desde &&
    r.fecha <= hasta &&
    !r.anulado
  );
  
  remitosMes.forEach(r => {
    const vendedor = r.vendedor || 'Sin asignar';
    if (porVendedor[vendedor]) {
      porVendedor[vendedor].ventas += r.total || 0;
      porVendedor[vendedor].remitos.push(r);
    } else {
      // Si el vendedor no tiene cobros pero tiene ventas
      if (!porVendedor[vendedor]) {
        porVendedor[vendedor] = { 
          cobrado: 0, 
          ventas: 0, 
          count: 0,
          remitos: []
        };
      }
      porVendedor[vendedor].ventas += r.total || 0;
      porVendedor[vendedor].remitos.push(r);
    }
  });
  
  console.log('Por vendedor:', Object.keys(porVendedor));
  
  // 6. Calcular comisiones para cada vendedor
  const resultados = Object.keys(porVendedor).map(vendedor => {
    const data = porVendedor[vendedor];
    const ventas = data.ventas || 0;
    const cobrado = data.cobrado || 0;
    
    // Calcular comisión base según tramos
    let comisionBase = 0;
    if (ventas > 0) {
      if (ventas <= 5000000) {
        comisionBase = ventas * (comisionBase1 / 100);
      } else if (ventas <= 15000000) {
        comisionBase = ventas * (comisionBase2 / 100);
      } else if (ventas <= 30000000) {
        comisionBase = ventas * (comisionBase3 / 100);
      } else {
        comisionBase = ventas * (comisionBase4 / 100);
      }
    }
    
    // Comisión por cobranza
    const comisionCobranzaCalculada = cobrado * (comisionCobranza / 100);
    
    // Calcular margen promedio de los remitos para el bonus
    let margenPromedio = 0;
    if (data.remitos && data.remitos.length > 0) {
      let totalMargen = 0;
      let totalVentas = 0;
      data.remitos.forEach(r => {
        // Calcular margen de cada remito
        const items = r.items || [];
        let margenRemito = 0;
        let ventaRemito = r.total || 0;
        items.forEach(it => {
          const costo = it.costo || 0;
          const precio = it.precio || 0;
          const cant = it.cant || 0;
          if (precio > 0) {
            margenRemito += (precio - costo) * cant;
          }
        });
        totalMargen += margenRemito;
        totalVentas += ventaRemito;
      });
      margenPromedio = totalVentas > 0 ? (totalMargen / totalVentas) * 100 : 0;
    }
    
    // Bonus por alto margen
    let bonus = 0;
    if (margenPromedio >= margenMin && ventas > 0) {
      bonus = ventas * (bonusMix / 100);
    }
    
    // Total comisión
    const total = comisionBase + comisionCobranzaCalculada + bonus;
    
    // Porcentaje de cobranza
    const pctCobrado = ventas > 0 ? (cobrado / ventas) * 100 : 0;
    
    return {
      vendedor,
      ventas,
      cobrado,
      pctCobrado,
      comisionBase,
      comisionCobranza: comisionCobranzaCalculada,
      bonus,
      total,
      margenPromedio,
      count: data.count
    };
  });
  
  // 7. Ordenar por total comisión (mayor a menor)
  resultados.sort((a, b) => b.total - a.total);
  
  // 8. Mostrar resultados en la tabla
  const tbody = document.getElementById('com-tbody');
  if (!resultados.length || resultados.every(r => r.ventas === 0 && r.cobrado === 0)) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty">⚠️ No hay datos de ventas o cobros en el mes actual</div></td></tr>';
    document.getElementById('com-resultados').style.display = 'block';
    return;
  }
  
  tbody.innerHTML = resultados.map(r => {
    const estadoBadge = r.cobrado > 0 && r.ventas > 0 && r.pctCobrado >= 80 
      ? '<span class="b bP">✅ Óptimo</span>'
      : r.cobrado > 0 && r.pctCobrado >= 50 
      ? '<span class="b bW">⏳ Regular</span>'
      : r.cobrado > 0 
      ? '<span class="b bA">📊 En curso</span>'
      : '<span class="b" style="background:var(--bg2)">⏸ Sin actividad</span>';
    
    return `
      <tr>
        <td><strong>${esc(r.vendedor)}</strong></td>
        <td style="text-align:right">${fmt(r.ventas)}</td>
        <td style="text-align:right;color:var(--P)">${fmt(r.cobrado)}</td>
        <td style="text-align:center">${r.pctCobrado.toFixed(1)}%</td>
        <td style="text-align:right">${fmt(r.comisionBase)}</td>
        <td style="text-align:right;color:var(--P)">${fmt(r.comisionCobranza)}</td>
        <td style="text-align:right">${fmt(r.bonus)}</td>
        <td style="text-align:right;font-weight:700;color:var(--PD)">${fmt(r.total)}</td>
        <td>${estadoBadge}</td>
      </tr>
    `;
  }).join('');
  
  // 9. Actualizar KPIs
  const totalCobrado = resultados.reduce((a, r) => a + r.cobrado, 0);
  const totalVentas = resultados.reduce((a, r) => a + r.ventas, 0);
  const totalComision = resultados.reduce((a, r) => a + r.total, 0);
  const totalVendedores = resultados.filter(r => r.ventas > 0 || r.cobrado > 0).length;
  
  const kpis = document.getElementById('com-kpis');
  if (kpis) {
    kpis.innerHTML = `
      <div class="stat"><div class="n">${fmt(totalVentas)}</div><div class="l">💰 Total ventas</div></div>
      <div class="stat"><div class="n" style="color:var(--P)">${fmt(totalCobrado)}</div><div class="l">💵 Total cobrado</div></div>
      <div class="stat"><div class="n" style="color:var(--PD)">${fmt(totalComision)}</div><div class="l">📊 Total comisiones</div></div>
      <div class="stat"><div class="n">${totalVendedores}</div><div class="l">👤 Vendedores activos</div></div>
    `;
  }
  
  // 10. Mostrar el panel de resultados
  document.getElementById('com-resultados').style.display = 'block';
  console.log('✅ Comisiones calculadas correctamente');
}

function cerrarInformeStock() {
  // Ocultar el informe
  const informe = document.getElementById('stock-informe');
  if (informe) {
    informe.style.display = 'none';
    informe.innerHTML = '';
  }
  
  // Restaurar la vista anterior (conteo o historial)
  const conteoSection = document.getElementById('stock-conteo-section');
  const historial = document.getElementById('stock-historial');
  
  if (conteoSection && conteoSection.style.display !== 'none') {
    // Si el conteo está visible, mantenerlo
    conteoSection.style.display = 'flex';
    if (historial) historial.style.display = 'none';
  } else if (historial) {
    // Si no, mostrar historial
    historial.style.display = 'block';
    if (conteoSection) conteoSection.style.display = 'none';
  }
}

/**
 * Simula la comisión de un vendedor en el panel de Informes.
 * Actualiza el resultado del simulador.
 */
function simularComision() {
  const vendedor = document.getElementById('sim-vendedor')?.value || 'Franco';
  const venta = parseFloat(document.getElementById('sim-venta')?.value) || 0;
  const pctCob = parseFloat(document.getElementById('sim-cob-pct')?.value) || 85;
  
  // Obtener parámetros de comisiones
  const base1 = parseFloat(document.getElementById('com-base1')?.value) || 1.2;
  const base2 = parseFloat(document.getElementById('com-base2')?.value) || 1.5;
  const base3 = parseFloat(document.getElementById('com-base3')?.value) || 1.8;
  const base4 = parseFloat(document.getElementById('com-base4')?.value) || 2.2;
  const comCob = parseFloat(document.getElementById('com-cob')?.value) || 1.0;
  
  // Calcular comisión base según tramos
  let comBase = 0;
  if (venta > 0) {
    if (venta <= 5000000) comBase = venta * (base1 / 100);
    else if (venta <= 15000000) comBase = venta * (base2 / 100);
    else if (venta <= 30000000) comBase = venta * (base3 / 100);
    else comBase = venta * (base4 / 100);
  }
  
  const cobranza = venta * (pctCob / 100);
  const comCobranza = cobranza * (comCob / 100);
  const total = comBase + comCobranza;
  
  const el = document.getElementById('sim-resultado');
  if (el) {
    el.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:4px;">
        <div><span style="color:var(--txt2);font-size:11px;">Comisión base</span><br><b>${fmt(comBase)}</b></div>
        <div><span style="color:var(--txt2);font-size:11px;">Comisión cobranza (${pctCob}%)</span><br><b>${fmt(comCobranza)}</b></div>
        <div style="background:var(--PL);border-radius:6px;padding:6px;"><span style="color:var(--txt2);font-size:11px;">Total</span><br><b style="color:var(--PD);font-size:18px;">${fmt(total)}</b></div>
      </div>
      <div style="font-size:11px;color:var(--txt2);margin-top:6px;">Venta simulada: ${fmt(venta)} · Cobranza: ${fmt(cobranza)}</div>
    `;
  }
}

// ─── LECTURA DE HOJAS DE MAYORES ──────────────────────────────────────
function leerHojaMayor(workbook, nombreHoja) {
  if (!workbook.SheetNames.includes(nombreHoja)) return [];
  const ws = workbook.Sheets[nombreHoja];
  const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const out = [];
  for (let i = 5; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length < 5) continue;
    const [fechaRaw, asiento, concepto, debe, haber] = row;
    if (!fechaRaw || concepto === 'TOTAL MES') continue;
    const partes = fechaRaw.split('/');
    const fecha = new Date(parseInt(partes[2]), parseInt(partes[1]) - 1, parseInt(partes[0]));
    out.push({
      fecha,
      asiento: parseInt(asiento),
      concepto: (concepto || '').trim().toUpperCase(),
      debe: parseFloat(debe) || 0,
      haber: parseFloat(haber) || 0
    });
  }
  return out;
}

// ─── FIFO MATCH (genérico) ────────────────────────────────────────────
function fifoMatch(transacciones, lotSide, paySide, windowStart, windowEnd) {
  const porConcepto = {};
  transacciones.forEach(t => {
    if (!porConcepto[t.concepto]) porConcepto[t.concepto] = [];
    porConcepto[t.concepto].push(t);
  });

  const matches = [];
  let pendientes = 0;
  let noAtribuible = 0;

  for (const concepto in porConcepto) {
    const txs = porConcepto[concepto].sort((a, b) => a.fecha - b.fecha || a.asiento - b.asiento);
    const cola = [];

    for (const t of txs) {
      const loteMonto = t[lotSide];
      const pagoMonto = t[paySide];

      if (loteMonto > 0) {
        cola.push([t.fecha, loteMonto, t.asiento]);
      }

      if (pagoMonto > 0) {
        let restante = pagoMonto;
        while (restante > 0.005 && cola.length) {
          const [fechaLote, montoLote, asientoLote] = cola[0];
          const tomado = Math.min(montoLote, restante);
          matches.push({
            concepto: concepto,
            fechaLote: fechaLote,
            fechaPago: t.fecha,
            monto: tomado,
            asientoPago: t.asiento,
            dias: Math.floor((t.fecha - fechaLote) / (1000 * 60 * 60 * 24))
          });
          cola[0][1] -= tomado;
          restante -= tomado;
          if (cola[0][1] <= 0.005) cola.shift();
        }
        if (restante > 0.005) noAtribuible += restante;
      }
    }

    for (const [fechaLote, montoLote] of cola) {
      if (fechaLote >= windowStart && fechaLote <= windowEnd) {
        pendientes += montoLote;
      }
    }
  }

  return { matches, pendientes, noAtribuible };
}

// ─── SAME-DAY THEN FIFO (para Deudores) ──────────────────────────────
function sameDayThenFifoMatch(transacciones, lotSide, paySide, windowStart, windowEnd) {
  const porConcepto = {};
  transacciones.forEach(t => {
    if (!porConcepto[t.concepto]) porConcepto[t.concepto] = [];
    porConcepto[t.concepto].push(t);
  });

  const matches = [];
  let pendientes = 0;
  let noAtribuible = 0;

  for (const concepto in porConcepto) {
    const txs = porConcepto[concepto].sort((a, b) => a.fecha - b.fecha || a.asiento - b.asiento);

    const porFecha = {};
    for (const t of txs) {
      const d = t.fecha.getTime();
      if (!porFecha[d]) porFecha[d] = { debe: 0, haber: 0, asientoPago: null };
      porFecha[d][lotSide] += t[lotSide];
      if (t[paySide] > 0) {
        porFecha[d][paySide] += t[paySide];
        porFecha[d].asientoPago = t.asiento;
      }
    }

    const fechas = Object.keys(porFecha).map(Number).sort((a, b) => a - b);
    const cola = [];

    for (const ts of fechas) {
      const dia = porFecha[ts];
      const fecha = new Date(ts);
      const loteDia = dia[lotSide];
      const pagoDia = dia[paySide];
      const neteado = Math.min(loteDia, pagoDia);

      if (neteado > 0.005) {
        matches.push({
          concepto: concepto,
          fechaLote: fecha,
          fechaPago: fecha,
          monto: neteado,
          asientoPago: dia.asientoPago,
          dias: 0
        });
      }

      const excedenteLote = loteDia - neteado;
      const excedentePago = pagoDia - neteado;

      if (excedenteLote > 0.005) {
        cola.push([fecha, excedenteLote]);
      }

      if (excedentePago > 0.005) {
        let restante = excedentePago;
        while (restante > 0.005 && cola.length) {
          const [fechaLote, montoLote] = cola[0];
          const tomado = Math.min(montoLote, restante);
          matches.push({
            concepto: concepto,
            fechaLote: fechaLote,
            fechaPago: fecha,
            monto: tomado,
            asientoPago: dia.asientoPago,
            dias: Math.floor((fecha - fechaLote) / (1000 * 60 * 60 * 24))
          });
          cola[0][1] -= tomado;
          restante -= tomado;
          if (cola[0][1] <= 0.005) cola.shift();
        }
        if (restante > 0.005) noAtribuible += restante;
      }
    }

    for (const [fechaLote, montoLote] of cola) {
      if (fechaLote >= windowStart && fechaLote <= windowEnd) {
        pendientes += montoLote;
      }
    }
  }

  return { matches, pendientes, noAtribuible };
}

function analizarMes(mes, workbook, siguienteWorkbook) {
  const mesNum = {Enero:1,Febrero:2,Marzo:3,Abril:4,Mayo:5,Junio:6,Julio:7,Agosto:8}[mes];
  const start = new Date(2026, mesNum - 1, 1);
  const end = new Date(2026, mesNum, 0);

  const deu = leerHojaMayor(workbook, '11201 Deudores por Ventas');
  const deuSiguiente = siguienteWorkbook ? leerHojaMayor(siguienteWorkbook, '11201 Deudores por Ventas') : [];
  const deuTodo = deu.concat(deuSiguiente);

  const prov = leerHojaMayor(workbook, '21101 Proveedores');
  const provSiguiente = siguienteWorkbook ? leerHojaMayor(siguienteWorkbook, '21101 Proveedores') : [];
  const provTodo = prov.concat(provSiguiente);

  const caja = leerHojaMayor(workbook, '11101 Caja');
  const banco = leerHojaMayor(workbook, '11102 Banco Macro Cta. Cte.');
  const asientosCaja = new Set(caja.map(t => t.asiento));
  const asientosBanco = new Set(banco.map(t => t.asiento));

  const resDeu = sameDayThenFifoMatch(deuTodo, 'debe', 'haber', start, end);
  const matchesDeu = resDeu.matches.filter(m => m.fechaLote >= start && m.fechaLote <= end);

  const totalVendido = deu.reduce((s, t) => s + t.debe, 0);
  const totalMatcheado = matchesDeu.reduce((s, m) => s + m.monto, 0);
  const mismoDia = matchesDeu.filter(m => m.dias === 0);
  const conAtraso = matchesDeu.filter(m => m.dias > 0);
  const totalMismoDia = mismoDia.reduce((s, m) => s + m.monto, 0);
  const totalAtraso = conAtraso.reduce((s, m) => s + m.monto, 0);
  const diasPromCobranza = totalAtraso > 0 ? conAtraso.reduce((s, m) => s + m.dias * m.monto, 0) / totalAtraso : null;

  const nVentas = deu.filter(t => t.debe > 0).length;
  const nClientes = new Set(deu.filter(t => t.debe > 0).map(t => t.concepto)).size;

  const resProv = fifoMatch(provTodo, 'haber', 'debe', start, end);
  const matchesProv = resProv.matches.filter(m => m.fechaLote >= start && m.fechaLote <= end);

  const totalComprado = prov.reduce((s, t) => s + t.haber, 0);
  const totalPmatcheado = matchesProv.reduce((s, m) => s + m.monto, 0);
  const diasPromPago = totalPmatcheado > 0 ? matchesProv.reduce((s, m) => s + m.dias * m.monto, 0) / totalPmatcheado : null;

  const nCompras = prov.filter(t => t.haber > 0).length;
  const nProveedores = new Set(prov.filter(t => t.haber > 0).map(t => t.concepto)).size;

  const sueldosTotal = prov.filter(t => t.concepto === 'SUELDOS').reduce((s, t) => s + t.debe, 0);

  function distribuirVia(txs, campo) {
    const via = { Caja: 0, Banco: 0, Otro: 0 };
    for (const t of txs) {
      if (t[campo] > 0) {
        if (asientosCaja.has(t.asiento)) via.Caja += t[campo];
        else if (asientosBanco.has(t.asiento)) via.Banco += t[campo];
        else via.Otro += t[campo];
      }
    }
    return via;
  }
  const viaCobros = distribuirVia(deu, 'haber');
  const viaPagos = distribuirVia(prov, 'debe');

  // --- Detalle por cliente ---
  const detalleClientes = {};
  for (const t of deu) {
    if (t.debe > 0) {
      if (!detalleClientes[t.concepto]) {
        detalleClientes[t.concepto] = { ventas: 0, mismoDia: 0, conAtraso: 0, diasPonderado: 0 };
      }
      detalleClientes[t.concepto].ventas += t.debe;
    }
  }
  for (const m of matchesDeu) {
    const c = detalleClientes[m.concepto];
    if (!c) continue;
    if (m.dias === 0) c.mismoDia += m.monto;
    else {
      c.conAtraso += m.monto;
      c.diasPonderado += m.monto * m.dias;
    }
  }
  const detalleClientesArray = Object.keys(detalleClientes).map(cliente => {
    const d = detalleClientes[cliente];
    const pendiente = d.ventas - d.mismoDia - d.conAtraso;
    return {
      cliente,
      nVentas: deu.filter(t => t.concepto === cliente && t.debe > 0).length,
      montoVendido: d.ventas,
      mismoDia: d.mismoDia,
      conAtraso: d.conAtraso,
      diasPromedio: d.conAtraso > 0 ? d.diasPonderado / d.conAtraso : null,
      pendiente
    };
  });

  // --- Detalle por proveedor ---
  const detalleProveedores = {};
  for (const t of prov) {
    if (t.haber > 0) {
      if (!detalleProveedores[t.concepto]) {
        detalleProveedores[t.concepto] = { compras: 0, pagado: 0, diasPonderado: 0 };
      }
      detalleProveedores[t.concepto].compras += t.haber;
    }
  }
  for (const m of matchesProv) {
    const p = detalleProveedores[m.concepto];
    if (!p) continue;
    p.pagado += m.monto;
    p.diasPonderado += m.monto * m.dias;
  }
  const detalleProveedoresArray = Object.keys(detalleProveedores).map(proveedor => {
    const d = detalleProveedores[proveedor];
    const pendiente = d.compras - d.pagado;
    return {
      proveedor,
      nCompras: prov.filter(t => t.concepto === proveedor && t.haber > 0).length,
      montoComprado: d.compras,
      pagado: d.pagado,
      diasPromedio: d.pagado > 0 ? d.diasPonderado / d.pagado : null,
      pendiente
    };
  });

  return {
    mes,
    totalVendido,
    nVentas,
    nClientes,
    totalMismoDia,
    totalAtraso,
    pctMismoDia: totalMatcheado > 0 ? (totalMismoDia / totalMatcheado * 100) : null,
    diasPromCobranza,
    pendienteCobro: resDeu.pendientes,
    totalComprado,
    nCompras,
    nProveedores,
    diasPromPago,
    pendientePago: resProv.pendientes,
    sueldosTotal,
    viaCobros,
    viaPagos,
    detalleClientes: detalleClientesArray,
    detalleProveedores: detalleProveedoresArray
  };
}

let _finResultados = [];
let _avisosMayores = [];

const _ALIAS_MESES = { 'Setiembre': 'Septiembre' };

// Detecta el mes en el nombre del archivo como PALABRA SUELTA.
// Antes se usaba name.includes(mes) y "Lila_Mayores_Junio_2026.xlsx"
// daba "Mayo" (porque "Mayores" contiene "Mayo") → junio en adelante
// se guardaban como mayo. Ahora "Mayo" tiene que estar separado por
// _, espacio, guion, punto, etc.
function _mesDeArchivo(nombre, meses){
  for (const m of meses) {
    const rx = new RegExp('(^|[^a-záéíóúñ])' + m + '(?![a-záéíóúñ])', 'i');
    if (rx.test(nombre)) return m;
  }
  // Alias (Setiembre → Septiembre)
  for (const [alias, real] of Object.entries(_ALIAS_MESES)) {
    const rx = new RegExp('(^|[^a-záéíóúñ])' + alias + '(?![a-záéíóúñ])', 'i');
    if (rx.test(nombre)) return real;
  }
  return undefined;
}

// ─── IMPORTAR MAYORES Y GUARDAR PLAZOS REALES ────────────────────────
async function importarMayores() {
  const fileInput = document.getElementById('fin-file');
  const resultadosDiv = document.getElementById('fin-resultados');
  const btn = document.getElementById('btn-importar-mayores');

  if (!fileInput.files.length) {
    _setImportStatus('fin-status', 'warn', 'Seleccioná al menos un archivo.');
    return;
  }

  if (!_clientes || !_clientes.length) {
    _setImportStatus('fin-status', 'loading', 'Cargando clientes...');
    await cargarClientes();
  }
  if (!_proveedores || !_proveedores.length) {
    _setImportStatus('fin-status', 'loading', 'Cargando proveedores...');
    await cargarProveedores();
  }

  _setImportStatus('fin-status', 'loading', 'Procesando archivos de Mayores... <b>No cierres esta pantalla</b>.');
  _bloquearBoton(btn, true, '⏳ Procesando...');
  resultadosDiv.innerHTML = '';

  const files = Array.from(fileInput.files);
  const resultados = [];
  _avisosMayores = [];
  const ordenMeses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  files.sort((a, b) => {
    const ma = ordenMeses.indexOf(_mesDeArchivo(a.name, ordenMeses));
    const mb = ordenMeses.indexOf(_mesDeArchivo(b.name, ordenMeses));
    return ma - mb;
  });

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const mes = _mesDeArchivo(file.name, ordenMeses);
      if (!mes) {
        _setImportStatus('fin-status', 'warn', `⚠️ No se pudo detectar el mes en el archivo: ${file.name}`);
        continue;
      }

      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });

      const idx = ordenMeses.indexOf(mes);
      const mesNum = idx + 1;
      const periodo = String(mesNum).padStart(2, '0') + '-2026';

      const siguiente = (idx + 1 < ordenMeses.length) ? ordenMeses[idx + 1] : null;
      let siguienteWorkbook = null;
      if (siguiente) {
        const nextFile = files.find(f => _mesDeArchivo(f.name, ordenMeses) === siguiente);
        if (nextFile) {
          const nextData = await nextFile.arrayBuffer();
          siguienteWorkbook = XLSX.read(nextData, { type: 'array' });
        }
      }

      const resultado = analizarMes(mes, workbook, siguienteWorkbook);
      resultado.mes = mes;
      resultados.push(resultado);
      _setImportStatus('fin-status', 'loading', `Procesando... ✅ ${mes} listo. No cierres esta pantalla.`);

      // ─── GUARDAR PLAZOS REALES EN SUPABASE ──────────────────────────

      // 1. Plazos por cliente
      if (resultado.detalleClientes && resultado.detalleClientes.length) {
        for (const item of resultado.detalleClientes) {
          const nombreCliente = item.cliente.trim().toUpperCase();
          const cliente = _clientes.find(c => c.nombre.trim().toUpperCase() === nombreCliente);
          if (cliente) {
            await sb.from('plazos_clientes').upsert({
              cliente_id: cliente.id,
              periodo: periodo,
              plazo_real_promedio: item.diasPromedio,
              monto_involucrado: item.montoVendido,
              n_ventas: item.nVentas,
              fecha_actualizacion: new Date().toISOString()
            }, { onConflict: 'cliente_id,periodo' });
          } else {
            console.warn(`⚠️ Cliente no encontrado en base local: ${item.cliente}`);
          }
        }
      }

      // 2. Plazos por proveedor
      if (resultado.detalleProveedores && resultado.detalleProveedores.length) {
        for (const item of resultado.detalleProveedores) {
          const nombreProv = item.proveedor.trim().toUpperCase();
          const proveedor = _proveedores.find(p => p.nombre.trim().toUpperCase() === nombreProv);
          if (proveedor) {
            await sb.from('plazos_proveedores').upsert({
              proveedor_id: proveedor.id,
              periodo: periodo,
              plazo_real_promedio: item.diasPromedio,
              monto_involucrado: item.montoComprado,
              n_compras: item.nCompras,
              fecha_actualizacion: new Date().toISOString()
            }, { onConflict: 'proveedor_id,periodo' });
          } else {
            console.warn(`⚠️ Proveedor no encontrado en base local: ${item.proveedor}`);
          }
        }
      }

      // ─── GUARDAR MOVIMIENTOS DE MAYORES ──────────────────────
      // Limpiar movimientos viejos del mismo período
      await sb.from('movimientos_mayores').delete().eq('periodo', periodo);

      const hojasCuenta = _hojasCuentaMayor(workbook);
      const codigosPresentes = new Set(hojasCuenta.map(h => String(h).trim().slice(0,5)));
      const faltan = Object.entries(CUENTAS_MAYORES_OBLIGATORIAS)
        .filter(([cod]) => !codigosPresentes.has(cod))
        .map(([cod, nom]) => `${cod} ${nom}`);
      if (faltan.length) _avisosMayores.push(`${mes}: faltan ${faltan.join(', ')}`);

      const movimientos = [];
      // Contador de línea por (cuenta|fecha|asiento|concepto). Reinicia en
      // cada import y por hoja (la clave incluye la cuenta). Permite que
      // varias líneas reales compartan los mismos 4 valores, como el caso
      // 40100 Lácteos (una línea por producto vendido, mismo asiento).
      const contadores = {};
      for (const cuenta of hojasCuenta) {
        const txs = leerHojaMayor(workbook, cuenta);
        for (const t of txs) {
          const fecha = t.fecha.toISOString().split('T')[0];
          const clave = cuenta + '|' + fecha + '|' + t.asiento + '|' + t.concepto;
          contadores[clave] = (contadores[clave] || 0) + 1;
          movimientos.push({
            cuenta: cuenta,
            fecha: fecha,
            asiento: t.asiento,
            concepto: t.concepto,
            debe: t.debe,
            haber: t.haber,
            periodo: periodo,
            linea_detalle: contadores[clave]
          });
        }
      }
      if (movimientos.length) {
        const batchSize = 500;
        let guardados = 0;
        for (let j = 0; j < movimientos.length; j += batchSize) {
          const batch = movimientos.slice(j, j + batchSize);
          const { error } = await sb.from('movimientos_mayores').insert(batch);
          if (!error) {
            guardados += batch.length;
            continue;
          }
          // El batch falló entero (por ejemplo por una constraint). Reintentar
          // fila por fila así se pierden solo las que efectivamente fallan,
          // no las 500 del batch. Así una hoja entera no desaparece por un
          // problema puntual de una fila.
          console.warn(`⚠️ Batch de ${batch.length} falló, reintentando de a uno:`, error.message);
          const fallidas = [];
          for (const fila of batch) {
            const { error: e2 } = await sb.from('movimientos_mayores').insert(fila);
            if (!e2) guardados++;
            else { fallidas.push(fila); console.error(`❌ Fila rechazada:`, fila, e2.message); }
          }
          if (fallidas.length) {
            _avisosMayores.push(`${mes}: ${fallidas.length} fila(s) rechazada(s) en ${fallidas[0].cuenta}`);
          }
        }
        console.log(`✅ ${guardados}/${movimientos.length} movimientos guardados para ${periodo}`);
        if (guardados < movimientos.length) {
          _avisosMayores.push(`${mes}: ${movimientos.length - guardados} de ${movimientos.length} movimientos NO se guardaron — revisar consola`);
        }
      }

    } // fin for

    if (!resultados.length) {
      _setImportStatus('fin-status', 'err', 'No se pudo procesar ningún archivo.');
      return;
    }

    _finResultados = resultados;
    if (typeof _fonCache !== 'undefined') _fonCache = null; // Fondos: recargar con los meses nuevos
    renderResultadosFinancieros(resultados);
    if (_avisosMayores.length) {
      _setImportStatus('fin-status', 'warn',
        `${resultados.length} mes(es) procesados, pero revisá:<br>• ` + _avisosMayores.map(esc).join('<br>• ') +
        '<br><span style="font-size:12px">Sacá de nuevo ese mayor en FoxPro con todas las cuentas y volvé a subirlo: el mes se reemplaza completo.</span>');
    } else {
      _setImportStatus('fin-status', 'ok',
        `${resultados.length} mes(es) procesados y guardados en la base de datos, con todas las cuentas.`);
    }
  } catch (error) {
    console.error('❌ Error al procesar archivos:', error);
    _setImportStatus('fin-status', 'err', 'Error: ' + error.message);
  } finally {
    _bloquearBoton(btn, false);
  }
}


function limpiarFinanciero() {
  document.getElementById('fin-file').value = '';
  document.getElementById('fin-status').textContent = '';
  document.getElementById('fin-resultados').innerHTML = '';
  _finResultados = [];
}

function renderResultadosFinancieros(resultados) {
  const el = document.getElementById('fin-resultados');
  if (!el) return;

  let html = '';
  for (const r of resultados) {
    const fmt = n => '$' + (n || 0).toLocaleString('es-AR');
    const pct = (v) => v !== null ? v.toFixed(1) + '%' : '—';
    const dias = (v) => v !== null ? v.toFixed(1) + ' días' : '—';

    html += `
      <div class="card" style="margin-bottom:16px;">
        <div style="font-weight:700;font-size:16px;color:var(--PD);margin-bottom:8px;">📅 ${r.mes} 2026</div>
        <div class="g2" style="margin-bottom:12px;">
          <div style="background:var(--PL);border-radius:8px;padding:12px;">
            <div style="font-size:11px;color:var(--txt2);">Ventas</div>
            <div style="font-size:18px;font-weight:700;">${fmt(r.totalVendido)}</div>
            <div style="font-size:11px;color:var(--txt2);">${r.nVentas} ventas · ${r.nClientes} clientes</div>
            <div style="font-size:11px;color:var(--txt2);">Mismo día: ${fmt(r.totalMismoDia)} (${pct(r.pctMismoDia)})</div>
            <div style="font-size:11px;color:var(--txt2);">Con atraso: ${fmt(r.totalAtraso)}</div>
            <div style="font-size:12px;font-weight:600;color:var(--P);">Prom. cobranza: ${dias(r.diasPromCobranza)}</div>
            <div style="font-size:11px;color:var(--D);">Pendiente: ${fmt(r.pendienteCobro)}</div>
          </div>
          <div style="background:var(--bg2);border-radius:8px;padding:12px;">
            <div style="font-size:11px;color:var(--txt2);">Compras</div>
            <div style="font-size:18px;font-weight:700;">${fmt(r.totalComprado)}</div>
            <div style="font-size:11px;color:var(--txt2);">${r.nCompras} compras · ${r.nProveedores} proveedores</div>
            <div style="font-size:12px;font-weight:600;color:var(--D);">Prom. pago: ${dias(r.diasPromPago)}</div>
            <div style="font-size:11px;color:var(--D);">Pendiente: ${fmt(r.pendientePago)}</div>
            ${r.sueldosTotal > 0 ? `<div style="font-size:11px;color:var(--txt2);">Sueldos: ${fmt(r.sueldosTotal)}</div>` : ''}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:12px;">
          <div>
            <div style="font-weight:600;color:var(--txt2);margin-bottom:4px;">💵 Cobros por vía</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <span style="background:var(--PL);padding:4px 10px;border-radius:6px;">Caja: ${fmt(r.viaCobros.Caja)}</span>
              <span style="background:var(--AL);padding:4px 10px;border-radius:6px;">Banco: ${fmt(r.viaCobros.Banco)}</span>
              <span style="background:var(--bg2);padding:4px 10px;border-radius:6px;">Otro: ${fmt(r.viaCobros.Otro)}</span>
            </div>
          </div>
          <div>
            <div style="font-weight:600;color:var(--txt2);margin-bottom:4px;">💸 Pagos por vía</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <span style="background:var(--PL);padding:4px 10px;border-radius:6px;">Caja: ${fmt(r.viaPagos.Caja)}</span>
              <span style="background:var(--AL);padding:4px 10px;border-radius:6px;">Banco: ${fmt(r.viaPagos.Banco)}</span>
              <span style="background:var(--bg2);padding:4px 10px;border-radius:6px;">Otro: ${fmt(r.viaPagos.Otro)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  el.innerHTML = html;
}

async function cargarPeriodosPlazos() {
  const sel = document.getElementById('plz-periodo');
  if (!sel) return;
  const periodos = new Set();
  // Obtener períodos desde plazos_clientes y plazos_proveedores
  const [resC, resP] = await Promise.all([
    sb.from('plazos_clientes').select('periodo'),
    sb.from('plazos_proveedores').select('periodo')
  ]);
  if (resC.data) resC.data.forEach(r => periodos.add(r.periodo));
  if (resP.data) resP.data.forEach(r => periodos.add(r.periodo));
  const sorted = Array.from(periodos).sort((a,b) => a.localeCompare(b));
  const current = sel.value;
  sel.innerHTML = '';
  if (!sorted.length) {
    sel.innerHTML = '<option value="">Sin datos</option>';
    return;
  }
  sorted.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    sel.appendChild(opt);
  });
  if (current && sorted.includes(current)) sel.value = current;
  else sel.value = sorted[sorted.length - 1]; // último período
}

let _plzPg = 1;
const PP_PLZ = 50;

async function renderPlazos() {
  const tipo = document.getElementById('plz-tipo').value;
  const periodo = document.getElementById('plz-periodo').value;
  const q = (document.getElementById('plz-q').value || '').toLowerCase();
  const tolerancia = parseInt(document.getElementById('plz-tolerancia').value) || 20;

  if (!periodo) {
    document.getElementById('plz-tbody').innerHTML = '<tr><td colspan="9"><div class="empty">Seleccioná un período</div></td></tr>';
    document.getElementById('plz-resumen').innerHTML = '';
    return;
  }

  // 1. Obtener plazos reales (igual que antes)
  let plazosReales = [];
  if (tipo === 'clientes') {
    const { data } = await sb.from('plazos_clientes').select('*').eq('periodo', periodo);
    plazosReales = data || [];
  } else {
    const { data } = await sb.from('plazos_proveedores').select('*').eq('periodo', periodo);
    plazosReales = data || [];
  }

  // 2. Obtener movimientos para distribuir por vía
  const cuentaMov = tipo === 'clientes' ? '11201 Deudores por Ventas' : '21101 Proveedores';
  const campoMonto = tipo === 'clientes' ? 'haber' : 'debe';
  
  const [movRes, cajaRes, bancoRes] = await Promise.all([
    sb.from('movimientos_mayores').select('concepto, asiento, ' + campoMonto).eq('periodo', periodo).eq('cuenta', cuentaMov),
    sb.from('movimientos_mayores').select('asiento').eq('periodo', periodo).eq('cuenta', '11101 Caja'),
    sb.from('movimientos_mayores').select('asiento').eq('periodo', periodo).eq('cuenta', '11102 Banco Macro Cta. Cte.')
  ]);

  const movimientos = movRes.data || [];
  const asientosCaja = new Set((cajaRes.data || []).map(r => r.asiento));
  const asientosBanco = new Set((bancoRes.data || []).map(r => r.asiento));

  // Agrupar por concepto (nombre del cliente/proveedor)
  const viaMap = {};
  for (const row of movimientos) {
    const concepto = (row.concepto || '').trim().toUpperCase();
    if (!concepto) continue;
    if (!viaMap[concepto]) viaMap[concepto] = { caja: 0, banco: 0, otro: 0 };
    const monto = row[campoMonto] || 0;
    if (monto <= 0) continue;
    if (asientosCaja.has(row.asiento)) viaMap[concepto].caja += monto;
    else if (asientosBanco.has(row.asiento)) viaMap[concepto].banco += monto;
    else viaMap[concepto].otro += monto;
  }

  // 3. Construir datos (plazos pactados + reales + vía)
  let datos = [];
  if (tipo === 'clientes') {
    const clientes = _clientes || [];
    const plazosMap = {};
    plazosReales.forEach(p => plazosMap[p.cliente_id] = p);
    datos = clientes.map(c => {
      const real = plazosMap[c.id];
      const pactado = c.condicion_pago || null;
      const concepto = (c.nombre || '').trim().toUpperCase();
      const via = viaMap[concepto] || { caja: 0, banco: 0, otro: 0 };
      const total = via.caja + via.banco + via.otro;
      return {
        id: c.id,
        nombre: c.nombre,
        pactado: pactado,
        real: real ? real.plazo_real_promedio : null,
        monto: real ? real.monto_involucrado : 0,
        n: real ? real.n_ventas : 0,
        viaCaja: via.caja,
        viaBanco: via.banco,
        viaOtro: via.otro,
        viaTotal: total,
        pctCaja: total > 0 ? (via.caja / total * 100) : 0,
        pctBanco: total > 0 ? (via.banco / total * 100) : 0,
        pctOtro: total > 0 ? (via.otro / total * 100) : 0
      };
    });
  } else {
    const proveedores = _proveedores || [];
    const plazosMap = {};
    plazosReales.forEach(p => plazosMap[p.proveedor_id] = p);
    datos = proveedores.map(p => {
      const real = plazosMap[p.id];
      const pactado = p.plazo_pago_dias || null;
      const concepto = (p.nombre || '').trim().toUpperCase();
      const via = viaMap[concepto] || { caja: 0, banco: 0, otro: 0 };
      const total = via.caja + via.banco + via.otro;
      return {
        id: p.id,
        nombre: p.nombre,
        pactado: pactado,
        real: real ? real.plazo_real_promedio : null,
        monto: real ? real.monto_involucrado : 0,
        n: real ? real.n_compras : 0,
        viaCaja: via.caja,
        viaBanco: via.banco,
        viaOtro: via.otro,
        viaTotal: total,
        pctCaja: total > 0 ? (via.caja / total * 100) : 0,
        pctBanco: total > 0 ? (via.banco / total * 100) : 0,
        pctOtro: total > 0 ? (via.otro / total * 100) : 0
      };
    });
  }

  // 4. Filtrar, calcular diferencia y estado (igual que antes)
  if (q) datos = datos.filter(d => d.nombre.toLowerCase().includes(q));

  datos.forEach(d => {
    if (d.pactado !== null && d.real !== null) {
      d.diferencia = d.real - d.pactado;
      const margen = (tolerancia / 100) * d.pactado;
      if (d.diferencia <= 0) d.estado = 'verde';
      else if (d.diferencia <= margen) d.estado = 'amarillo';
      else d.estado = 'rojo';
    } else if (d.real !== null) {
      d.diferencia = null;
      d.estado = 'gris';
    } else {
      d.diferencia = null;
      d.estado = 'sin_datos';
    }
  });

  datos.sort((a, b) => a.nombre.localeCompare(b.nombre));

  // 5. Resumen
  const conDatos = datos.filter(d => d.real !== null);
  const totalMonto = conDatos.reduce((s, d) => s + d.monto, 0);
  const verde = conDatos.filter(d => d.estado === 'verde');
  const amarillo = conDatos.filter(d => d.estado === 'amarillo');
  const rojo = conDatos.filter(d => d.estado === 'rojo');
  const sinPactado = conDatos.filter(d => d.estado === 'gris');

  document.getElementById('plz-resumen').innerHTML = `
    <span><b>${conDatos.length}</b> con plazo real</span>
    <span style="color:var(--P);">✅ ${verde.length} cumplen</span>
    <span style="color:var(--W);">⚠️ ${amarillo.length} se pasan un poco</span>
    <span style="color:var(--D);">🔴 ${rojo.length} incumplen</span>
    <span style="color:var(--txt2);">⬜ ${sinPactado.length} sin pactado</span>
    <span><b>Monto total:</b> ${fmt(totalMonto)}</span>
  `;

  // 6. Paginación y renderizado (con nuevas columnas)
  const total = datos.length;
  const sl = datos.slice((_plzPg - 1) * PP_PLZ, _plzPg * PP_PLZ);
  const tbody = document.getElementById('plz-tbody');
  if (!sl.length) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty">Sin resultados</div></td></tr>';
    pag('plz-pg', 0, 1, p => {});
    return;
  }

  const estadoBadge = (estado) => {
    const map = {
      'verde': '<span class="b bP">✅ Cumple</span>',
      'amarillo': '<span class="b bW">⚠️ Se pasa un poco</span>',
      'rojo': '<span class="b bD">🔴 Incumple</span>',
      'gris': '<span class="b" style="background:var(--bg2);color:var(--txt2);">⬜ Sin pactado</span>',
      'sin_datos': '<span class="b" style="background:var(--bg2);color:var(--txt2);">—</span>'
    };
    return map[estado] || map.sin_datos;
  };

  // Función para mostrar el indicador de vía
  const viaBadge = (pct) => {
    if (pct <= 0) return '—';
    const color = pct > 50 ? 'var(--P)' : 'var(--txt2)';
    return `<span style="font-weight:600;color:${color};">${pct.toFixed(0)}%</span>`;
  };

  tbody.innerHTML = sl.map(d => `
    <tr>
      <td style="font-weight:500;">${esc(d.nombre)}</td>
      <td style="text-align:center;">${d.pactado !== null ? d.pactado + ' días' : '—'}</td>
      <td style="text-align:center; font-weight:600;">${d.real !== null ? d.real.toFixed(1) + ' días' : '—'}</td>
      <td style="text-align:center; font-weight:600; color:${d.diferencia !== null ? (d.diferencia > 0 ? 'var(--D)' : 'var(--P)') : 'var(--txt2)'}">
        ${d.diferencia !== null ? (d.diferencia > 0 ? '+' : '') + d.diferencia.toFixed(1) + 'd' : '—'}
      </td>
      <td style="text-align:center;">${estadoBadge(d.estado)}</td>
      <td style="text-align:right; font-weight:600;">${d.monto > 0 ? fmt(d.monto) : '—'}</td>
      <td style="text-align:center;">${viaBadge(d.pctCaja)}</td>
      <td style="text-align:center;">${viaBadge(d.pctBanco)}</td>
      <td style="text-align:center;">${viaBadge(d.pctOtro)}</td>
    </tr>
  `).join('');

  pag('plz-pg', total, _plzPg, p => { _plzPg = p; renderPlazos(); });
}

function exportarPlazosCSV() {
  const tipo = document.getElementById('plz-tipo').value;
  const periodo = document.getElementById('plz-periodo').value;
  const tbody = document.getElementById('plz-tbody');
  if (!tbody || !tbody.querySelector('tr')) {
    alert('No hay datos para exportar.');
    return;
  }
  // Recolectar datos de la tabla
  const rows = [];
  const headers = ['Nombre', 'Plazo pactado', 'Plazo real', 'Diferencia', 'Estado', 'Monto involucrado'];
  const trs = tbody.querySelectorAll('tr');
  for (const tr of trs) {
    const cells = tr.querySelectorAll('td');
    if (cells.length < 6) continue;
    const nombre = cells[0].textContent.trim();
    const pactado = cells[1].textContent.trim();
    const real = cells[2].textContent.trim();
    const diff = cells[3].textContent.trim();
    const estado = cells[4].textContent.trim();
    const monto = cells[5].textContent.trim();
    rows.push([nombre, pactado, real, diff, estado, monto]);
  }
  if (!rows.length) { alert('Sin datos'); return; }
  const BOM = '\uFEFF';
  const csv = BOM + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `plazos_${tipo}_${periodo}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function cargarPeriodosCalce() {
  const sel = document.getElementById('calce-periodo');
  if (!sel) return;
  const periodos = new Set();
  const [resC, resP] = await Promise.all([
    sb.from('plazos_clientes').select('periodo'),
    sb.from('plazos_proveedores').select('periodo')
  ]);
  if (resC.data) resC.data.forEach(r => periodos.add(r.periodo));
  if (resP.data) resP.data.forEach(r => periodos.add(r.periodo));
  const sorted = Array.from(periodos).sort((a,b) => a.localeCompare(b));
  const current = sel.value;
  sel.innerHTML = '';
  if (!sorted.length) {
    sel.innerHTML = '<option value="">Sin datos</option>';
    return;
  }
  sorted.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    sel.appendChild(opt);
  });
  if (current && sorted.includes(current)) sel.value = current;
  else if (sorted.length) sel.value = sorted[sorted.length - 1];
}

async function renderCalcePlazos() {
  const periodo = document.getElementById('calce-periodo').value;
  const el = document.getElementById('calce-resultados');
  if (!periodo) {
    el.innerHTML = '<div class="empty">Seleccioná un período</div>';
    return;
  }

  // 1. Obtener plazos reales por cliente
  const { data: clientesReal } = await sb.from('plazos_clientes')
    .select('cliente_id, plazo_real_promedio, monto_involucrado')
    .eq('periodo', periodo);

  // 2. Obtener plazos reales por proveedor
  const { data: proveedoresReal } = await sb.from('plazos_proveedores')
    .select('proveedor_id, plazo_real_promedio, monto_involucrado')
    .eq('periodo', periodo);

  // 3. Calcular ponderados reales
  const totalMontoClientes = (clientesReal || []).reduce((s, r) => s + r.monto_involucrado, 0);
  const totalMontoProveedores = (proveedoresReal || []).reduce((s, r) => s + r.monto_involucrado, 0);
  const plazoRealClientes = totalMontoClientes > 0
    ? (clientesReal || []).reduce((s, r) => s + r.plazo_real_promedio * r.monto_involucrado, 0) / totalMontoClientes
    : null;
  const plazoRealProveedores = totalMontoProveedores > 0
    ? (proveedoresReal || []).reduce((s, r) => s + r.plazo_real_promedio * r.monto_involucrado, 0) / totalMontoProveedores
    : null;
  const balanceReal = (plazoRealClientes !== null && plazoRealProveedores !== null)
    ? plazoRealProveedores - plazoRealClientes
    : null;

  // 4. Calcular plazos pactados ponderados
  const clientes = _clientes || [];
  const proveedores = _proveedores || [];
  const pactadoClientes = clientes.reduce((s, c) => s + (c.condicion_pago || 0), 0) / (clientes.length || 1);
  const pactadoProveedores = proveedores.reduce((s, p) => s + (p.plazo_pago_dias || 0), 0) / (proveedores.length || 1);
  const balancePactado = pactadoProveedores - pactadoClientes;

  // 5. Construir HTML
  const fmt = n => '$' + (n || 0).toLocaleString('es-AR');
  const dias = (v) => v !== null ? v.toFixed(1) + ' días' : '—';
  const badgeBalance = (v) => {
    if (v === null) return '—';
    if (v > 0) return `<span style="color:var(--P);font-weight:700;">✅ +${v.toFixed(1)} días</span>`;
    if (v < 0) return `<span style="color:var(--D);font-weight:700;">⚠️ ${v.toFixed(1)} días</span>`;
    return `<span style="color:var(--txt2);">0 días</span>`;
  };

  el.innerHTML = `
    <div class="g2" style="margin-bottom:12px;">
      <!-- Calce REAL -->
      <div class="card" style="padding:14px;">
        <div style="font-weight:700; font-size:14px; color:var(--PD); margin-bottom:10px;">📈 Calce REAL</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--PL); border-radius:8px; padding:10px; text-align:center;">
            <div style="font-size:11px; color:var(--txt2);">Clientes (cobro)</div>
            <div style="font-size:20px; font-weight:700; color:var(--P);">${dias(plazoRealClientes)}</div>
            <div style="font-size:11px; color:var(--txt2);">Monto: ${fmt(totalMontoClientes)}</div>
          </div>
          <div style="background:var(--DL); border-radius:8px; padding:10px; text-align:center;">
            <div style="font-size:11px; color:var(--txt2);">Proveedores (pago)</div>
            <div style="font-size:20px; font-weight:700; color:var(--D);">${dias(plazoRealProveedores)}</div>
            <div style="font-size:11px; color:var(--txt2);">Monto: ${fmt(totalMontoProveedores)}</div>
          </div>
        </div>
        <div style="margin-top:10px; text-align:center; border-top:1px solid var(--brd); padding-top:8px;">
          <span style="font-size:13px; font-weight:600;">Balance neto (pago − cobro):</span>
          <span style="font-size:18px; margin-left:8px;">${badgeBalance(balanceReal)}</span>
          <div style="font-size:11px; color:var(--txt2); margin-top:4px;">
            ${balanceReal !== null && balanceReal > 0
              ? '✅ Proveedores te financian ' + balanceReal.toFixed(1) + ' días'
              : balanceReal !== null && balanceReal < 0
              ? '⚠️ Estás financiando a tus clientes ' + Math.abs(balanceReal).toFixed(1) + ' días'
              : 'Sin datos suficientes'}
          </div>
        </div>
      </div>

      <!-- Calce PACTADO -->
      <div class="card" style="padding:14px;">
        <div style="font-weight:700; font-size:14px; color:var(--PD); margin-bottom:10px;">📋 Calce PACTADO</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
          <div style="background:var(--PL); border-radius:8px; padding:10px; text-align:center;">
            <div style="font-size:11px; color:var(--txt2);">Clientes (cobro)</div>
            <div style="font-size:20px; font-weight:700; color:var(--P);">${dias(pactadoClientes)}</div>
            <div style="font-size:11px; color:var(--txt2);">Promedio simple</div>
          </div>
          <div style="background:var(--DL); border-radius:8px; padding:10px; text-align:center;">
            <div style="font-size:11px; color:var(--txt2);">Proveedores (pago)</div>
            <div style="font-size:20px; font-weight:700; color:var(--D);">${dias(pactadoProveedores)}</div>
            <div style="font-size:11px; color:var(--txt2);">Promedio simple</div>
          </div>
        </div>
        <div style="margin-top:10px; text-align:center; border-top:1px solid var(--brd); padding-top:8px;">
          <span style="font-size:13px; font-weight:600;">Balance neto (pago − cobro):</span>
          <span style="font-size:18px; margin-left:8px;">${badgeBalance(balancePactado)}</span>
          <div style="font-size:11px; color:var(--txt2); margin-top:4px;">
            ${balancePactado > 0
              ? '✅ Acordado: proveedores te financian ' + balancePactado.toFixed(1) + ' días'
              : balancePactado < 0
              ? '⚠️ Acordado: estás financiando clientes ' + Math.abs(balancePactado).toFixed(1) + ' días'
              : 'Equilibrio pactado'}
          </div>
        </div>
      </div>
    </div>

    <!-- Comparación real vs pactado -->
    ${(plazoRealClientes !== null && pactadoClientes > 0) ? `
    <div class="card">
      <div style="font-weight:600; font-size:13px; margin-bottom:8px;">🔍 Comparación: Real vs Pactado</div>
      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; font-size:13px;">
        <div>
          <div style="color:var(--txt2); font-size:11px;">Clientes (cobro)</div>
          <div>Pactado: <b>${dias(pactadoClientes)}</b></div>
          <div>Real: <b style="color:${plazoRealClientes !== null && plazoRealClientes > pactadoClientes ? 'var(--D)' : 'var(--P)'};">${dias(plazoRealClientes)}</b></div>
          <div style="font-size:11px; color:${plazoRealClientes !== null ? (plazoRealClientes > pactadoClientes ? 'var(--D)' : 'var(--P)') : 'var(--txt2)'};">
            ${plazoRealClientes !== null ? (plazoRealClientes > pactadoClientes ? '⚠️ Mayor a lo pactado' : '✅ Cumple o mejora') : '—'}
          </div>
        </div>
        <div>
          <div style="color:var(--txt2); font-size:11px;">Proveedores (pago)</div>
          <div>Pactado: <b>${dias(pactadoProveedores)}</b></div>
          <div>Real: <b style="color:${plazoRealProveedores !== null && plazoRealProveedores > pactadoProveedores ? 'var(--D)' : 'var(--P)'};">${dias(plazoRealProveedores)}</b></div>
          <div style="font-size:11px; color:${plazoRealProveedores !== null ? (plazoRealProveedores > pactadoProveedores ? 'var(--D)' : 'var(--P)') : 'var(--txt2)'};">
            ${plazoRealProveedores !== null ? (plazoRealProveedores > pactadoProveedores ? '⚠️ Pagás más tarde de lo acordado' : '✅ Pagás antes o en plazo') : '—'}
          </div>
        </div>
        <div>
          <div style="color:var(--txt2); font-size:11px;">Balance neto</div>
          <div>Pactado: <b>${balancePactado !== null ? balancePactado.toFixed(1) + 'd' : '—'}</b></div>
          <div>Real: <b style="color:${balanceReal !== null ? (balanceReal > 0 ? 'var(--P)' : 'var(--D)') : 'var(--txt2)'};">${balanceReal !== null ? balanceReal.toFixed(1) + 'd' : '—'}</b></div>
          <div style="font-size:11px; color:var(--txt2);">
            ${(balanceReal !== null && balancePactado !== null) ? (balanceReal > balancePactado ? '⬆️ Real mejora el pactado' : balanceReal < balancePactado ? '⬇️ Real empeora el pactado' : '⬌ Coinciden') : '—'}
          </div>
        </div>
      </div>
    </div>
    ` : ''}

    <div style="font-size:11px; color:var(--txt2); margin-top:8px; text-align:right;">
      Datos basados en el período ${periodo}
    </div>
  `;
}

async function cargarPeriodosDescuentosCliente() {
  const sel = document.getElementById('dc-periodo');
  if (!sel) return;
  const { data } = await sb.from('movimientos_mayores').select('periodo');
  const periodos = [...new Set((data || []).map(r => r.periodo))].sort((a,b) => a.localeCompare(b));
  const current = sel.value;
  sel.innerHTML = '';
  if (!periodos.length) {
    sel.innerHTML = '<option value="">Sin datos</option>';
    return;
  }
  periodos.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    sel.appendChild(opt);
  });
  if (current && periodos.includes(current)) sel.value = current;
  else if (periodos.length) sel.value = periodos[periodos.length - 1];
}

let _dcPg = 1;
const PP_DC = 50;

async function renderDescuentosCliente() {
  const periodo = document.getElementById('dc-periodo').value;
  const orden = document.getElementById('dc-orden').value;
  const q = (document.getElementById('dc-q').value || '').toLowerCase();
  const el = document.getElementById('dc-tbody');
  const resumen = document.getElementById('dc-resumen');

  if (!periodo) {
    el.innerHTML = '<tr><td colspan="5"><div class="empty">Seleccioná un período</div></td></tr>';
    resumen.innerHTML = '';
    return;
  }

  // 1. Obtener movimientos de Deudores por Ventas (DEBE = venta)
  const { data: deudores } = await sb.from('movimientos_mayores')
    .select('concepto, asiento, debe')
    .eq('periodo', periodo)
    .eq('cuenta', '11201 Deudores por Ventas');

  // 2. Obtener movimientos de Descuentos Realizados (DEBE = descuento)
  const { data: descuentos } = await sb.from('movimientos_mayores')
    .select('concepto, asiento, debe')
    .eq('periodo', periodo)
    .eq('cuenta', '50305 Descuentos Realizados');

  // 3. Agrupar ventas por cliente (concepto) y asiento
  const ventasPorCliente = {};
  for (const row of deudores || []) {
    const cliente = (row.concepto || '').trim();
    if (!cliente) continue;
    if (!ventasPorCliente[cliente]) ventasPorCliente[cliente] = { montoVendido: 0, asientos: new Set() };
    ventasPorCliente[cliente].montoVendido += row.debe || 0;
    ventasPorCliente[cliente].asientos.add(row.asiento);
  }

  // 4. Agrupar descuentos por cliente (concepto) y asiento
  const descuentosPorCliente = {};
  for (const row of descuentos || []) {
    const cliente = (row.concepto || '').trim();
    if (!cliente) continue;
    if (!descuentosPorCliente[cliente]) descuentosPorCliente[cliente] = { montoDescontado: 0, asientos: new Set() };
    descuentosPorCliente[cliente].montoDescontado += row.debe || 0;
    descuentosPorCliente[cliente].asientos.add(row.asiento);
  }

  // 5. Combinar: solo clientes que tienen ventas y descuentos, o solo ventas (descuentos 0)
  const allClientes = new Set([...Object.keys(ventasPorCliente), ...Object.keys(descuentosPorCliente)]);
  const datos = [];
  for (const cliente of allClientes) {
    const v = ventasPorCliente[cliente] || { montoVendido: 0, asientos: new Set() };
    const d = descuentosPorCliente[cliente] || { montoDescontado: 0, asientos: new Set() };
    // Solo considerar clientes con ventas > 0
    if (v.montoVendido <= 0) continue;
    const pct = v.montoVendido > 0 ? (d.montoDescontado / v.montoVendido * 100) : 0;
    datos.push({
      cliente,
      montoVendido: v.montoVendido,
      montoDescontado: d.montoDescontado,
      pct,
      asientosVenta: v.asientos.size,
      asientosDescuento: d.asientos.size
    });
  }

  // 6. Ordenar
  if (orden === 'monto') datos.sort((a, b) => b.montoVendido - a.montoVendido);
  else if (orden === 'nombre') datos.sort((a, b) => a.cliente.localeCompare(b.cliente));
  else datos.sort((a, b) => b.pct - a.pct); // ranking

  // 7. Filtrar por búsqueda
  const filtrados = q ? datos.filter(d => d.cliente.toLowerCase().includes(q)) : datos;

  // 8. Resumen
  const totalVendido = filtrados.reduce((s, d) => s + d.montoVendido, 0);
  const totalDescontado = filtrados.reduce((s, d) => s + d.montoDescontado, 0);
  const pctGlobal = totalVendido > 0 ? (totalDescontado / totalVendido * 100) : 0;
  const topPct = filtrados.length ? Math.max(...filtrados.map(d => d.pct)) : 0;
  resumen.innerHTML = `
    <span><b>${filtrados.length}</b> clientes</span>
    <span>Vendido: ${fmt(totalVendido)}</span>
    <span>Descontado: ${fmt(totalDescontado)}</span>
    <span>% global: ${pctGlobal.toFixed(1)}%</span>
    <span>Máximo %: ${topPct.toFixed(1)}%</span>
  `;

  // 9. Paginación
  const total = filtrados.length;
  const sl = filtrados.slice((_dcPg - 1) * PP_DC, _dcPg * PP_DC);
  if (!sl.length) {
    el.innerHTML = '<tr><td colspan="5"><div class="empty">Sin resultados</div></td></tr>';
    pag('dc-pg', 0, 1, p => {});
    return;
  }

  // 10. Renderizar
  el.innerHTML = sl.map((d, idx) => {
    const rank = (_dcPg - 1) * PP_DC + idx + 1;
    const colorPct = d.pct > 10 ? 'var(--D)' : d.pct > 5 ? 'var(--W)' : 'var(--P)';
    const badgeRank = rank <= 3 ? `<span class="b bP" style="font-size:12px;">🏆 #${rank}</span>` : `<span style="color:var(--txt2);font-size:12px;">#${rank}</span>`;
    return `
      <tr>
        <td style="font-weight:500;">${esc(d.cliente)}</td>
        <td style="text-align:right;">${fmt(d.montoVendido)}</td>
        <td style="text-align:right; color:var(--D);">${fmt(d.montoDescontado)}</td>
        <td style="text-align:right; font-weight:700; color:${colorPct};">${d.pct.toFixed(1)}%</td>
        <td style="text-align:center;">${badgeRank}</td>
      </tr>
    `;
  }).join('');

  pag('dc-pg', total, _dcPg, p => { _dcPg = p; renderDescuentosCliente(); });
}

function exportarDescuentosClienteCSV() {
  const tbody = document.getElementById('dc-tbody');
  if (!tbody || !tbody.querySelector('tr')) {
    alert('No hay datos para exportar.');
    return;
  }
  const rows = [];
  const headers = ['Cliente', 'Monto vendido', 'Monto descontado', '% Descuento', 'Ranking'];
  const trs = tbody.querySelectorAll('tr');
  for (const tr of trs) {
    const cells = tr.querySelectorAll('td');
    if (cells.length < 5) continue;
    const cliente = cells[0].textContent.trim();
    const monto = cells[1].textContent.trim();
    const descuento = cells[2].textContent.trim();
    const pct = cells[3].textContent.trim();
    const rank = cells[4].textContent.trim();
    rows.push([cliente, monto, descuento, pct, rank]);
  }
  if (!rows.length) { alert('Sin datos'); return; }
  const BOM = '\uFEFF';
  const csv = BOM + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `descuentos_clientes.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── IMPORTAR RESULTADO POR PRODUCTO ──────────────────────────────
async function importarResultadoProducto() {
  const fileInput = document.getElementById('res-file');
  const btn = document.getElementById('btn-importar-resultado');
  if (!fileInput.files.length) {
    _setImportStatus('res-status', 'warn', 'Seleccioná al menos un archivo.');
    return;
  }

  // Verificar que XLSX esté disponible
  if (typeof XLSX === 'undefined') {
    _setImportStatus('res-status', 'err', 'La librería XLSX no está cargada. Recargá la página.');
    return;
  }

  _setImportStatus('res-status', 'loading', 'Procesando archivos de Resultado por producto... <b>No cierres esta pantalla</b>.');
  _bloquearBoton(btn, true, '⏳ Procesando...');
  const files = Array.from(fileInput.files);
  const ordenMeses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const mesNumero = { '01':'Enero', '1':'Enero', '02':'Febrero', '2':'Febrero', '03':'Marzo', '3':'Marzo', '04':'Abril', '4':'Abril', '05':'Mayo', '5':'Mayo', '06':'Junio', '6':'Junio', '07':'Julio', '7':'Julio', '08':'Agosto', '8':'Agosto', '09':'Septiembre', '9':'Septiembre', '10':'Octubre', '11':'Noviembre', '12':'Diciembre' };

  let totalInsertados = 0;
  let errores = [];

  try {
    for (const file of files) {
      // ─── Detectar mes ──────────────────────────────────────────────
      let mes = _mesDeArchivo(file.name, ordenMeses);
      if (!mes) {
        const match = file.name.match(/(?:^|[^0-9])(0?[1-9]|1[0-2])(?=[^0-9]|$)/); // ej. resultado_2026_09.xlsx
        if (match) {
          mes = mesNumero[match[1]];
        }
      }
      if (!mes) {
        _setImportStatus('res-status', 'loading', `⚠️ No se pudo detectar el mes en: ${file.name}. Procesando el resto...`);
        errores.push(`Mes no detectado: ${file.name}`);
        continue;
      }
      const mesNum = ordenMeses.indexOf(mes) + 1;
      const periodo = String(mesNum).padStart(2, '0') + '-2026';

      // ─── Leer archivo ──────────────────────────────────────────────
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      if (!workbook.SheetNames.length) {
        _setImportStatus('res-status', 'loading', `⚠️ El archivo ${file.name} no tiene hojas. Procesando el resto...`);
        errores.push(`Sin hojas: ${file.name}`);
        continue;
      }
      const ws = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      
      console.log(`📊 ${file.name}: ${rows.length} filas leídas`);

      // ─── Detectar fila de inicio ──────────────────────────────────
      let inicio = 11; // fallback
      for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const r = rows[i];
        if (!r || r.length < 3) continue;
        const cod = String(r[0] || '').trim();
        if (cod && /^\d+$/.test(cod) && r[1] && String(r[1]).trim()) {
          inicio = i;
          break;
        }
      }
      console.log(`📊 Fila de inicio detectada: ${inicio + 1}`);

      // ─── Extraer registros ────────────────────────────────────────
      const registros = [];
      for (let i = inicio; i < rows.length; i++) {
        const r = rows[i];
        if (!r || r.length < 8) continue;
        const cod = String(r[0] || '').trim();
        const desc = String(r[1] || '').trim();
        const cantidad = parseFloat(String(r[2] || '').replace(',', '.')) || 0;
        const kilos = parseFloat(String(r[3] || '').replace(',', '.')) || 0;
        const venta_neta = parseFloat(String(r[4] || '').replace(',', '.')) || 0;
        const costo = parseFloat(String(r[5] || '').replace(',', '.')) || 0;
        const margen = parseFloat(String(r[6] || '').replace(',', '.')) || 0;
        const pct_margen = parseFloat(String(r[7] || '').replace(',', '.').replace('%', '')) || 0;
        // Saltear fila de totales (si el código está vacío o es "TOTAL")
        if (!cod || !desc || venta_neta <= 0) continue;
        if (cod.toUpperCase() === 'TOTAL') continue;
        registros.push({
          periodo,
          codigo_producto: cod,
          descripcion: desc,
          cantidad,
          kilos,
          venta_neta,
          costo,
          margen,
          pct_margen
        });
      }

      if (!registros.length) {
        _setImportStatus('res-status', 'loading', `⚠️ No se encontraron datos en ${file.name}. Procesando el resto...`);
        errores.push(`Sin datos: ${file.name}`);
        continue;
      }

      // ─── Guardar en Supabase ──────────────────────────────────────
      await sb.from('resultado_producto').delete().eq('periodo', periodo);
      const batchSize = 500;
      for (let i = 0; i < registros.length; i += batchSize) {
        const batch = registros.slice(i, i + batchSize);
        const { error } = await sb.from('resultado_producto').insert(batch);
        if (error) throw error;
      }
      totalInsertados += registros.length;
      _setImportStatus('res-status', 'loading', `Procesando... ✅ ${mes} listo (${registros.length} registros). No cierres esta pantalla.`);
    }

    if (errores.length) {
      _setImportStatus('res-status', 'warn',
        `Importación completada con avisos: ${totalInsertados} registros guardados. ${errores.length} archivo(s) con problemas: ${errores.join(', ')}`);
    } else {
      _setImportStatus('res-status', 'ok',
        `Importación completada: ${totalInsertados} registros guardados.`);
    }
    fileInput.value = '';
  } catch (error) {
    console.error('❌ Error al importar resultado:', error);
    _setImportStatus('res-status', 'err', 'Error: ' + error.message);
  } finally {
    _bloquearBoton(btn, false);
  }
}

function limpiarResultadoProducto() {
  document.getElementById('res-file').value = '';
  document.getElementById('res-status').textContent = '';
}