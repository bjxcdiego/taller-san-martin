# Archivo del taller · 2.1 en desarrollo

## Práctica

La página de práctica trabaja en memoria. En taller → Mis fichas muestra las inspecciones confirmadas y las fichas creadas en la sesión. El archivo admite búsqueda por cliente, placa, orden y folio PDF. La consulta de la inspección desde aquí es de solo lectura. Las versiones de los comprobantes permiten reconstruir el saldo anterior a un abono.

Desde Ver archivo se puede simular el vencimiento del enlace y después la retirada de la última foto. Cada foto tiene su propia fecha límite, tres meses calendario desde que se adjunta, en hora de Guatemala. Se mantienen las descripciones, posiciones de los daños, anexos y huellas. Recargar la página del taller descarta el ensayo.

## Desarrollo con emulador

La integración entre dispositivos está aislada en firestore/archivo.mjs. La interfaz publicada aún usa BroadcastChannel. El módulo recibe la instancia de Firestore y el SDK como argumentos. Las pruebas crean únicamente clientes del proyecto demo-sanmartin y requieren el emulador en 127.0.0.1, puerto 8199. Desde firestore, con las dependencias de package.json instaladas, ejecutar primero node prueba.mjs y después node prueba-archivo.mjs. Ambas pruebas cargan firestore.rules en el emulador.

- ordenes/{id}/archivo21 conserva los eventos de la orden. El ingreso es único. Las huellas de PDF usan el resumen SHA-256 del archivo como parte del identificador. Ningún cliente puede editar o borrar eventos. La consulta en vivo trae los últimos 50.
- llaves21 conserva el vínculo con la orden y la clave privada de acceso para el taller. Al revocar se anota la baja y se retira la vista en una misma escritura.
- vistas21 contiene la proyección cifrada de seguimiento. La vigencia de 45 días comienza con la fecha del servidor. Cada publicación comprueba la versión previa y la revisión de la orden.
- evidencias21 almacena cada imagen cifrada por separado. Cada imagen admite hasta 256 KiB antes de cifrar. Su ubicación se resuelve bajo demanda. El acceso de cliente cesa al vencer el enlace. El taller conserva el acceso hasta la fecha límite de la foto. Las reglas rechazan búsquedas públicas y cambios en las evidencias.

## Antes de activar en producción

Falta conectar el flujo del taller y el portal con el adaptador remoto, incluida la compresión al límite por foto, el tratamiento de dispositivos sin conexión, el registro de cada PDF emitido y las pruebas con teléfonos. Confirmar que la conservación se calcula desde la captura y validar las fechas con el servidor. Revisar permisos, índices y volumen con una copia de pruebas. No mezclar los documentos nuevos con las fichas estáticas de la versión 2.0.1.

El complemento cierre/Archivo.gs usa el cliente REST de Cierre.gs. Está sin instalar. Su disparador independiente revisaría cada hora las fotos y vistas vencidas con comprobación de la versión antes de eliminarlas. La ejecución física puede demorarse tras el vencimiento. No elimina órdenes, registros, claves privadas, eventos ni PDF ya descargados. El taller debe validar el funcionamiento del disparador antes de habilitar el uso con datos reales.
