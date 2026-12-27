// Navegación temporal de consultas, vinculada a la sesión y sin escrituras en Firestore.
import { hoyISO } from './utils.js';
import { puedeVerFinanzas, S } from './state.js';

const campos=['agenda','diaInforme','semanaDia','mesInforme','anual','fondos','semanaVista','filtrosRegistro'];
export function limpiarConsultas(main) {
  delete main.retorno;
  delete main.agenda;
  delete main.diaInforme;
  delete main.semanaDia;
  if(main.filtrosRegistro?.jornada) delete main.filtrosRegistro;
}

export function irConsulta(main,tab,datos) {
  if(tab==='fin'&&!puedeVerFinanzas()) return;
  const valores=Object.fromEntries(campos.map(k=>[k,main[k]&&typeof main[k]==='object'?{...main[k]}:main[k]]));
  const pila=main.retorno??=[];
  pila.push({tab:S.tab,valores,y:window.scrollY,lista:main.querySelector('.jc-lista')?.scrollTop||0});
  if(pila.length>20) pila.shift();
  Object.assign(main,datos);
  main.dispatchEvent(new CustomEvent('consulta',{detail:{tab}}));
}
export const verDia=(main,d)=>irConsulta(main,'fin',{diaInforme:d,semanaDia:d,mesInforme:d.slice(0,7),anual:false,fondos:false});
export const verCaja=(main,d,filtro='',lista=false)=>irConsulta(main,'hoy',{
  agenda:{mes:d.slice(0,7),fecha:d,filtro,lista,detalle:!lista}
});
export const verRegistros=(main,d)=>irConsulta(main,'hist',{filtrosRegistro:{desde:d,hasta:d,jornada:true,limite:40}});

export function volverConsulta(main) {
  const anterior=main.retorno?.at(-1);
  if(!anterior) return;
  const titulo=anterior.tab==='fin'?(anterior.valores.diaInforme?'al día':anterior.valores.anual?'al año':
    anterior.valores.fondos?'a Fondos':'al mes'):anterior.tab==='hist'?'a Registros':
    anterior.valores.agenda?'al historial':'a Caja';
  const b=document.createElement('button');
  b.className='btn-ghost-sm jc-volver';
  b.textContent='‹ Volver '+titulo;
  b.onclick=()=>{
    main.retorno.pop();
    Object.assign(main,anterior.valores);
    main.dispatchEvent(new CustomEvent('consulta',{detail:anterior}));
  };
  main.prepend(b);
}
export const hoyMes=mes=>hoyISO().startsWith(mes)?hoyISO():null;
