# Portal de clientes · bloque 1

La página de este directorio es una demostración con ejemplos ficticios. Se sirve por HTTP desde la raíz del repositorio y se abre en /portal/. No inicia sesión ni pide datos a Firestore. No se debe desplegar la raíz del repositorio como portal de clientes.

Desde la raíz, con Node 24, se puede crear una copia portátil fuera del repositorio y verificar el componente.

```sh
node portal/empaquetar.mjs ../Ficha-Taller-B1.html
node --test tests/portal.test.mjs
```

Los selectores superiores y los mensajes de los botones pertenecen a la demostración. Cambiar el servicio restablece la ilustración. Cambiar la ilustración mantiene los datos del ejemplo. El botón de PDF usa la impresión del navegador y el estilo A4 de portal.css.

## Integración posterior

La función contenido de ficha.mjs recibe una ficha destinada al cliente y devuelve el folio en texto y el contenido visual. La función ilustracion de vehiculos.mjs acepta las claves de tipos y colores. La ilustración representa la carrocería, independientemente de la marca y modelo reales.

- Requeridos para integrar una ficha real, número, fecha local AAAA-MM-DD, vehículo y lista de trabajos con título. Los nombres de las propiedades y los ejemplos están en ejemplos.mjs.
- Opcionales, año en modelo, tres letras finales de placa para vehículo particular, kilometraje, detalle de cada trabajo, repuestos, recomendaciones y proximo. El siguiente mantenimiento admite distancia, fecha o ambas. Las recomendaciones y los intervalos solo se muestran cuando los indica el taller.
- No incluir órdenes completas ni notas internas en una ficha compartida. La selección de campos públicos debe realizarse antes de guardar o transmitir los datos. En este bloque no se implementaron permisos ni almacenamiento.
- Sustituir demo.mjs, quitar la banda de prueba, el selector y el pie de demostración al integrar la versión para clientes. Revisar los mensajes de enlaces caducados y anulados en el bloque 3.
- Quedan pendientes el PDF descargable y el QR del bloque 4, además de los destinos reales del bloque 5.
