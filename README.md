# 🎄 REGISTRO NAVIDEÑO DE NIÑOS 🎁

> *Una Navidad llena de alegría, ilusión y regalos para nuestros niños.*

🌐 **Página de registro en vivo:** https://oberosorio.github.io/registro-ninos-regalos/

Aplicación web Full Stack moderna, rápida, sencilla y adaptable a celulares, tabletas y computadores, diseñada exclusivamente para registrar a los niños que recibirán regalos durante la celebración de Navidad.

---

## ✨ Funcionalidades Principales

- **Formulario Público de Registro Sencillo y Completo:**
  - Autorización previa e informada del acudiente (**Ley 1581 de 2012** y protección especial de niños, niñas y adolescentes).
  - Tipo de documento (`RC`, `TI`, `NUIP`, `PPT`, `CE`, `PAS`) y Número de documento (numérico) con **consulta automática con debounce de 400 ms** e indicador de carga.
  - Nombre completo del niño (texto), Fecha de nacimiento opcional (calcula la edad automáticamente), Edad (`0` a `12` años) y Sexo (`Niño` / `Niña`).
  - Departamento (seleccionado por defecto en `Córdoba`) y Municipio dependiente.
  - Barrio, corregimiento o vereda (campo de texto o lista desplegable configurable).
  - Nombre del padre, madre o acudiente, Número de contacto y Observaciones (opcional).
- **Consulta Automática de Identidad (Integración Institucional Autorizada):**
  - El portal **Ventanilla Social del DNP** (`ventanillasocial.dnp.gov.co`, Decreto 1621 de 2026) no dispone de una API pública abierta para consultar nombres o fechas de nacimiento de menores; el intercambio de datos está restringido a entidades autorizadas mediante mecanismos oficiales de interoperabilidad.
  - El backend ([identityService.js](server/services/identityService.js)) queda listo para conectarse a un servicio institucional autorizado únicamente mediante variables de entorno (`IDENTITY_API_URL`, OAuth2 / Bearer / API Key, timeout, control de tasa y minimización de datos). Si no existe un servicio autorizado configurado, el sistema informa claramente que la consulta automática no está disponible sin simular datos ni evadir controles.
- **Prevención de Errores y Duplicados:**
  - Validación obligatoria en frontend y backend (no permite registros incompletos ni sin autorización Ley 1581).
  - Detección automática de registros duplicados por documento o por niño + acudiente/teléfono, permitiendo registrar hermanos.
- **Gestión Privada y Protección de Datos de Menores:**
  - Los registros enviados son confidenciales y no son visibles públicamente en la página de inscripción.
  - En el listado privado los documentos se muestran parcialmente enmascarados en pantalla (`RC •••••123`) para proteger la identidad de los menores.
  - Panel privado separado con acceso restringido para consultar estadísticas (total, 0 a 5 años y 6 a 11 años), buscar, filtrar, editar, eliminar con confirmación, exportar a **Excel (`.xlsx`)** e imprimir el listado.
  - Seguridad a nivel de fila (**Row Level Security**) en Supabase.

---

## 📊 Fuente Principal de Almacenamiento: Google Sheets (`REGISTRO_NAVIDAD`)

El sistema utiliza como fuente principal la hoja de cálculo privada de Google Sheets (`1w58cA0K4oiuaszXyHxvrT7kjfKRYcVI9xPJvN5IQ09Q`), pestaña **`REGISTRO_NAVIDAD`**, con las 13 columnas oficiales:

`ID_REGISTRO` · `FECHA_REGISTRO` · `TIPO_DOCUMENTO` · `NUMERO_DOCUMENTO` · `NOMBRE_COMPLETO` · `FECHA_NACIMIENTO` · `EDAD` · `SEXO` · `MUNICIPIO` · `BARRIO_CORREGIMIENTO_VEREDA` · `NOMBRE_ACUDIENTE` · `TELEFONO` · `OBSERVACIONES`

### Opciones de conexión segura en el backend

1. **Google Apps Script Web App** (recomendado para despliegues propios): use el script incluido en [`google-apps-script/Code.gs`](google-apps-script/Code.gs) con `LockService` y secreto protegido en `Propiedades del script` (guía en [`google-apps-script/README.md`](google-apps-script/README.md)).
2. **Google Sheets API v4 (Cuenta de Servicio):** configure `GOOGLE_SERVICE_ACCOUNT_EMAIL` y `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` en `.env`.
3. **OAuth conectado (`gsheets` CLI):** conexión automática en entornos con la integración oficial de Google Sheets autenticada.

> **Seguridad:** La hoja de cálculo debe mantenerse **privada** en Google Drive. Los secretos nunca se exponen en el frontend y únicamente el personal autorizado puede consultar, editar, eliminar o exportar los registros.

---

## 🚀 Instalación y Ejecución Local

Requisitos: **Node.js 22 o superior**.

```bash
cp .env.example .env
npm install
npm start
```

---

## 🧪 Pruebas Automatizadas

```bash
npm test
```

---

## 📁 Estructura del Proyecto

```text
├── docs/                   # Frontend responsive servido por GitHub Pages y por Express
│   ├── assets/             # Ilustración navideña del encabezado
│   ├── css/styles.css      # Diseño festivo (rojo, verde, blanco y dorado) + impresión
│   ├── data/               # Departamentos y municipios de Colombia (DIVIPOLA)
│   ├── js/                 # Lógica de interfaz, cliente dual (Backend/GitHub Pages) y nieve
│   ├── index.html          # Aplicación principal
│   └── robots.txt          # Bloqueo de indexación para privacidad
├── server/                 # Backend Node.js + Express
│   ├── db/                 # Repositorios Supabase y SQLite (tabla ninos_navidad)
│   ├── routes/             # Endpoints REST (auth, niños, ubicaciones, Excel)
│   ├── auth.js             # Sesiones firmadas HttpOnly y límite de intentos
│   ├── config.js           # Variables de entorno
│   ├── validation.js       # Validaciones y llaves anti-duplicado
│   └── index.js            # Servidor HTTP y cabeceras de seguridad
├── supabase/schema.sql     # Esquema SQL completo para Supabase con RLS
└── tests/api.test.js       # Pruebas automatizadas end-to-end
```
