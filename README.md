# Taller San Martín

Control interno del taller. La rama de desarrollo parte de la revisión 9fe2375 de la aplicación modular existente. El sitio de GitHub Pages utiliza la raíz de main. El acceso a los datos requiere una cuenta activa del taller.

[Abrir Taller San Martín en GitHub Pages](https://bjxcdiego.github.io/taller-san-martin/)

## Estado del desarrollo

- Inicio de sesión con Firebase, identificación automática por cuenta y navegación según el rol.
- Registro de servicios agrupados, gastos y retiros con anulación e historial. Catálogo del taller y tarifas fijas.
- Órdenes compartidas con ingreso del vehículo, estados, servicios, bitácora por cuenta y anulación de líneas con motivo. Cobros parciales y totales separados de la entrega.
- Gastos vinculados, consulta y recuento de caja, cobro de saldos de órdenes entregadas y resumen financiero mensual.
- Ajuste de tarifas por el dueño y el administrador. Preparación explícita de los datos iniciales por el administrador.

Las vistas de caja y órdenes son parciales. Aún faltan el cobro de fiados del registro rápido, cierres guardados, edición con historial, sueldos y gastos fijos reales por mes, informe anual, funcionamiento sin conexión y pruebas contra Firebase. No usar todavía para llevar la caja real.

## Primer ingreso

Si aún no se han cargado las tarifas, abre Registrar con la cuenta administradora y pulsa **Preparar catálogo inicial**. También está en Administrar cuando el catálogo está vacío. La carga no crea trabajos ni movimientos de caja.

## Correcciones

Usa **Hoy / Caja → Historial → Anular** y escribe el motivo. Consulta el original en **Anulados**. En **En taller → Ver orden** se pueden anular servicios, revisar cobros y cancelar la orden. Si tiene pagos, primero deben anularse los cobros que sean incorrectos. Las anulaciones corrigen registros internos y no ejecutan reembolsos.

## Desarrollo

La interfaz utiliza HTML, CSS y módulos JavaScript del navegador. No requiere compilación. Las rutas relativas admiten el subdirectorio de GitHub Pages. Para una revisión local se puede servir el directorio por HTTP. Abrir el HTML como archivo local impide cargar los módulos en algunos navegadores.

La aplicación usa el proyecto configurado en js/firebase.js. Iniciar sesión ya no crea datos automáticamente. Guardar movimientos, cambiar precios o preparar el catálogo sí escribe datos. Para pruebas de integración usar un entorno de prueba separado.

## Pruebas

En un entorno de desarrollo con Node 24 se ejecuta `node --test tests/*.test.mjs`. Las pruebas sustituyen Firebase en memoria. No necesitan una cuenta, paquetes de npm ni datos reales.

[Decisiones del proyecto y arquitectura](docs/proyecto.md)
