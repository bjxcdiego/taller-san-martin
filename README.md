# Taller San Martín

Control interno del taller. La rama de desarrollo parte de la revisión 9fe2375 de la aplicación modular existente. El sitio de GitHub Pages utiliza la raíz de main. El acceso a los datos requiere una cuenta activa del taller.

[Abrir Taller San Martín en GitHub Pages](https://bjxcdiego.github.io/taller-san-martin/)

## Versión 2.0.1

El portal de clientes usa Firebase Hosting. Las fichas y los PDF anteriores conservan sus enlaces de GitHub Pages. Consulta la [guía de publicación](portal/README.md). La aplicación interna sigue en GitHub Pages.

## Versión 2.0.0

- **En taller → Ver orden → Ficha de servicio** en órdenes listas o entregadas. En **Registros**, la misma opción aparece en trabajos independientes.
- Prepara una vista previa, elige qué incluir y guarda un borrador o genera un enlace. El cliente puede descargar el PDF y consultar la ficha desde el QR. La elección de ilustración y color es opcional.
- En **Mis fichas** puedes volver a compartir un enlace o desactivarlo. Los enlaces vencen a los 90 días. Las copias ya guardadas por el cliente se conservan.
- Para publicar, compara las reglas activas con la base 0.9.1 y aplica las [reglas de V2](firestore/firestore.rules) antes de liberar la app en GitHub Pages. Se mantienen el mismo proyecto, las cuentas y el origen. No requiere migrar los registros.
- Añade el [índice compuesto](firestore/firestore.indexes.json) sin eliminar los existentes. Antes del lanzamiento verifica que esté habilitado y prueba «Mis fichas» con un operador.
- Ambos accesos a la práctica (desde el perfil y desde `/practica/`) usan el mismo simulador en memoria. `/practica/?historial=1` activa el historial ficticio ampliado.
- [Guía del portal, privacidad y pruebas](portal/README.md).

## Versión 1.1.0

- En **Registrar**, toca **＋ Otro trabajo** junto a las tarifas fijas. Se conserva la opción en Mecánica general. En trabajos individuales pagados directamente verás la descripción en Caja y Registros.
- Para aplicar un precio por unidad puedes multiplicar una vez y deshacer la multiplicación si lo necesitas.
- En **En taller → Nueva orden**, introduce los datos habituales. Agrega uno o varios servicios o escribe el motivo si todavía no conoces el trabajo. Con servicios, las observaciones son opcionales. Elige el importe total o el precio por unidad en los servicios variables. **Crear orden** guarda la selección. En una orden abierta usa **Servicios → + Agregar**.
- Al cambiar de servicio se restablecen la cantidad, el precio y la nota de esa línea. Los importes de la orden no se cobran hasta registrar el pago.
- Al cambiar el día se actualizan Caja, los rangos rápidos de Registros y el período actual de Finanzas.
- Las reglas 0.9.1 requieren conexión y una escritura por servicio. Si se interrumpe el guardado, usa **Reintentar guardado** en la misma ventana. Si la cerraste, revisa primero la orden y su bitácora en **En taller**. Agrega solo los servicios que falten. Los servicios sin confirmar no se guardan al salir.
- Para probar sin datos reales, abre **Modo de práctica** desde tu perfil. Usa **Salir** al terminar. Para ver la versión instalada, abre el perfil.

## Funciones de la versión 1.0.0

- Inicio de sesión con Firebase, identificación automática por cuenta y navegación según el rol.
- Registro de servicios agrupados, gastos y retiros con anulación e historial. Catálogo del taller y tarifas fijas.
- Órdenes compartidas con ingreso del vehículo, estados, servicios, bitácora por cuenta y anulación de líneas con motivo. Cobros parciales y totales separados de la entrega.
- Gastos vinculados, cobro de créditos y saldos de órdenes entregadas, recuentos con historial y resumen financiero mensual con gráficas.
- Editor de tarifas para el dueño y el administrador, sujeto a los permisos de Firebase. Preparación explícita de los datos iniciales por el administrador.
- Administración de gastos y sueldos habituales, facturas del mes, servicios y parámetros de negocio. Informe anual y exportación CSV.
- Correcciones de registros rápidos, abonos a créditos, pago de gastos fijos y control de fondos.
- Proyección mensual, punto de equilibrio, comparación por días equivalentes y desglose de servicios.
- Búsqueda de órdenes, historial por placa y reutilización de datos de ingreso.

- Registro de trabajos y gastos sin conexión en dispositivos con almacenamiento disponible. Instalación desde el navegador y copia local para administración.

## Antes del primer cierre real

1. Desde el perfil abre **Modo de práctica** para familiarizarte con los botones. Trabaja con ejemplos locales y temporales, incluso si tienes sesión en el taller. Salir o recargar descarta los ejemplos. Este modo no comprueba permisos ni la sincronización entre teléfonos.
2. Con la cuenta administradora entra a **Administrar → Ajustes**. Descarga una copia privada y usa **Revisar pruebas anteriores**. Revisa las cifras por fecha. Anula con motivo solo las operaciones ficticias, comprueba las órdenes y revisa también los fondos y los cierres. **Registros → Estado → Vigentes** excluye las anulaciones. Los datos anteriores no se clasifican ni se borran automáticamente.
3. Confirma los permisos de las cuentas en el taller, los gastos, las tarifas y el fondo de apertura. Comprueba la sincronización en ambos teléfonos antes de usar la caja real. Concilia el primer cierre con el efectivo contado.
4. En **Finanzas → Mensual → Situación del taller** cada importe lleva a su detalle. El saldo por cobrar incluye los meses anteriores. La app avisa si el último cierre vigente tiene diferencia o si después cambiaron sus totales de efectivo. La distribución es una estimación.
5. En el perfil puedes instalar la app cuando el navegador lo permita. Confirma cada actualización después de guardar lo que estés editando. En Ajustes se recuerda renovar la copia tras siete días. La fecha se guarda localmente y corresponde a la solicitud de descarga. Comprueba que conservas el archivo.


## Apariencia

Elige **Claro**, **Oscuro** o **Sistema** en el inicio de sesión. En el taller toca tu perfil para cambiar de tema o cerrar sesión. En escritorio también hay un selector en la barra lateral. La preferencia se guarda en ese navegador y se comparte entre sus pestañas. Sistema sigue los ajustes del dispositivo. El tema claro utiliza el logo a color, el oscuro utiliza la versión negativa y la impresión usa el monocromático. La tipografía DM Sans se incluye bajo la licencia OFL en assets/DM-Sans-LICENSE.txt.

## Primer ingreso

Si aún no se han cargado las tarifas, abre Registrar con la cuenta administradora y pulsa **Preparar catálogo inicial**. También está en Administrar cuando el catálogo está vacío. La carga no crea trabajos ni movimientos de caja.

## Correcciones

Usa **Registros → Anular** y escribe el motivo. Consulta el original en **Registros → Estado → Anulado**. En **En taller → Ver orden** se pueden anular servicios, revisar cobros y cancelar la orden. Si tiene pagos, primero deben anularse los cobros que sean incorrectos. Las anulaciones corrigen registros internos y no ejecutan reembolsos.

## Cómo probar la versión 1.0.0

En **Finanzas → Mensual**, toca una partida de la distribución para verla en el centro del gráfico. Si la ganancia es insuficiente para ese reparto se muestran los importes en una lista. Toca **Ganancia neta** para revisar las restas. Elige una partida para ver sus movimientos. Las otras tres tarjetas abren sus detalles directamente. Los gastos fijos se consultan en el mes al que corresponden, aunque el pago se haya hecho en otra fecha.

1. En **Registrar → Buscar servicio**, prueba con una categoría o parte del nombre. Si agregas varios servicios, puedes quitar el último y conservar los demás. En **Registros** usa Hoy, Este mes o Mes anterior para acotar por fecha de registro. Después, busca por nota o placa y revisa el historial. Los filtros de fecha usan el día del registro. La exportación CSV incluye todos los resultados filtrados, incluso los anulados si figuran en la lista.
2. En **Finanzas** elige mes y año. Toca una semana para ver los importes o abre el detalle diario y selecciona un día para revisar Caja y Banco. Los créditos pendientes reflejan el saldo actual de todos los meses.
3. En **En taller** abre una orden para buscar servicios por nombre o categoría. Selecciona un estado y confirma el cambio.
4. En **Caja** el recuento usa el fondo de apertura y los movimientos en efectivo. Cada corrección conserva la versión previa. Un cierre no impide registrar después. Una variación en los totales muestra un aviso.
5. En **Administrar → Servicios y tarifas**, cambia los precios o agrega un servicio. Pausarlo conserva sus registros anteriores. En móvil se accede desde el engranaje superior.
6. En **Administrar → Gastos y sueldos**, define el importe habitual o el valor real de una factura. El valor real sustituye al habitual durante el mes seleccionado. El importe se descuenta en Finanzas, sin crear una salida de caja. Evita registrar el mismo gasto dos veces.
7. En **Administrar → Ajustes** puedes cambiar los porcentajes y el fondo de caja. Revisa los importes antes de confirmar. El informe mensual aplica el reparto vigente en cada mes. Los cobros anteriores conservan su comisión.
8. En **Finanzas → Anual** elige un año y alterna entre cobros y ganancia neta. Toca la barra de un mes y luego su nombre para abrir el informe. También puedes exportar el resumen. La vista muestra los meses con actividad. El CSV incluye también los meses sin movimientos hasta el mes actual.

9. En **Registros → Cobrar**, cambia el importe para aplicar un abono. Abre **Abonos** para anular solo ese pago. **Editar** permite corregir datos y precios variables elegibles con motivo. Los registros antiguos sin líneas conservan el importe.
10. En **Administrar → Gastos y sueldos → Pagar** confirma el total de la factura del mes elegido. La salida se registra hoy. Usa **Anular pago** allí mismo para revertirla.
11. En **Finanzas → Fondos**, registra un aporte externo o un traslado entre caja, banco y fondos apartados. En **Ver movimientos** puedes revisar cada cuenta. **Exportar CSV** descarga las variaciones de cada una por fecha de pago. Los movimientos son apuntes internos. La vista indica cambios de caja y banco durante el mes, y saldos acumulados de reserva y reinversión.
12. En **En taller**, busca por placa, nombre, teléfono o número de orden. En **Nueva orden**, busca una visita anterior para reutilizar los datos. Para una orden abierta, usa **Corregir ingreso** con un motivo.

13. Abre la app con conexión en tu dispositivo personal. En **Registrar**, corta la señal, guarda dos trabajos ficticios y anula uno desde **Pendientes**. Al volver la señal, mantén la app abierta con la misma cuenta. Revisa en Registros que aparezcan ambos y que solo uno sume en Caja. Si cambió una tarifa, revisa el pendiente antes de registrarlo otra vez.
14. En **Administrar → Ajustes**, la cuenta administradora puede descargar una copia JSON con conexión. Durante la descarga, evita registrar cambios en otros dispositivos. El archivo contiene datos privados y no se debe subir al repositorio. No incluye otras cuentas, credenciales ni pendientes de otros dispositivos. En **Abrir copia** puedes buscar registros, órdenes, cierres, gastos fijos y servicios, y exportar las columnas principales de la selección en CSV. Se aceptan los formatos anteriores y el nuevo, que incluye contadores y una suma de verificación para detectar alteraciones accidentales. Usa solo archivos de confianza.

15. **Revisar servicios faltantes** permite recuperar hasta 100 servicios activos por operación. Selecciona los servicios que deseas y confirma con conexión. Se comprueban los identificadores y nombres del catálogo, incluidos los servicios pausados. Los movimientos, pagos, saldos, órdenes, ajustes y cierres se conservan. No es una restauración completa de Firestore.

16. **Comparar registros con la app** revisa los movimientos incluidos en la copia. Los movimientos posteriores que solo están en la app quedan fuera de la comparación. Los cambios y los posibles duplicados se pueden consultar y exportar. La comparación usa los datos cargados en el dispositivo.

17. **Revisar y recuperar** está disponible para un trabajo ya pagado o gasto independiente que figure en una copia verificada de formato 2 y falte en la app. Antes de confirmar, sincroniza los teléfonos y revisa el efecto en Caja o Banco. Se necesita conexión, un motivo y la cuenta administradora. La app vuelve a consultar los registros y comprueba que el día no tenga cierre y que el contador siga vigente. Guarda un movimiento por vez, con el identificador original y un número nuevo. En **Registros** queda el número anterior, quién lo recuperó y por qué. La acción afecta los totales de la fecha original.

Las coincidencias por número o por fecha, tipo e importe requieren revisión. También se excluyen créditos, abonos, órdenes, pagos fijos, retiros, anulaciones, correcciones y movimientos ya recuperados. Los cierres y las cuentas de usuario se conservan. Esta función requiere que se mantenga el contador del taller. No sirve para reconstruir una base vacía.

### Uso sin conexión

- El primer ingreso necesita internet. Si el navegador lo permite, utiliza su menú para instalar la aplicación en el teléfono. El inicio sin señal depende de que el navegador conserve los recursos y la sesión.
- Los pendientes se guardan en el navegador y dispositivo de origen. Evita el modo privado. No borres los datos de navegación mientras queden pendientes. Antes de cerrar caja, revisa los dos teléfonos. El cierre solo puede comprobar los pendientes de la cuenta en ese dispositivo.
- Las órdenes, retiros, cobros de créditos, cierres y cambios de administración requieren conexión.

Para probar la sincronización, abre la versión 1.0.0 en ambos teléfonos con las cuentas habituales. Guarda dos trabajos ficticios distintos al mismo tiempo. Verifica que cada uno aparezca una vez en Registros, con números diferentes. Anula ambos con motivo «Prueba» y comprueba los totales de Caja.

Las versiones 1.0 a 1.2 utilizan las reglas de Firestore 0.9.1.

## Desarrollo

La interfaz utiliza HTML, CSS y módulos JavaScript del navegador. No requiere compilación. Las rutas relativas admiten el subdirectorio de GitHub Pages. Para una revisión local se puede servir el directorio por HTTP. Abrir el HTML como archivo local impide cargar los módulos en algunos navegadores.

La aplicación usa el proyecto configurado en js/nube.js. Iniciar sesión ya no crea datos automáticamente. Guardar movimientos, cambiar precios o preparar el catálogo sí escribe datos. Para pruebas de integración usar un entorno de prueba separado.

## Pruebas

En un entorno de desarrollo con Node 24 se ejecuta `node --test tests/*.test.mjs`. Las pruebas sustituyen Firebase en memoria. No necesitan una cuenta, paquetes de npm ni datos reales.

[Decisiones del proyecto y arquitectura](docs/proyecto.md)
