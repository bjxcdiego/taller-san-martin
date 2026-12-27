# Taller San Martín · Decisiones y arquitectura

## Objetivo

Sustituir el cuaderno y el control en hojas de cálculo por una sola aplicación familiar. El celular Android se usa para trabajar y cobrar. El dueño revisa el negocio en computadora o tablet. La primera pantalla es Registrar. Se conserva la marca azul y naranja, la navegación inferior en celular y el menú lateral en escritorio.

Los ejemplos del Excel y del prototipo son ficticios. Solo se conserva como base el catálogo de ocho tarifas rápidas, veinte opciones adicionales y cuatro conceptos de gasto activos. Los importes de prueba nunca se migran.

## Cuentas y alcance

| Cuenta | Operación | Gestión |
|---|---|---|
| Operador | Registra trabajos y gastos propios, colabora en órdenes y participa en caja | Sin acceso a finanzas ni ajustes del negocio |
| Dueño | Control de los movimientos del negocio | Finanzas, servicios, precios, gastos y sueldos |
| Administrador | Acceso completo | Incluye la configuración técnica |

El identificador de la cuenta es la referencia de autoría. El nombre mostrado puede cambiar. Los perfiles antiguos se conservan por compatibilidad, sin selector de identidad en la operación diaria. El acceso efectivo en Firestore todavía requiere comprobación. Las restricciones de interfaz solo organizan las vistas.

## Componentes

- index.html y css contienen la entrada, la estructura adaptable y los estilos. Los SVG originales se guardan en assets.
- js/app.js enlaza autenticación, navegación y carga de vistas. js/firebase.js conserva la integración existente. js/state.js gestiona las suscripciones y el catálogo inicial.
- js/operacion.js convierte un cobro con varias líneas en un solo registro. El número de registro se actualiza en la misma transacción. Una escritura fallida conserva el formulario.
- js/negocio.js agrupa reglas de negocio y cálculos independientes de la pantalla. js/finanzas.js, js/ordenes.js, js/cierres.js y js/admin.js presentan los datos. js/utils.js mantiene moneda, hora de Guatemala y formato de placas.

## Datos y compatibilidad

| Ruta | Uso actual y evolución |
|---|---|
| usuarios/{uid} | Nombre, rol y estado activo. Roles admin, dueno y operador. |
| catalogo/{id} | Tipo, nombre, categoría, activo, precioSugerido, rapido y pideNota. El administrador puede inicializar las colecciones vacías explícitamente. |
| config/general | Fondo sugerido, días retroactivos, días de trabajo y tasas en fracciones. Los valores iniciales aplican cuando falta configuración. |
| config/contadores | seqReg se incrementa junto con el movimiento. seqOt se incrementa al crear cada orden. |
| registros/{id} | Fecha y hora locales, tipo, estado, monto en Q, pago, fechaPago, comisión, autor, nota, placa, modelo y ordenId opcional. El campo lineas guarda catálogo, concepto, cantidad y monto de cada servicio. Se conservan los totales del formato anterior. |
| ordenes/{id} | Consulta de vehículos activos. Cada servicio y avance conserva su autor. La revisión de la orden se comprueba antes de guardar para evitar cambios sobre una copia anterior. Estado del vehículo y saldo son independientes. |
| gastos_fijos/{id} | Monto de partida y revisiones por mes. El importe real sustituye al habitual solo para el mes elegido. |
| cierres/{id} | Se leen los cierres existentes. La versión 0.3 usa un documento por fecha con fondo, conteo, diferencia, autor, revisión, correcciones y anulación. |

## Reglas de operación y dinero

1. El efectivo comienza seleccionado. Los servicios rápidos aplican tarifa por cantidad. En servicios variables se introduce el total. Un crédito requiere identificación del cliente en la nota.
2. Una operación con varias líneas suma un trabajo en el indicador de operaciones. Los análisis por servicio usarán las líneas y cantidades. El primer cambio a Listo o Entregado determina el mes del trabajo. Cada orden se cuenta una vez. Cada pago se suma a la caja en su propia fecha. Los saldos de vehículos entregados aparecen en créditos hasta completar los pagos.
3. Generado usa la fecha del trabajo. Cobrado usa la fecha de pago. Los créditos abiertos se presentan como deuda actual de todos los meses. Un movimiento anulado se excluye de los importes.
4. Efectivo esperado equivale al fondo más los cobros en efectivo menos gastos y retiros en efectivo. Un gasto vinculado a un vehículo se carga una sola vez en el negocio.
5. La ganancia del mes usa cobros, gastos puntuales, comisiones y costos fijos. Los retiros reducen el disponible del dueño. La reserva y reinversión se calculan sobre el resultado positivo después del impuesto configurado. La distribución estimada aplica los porcentajes vigentes en cada mes. Falta registrar apartados reales.
6. Referencias iniciales editables del libro original son Q100 de fondo, siete días retroactivos, 24 días laborables, 10 % de reserva, 10 % de reinversión y tres meses de gastos fijos como meta. Impuestos y comisión parten en cero. Una cifra faltante de gastos fijos se avisa expresamente.

