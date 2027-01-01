# Portal de clientes · Versión 2.0.1

El portal principal es `https://taller-san-martin.web.app/`. GitHub Pages conserva la ruta anterior para fichas y PDF existentes. Ambos usan la misma copia cifrada y la misma caducidad. La dirección compartida se define en `portal/ruta.mjs`.

## Publicación

Los cambios de interfaz se hacen en `portal/`. Conserva la compatibilidad con las fichas vigentes. Para añadir otro archivo público, inclúyelo en `scripts/portal.mjs`. Ejecuta `node --test tests/*.test.mjs` con Node 24 y `node scripts/portal.mjs`. Comprueba la carpeta generada `public-portal/`. Solo se publica su contenido en Firebase Hosting.

En GitHub → Actions → Portal de clientes, ejecuta el flujo desde `main` con el SHA completo de una revisión de confianza para generar una vista previa de tres días. Usa exclusivamente fichas ficticias en las pruebas. La vista previa usa el mismo proyecto que producción. Al integrar los cambios a `main`, el flujo publica el portal automáticamente. La ejecución manual sin SHA publica la última versión de `main`.

Si el despliegue falla, revisa el resultado del flujo antes de cambiar el dominio de los enlaces. Para recuperar el portal anterior usa el historial de versiones de Firebase Hosting y revierte el cambio correspondiente en GitHub. No publiques la raíz del repositorio en Firebase ni incluyas credenciales, datos o fichas de clientes en los archivos del sitio.

## Uso

- En taller → Ver orden → Ficha de servicio. Disponible para órdenes listas o entregadas. También se puede entrar desde un trabajo independiente en Registros.
- Guardar borrador conserva una edición privada de la cuenta. Los borradores se sincronizan entre dispositivos con Firestore y admiten escrituras pendientes. El modo de práctica usa memoria y descarta todo al recargar.
- Vista previa → Crear enlace para el cliente → Crear enlace. Cada enlace es una copia independiente de la selección confirmada. No se envía automáticamente. Crear un enlace no reemplaza otros ni guarda cambios del borrador.
- En Mis fichas se puede volver a compartir o desactivar cada enlace. Los operadores gestionan los suyos y las cuentas de dueño y administración pueden desactivar cualquiera. Solo los enlaces y sus controles requieren conexión en este flujo, además de la eliminación de borradores.
- Cada persona con el enlace completo puede abrir la ficha. Puede reenviarlo. Revisar los textos libres antes de compartir. No enviar el enlace a acortadores o servicios de analítica. Un enlace revocado deja de permitir nuevas consultas. No elimina copias ya descargadas o visibles.
- Enlace listo → Mostrar código QR permite escanear o guardar un PNG. Quien reciba ese código tiene el mismo acceso que quien reciba el enlace.
- El cliente puede usar Descargar PDF directamente en la ficha. El PDF incluye el QR para volver al portal y la fecha de vencimiento. La copia descargada se conserva aunque el enlace ya no funcione. Se ocultan los campos internos al preparar la ficha, antes de la publicación.
- En práctica, Ver como cliente permite descargar un PDF de ejemplo. Los QR de práctica contienen texto de demostración sin un enlace real.

## Contacto y ubicación

Los destinos públicos se configuran en `portal/contacto.mjs`. El botón «Dejar una reseña en Google» utiliza el vínculo del taller configurado en `resena`. Se abre en otra pestaña sin incluir datos del trabajo, el folio ni la dirección de la ficha. Si falta el enlace o no es válido, el botón se oculta. No se solicita acceso a la cuenta de Google.

El enlace de WhatsApp prepara una consulta con el folio, si tiene un formato reconocido. El cliente decide si la envía. Google Maps abre el establecimiento por su identificador y Waze usa las coordenadas del centro del código MCHX+73X de Bulevar Minerva. La vista previa dentro del taller simula los botones sin abrir aplicaciones externas.

## Datos y límites

Los borradores se almacenan en `usuarios/{uid}/borradoresFicha`. Las reglas comprueban autor, origen y versión. El taller conserva los controles privados en `fichasControl`. Cifrado y clave se generan en el navegador con Web Crypto y AES-GCM. La URL usa un fragmento con la clave. La consulta del portal solo envía el identificador derivado mediante SHA-256. La clave también se conserva en el control privado para poder volver a compartir el enlace desde otra sesión autorizada.

