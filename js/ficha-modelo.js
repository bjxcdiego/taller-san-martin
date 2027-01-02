// Estos datos nunca se mezclan con la contabilidad, la orden ni la cola sin conexión.
import { tipos, colores } from '../portal/vehiculos.mjs';
const catalogo=[
  ['pickup',/\b(hilux|tacoma|tundra|frontier|navara|ranger|dmax|l200|bt50|amarok|silverado|f150|pickup|pick up)\b/],
  ['suv',/\b(corolla cross|rav4|crv|hrv|cx5|cx3|santa fe|fortuner|tucson|sportage|cherokee|4runner|prado|pilot|vitara|suv)\b/],
  ['panel',/\b(h1|hiace|urvan|panel|microbus|transit|sprinter|starex)\b/],
  ['camion',/\b(camion|npr|nqr|canter|hino)\b/],
  ['moto',/\b(motocicleta|moto|pulsar|cgl|gn125|fz|xr150|navi)\b/],
  ['hatch',/\b(hatchback|hatch|picanto|i10|spark|fit|swift|mirage|vitz)\b/],
  ['sedan',/\b(sedan|corolla|camry|sentra|versa|elantra|civic|accord|jetta|lancer|logan)\b/]
];
export const clavePlaca=s=>String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
export function sugerirTipo(nombre){
  const valor=String(nombre??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f-]/g,'').replace(/[^a-z0-9]+/g,' ');
  return catalogo.find(([,patron])=>patron.test(valor))?.[0]||'';
}
export function compatible(d,orden,usuario){
  if(!usuario?.activo||!usuario.uid||!d?.id)return false;
  const gestiona=['admin','dueno'].includes(usuario.rol);
  if(!gestiona && (usuario.rol!=='operador'||d.creadoPorUid!==usuario.uid))return false;
  if(orden)return ['Listo','Entregado'].includes(d.estado)&&!!d.items?.some(x=>!x.anulado&&x.concepto&&x.claseCargo!=='Repuesto');
  return d.tipo==='Trabajo'&&['Pagado','Por cobrar'].includes(d.estado)&&!d.ordenId&&!d.fijoId&&
    !['Abono','Anticipo','Saldo'].includes(d.clase)&&!!(d.lineas?.length||d.concepto);
}
export function iniciarFicha(d,orden,anterior={}){
  const vehiculo=String((orden?d.vehiculo:d.modelo)||'').trim();
  const origen=orden?d.items:d.lineas?.length?d.lineas:[d];
  return {
    numero:orden?d.codigo:(d.correlativo?'R-'+d.correlativo:''),
    fecha:orden?(d.fechaTrabajo||d.entrega||d.ingreso):d.fecha,
    vehiculo, tipo:Object.hasOwn(tipos,anterior.tipo)?anterior.tipo:sugerirTipo(vehiculo),
    color:Object.hasOwn(colores,anterior.color)?anterior.color:'plata',
    trabajos:origen.filter(x=>!x.anulado&&x.claseCargo!=='Repuesto').map(x=>({
      titulo:(x.concepto||'Trabajo')+(x.cantidad>1?' × '+x.cantidad:''),detalle:''
    })),
    repuestos:origen.filter(x=>!x.anulado&&x.claseCargo==='Repuesto').map(x=>({nombre:x.concepto,cantidad:1})),recomendaciones:[]
  };
}
// Una edición del original invalida el borrador. No copiar teléfono, cliente, notas, placa completa ni precios.
export function huellaFuente(d,orden){
  const {fecha,vehiculo,numero,trabajos}=iniciarFicha(d,orden);
  return JSON.stringify([fecha,vehiculo,numero,trabajos,clavePlaca(d.placa),d.revision,d.correcciones?.length]);
}
export function datosPublicos(f,d){
  const placa=clavePlaca(d.placa);
  const texto=s=>typeof s==='string'?s.trim():'';
  const publico={
    numero:f.numero,fecha:f.fecha,vehiculo:texto(f.vehiculo),
    tipo:Object.hasOwn(tipos,f.tipo)?f.tipo:'',
    color:Object.hasOwn(colores,f.color)?f.color:'plata',
    mostrarIlustracion:Object.hasOwn(tipos,f.tipo),
    trabajos:f.trabajos.filter(t=>t.visible!==false).map(t=>({titulo:texto(t.titulo),detalle:texto(t.detalle)})).filter(t=>t.titulo),
    repuestos:f.repuestos.filter(p=>texto(p.nombre)).map(p=>({nombre:texto(p.nombre),cantidad:p.cantidad})),
    recomendaciones:f.recomendaciones.map(texto).filter(Boolean)
  };
  if(f.mostrarPlaca&&/^P\d{3}[A-Z]{3}$/.test(placa))publico.placaFinal=placa.slice(-3);
  if(Number.isInteger(f.kilometraje))publico.kilometraje=f.kilometraje;
  const prox=f.proximo;
  if(prox&&(prox.fecha||prox.kilometraje))publico.proximo={titulo:texto(prox.titulo),fecha:prox.fecha,kilometraje:prox.kilometraje};
  return publico;
}
