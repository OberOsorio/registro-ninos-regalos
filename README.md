# 🎄 REGISTRO NAVIDEÑO DE NIÑOS 🎁

> *Una Navidad llena de alegría, ilusión y regalos para nuestros niños.*

🌐 **Vista en vivo desde GitHub Pages:** https://oberosorio.github.io/registro-ninos-regalos/

*(Credenciales iniciales de acceso en GitHub Pages / modo local: usuario `coordinador` · contraseña `Navidad2026!`)*

Aplicación web Full Stack moderna, rápida, sencilla y adaptable a celulares, tabletas y computadores, diseñada exclusivamente para registrar a los niños que recibirán regalos durante la celebración de Navidad.

---

## ✨ Funcionalidades Principales

- **Panel Principal con Estadísticas en Tiempo Real:**
  - Total de niños registrados.
  - Niños de 0 a 5 años.
  - Niños de 6 a 11 años.
  - Actualización automática al registrar, editar o eliminar un niño.
- **Formulario de Registro Sencillo y Completo:**
  - Nombre completo del niño (texto).
  - Edad (lista desplegable de `0` a `17` años).
  - Sexo (lista desplegable `Masculino` / `Femenino`).
  - Departamento y Municipio (listas desplegables dependientes con los 32 departamentos de Colombia + Bogotá D.C. y sus municipios).
  - Barrio, corregimiento o vereda (campo de texto o lista desplegable configurable guardada en base de datos).
  - Nombre del padre, madre o acudiente (texto).
  - Número de contacto (campo numérico validado).
  - Observaciones (campo opcional).
- **Prevención de Errores y Duplicados:**
  - Validación obligatoria en frontend y backend (no permite registros incompletos).
  - Detección automática de registros duplicados (insensible a mayúsculas, acentos y espacios) permitiendo registrar hermanos del mismo acudiente.
  - Confirmación visual antes de eliminar cualquier registro.
- **Listado de Niños con Buscador, Filtros, Excel e Impresión:**
  - Tabla completa con número, nombre, edad, sexo, barrio/vereda, acudiente, teléfono, fecha de registro y acciones (`Editar` / `Eliminar`).
  - Buscador por nombre y filtros por edad (rangos o edad exacta), sexo y ubicación.
  - Exportación a **Excel (`.xlsx`)** con formato profesional y resumen estadístico.
  - **Impresión optimizada** con encabezado oficial y columna de firma/entrega de regalo.
- **Protección de Datos Personales de Menores:**
  - Acceso restringido mediante sesión segura (`HttpOnly` + firma HMAC + límite de intentos de inicio de sesión en modo servidor; bloqueo por sesión en GitHub Pages).
  - Modo privacidad en pantalla para ocultar parcialmente nombres y teléfonos en mesas comunitarias.
  - `robots.txt` y encabezados de seguridad (`noindex, nofollow`, `X-Frame-Options`, `no-store`).
  - Seguridad a nivel de fila (**Row Level Security**) en Supabase.

---

## 🗄️ Base de Datos (`ninos_navidad`)

La aplicación soporta **Supabase (PostgreSQL)** de forma nativa, **SQLite local persistente** al ejecutarse con Node.js y **almacenamiento persistente en el navegador** al visualizarse directamente desde GitHub Pages.

### Conectar con Supabase (Recomendado para producción)

1. Cree un proyecto en [Supabase](https://supabase.com/).
2. Abra el **SQL Editor** de Supabase y ejecute el archivo [`supabase/schema.sql`](supabase/schema.sql).
   - Esto crea la tabla `ninos_navidad`, la tabla auxiliar `barrios_config`, los índices únicos anti-duplicados y activa **Row Level Security (RLS)** para proteger los datos personales de los niños.
3. Copie `.env.example` a `.env` y configure sus credenciales:

```bash
cp .env.example .env
```

Edite `.env`:

```env
PORT=3000
NODE_ENV=production

ADMIN_USER=coordinador
ADMIN_PASSWORD=SuClaveSeguraNavidad2026!
SESSION_SECRET=una-clave-secreta-larga-y-aleatoria-de-32-caracteres

SUPABASE_URL=https://su-proyecto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=su-clave-service-role-de-supabase
```

> **Importante de seguridad:** La clave `SUPABASE_SERVICE_ROLE_KEY` se usa exclusivamente en el servidor Node.js y **nunca** se envía al navegador.

---

## 🚀 Instalación y Ejecución Local

Requisitos: **Node.js 22 o superior**.

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar el servidor
npm start
```

Abra su navegador en `http://localhost:3000`.

- En modo desarrollo local (sin `.env` configurado), las credenciales iniciales por defecto son:
  - **Usuario:** `coordinador`
  - **Contraseña:** `Navidad2026!`
- Si no se configuran credenciales de Supabase, los registros se almacenan automáticamente de forma persistente en `data/registro_navidad.db` (tabla `ninos_navidad`).

---

## 🧪 Pruebas Automatizadas

Ejecute la suite completa de pruebas de integración (autenticación, validaciones, duplicados, estadísticas, filtros, barrios configurables y exportación a Excel):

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
