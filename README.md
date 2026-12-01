# 🎄 REGISTRO NAVIDEÑO DE NIÑOS 🎁

> *Una Navidad llena de alegría, ilusión y regalos para nuestros niños.*

🌐 **Página de registro en vivo:** https://oberosorio.github.io/registro-ninos-regalos/

Aplicación web Full Stack moderna, rápida, sencilla y adaptable a celulares, tabletas y computadores, diseñada exclusivamente para registrar a los niños que recibirán regalos durante la celebración de Navidad.

---

## ✨ Funcionalidades Principales

- **Formulario Público de Registro Sencillo y Completo:**
  - Nombre completo del niño (texto).
  - Edad (lista desplegable de `0` a `17` años).
  - Sexo (lista desplegable `Masculino` / `Femenino`).
  - Departamento y Municipio (listas desplegables dependientes con los 32 departamentos de Colombia + Bogotá D.C. y sus municipios).
  - Barrio, corregimiento o vereda (campo de texto o lista desplegable configurable).
  - Nombre del padre, madre o acudiente (texto).
  - Número de contacto (campo numérico validado).
  - Observaciones (campo opcional).
- **Prevención de Errores y Duplicados:**
  - Validación obligatoria en frontend y backend (no permite registros incompletos).
  - Detección automática de registros duplicados (insensible a mayúsculas, acentos y espacios) permitiendo registrar hermanos del mismo acudiente.
- **Gestión Privada y Protección de Datos de Menores:**
  - Los registros enviados son confidenciales y no son visibles públicamente en la página de inscripción.
  - Panel privado separado con acceso restringido para consultar estadísticas (total, 0 a 5 años y 6 a 11 años), buscar, filtrar, editar, eliminar con confirmación, exportar a **Excel (`.xlsx`)** e imprimir el listado.
  - Seguridad a nivel de fila (**Row Level Security**) en Supabase.

---

## 🗄️ Base de Datos (`ninos_navidad`)

La aplicación soporta **Supabase (PostgreSQL)** de forma nativa y **SQLite local persistente** al ejecutarse con Node.js.

### Conectar con Supabase (Recomendado para producción)

1. Cree un proyecto en [Supabase](https://supabase.com/).
2. Abra el **SQL Editor** de Supabase y ejecute el archivo [`supabase/schema.sql`](supabase/schema.sql).
3. Copie `.env.example` a `.env` y configure sus variables:

```bash
cp .env.example .env
```

```env
PORT=3000
NODE_ENV=production

ADMIN_USER=su-usuario
ADMIN_PASSWORD=su-clave-segura
SESSION_SECRET=una-clave-secreta-larga-y-aleatoria-de-32-caracteres

SUPABASE_URL=https://su-proyecto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=su-clave-service-role-de-supabase
```

---

## 🚀 Instalación y Ejecución Local

Requisitos: **Node.js 22 o superior**.

```bash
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
