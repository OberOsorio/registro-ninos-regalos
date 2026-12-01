const { createClient } = require('@supabase/supabase-js');
const { applyFiltersInMemory } = require('./sqliteRepository');
const { DuplicateError, NotFoundError } = require('./errors');

const PUBLIC_COLUMNS =
  'id, tipo_documento, numero_documento, nombre_nino, fecha_nacimiento, edad, sexo, departamento, municipio, barrio_vereda, nombre_acudiente, telefono, observaciones, autorizacion_datos, fecha_autorizacion, fecha_registro, fecha_actualizacion';

function formatForDb(payload) {
  return {
    ...payload,
    fecha_nacimiento: payload.fecha_nacimiento ? payload.fecha_nacimiento : null,
  };
}

function hydrate(row) {
  if (!row) return null;
  return {
    ...row,
    fecha_nacimiento: row.fecha_nacimiento || '',
    autorizacion_datos: Boolean(row.autorizacion_datos),
  };
}

function createSupabaseRepository(supabaseUrl, supabaseServiceRoleKey) {
  const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return {
    provider: 'supabase',

    async listNinos(filters = {}) {
      let query = supabase
        .from('ninos_navidad')
        .select(PUBLIC_COLUMNS)
        .order('fecha_registro', { ascending: false });

      if (filters.sexo && filters.sexo.trim()) {
        query = query.eq('sexo', filters.sexo.trim());
      }
      if (filters.departamento && filters.departamento.trim()) {
        query = query.eq('departamento', filters.departamento.trim());
      }
      if (filters.municipio && filters.municipio.trim()) {
        query = query.eq('municipio', filters.municipio.trim());
      }

      const { data, error } = await query;
      if (error) throw new Error(`Error consultando Supabase: ${error.message}`);

      return applyFiltersInMemory((data || []).map(hydrate), filters);
    },

    async getNinoById(id) {
      const { data, error } = await supabase
        .from('ninos_navidad')
        .select(PUBLIC_COLUMNS)
        .eq('id', id)
        .maybeSingle();

      if (error) throw new Error(`Error consultando registro en Supabase: ${error.message}`);
      return hydrate(data || null);
    },

    async createNino(payload) {
      const [byDoc, byTel, byAcu] = await Promise.all([
        supabase
          .from('ninos_navidad')
          .select('id')
          .eq('clave_duplicado_doc', payload.clave_duplicado_doc)
          .limit(1),
        supabase
          .from('ninos_navidad')
          .select('id')
          .eq('clave_duplicado_tel', payload.clave_duplicado_tel)
          .limit(1),
        supabase
          .from('ninos_navidad')
          .select('id')
          .eq('clave_duplicado_acu', payload.clave_duplicado_acu)
          .limit(1),
      ]);

      if (byDoc.error) throw new Error(`Error validando duplicados en Supabase: ${byDoc.error.message}`);
      if (byTel.error) throw new Error(`Error validando duplicados en Supabase: ${byTel.error.message}`);
      if (byAcu.error) throw new Error(`Error validando duplicados en Supabase: ${byAcu.error.message}`);

      if (byDoc.data && byDoc.data.length > 0) {
        throw new DuplicateError(
          `Ya existe un niño registrado con el documento ${payload.tipo_documento} ${payload.numero_documento}.`
        );
      }

      if ((byTel.data && byTel.data.length > 0) || (byAcu.data && byAcu.data.length > 0)) {
        throw new DuplicateError(
          `Ya existe un registro para "${payload.nombre_nino}" con el mismo acudiente o número de contacto.`
        );
      }

      const { data, error } = await supabase
        .from('ninos_navidad')
        .insert([formatForDb(payload)])
        .select(PUBLIC_COLUMNS)
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new DuplicateError(
            'Ya existe un registro duplicado para este documento o niño.'
          );
        }
        throw new Error(`Error guardando niño en Supabase: ${error.message}`);
      }

      return hydrate(data);
    },

    async updateNino(id, payload) {
      const current = await this.getNinoById(id);
      if (!current) {
        throw new NotFoundError('No se encontró el registro del niño que intenta editar.');
      }

      const [byDoc, byTel, byAcu] = await Promise.all([
        supabase
          .from('ninos_navidad')
          .select('id')
          .eq('clave_duplicado_doc', payload.clave_duplicado_doc)
          .neq('id', id)
          .limit(1),
        supabase
          .from('ninos_navidad')
          .select('id')
          .eq('clave_duplicado_tel', payload.clave_duplicado_tel)
          .neq('id', id)
          .limit(1),
        supabase
          .from('ninos_navidad')
          .select('id')
          .eq('clave_duplicado_acu', payload.clave_duplicado_acu)
          .neq('id', id)
          .limit(1),
      ]);

      if (byDoc.error) throw new Error(`Error validando duplicados en Supabase: ${byDoc.error.message}`);
      if (byTel.error) throw new Error(`Error validando duplicados en Supabase: ${byTel.error.message}`);
      if (byAcu.error) throw new Error(`Error validando duplicados en Supabase: ${byAcu.error.message}`);

      if (byDoc.data && byDoc.data.length > 0) {
        throw new DuplicateError(
          `Otro registro ya tiene asignado el documento ${payload.tipo_documento} ${payload.numero_documento}.`
        );
      }

      if ((byTel.data && byTel.data.length > 0) || (byAcu.data && byAcu.data.length > 0)) {
        throw new DuplicateError(
          `Otro registro ya coincide con "${payload.nombre_nino}" y el mismo acudiente o número de contacto.`
        );
      }

      const { data, error } = await supabase
        .from('ninos_navidad')
        .update(formatForDb(payload))
        .eq('id', id)
        .select(PUBLIC_COLUMNS)
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new DuplicateError(
            'Otro registro ya coincide con este documento o con el mismo niño y acudiente.'
          );
        }
        throw new Error(`Error actualizando registro en Supabase: ${error.message}`);
      }

      return hydrate(data);
    },

    async deleteNino(id) {
      const current = await this.getNinoById(id);
      if (!current) {
        throw new NotFoundError('No se encontró el registro del niño que intenta eliminar.');
      }

      const { error } = await supabase.from('ninos_navidad').delete().eq('id', id);
      if (error) throw new Error(`Error eliminando registro en Supabase: ${error.message}`);
      return current;
    },

    async getStats() {
      const { data, error } = await supabase.from('ninos_navidad').select('edad');
      if (error) throw new Error(`Error calculando estadísticas en Supabase: ${error.message}`);

      const rows = data || [];
      let de0a5 = 0;
      let de6a11 = 0;
      let de12 = 0;

      for (const row of rows) {
        if (row.edad >= 0 && row.edad <= 5) de0a5 += 1;
        else if (row.edad >= 6 && row.edad <= 11) de6a11 += 1;
        else if (row.edad === 12) de12 += 1;
      }

      return {
        total: rows.length,
        de0a5,
        de6a11,
        de12,
      };
    },

    async getFilterOptions() {
      const { data, error } = await supabase
        .from('ninos_navidad')
        .select('departamento, municipio, barrio_vereda');
      if (error) throw new Error(`Error consultando ubicaciones registradas: ${error.message}`);

      const rows = data || [];
      return {
        departamentos: [...new Set(rows.map((r) => r.departamento))].sort((a, b) =>
          a.localeCompare(b, 'es')
        ),
        municipios: [...new Set(rows.map((r) => r.municipio))].sort((a, b) =>
          a.localeCompare(b, 'es')
        ),
        barrios: [...new Set(rows.map((r) => r.barrio_vereda))].sort((a, b) =>
          a.localeCompare(b, 'es')
        ),
      };
    },

    async listBarrios({ departamento = '', municipio = '' } = {}) {
      const { data, error } = await supabase
        .from('barrios_config')
        .select('id, departamento, municipio, nombre, fecha_creacion')
        .order('nombre', { ascending: true });

      if (error) {
        if (error.code === '42P01') return [];
        throw new Error(`Error consultando barrios configurados: ${error.message}`);
      }

      const all = data || [];
      if (!departamento && !municipio) return all;

      return all.filter((item) => {
        const isGlobal = !item.departamento && !item.municipio;
        const matchesDeptoOnly = item.departamento === departamento && !item.municipio;
        const matchesExact = item.departamento === departamento && item.municipio === municipio;
        return isGlobal || matchesDeptoOnly || matchesExact;
      });
    },

    async createBarrio(payload) {
      const { data, error } = await supabase
        .from('barrios_config')
        .insert([payload])
        .select('id, departamento, municipio, nombre, fecha_creacion')
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new DuplicateError(`"${payload.nombre}" ya está en la lista configurable.`);
        }
        throw new Error(`Error guardando ubicación configurable: ${error.message}`);
      }
      return data;
    },

    async deleteBarrio(id) {
      const { data, error } = await supabase
        .from('barrios_config')
        .delete()
        .eq('id', id)
        .select('id, nombre')
        .maybeSingle();

      if (error) throw new Error(`Error eliminando ubicación configurable: ${error.message}`);
      if (!data) throw new NotFoundError('No se encontró la ubicación configurada.');
      return data;
    },

    close() {},
  };
}

module.exports = { createSupabaseRepository };
