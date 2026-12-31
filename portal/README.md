# Portal de clientes · Bloque 3 en desarrollo

La versión pública del taller sigue separada de esta rama. Para el lanzamiento, primero cotejar las reglas activas con la copia 0.9.1, revisar las diferencias e integrar las adiciones de `firestore/firestore.rules` sin perder cambios externos. Probar con datos ficticios antes de habilitar el envío a clientes. La URL objetivo es `https://bjxcdiego.github.io/taller-san-martin/portal/`.

## Uso

- En taller → Ver orden → Ficha de servicio. Disponible para órdenes listas o entregadas. También se puede entrar desde un trabajo independiente en Registros.
- Guardar borrador conserva una edición privada de la cuenta. Los borradores se sincronizan entre dispositivos con Firestore y admiten escrituras pendientes. El modo de práctica usa memoria y descarta todo al recargar.
- Vista previa → Crear enlace para el cliente → Crear enlace. Cada enlace es una copia independiente de la selección confirmada. No se envía automáticamente. Crear un enlace no reemplaza otros ni guarda cambios del borrador.
- En Mis fichas se puede volver a compartir o desactivar cada enlace. Los operadores gestionan los suyos y las cuentas de dueño y administración pueden desactivar cualquiera. Solo los enlaces y sus controles requieren conexión en este flujo, además de la eliminación de borradores.
- Cada persona con el enlace completo puede abrir la ficha. Puede reenviarlo. Revisar los textos libres antes de compartir. No enviar el enlace a acortadores o servicios de analítica. Un enlace revocado deja de permitir nuevas consultas. No elimina copias ya descargadas o visibles.
- Los botones para PDF y contactos se reservan para los bloques siguientes.

## Datos y límites

Los borradores se almacenan en `usuarios/{uid}/borradoresFicha`. Las reglas comprueban autor, origen y versión. El taller conserva los controles privados en `fichasControl`. Cifrado y clave se generan en el navegador con Web Crypto y AES-GCM. La URL usa un fragmento con la clave. La consulta del portal solo envía el identificador derivado mediante SHA-256. La clave también se conserva en el control privado para poder volver a compartir el enlace desde otra sesión autorizada.

El portal pide una única ficha cifrada de `fichasPublicas` mediante REST, sin sesión del taller y sin caché de datos. Las reglas rechazan listados, cambios del contenido publicado, accesos transcurridos 90 días desde la hora del servidor y consultas de trabajos anulados o de órdenes que ya no sean aptas. El plazo se cuenta desde la creación, sin renovación al abrirlo. La caducidad bloquea la lectura, no borra automáticamente los documentos. Desactivar elimina el contenido cifrado y la clave, conserva el control con autor y fecha de baja e impide reactivar el mismo enlace.

La selección de datos ocurre en el cliente del taller. Las reglas no inspeccionan el texto cifrado. El taller debe comprobar los campos visibles. El portal vuelve a consultar al recuperar el foco de la pestaña. El cliente puede guardar una copia antes de una baja.

## Pruebas sin tocar producción

Desde la raíz, con Node 24, ejecutar `node --test tests/*.test.mjs`. Para verificar permisos instalar las dependencias de desarrollo con `npm install --prefix firestore`. Iniciar el emulador de Firestore en 127.0.0.1 puerto 8199 para el proyecto ficticio demo-sanmartin y ejecutar `npm test --prefix firestore`. Este ensayo vacía exclusivamente la base local de ese proyecto de prueba.

Al servir la raíz por HTTP local, abrir `/?practica=1` para el flujo simulado. La página `/portal/demo.html` conserva la muestra visual del bloque 1. La ruta `/portal/` sin fragmento muestra el aviso de ficha no disponible. No usar datos reales en demostraciones.
