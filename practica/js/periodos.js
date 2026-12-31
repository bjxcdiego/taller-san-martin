import { MESES, p2, hoyISO } from './utils.js';

export const mesActual=()=>hoyISO().slice(0,7);
export const nombreMes=mes=>MESES[Number(mes.slice(-2))-1]+' '+mes.slice(0,4);

export function desplazar(mes,n) {
  const [y,m]=mes.split('-').map(Number);
  return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);
}

export function selector(mes,actual) {
  const [y,m]=mes.split('-').map(Number);
  const anio=Number(actual.slice(0,4));
  const opcion=(v,t,sel,des)=>`<option value="${v}" ${sel?'selected':''} ${des?'disabled':''}>${t}</option>`;
  return `<div class="periodo">
    <button aria-label="Mes anterior" data-mes="-1" ${mes==='2000-01'?'disabled':''}>‹</button>
    <select id="periodo" aria-label="Mes">${MESES.map((t,i)=>opcion(i+1,t,m===i+1,y+'-'+p2(i+1)>actual)).join('')}</select>
    <select id="anio" aria-label="Año">${Array.from({length:anio-1999},(_,i)=>opcion(anio-i,anio-i,anio-i===y)).join('')}</select>
    <button aria-label="Mes siguiente" data-mes="1" ${mes===actual?'disabled':''}>›</button>
  </div>`;
}

export function enlazarPeriodo(main,mes,cambiar) {
  const ir=p=>cambiar(p>mesActual()?mesActual():p);
  const periodo=main.querySelector('#periodo');
  const anio=main.querySelector('#anio');
  periodo.onchange=anio.onchange=()=>ir(anio.value+'-'+p2(periodo.value));
  main.querySelectorAll('[data-mes]').forEach(b=>b.onclick=()=>ir(desplazar(mes,+b.dataset.mes)));
  if(mes!==mesActual()) main.querySelector('#actual').onclick=()=>ir(mesActual());
}

// El concepto inicial cambió de nombre. Conservamos el documento y sus pagos.
export const nombreCosto=texto=>/^sueldo del t[ií]o$/i.test(String(texto).trim())?'Sueldos':texto;

// Las revisiones se aplican por mes de vigencia. Una factura real afecta solo ese mes.
export function costoMes(f,mes) {
  const desde=f.desde?.slice(0,7);
  const hasta=f.hasta?.slice(0,7);
  if (f.activo===false || (desde && desde>mes) || (hasta && hasta<mes)) return null;
  let vigente=true, habitual=Number(f.montoMensual)||0, inicio='', real=null;
  let definido=habitual>0;
  for (const e of f.cambios || []) {
    if (e.mes===mes && ['real','quitar'].includes(e.accion)) real=e.accion==='real'?e.monto:null;
    if(e.mes>mes || e.mes<inicio || !['mensual','pausar'].includes(e.accion)) continue;
    inicio=e.mes;
    vigente=e.accion==='mensual';
    if (vigente) { habitual=e.monto; definido=true; }
  }
  const concepto=nombreCosto(f.concepto);
  const categoria=f.categoria || (/^sueldos?\b/i.test(concepto)?'Sueldos':'Otros');
  return {...f,concepto,pagoMes:f.pagos?.find(p=>p.mes===mes && !p.baja),categoria,habitual,real,vigente,pendiente:vigente && !definido && real===null,
    importe:vigente?(real??habitual):0};
}

export const costosMes=(fijos,mes)=>fijos.map(f=>costoMes(f,mes)).filter(f=>f?.vigente);

// Cada edición guarda los valores anteriores. Los meses cerrados conservan su reparto.
export function ajustesMes(config,mes) {
  const siguiente=(config.historialAjustes||[]).find(c=>c.mes>mes);
  return siguiente ? {...config,...siguiente.antes} : config;
}