El portal pide una única ficha cifrada de `fichasPublicas` mediante REST, sin sesión del taller y sin caché de datos. Las reglas rechazan listados, cambios del contenido publicado, accesos transcurridos 90 días desde la hora del servidor y consultas de trabajos anulados o de órdenes que ya no sean aptas. El plazo se cuenta desde la creación, sin renovación al abrirlo. La caducidad bloquea la lectura, no borra automáticamente los documentos. Desactivar elimina el contenido cifrado y la clave, conserva el control con autor y fecha de baja e impide reactivar el mismo enlace.

La selección de datos ocurre en el cliente del taller. Las reglas no inspeccionan el texto cifrado. El taller debe comprobar los campos visibles. El portal vuelve a consultar al recuperar el foco de la pestaña. El cliente puede guardar una copia antes de una baja.

## Pruebas sin tocar producción

Desde la raíz, con Node 24, ejecutar `node --test tests/*.test.mjs`. Para verificar permisos instalar las dependencias de desarrollo con `npm install --prefix firestore`. Iniciar el emulador de Firestore en 127.0.0.1 puerto 8199 para el proyecto ficticio demo-sanmartin y ejecutar `npm test --prefix firestore`. Este ensayo vacía exclusivamente la base local de ese proyecto de prueba.

Al servir la raíz por HTTP local, abrir `/?practica=1` para el flujo simulado. La página `/portal/demo.html` conserva la muestra visual del bloque 1. La ruta `/portal/` sin fragmento muestra el aviso de ficha no disponible. No usar datos reales en demostraciones.

## PDF y QR

El cliente genera el documento A4 en su dispositivo. El archivo no se envía a Firebase, a servicios de QR ni a conversores externos. El módulo PDF se solicita al pulsar el botón. El archivo se nombra con el folio y toma los datos del contenido ya abierto. Los botones de la demostración antigua del bloque 1 son independientes de este flujo.

Las dependencias se sirven localmente desde `portal/vendor`, con atribuciones en `LICENCIAS.txt`. La librería de QR corresponde al archivo `dist/qrcode.mjs` de qrcode-generator 2.0.4 con espacios finales eliminados. El módulo de PDF se empaquetó en un directorio temporal con pdf-lib 1.17.1 y esbuild 0.25.12. Para regenerarlo en un directorio de trabajo separado se puede usar este comando.

```sh
npm install --ignore-scripts --no-audit --no-fund pdf-lib@1.17.1 esbuild@0.25.12
echo "export {PDFDocument, StandardFonts, rgb} from 'pdf-lib'" > pdf-entry.mjs
node_modules/.bin/esbuild pdf-entry.mjs --bundle --minify --format=esm --outfile=pdf-lib.mjs
```

Si cambia el dominio de despliegue, actualizar `portal/ruta.mjs` y mantener válidas las direcciones anteriores. Verificar el escaneo con una ficha de prueba y confirmar que el fragmento del enlace permanece intacto.

## Historial de la V2

Antes de activar la V2 en cuentas reales, agregar el índice compuesto de `firestore/firestore.indexes.json` a los existentes en Firestore. No eliminar otros índices. Esperar a que esté habilitado y probar con un operador. El emulador comprueba las reglas pero no exige el índice compuesto.

La lista de enlaces muestra 12 por página en orden de creación descendente y solicita como máximo 13 controles por consulta para detectar la siguiente página. El cursor conserva el identificador para desempatar fechas. No se descarga el contenido cifrado del cliente al recorrer la lista. La caducidad de 90 días restringe la lectura del enlace, sin purgar el historial.

La primera consulta de fichas activa la sincronización de los borradores de la cuenta. La lista de borradores se divide en páginas localmente, conservando el acceso por trabajo y el recuerdo por placa. Caja y finanzas mantienen la lectura inicial completa de registros, órdenes y cierres. Tras la carga inicial se aplican los cambios de cada colección. No modificar en sitio las filas o listas recibidas, pues se reutilizan índices por referencia.

El escenario opcional de práctica con `?historial=1` dentro de `/practica/` genera 5000 movimientos, 48 órdenes cerradas, una lista, 30 enlaces y 30 borradores ficticios. Los enlaces y QR no son válidos fuera de esa sesión. La práctica habitual conserva los ejemplos breves.
