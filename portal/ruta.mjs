// La clave se mantiene en el fragmento. El portal anterior sigue leyendo las copias compartidas.
const actual='https://taller-san-martin.web.app/#';
const anterior='https://bjxcdiego.github.io/taller-san-martin/portal/#';
const valida=clave=>typeof clave==='string'&&/^[A-Za-z0-9_-]{43}$/.test(clave);
export function enlaceCliente(clave){
  if(!valida(clave))throw Error('Clave de ficha incompleta');
  return actual+clave;
}
export function esEnlaceFicha(url){
  return typeof url==='string'&&[actual,anterior].some(base=>url.startsWith(base)&&valida(url.slice(base.length)));
}