## Siguientes comprobaciones

- Verificar la aplicación en navegador móvil y de escritorio y el comportamiento de las tres cuentas en un entorno Firebase de prueba. Confirmar que el dueño puede editar precios y el operador registrar sin modificar datos administrativos. Comprobar la autoría al editar. No se cambiaron las reglas desplegadas.
- Verificar en el taller los cambios de estado y cobros parciales de las órdenes. Verificar los créditos independientes en Firebase y completar las correcciones de pagos.
- Verificar cierres concurrentes, cambios de costos y porcentajes en Firebase. Incorporar los apartados reales y respaldos.
- Comprobar la reconexión en los teléfonos del taller antes de usar datos reales. Las notificaciones quedan como mejora opcional.

El alcance actual excluye inventario, cotizaciones, fotos, FEL, múltiples sucursales y gestión compleja de proveedores. Se revisarán los avances antes de integrar en la rama principal.


## Prueba de órdenes

Para probar sin generar movimientos de dinero, el administrador puede crear una orden con un nombre ficticio, teléfono de prueba, motivo y una placa de ejemplo. Agrega dos tarugos, comprueba el total de Q50 si se mantiene la tarifa original y guarda un avance. Para cerrar la prueba, selecciona Cancelar orden y escribe el motivo. La orden permanece en Cerradas y no se contabiliza. No registres un pago de prueba en la caja de producción.

En una orden real, Registrar cobro acepta el importe recibido. La entrega es una acción independiente. Para cobrar el resto después de entregar, abre Hoy / Caja, Créditos pendientes y Ver orden y cobrar. Los pagos anteriores se mantienen en la bitácora. Una orden con abonos no permite la cancelación directa.


## Historial y anulaciones

- Registrar muestra la preparación inicial si la colección de catálogo está vacía. El administrador crea los documentos faltantes en una transacción. La carga conserva los contadores y las tarifas existentes.
- Hoy / Caja muestra los movimientos de hoy, el historial y los anulados. El registro original conserva su importe y la corrección añade el estado anterior, autor, fecha, hora y motivo. Los informes excluyen los anulados.
- Al anular un cobro de una orden, una sola transacción modifica el movimiento, la bitácora y el saldo. Si ya se entregó el vehículo, el importe vuelve a quedar pendiente. Anular un gasto vinculado cambia los gastos y el margen de la orden, sin alterar el dinero cobrado.
- Cancelar una orden conserva el historial y elimina su saldo de los créditos. Los gastos asociados se mantienen hasta que se revisen por separado. El dueño o el administrador pueden cancelar una entrega sin cobros vigentes. Un operador puede cancelar sus órdenes abiertas sin cobros y anular sus propios servicios, trabajos y gastos.


## Versión 0.3

- Registros contiene los documentos originales, con los cobros de las órdenes. Los trabajos derivados y las deudas de órdenes entregadas se calculan aparte. Las órdenes sin movimientos se consultan en En taller.
- Un crédito individual se cobra completo sobre el documento original. Se conservan autor, fecha y hora del trabajo y se añaden la fecha, hora y persona que cobró. Cobrarlo dos veces se rechaza en la transacción. Anular después de cobrar anula el movimiento completo.
- El cierre es una fotografía de los importes en efectivo. Se comprueban la revisión del día, el último número de registro y los importes locales antes de guardarlo. No bloquea operaciones posteriores. Las diferencias frente a los movimientos actuales se indican al consultar el cierre. La corrección del conteo se permite el mismo día. El responsable o la administración pueden anularlo con motivo.
- Los filtros de Registros y los cambios de tarifa sin guardar se mantienen durante la sesión. Al cambiar de cuenta se limpian. Los módulos y hojas de estilo se versionan en index.html para evitar mezclar versiones de distintas publicaciones.


## Versión 0.4

El documento de cada costo mantiene su importe original. Las entradas de cambios tienen mes de vigencia, cuenta, hora, importe y nota. Mensual define una nueva base, real sustituye el importe de ese mes, quitar revierte a la base y pausar suspende el gasto desde el mes seleccionado. Reactivar crea otra base. Las revisiones se comprueban en transacción.

