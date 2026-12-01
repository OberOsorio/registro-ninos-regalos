const { createClient } = require('@supabase/supabase-js');
const {
  applyFiltersInMemory,
  computeStats,
  buildFilterOptions,
  paginateRows,
  normalizeEstadoEntrega,
} = require('./sqliteRepository');
const { DuplicateError, AlreadyDeliveredError, NotFoundError } = require('./errors');

const PUBLIC_COLUMNS =
  'id, tipo_documento, numero_documento, nombre_nino, fecha_nacimiento, edad, sexo, departamento, municipio, barrio_vereda, nombre_acudiente, telefono, observaciones, estado_entrega, fecha_entrega, responsable_entrega, autorizacion_datos, fecha_autorizacion, fecha_registro, fecha_actualizacion';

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
    estado_entrega: normalizeEstadoEntrega(row.estado_entrega),
    fecha_entrega: row.fecha_entrega || '',
    responsable_entrega: row.responsable_entrega || '',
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

  async function readAll() {
    const { data, error } = await supabase
      .from('ninos_navidad')
      .select(PUBLIC_COLUMNS)
      .order('fecha_registro', { ascending: false });
    if (error) throw new Error(`Error consultando Supabase: ${error.message}`);
    return (data || []).map(hydrate);
  }

  return {
    provider: 'supabase',

    async listNinos(filters = {}) {
      const all = await readAll();
      return applyFiltersInMemory(all, filters);
    },

    async queryDashboard(filters = {}, pagination = {}) {
      const all = await readAll();
      const filtered = applyFiltersInMemory(all, filters);
      const paged = paginateRows(filtered, pagination);
      return {
        registros: paged.items,
        totalFiltrados: filtered.length,
        pagination: paged.pagination,
        stats: computeStats(all),
        filterOptions: buildFilterOptions(all),
      };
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
        .insert([
          formatForDb({
            ...payload,
            estado_entrega: 'Pendiente',
            fecha_entrega: null,
            responsable_entrega: '',
          }),
        ])
        .select(PUBLIC_COLUMNS)
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new DuplicateError('Ya existe un registro duplicado para este documento o niño.');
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

    async updateEntrega(id, { estado_entrega, responsable_entrega = '', confirmar_cambio = false }) {
      const current = await this.getNinoById(id);
      if (!current) {
        throw new NotFoundError('No se encontró el registro del niño solicitado.');
      }

      if (current.estado_entrega === 'Entregado' && !confirmar_cambio) {
        throw new AlreadyDeliveredError(
          `El regalo de ${current.nombre_nino} ya fue marcado como entregado. Confirme si desea modificar o revertir la entrega.`,
          {
            estado_entrega: current.estado_entrega,
            fecha_entrega: current.fecha_entrega,
            responsable_entrega: current.responsable_entrega,
          }
        );
      }

      const nextEstado = normalizeEstadoEntrega(estado_entrega);
      const { data, error } = await supabase
        .from('ninos_navidad')
        .update({
          estado_entrega: nextEstado,
          fecha_entrega: nextEstado === 'Entregado' ? new Date().toISOString() : null,
          responsable_entrega: nextEstado === 'Entregado' ? responsable_entrega : '',
        })
        .eq('id', id)
        .select(PUBLIC_COLUMNS)
        .single();

      if (error) throw new Error(`Error actualizando entrega en Supabase: ${error.message}`);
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
      return computeStats(await readAll());
    },

    async getFilterOptions() {
      return buildFilterOptions(await readAll());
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
