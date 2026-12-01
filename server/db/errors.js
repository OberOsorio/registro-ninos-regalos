class DuplicateError extends Error {
  constructor(message = 'Este niño ya se encuentra registrado con el mismo acudiente o número de contacto.') {
    super(message);
    this.name = 'DuplicateError';
    this.status = 409;
    this.code = 'DUPLICATE_RECORD';
  }
}

class AlreadyDeliveredError extends Error {
  constructor(message = 'Este regalo ya fue marcado como entregado.', existingEntrega = null) {
    super(message);
    this.name = 'AlreadyDeliveredError';
    this.status = 409;
    this.code = 'ALREADY_DELIVERED';
    this.existingEntrega = existingEntrega;
  }
}

class NotFoundError extends Error {
  constructor(message = 'No se encontró el registro solicitado.') {
    super(message);
    this.name = 'NotFoundError';
    this.status = 404;
    this.code = 'NOT_FOUND';
  }
}

module.exports = {
  DuplicateError,
  AlreadyDeliveredError,
  NotFoundError,
};
