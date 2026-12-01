# Conexión con Google Sheets mediante Google Apps Script (16 Columnas)

Esta guía conecta directamente tu página publicada en **GitHub Pages** (`https://oberosorio.github.io/registro-ninos-regalos/`) con tu hoja privada de Google Sheets, **100 % gratis y sin necesidad de servidores externos**:

- **Hoja destino fija**: `1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q`
- **Pestaña principal**: `REGISTRO_NAVIDAD` (16 columnas, no destructivo)
- **Privacidad**: tu hoja de Google Sheets se mantiene **privada** (*Restringido / Solo yo*). Ninguna contraseña se guarda en GitHub ni en el navegador.

---

## Paso 1: Pegar el código en Apps Script

1. Abre tu hoja de Google Sheets:
   `https://docs.google.com/spreadsheets/d/1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q/edit`
2. En el menú superior, haz clic en **Extensiones → Apps Script**.
3. Borra el contenido inicial de `Código.gs` (`Code.gs`) y pega el contenido completo de [`google-apps-script/Code.gs`](./Code.gs).
4. Guarda con `Ctrl + S`.

---

## Paso 2: Configurar tus credenciales privadas (Propiedades del script)

1. En el menú izquierdo de Apps Script, haz clic en el ícono de engranaje (**Configuración del proyecto**).
2. Baja hasta **Propiedades de secuencia de comandos** y haz clic en **Agregar propiedad de secuencia de comandos**.
3. Agrega estas dos propiedades:
   - `ADMIN_USER` → tu usuario administrador (ejemplo: `coordinador`)
   - `ADMIN_PASSWORD` → tu contraseña privada robusta (mínimo 8 caracteres; nunca uses contraseñas de ejemplo)
   - *(Opcional: si también conectas un backend Node.js en Render/Docker, agrega `API_SECRET` con al menos 12 caracteres).*
4. Haz clic en **Guardar propiedades de secuencia de comandos**.

---

## Paso 3: Publicar como Aplicación web

1. Arriba a la derecha, haz clic en **Implementar → Nueva implementación**.
2. En **Seleccionar tipo** (ícono de engranaje), elige **Aplicación web**.
3. Configura:
   - **Descripción**: `Registro Navideño v2`
   - **Ejecutar como**: **Yo** (tu cuenta propietaria de la hoja)
   - **Quién tiene acceso**: **Cualquier usuario** *(el listado administrativo, edición, entregas y eliminación quedan protegidos con sesión HMAC firmada usando tus credenciales privadas del Paso 2)*.
4. Haz clic en **Implementar**, autoriza los permisos cuando Google lo solicite y **copia la URL de la aplicación web** (termina en `/exec`).

---

## Paso 4: Vincular la URL en GitHub Pages

Abre [`docs/js/config.js`](../docs/js/config.js) y pega tu URL en `APPS_SCRIPT_URL`:

```js
window.NAVIDAD_CONFIG = Object.freeze({
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/TU_ID_AQUI/exec',
  API_BASE_URL: '',
});
```

Haz commit y push a `main`. En menos de 1 minuto, tanto el formulario público (`index.html`) como el panel administrativo (`admin.html`) en GitHub Pages guardarán y consultarán directamente en tu hoja privada `REGISTRO_NAVIDAD`.
