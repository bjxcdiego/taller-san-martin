// El modo se fija para toda la vida de la pestaña. Cambiarlo requiere navegación completa.
export const practica=typeof location!=='undefined' && new URLSearchParams(location.search).get('practica')==='1';
