# Conexión con Google Sheets mediante Google Apps Script

Este script permite conectar el backend seguro de **Registro Navideño de Niños** con la hoja de cálculo privada:

- **ID:** `1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q`
- **Pestaña:** `REGISTRO_NAVIDAD`

## Pasos de despliegue seguro

1. Abra su hoja de cálculo en Google Sheets.
2. Vaya a **Extensiones → Apps Script**.
3. Reemplace el contenido de `Code.gs` por [`Code.gs`](./Code.gs) y guarde.
4. En **Configuración del proyecto (⚙) → Propiedades de la secuencia de comandos**, agregue:
   - Propiedad: `API_SECRET`
   - Valor: una clave secreta larga aleatoria (mínimo 16 caracteres).
5. Haga clic en **Implementar → Nueva implementación → Aplicación web**:
   - **Ejecutar como:** Yo (propietario de la hoja).
   - **Quién tiene acceso:** Cualquier usuario *(las solicitudes sin `API_SECRET` válido son rechazadas automáticamente con `401`)*.
6. Copie la URL generada y configúrela **únicamente en el archivo `.env` del servidor backend** (nunca en el frontend):

```env
GOOGLE_SHEETS_SPREADSHEET_ID=1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q
GOOGLE_SHEETS_TAB_NAME=REGISTRO_NAVIDAD
GOOGLE_APPS_SCRIPT_URL=https://script.google.com/macros/s/SU_DEPLOYMENT_ID/exec
GOOGLE_APPS_SCRIPT_SECRET=la-misma-clave-de-API_SECRET
```

> **Protección de menores:** Mantenga la hoja de cálculo como **privada** en Google Drive. Nunca la comparta con enlace público.
