import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const codigo=readFileSync(new URL('../cierre/Cierre.gs',import.meta.url),'utf8');
const fecha='2026-12-27',instante='2026-12-28T05:00:00.000Z';

test('Corte GT a las 23, con reintento dentro de la hora y una sola confirmación',()=>{
  let ms=Date.parse(instante)-1;
  const estados=new Map(), llamadas=[];
  const ctx=vm.createContext({
    Date:class extends Date{constructor(t){super(t??ms);}},
    Utilities:{formatDate(d,zona){
      assert.equal(zona,'America/Guatemala');
      return new Date(d.getTime()-21600000).toISOString().slice(0,10);
    }},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>estados.get(k),setProperty:(k,v)=>estados.set(k,v)})}
  });
  vm.runInContext(codigo,ctx);
  ctx.guardarCorte_=(dia,corte)=>{
    llamadas.push([dia,corte]);
    if(llamadas.length===1) throw Error('Temporal');
    return 'guardado';
  };
  ctx.cierreNocturno();
  assert.equal(llamadas.length,0);
  ms++;
  assert.throws(()=>ctx.cierreNocturno(),/Temporal/);
  ms+=60000;
  ctx.cierreNocturno();
  ctx.cierreNocturno();
  assert.deepEqual(llamadas,[[fecha,instante],[fecha,instante]]);
});

test('El corte usa cobros, abonos, traslados y gastos en efectivo sin atribuir un recuento',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(codigo,ctx);
  const pago={fecha,fechaPago:fecha,pago:'Efectivo',tipo:'Trabajo',estado:'Pagado',monto:50.25};
  const registros=[pago,{...pago,estado:'Anulado'},{...pago,pago:'Tarjeta'},
    {...pago,fecha:'2026-12-20',estado:'Por cobrar',abonos:[
      {fecha,monto:20.10,pago:'Efectivo'},{fecha,monto:10,pago:'Tarjeta'},
      {fecha,monto:5,pago:'Efectivo',baja:{}},{fecha:'2026-12-21',monto:1,pago:'Efectivo'}]},
    {...pago,tipo:'Gasto',monto:13.35},{...pago,tipo:'Retiro',monto:25}];
  const cfg={fondoCajaSugerido:100,fondos:[{fecha,origen:'Caja',destino:'Banco',monto:20}]};
  const c=ctx.calcular_(fecha,cfg,registros);
  assert.equal(c.esperado,112);
  assert.equal(c.contado,null);
  assert.equal(c.diferencia,null);
  assert.equal(c.automatico,true);
  assert.equal(ctx.calcular_(fecha,{},[]),null);
});
test('El cierre manual prevalece y la escritura automática exige que no exista documento',()=>{
  const ctx=vm.createContext({});
  vm.runInContext(codigo,ctx);
  ctx.solicitar_=ruta=>{assert.equal(ruta,'/cierres/'+fecha);return {fields:{}};};
  assert.equal(ctx.guardarCorte_(fecha,instante),'existente');
  ctx.solicitar_=(ruta,consulta)=>{
    if(ruta==='/cierres/'+fecha) return null;
    if(ruta===':commit'){
      const w=consulta.writes[0];
      assert.equal(w.currentDocument.exists,false);
      assert.ok(w.update.name.endsWith('/cierres/'+fecha));
      assert.equal(w.update.fields.esperado.integerValue,'125');
      return {};
    }
    assert.equal(consulta.readTime,instante);
    if(ruta===':batchGet') return [{found:{fields:{fondoCajaSugerido:{integerValue:'100'}}}}];
    return [{document:{name:'mismo',fields:{fecha:{stringValue:fecha},fechaPago:{stringValue:fecha},
      monto:{integerValue:'25'},pago:{stringValue:'Efectivo'},tipo:{stringValue:'Trabajo'},estado:{stringValue:'Pagado'}}}}];
  };
  assert.equal(ctx.guardarCorte_(fecha,instante),'guardado');
});
