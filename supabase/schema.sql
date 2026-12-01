-- ============================================================================
-- REGISTRO NAVIDEÑO DE NIÑOS — Esquema de Base de Datos para Supabase
-- ============================================================================
-- Ejecute este script en el SQL Editor de su proyecto en Supabase.
-- Crea la tabla principal `ninos_navidad`, la tabla auxiliar `barrios_config`
-- para listas desplegables configurables de barrios/veredas, índices de
-- prevención de duplicados y seguridad a nivel de fila (RLS) para proteger
-- los datos personales de los niños.

-- Habilitar extensión para UUIDs si aún no está activa
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tabla principal: ninos_navidad
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ninos_navidad (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_nino TEXT NOT NULL CHECK (char_length(trim(nombre_nino)) >= 2),
  edad INTEGER NOT NULL CHECK (edad >= 0 AND edad <= 17),
  sexo TEXT NOT NULL CHECK (sexo IN ('Masculino', 'Femenino')),
  departamento TEXT NOT NULL CHECK (char_length(trim(departamento)) >= 2),
  municipio TEXT NOT NULL CHECK (char_length(trim(municipio)) >= 2),
  barrio_vereda TEXT NOT NULL CHECK (char_length(trim(barrio_vereda)) >= 2),
  nombre_acudiente TEXT NOT NULL CHECK (char_length(trim(nombre_acudiente)) >= 2),
  telefono TEXT NOT NULL CHECK (telefono ~ '^[0-9]{7,15}$'),
  observaciones TEXT NOT NULL DEFAULT '',
  clave_duplicado_tel TEXT NOT NULL,
  clave_duplicado_acu TEXT NOT NULL,
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices únicos para prevenir registros duplicados por error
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
-- 3. Protección de datos personales de menores (Row Level Security - RLS)
-- ----------------------------------------------------------------------------
-- Se habilita RLS sin políticas públicas para `anon`, impidiendo cualquier
-- acceso directo no autorizado desde el navegador. Únicamente el backend
-- autenticado (mediante `service_role`) puede consultar y gestionar los datos.
ALTER TABLE public.ninos_navidad ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barrios_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ninos_navidad FROM anon;
REVOKE ALL ON TABLE public.barrios_config FROM anon;
