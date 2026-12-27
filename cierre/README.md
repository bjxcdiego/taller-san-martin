# Cierre del Taller San Martín a las 23:00

Esta tarea se ejecuta en un proyecto independiente de Google Apps Script. Publicar la web en GitHub Pages no la activa. Antes de activarla, comprobar que la app del taller ya muestra la versión 1.1.1 o posterior en los equipos del taller. Las versiones anteriores no distinguen los recuentos sin confirmar.

## Preparación

1. Con la cuenta que administra el proyecto de Firebase, crear un proyecto privado en https://script.google.com/ y ponerle el nombre «Cierre Taller San Martín». No necesita hoja de cálculo ni despliegue público.
2. Copiar el contenido completo de Cierre.gs al archivo de código. En Configuración del proyecto, activar la visualización de appsscript.json y sustituir su contenido por el manifiesto incluido aquí.
3. Revisar el proyecto de destino en RAIZ. Ejecutar probarConexion y autorizar la lectura de Firestore y la gestión de activadores. La prueba no escribe datos. Si Google indica que falta habilitar Cloud Firestore API en el proyecto asociado al script, revisar el proyecto de Google Cloud vinculado antes de continuar.
4. Una vez verificada la versión y con autorización del responsable, ejecutar activarCierre una sola vez. En Activadores comprobar que figure cierreNocturno. No se debe compartir acceso de edición al proyecto ni enviar tokens o contraseñas.
5. Para detener la programación ejecutar desactivarCierre con la misma cuenta. No elimina los cierres guardados.

## Funcionamiento

El disparador comprueba el reloj cada minuto. Fuera de la hora que comienza a las 23:00 de Guatemala sale sin consultar Firestore. Con la hora de referencia de las 23:00 lee los datos sincronizados a ese instante y escribe una sola vez en cierres/AAAA-MM-DD. La hora de ejecución puede variar. La marca corteEn identifica el corte y actualizadoEn identifica la escritura real.

Si existe un cierre manual o anulado se conserva. En días sin actividad no se crea cierre. Si falla la consulta o la escritura vuelve a intentarlo dentro de la misma hora. Si no hay ninguna ejecución exitosa antes de medianoche, revisar las ejecuciones de Apps Script. No se fabrica un corte con datos de otra hora.

En Caja → Cierres anteriores se muestra el efectivo esperado. La cuenta de dueño o administrador puede ingresar el efectivo contado al terminar ese día si dispone del dato. Un movimiento posterior o una sincronización tardía que altere el efectivo mostrará una advertencia. El recuento emplea los movimientos actualizados y conserva el corte original en el historial.
