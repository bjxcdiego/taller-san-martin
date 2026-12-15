# Permiso de tarifas para el dueño

La publicación de GitHub Pages no cambia los permisos de Firestore. Este ajuste es una propuesta para la estructura de usuarios del taller. Falta comprobar las reglas que están en producción.

Si el catálogo ya permite al administrador editar y el dueño recibe el mensaje de permiso denegado, revisar la regla de `catalogo` en el proyecto del taller. Si falta el permiso, este fragmento se puede integrar **dentro del bloque existente de catálogo** en una copia de prueba. Mantener los permisos de lectura y administración existentes. Verificar que la variable de base de datos del bloque superior se llame `database`.

```text
allow update: if request.auth != null
  && get(/databases/$(database)/documents/usuarios/$(request.auth.uid)).data.activo == true
  && get(/databases/$(database)/documents/usuarios/$(request.auth.uid)).data.rol == 'dueno'
  && resource.data.tipo == 'Servicio'
  && resource.data.activo == true
  && resource.data.rapido == true
  && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['precioSugerido'])
  && request.resource.data.precioSugerido is number
  && request.resource.data.precioSugerido > 0
  && request.resource.data.precioSugerido <= 100000;
```

El fragmento no es un archivo de reglas completo. Probar un cambio de tarifa de un servicio fijo activo con las cuentas de dueño y administrador. Verificar que el operador no pueda cambiar precios y que el dueño conserve los permisos previstos para el resto del catálogo. Las reglas del resto de las colecciones se revisan por separado.
