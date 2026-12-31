// Antes de cargar los estilos, para que el primer fotograma respete la preferencia local.
(()=>{
  const practica=new URLSearchParams(location.search).get('practica')==='1';
  const clave=practica?'san-martin.practica.apariencia':'san-martin.apariencia';
  const sistema=matchMedia('(prefers-color-scheme: dark)');
  const modos=[
    ['claro','Claro','M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0'],
    ['oscuro','Oscuro','M20.8 13.5A9 9 0 0 1 10.5 3.2a9 9 0 1 0 10.3 10.3Z'],
    ['sistema','Sistema','M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v3m-4 0h8']
  ];
  let modo;
  function aplicar(valor) {
    modo=modos.some(m=>m[0]===valor)?valor:'sistema';
    const oscuro=modo==='sistema'?sistema.matches:modo==='oscuro';
    document.documentElement.dataset.tema=oscuro?'oscuro':'claro';
    document.querySelector('meta[name="theme-color"]').content=oscuro?'#0d1d29':'#ffffff';
    document.querySelectorAll('[data-modo-tema]').forEach(btn=>
      btn.setAttribute('aria-pressed',String(btn.dataset.modoTema===modo)));
  }
  let previo;
  try { previo=localStorage.getItem(clave); } catch {}
  aplicar(previo);
  sistema.addEventListener('change',()=>aplicar(modo));
  window.addEventListener('storage',e=>{if(e.key===clave||e.key===null) aplicar(e.newValue);});
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('.selector-tema').forEach(grupo=>{
      grupo.innerHTML=modos.map(([id,nombre,trazo])=>`<button type="button" data-modo-tema="${id}" aria-pressed="${modo===id}">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${trazo}"/></svg>${nombre}</button>`).join('');
      grupo.onclick=e=>{
        const btn=e.target.closest('[data-modo-tema]');
        if(!btn) return;
        aplicar(btn.dataset.modoTema);
        try { localStorage.setItem(clave,modo); } catch {
          grupo.nextElementSibling.hidden=false;
        }
      };
    });
  });
})();
