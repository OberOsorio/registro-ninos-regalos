-- ============================================================================
-- REGISTRO NAVIDEÑO DE NIÑOS — Esquema de Base de Datos para Supabase
-- ============================================================================
-- Ejecute este script en el SQL Editor de su proyecto en Supabase.
-- Crea la tabla principal `ninos_navidad` (con soporte de documento de identidad,
-- fecha de nacimiento y constancia de autorización Ley 1581 de 2012), la tabla
-- auxiliar `barrios_config`, índices anti-duplicado y Row Level Security (RLS).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tabla principal: ninos_navidad
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ninos_navidad (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_documento TEXT NOT NULL CHECK (tipo_documento IN ('RC', 'TI', 'NUIP', 'PPT', 'CE', 'PAS')),
  numero_documento TEXT NOT NULL CHECK (numero_documento ~ '^[0-9]{5,15}$'),
  nombre_nino TEXT NOT NULL CHECK (char_length(trim(nombre_nino)) >= 2),
  fecha_nacimiento DATE NULL,
  edad INTEGER NOT NULL CHECK (edad >= 0 AND edad <= 12),
  sexo TEXT NOT NULL CHECK (sexo IN ('Niño', 'Niña')),
  departamento TEXT NOT NULL CHECK (char_length(trim(departamento)) >= 2),
  municipio TEXT NOT NULL CHECK (char_length(trim(municipio)) >= 2),
  barrio_vereda TEXT NOT NULL CHECK (char_length(trim(barrio_vereda)) >= 2),
  nombre_acudiente TEXT NOT NULL CHECK (char_length(trim(nombre_acudiente)) >= 2),
  telefono TEXT NOT NULL CHECK (telefono ~ '^[0-9]{7,15}$'),
  observaciones TEXT NOT NULL DEFAULT '',
  estado_entrega TEXT NOT NULL DEFAULT 'Pendiente' CHECK (estado_entrega IN ('Pendiente', 'Entregado')),
  fecha_entrega TIMESTAMPTZ NULL,
  responsable_entrega TEXT NOT NULL DEFAULT '',
  autorizacion_datos BOOLEAN NOT NULL DEFAULT TRUE CHECK (autorizacion_datos = TRUE),
  fecha_autorizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  clave_duplicado_doc TEXT NOT NULL,
  clave_duplicado_tel TEXT NOT NULL,
  clave_duplicado_acu TEXT NOT NULL,
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices únicos para prevenir registros duplicados por documento o nombre+acudiente/teléfono
CREATE UNIQUE INDEX IF NOT EXISTS idx_ninos_navidad_duplicado_doc
  ON public.ninos_navidad (clave_duplicado_doc);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ninos_navidad_duplicado_tel
  ON public.ninos_navidad (clave_duplicado_tel);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ninos_navidad_duplicado_acu
  ON public.ninos_navidad (clave_duplicado_acu);

-- Índices de consulta rápida para filtros y estadísticas
CREATE INDEX IF NOT EXISTS idx_ninos_navidad_edad
  ON public.ninos_navidad (edad);

CREATE INDEX IF NOT EXISTS idx_ninos_navidad_sexo
  ON public.ninos_navidad (sexo);

CREATE INDEX IF NOT EXISTS idx_ninos_navidad_ubicacion
  ON public.ninos_navidad (departamento, municipio, barrio_vereda);

CREATE INDEX IF NOT EXISTS idx_ninos_navidad_fecha
  ON public.ninos_navidad (fecha_registro DESC);

-- Trigger para actualizar `fecha_actualizacion` automáticamente
CREATE OR REPLACE FUNCTION public.actualizar_fecha_modificacion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.fecha_actualizacion = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ninos_navidad_actualizacion ON public.ninos_navidad;
CREATE TRIGGER trg_ninos_navidad_actualizacion
  BEFORE UPDATE ON public.ninos_navidad
  FOR EACH ROW
  EXECUTE FUNCTION public.actualizar_fecha_modificacion();

-- ----------------------------------------------------------------------------
-- 2. Tabla auxiliar: barrios_config (Barrios, corregimientos o veredas configurables)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.barrios_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departamento TEXT NOT NULL DEFAULT '',
  municipio TEXT NOT NULL DEFAULT '',
  nombre TEXT NOT NULL CHECK (char_length(trim(nombre)) >= 2),
  nombre_normalizado TEXT NOT NULL,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_barrios_config_unico
  ON public.barrios_config (departamento, municipio, nombre_normalizado);

-- ----------------------------------------------------------------------------
-- 3. Protección de datos personales de menores (Ley 1581 de 2012 + RLS)
-- ----------------------------------------------------------------------------
-- Se habilita RLS sin políticas públicas para `anon`, impidiendo cualquier
-- lectura o modificación directa desde el navegador. Únicamente el backend
-- autenticado (mediante `service_role`) gestiona los datos.
ALTER TABLE public.ninos_navidad ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barrios_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ninos_navidad FROM anon;
REVOKE ALL ON TABLE public.barrios_config FROM anon;