Los costos fijos y sueldos se descuentan en los resultados. Como en la hoja original, no generan un movimiento automático de efectivo. Los pagos de gastos fijos desde caja aún requieren conciliación. Los cambios de ajustes conservan los parámetros anteriores en config/general. El informe anual suma los informes mensuales sin sumar saldos pendientes de distintos cortes.

Los datos de usuarios y ajustes técnicos se mantienen separados del editor del negocio. El rol de dueño requiere permisos de gestión en Firestore para costos, ajustes y altas o pausas de servicios. Las pruebas automatizadas usan un adaptador en memoria. Queda pendiente comprobar los permisos publicados contra Firebase con los tres perfiles.

## Versión 0.7

- Los registros rápidos conservan el importe y fecha de trabajo. Cada abono de un crédito tiene fecha, forma de pago, responsable y comisión propios. El saldo se calcula descontando abonos vigentes. Las órdenes mantienen su circuito de cobros independiente. Las correcciones registran motivo, valores y autor. Los cambios se validan contra la revisión del documento.
- El pago completo de un fijo se enlaza a una salida en registros. Esa salida cuenta para el flujo en su fecha y se excluye de los gastos puntuales. El pago fija el costo real del mes seleccionado. La anulación conjunta recupera la factura previa. Los movimientos de caja muestran un concepto genérico sin nombres de nómina.
- Los aportes y traslados guardan historial en config/general y modifican el recuento si afectan caja. La reserva y la reinversión reflejan los movimientos ingresados. Los porcentajes mensuales siguen siendo estimaciones. Este historial se carga con la configuración común. Antes de producción se debe revisar la separación de datos por perfil y el crecimiento de los documentos, especialmente el de fondos.
- La proyección usa días calendario transcurridos para los cobros, gastos puntuales y comisiones. Los costos mensuales se descuentan una vez. El punto de equilibrio requiere margen de contribución positivo. Los gastos de una orden se descuentan de esa orden sin distribuirlos entre servicios individuales.
- La búsqueda usa las órdenes ya sincronizadas. Reutilizar datos requiere seleccionar una visita. La bitácora guarda las correcciones del ingreso de órdenes abiertas. La placa agrupa las visitas y trabajos rápidos coincidentes, incluso si el vehículo cambia de dueño.
- Al actualizar, recargar todas las pestañas y teléfonos. Las versiones anteriores desconocen los abonos parciales y la distinción entre gastos fijos y salidas por pago.

## Versión 0.8

El libro de Fondos comparte el cálculo de flujo mensual y el detalle por día. Cada abono figura en su fecha efectiva. Las comisiones se desglosan y reducen lo que entra al banco. Los traslados internos son una salida en origen y una entrada en destino. Las anulaciones quedan en los historiales y se excluyen del flujo. El CSV de Registros conserva una fila por registro original y el de Fondos usa una fila por movimiento efectivo.

Registro rápido y órdenes usan el mismo buscador de servicios. Las consultas de fecha de Registros usan el calendario de Guatemala. Las barras anuales de ganancia distinguen las pérdidas por color y posición bajo el eje.

## Versión 0.9

- La cola de Registrar se guarda en IndexedDB por cuenta. Reutiliza la referencia del movimiento, incluso tras una respuesta perdida. En una transacción comprueba que la cuenta siga activa, verifica tarifas y órdenes vinculadas, asigna correlativo y guarda el documento. Una anulación local conserva el motivo al sincronizarse.
- La interfaz excluye los pendientes de los totales. La sincronización requiere abrir la app con la misma cuenta y conexión. Un cambio de precio o una orden cerrada requiere revisión.
- El archivo sw.js se limita a las páginas de entrada y al listado de archivos estáticos, incluidos tres módulos públicos del SDK. La persistencia de datos de Firestore se gestiona aparte. En cada versión hay que actualizar la lista, el nombre de la caché y el mapa de importaciones.
- La exportación JSON contiene los datos de negocio en memoria. Es una descarga manual. No restaura datos ni sustituye una copia completa de la base y sus reglas.

## Versión 0.9.1

- El número se reserva al final de las lecturas. Cuando un envío coincide con el de otro dispositivo y el servidor rechaza la escritura, se comprueba si avanzó ese contador. Solo si avanzó, con la misma cuenta, se repite la transacción hasta dos veces. Se conserva la referencia original y se vuelve a comprobar la versión de la orden o del gasto.
- Los cobros de órdenes conservan en la bitácora el identificador del movimiento asociado. Las reglas de esta versión comprueban la relación al guardar o anular el cobro. Actualizar todos los dispositivos antes de probar estos cambios.
