# 🎄 REGISTRO NAVIDEÑO DE NIÑOS 🎁

> *Una Navidad llena de alegría, ilusión y regalos para nuestros niños.*

🌐 **Frontend publicado:** https://oberosorio.github.io/registro-ninos-regalos/

Aplicación web Full Stack responsive en Node.js + Express conectada directamente a **Google Sheets (`REGISTRO_NAVIDAD`)**, diseñada para registrar niños y controlar la entrega de regalos navideños de manera sencilla, rápida y segura.

---

## ✨ Funcionalidades Principales

- **Formulario de Registro 100 % Manual (Sin consulta externa ni autocompletado):**
  - Tipo y número de documento (diligenciado manualmente, sin peticiones externas).
  - Nombre completo del niño, Fecha de nacimiento (opcional), Edad (`0` a `12` años) y Sexo (`Niño` / `Niña`).
  - Departamento (`Córdoba` por defecto), Municipio dependiente y Barrio, corregimiento o vereda (texto o lista desplegable configurable).
  - Nombre del padre, madre o acudiente, Teléfono, Observaciones (opcional) y autorización de tratamiento de datos (Ley 1581 de 2012).
  - Prevención de duplicados por documento sin impedir el registro de hermanos.
- **Panel Administrativo Privado y Control de Entregas:**
  - Acceso restringido autenticado exclusivamente en el servidor (sesiones firmadas HMAC + límite de intentos de inicio de sesión; sin credenciales de demostración en producción).
  - **5 Tarjetas Estadísticas en tiempo real desde Google Sheets:** Total de niños registrados, Niños de `0 a 5` años, Niños de `6 a 12` años, Regalos pendientes y Regalos entregados, más **barra de avance de entrega**.
  - **Control de Entrega de Regalos:** cambio de estado `Pendiente` ↔ `Entregado`, registro automático de fecha/hora, responsable de entrega y confirmación obligatoria antes de modificar una entrega ya registrada.
  - **Listado completo:** búsqueda por nombre/documento, filtros por edad, sexo, departamento, municipio, barrio/vereda y estado de entrega, orden alfabético (`A → Z`, `Z → A`, edad, recientes), paginación, detalle individual, edición, eliminación con confirmación, impresión y **exportación a Excel (`.xlsx`) respetando todos los filtros aplicados**.
  - Documentos parcialmente ocultos en pantalla (`RC •••••999`).

---

## 📊 Conexión Central Obligatoria con Google Sheets (`REGISTRO_NAVIDAD`)

Hoja de cálculo privada destino: `1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q` — pestaña **`REGISTRO_NAVIDAD`** (**16 columnas**):

1. `ID_REGISTRO` · 2. `FECHA_REGISTRO` · 3. `TIPO_DOCUMENTO` · 4. `NUMERO_DOCUMENTO` · 5. `NOMBRE_COMPLETO` · 6. `FECHA_NACIMIENTO` · 7. `EDAD` · 8. `SEXO` · 9. `MUNICIPIO` · 10. `BARRIO_CORREGIMIENTO_VEREDA` · 11. `NOMBRE_ACUDIENTE` · 12. `TELEFONO` · 13. `OBSERVACIONES` · 14. `ESTADO_ENTREGA` · 15. `FECHA_ENTREGA` · 16. `RESPONSABLE_ENTREGA`

> **Sin `localStorage` como base de datos:** El frontend nunca confirma un registro ni guarda niños en `localStorage`. Toda lectura y escritura pasa exclusivamente por el backend Node.js conectado a Google Sheets.

---

## ☁️ Despliegue en Producción (Backend Node.js + GitHub Pages)

1. **Despliegue el backend Node.js** usando [`render.yaml`](render.yaml) (en Render) o [`Dockerfile`](Dockerfile) (en Railway / Fly.io / Cloud Run).
2. Configure en el hosting las variables de entorno de [`.env.example`](.env.example):
   - `NODE_ENV=production`
   - `CORS_ORIGIN=https://oberosorio.github.io`
   - `ADMIN_USER`, `ADMIN_PASSWORD` (mínimo 10 caracteres, nunca clave demo) y `SESSION_SECRET` (mínimo 24 caracteres)
   - `GOOGLE_SHEETS_SPREADSHEET_ID=1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q`
   - `GOOGLE_SHEETS_TAB_NAME=REGISTRO_NAVIDAD`
   - `GOOGLE_APPS_SCRIPT_URL` + `GOOGLE_APPS_SCRIPT_SECRET` (usando [`google-apps-script/Code.gs`](google-apps-script/Code.gs)) **o** `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`.
3. En [`docs/js/config.js`](docs/js/config.js), coloque la URL pública HTTPS de su backend desplegado en `API_BASE_URL` y haga `git push`:
   ```js
   window.NAVIDAD_CONFIG = Object.freeze({
     API_BASE_URL: 'https://su-backend.onrender.com',
   });
   ```

---

## 🚀 Ejecución Local y Pruebas

Requisitos: **Node.js 22 o superior**.

```bash
cp .env.example .env
npm install
npm start
npm test
```
