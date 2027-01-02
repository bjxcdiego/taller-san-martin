# Archivo del taller · 2.1 en desarrollo

## Práctica

La página de práctica trabaja en memoria. En taller → Mis fichas muestra las inspecciones confirmadas y las fichas creadas en la sesión. El archivo admite búsqueda por cliente, placa, orden y folio PDF. La consulta de la inspección desde aquí es de solo lectura. Las versiones de los comprobantes permiten reconstruir el saldo anterior a un abono.

Desde Ver archivo se puede simular el vencimiento del enlace y después la retirada de la última foto. Cada foto tiene su propia fecha límite, tres meses calendario desde que se adjunta, en hora de Guatemala. Se mantienen las descripciones, posiciones de los daños, anexos y huellas. Recargar la página del taller descarta el ensayo.

## Seguimiento conectado en desarrollo · B6

La práctica sigue aislada. En la rama de desarrollo, fuera de práctica, la app del taller utiliza su sesión habitual, escucha las fichas que puede consultar y envía cambios mediante `firestore/taller.mjs` y `firestore/archivo.mjs`. Las operaciones de la ficha requieren conexión y confirmación del servidor. Los movimientos de caja conservan su mecanismo de sincronización independiente.

La orden permite comenzar una inspección en Recibido. Confirmar la inspección mantiene la evidencia en privado hasta crear el seguimiento. Una vez confirmado el ingreso, cualquier observación posterior se registra como anexo. Se comparte una sola dirección bajo `/seguimiento/`, con una clave en el fragmento. Quien tenga ese enlace puede ver la ficha vigente. Evitar copiarlo en registros, informes o capturas.

Cada publicación comprueba la revisión de la orden y la versión anterior del archivo. El taller genera el PDF en ese momento. La transacción almacena la vista, el PDF cifrado y el evento con la huella del archivo. Si se cierra la app del taller, el cliente aún puede consultar y descargar la última publicación. Los cambios de estado dependen de que la aplicación del taller los sincronice. Un borrador de repuestos queda en privado. Los precios requieren una orden lista o entregada y la confirmación de publicación. Las fichas estáticas anteriores siguen usando su ruta y vigencia originales.

## Datos y conservación

- `taller21/{orden}` mantiene la copia privada, la revisión, las referencias a las imágenes, los borradores, los importes publicados y el historial. El operador solo consulta sus órdenes. El dueño y el administrador consultan todas.
- `ordenes/{id}/archivo21` conserva el ingreso, los anexos, la creación del enlace y las huellas de cada PDF emitido. Las reglas impiden editar o eliminar los eventos. La verificación privada busca el SHA-256 del documento en el evento correspondiente, incluso después de vencer el enlace. Una coincidencia confirma que los bytes coinciden con un archivo registrado. No certifica la hora en que se tomó una foto, la veracidad de la inspección ni la aceptación del cliente.
- `reservas21` vincula las imágenes previas al enlace con la orden. `llaves21` registra la fecha de alta del servidor y la baja. Las reglas de acceso al portal aplican 45 días desde el alta, sin renovarlos con cada publicación.
- `vistas21` y `comprobantes21` contienen la última vista y el último PDF cifrados. Se retiran juntos al desactivar el enlace. El PDF admite hasta 900 000 bytes antes del cifrado. El taller conserva las huellas de las versiones anteriores, no cada PDF.
- `evidencias21` guarda cada foto cifrada por separado, hasta 256 KiB por imagen. La referencia de la foto queda en el ingreso o anexo original. La app calcula hasta tres meses calendario en Guatemala desde que se adjunta cada foto. El PDF omite fotos que vencerían antes que el enlace. Las copias descargadas por los clientes permanecen en sus dispositivos.

## Pruebas locales

Usar un emulador desechable y vacío de Firestore con proyecto `demo-sanmartin` en `127.0.0.1:8199`. Instalar las dependencias de `firestore/package.json` en esa carpeta. Desde la raíz ejecutar `node --test tests/*.test.mjs`, `node firestore/prueba.mjs` y `node firestore/prueba-archivo.mjs`. Los dos últimos cargan las reglas en el emulador.

Para la prueba de navegador, tener Playwright y Chromium disponibles, construir con `node scripts/portal.mjs` y ejecutar `node firestore/prueba-integral.cjs` con el emulador limpio. La variable opcional `CHROMIUM` indica el ejecutable. La prueba sirve el sitio en la interfaz local, usa el SDK instalado, simula un operador y un dueño y abre el portal sin sesión. Comprueba la inspección con foto, los avances, el anexo, el borrador privado, el desglose publicado, la descarga con el taller cerrado, la consulta privada y la desactivación.

## Antes de activar en producción

1. Comparar las reglas desplegadas con la versión estable y revisar los cambios de 2.1 antes de publicar. Probar con cuentas autorizadas y una orden ficticia en un entorno separado.
2. Validar el portal desde otro teléfono, las descargas, la reconexión y los enlaces estáticos ya emitidos. La construcción del portal incluye los recursos compartidos del seguimiento y excluye los módulos privados del taller.
3. Instalar `cierre/Archivo.gs` junto a `Cierre.gs`, verificar su acceso y activar únicamente el disparador de limpieza con `activarLimpiezaArchivo`. Comprobar la primera ejecución en el entorno de prueba. Eliminar físicamente los archivos puede tomar más tiempo que bloquear el acceso. La tarea horaria solo procesa imágenes, vistas y PDF vencidos, con control de la versión antes de eliminar.
4. Habilitar la app conectada después de validar las reglas y el portal. Mantener un registro de la revisión estable anterior.
