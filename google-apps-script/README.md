# Conexión Segura mediante Google Apps Script (`REGISTRO_NAVIDAD`)

Este directorio contiene el script intermediario [`Code.gs`](Code.gs) que conecta el backend Node.js de **Registro Navideño de Niños** con su hoja privada de Google Sheets sin hacer público el documento ni exponer secretos en el navegador.

- **Documento destino fijo:** `https://docs.google.com/spreadsheets/d/1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q/edit`
- **Pestaña oficial:** `REGISTRO_NAVIDAD` (**16 columnas**):
  1. `ID_REGISTRO` · 2. `FECHA_REGISTRO` · 3. `TIPO_DOCUMENTO` · 4. `NUMERO_DOCUMENTO` · 5. `NOMBRE_COMPLETO` · 6. `FECHA_NACIMIENTO` · 7. `EDAD` · 8. `SEXO` · 9. `MUNICIPIO` · 10. `BARRIO_CORREGIMIENTO_VEREDA` · 11. `NOMBRE_ACUDIENTE` · 12. `TELEFONO` · 13. `OBSERVACIONES` · 14. `ESTADO_ENTREGA` · 15. `FECHA_ENTREGA` · 16. `RESPONSABLE_ENTREGA`

## Pasos de publicación (3 minutos)

1. Abra su hoja de cálculo privada en Google Sheets -> **Extensiones** -> **Apps Script**.
2. Copie todo el contenido de [`Code.gs`](Code.gs), péguelo en el editor y guarde.
3. Abra **Configuración del proyecto** (ícono de engranaje) -> **Propiedades de secuencia de comandos** -> **Agregar propiedad**:
   - **Propiedad:** `API_SECRET`
   - **Valor:** genere una clave aleatoria larga (mínimo 24 caracteres). Nunca la comparta ni la coloque en JavaScript público.
4. Haga clic en **Implementar** -> **Nueva implementación** -> **Aplicación web**:
   - **Ejecutar como:** `Yo` (propietario de la hoja).
   - **Quién tiene acceso:** `Cualquier usuario` (el acceso real está bloqueado con `API_SECRET` en `doPost` y `doGet` rechaza cualquier solicitud GET con `405`).
5. Copie la URL de la aplicación web (`/exec`) y configúrela en las variables de entorno de su servidor Node.js (Render / Railway / `.env`):
   ```env
   GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/SU_ID/exec
   GOOGLE_APPS_SCRIPT_SECRET=LA_MISMA_CLAVE_DE_API_SECRET
   ```
6. Mantenga el archivo de Google Sheets en modo **Restringido / Privado** en Google Drive.
