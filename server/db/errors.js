class DuplicateError extends Error {
  constructor(message = 'Este niño ya se encuentra registrado con el mismo acudiente o número de contacto.') {
    super(message);
    this.name = 'DuplicateError';
    this.status = 409;
  }
}

class NotFoundError extends Error {
  constructor(message = 'No se encontró el registro solicitado.') {
    super(message);
    this.name = 'NotFoundError';
    this.status = 404;
  }
}

module.exports = {
  DuplicateError,
  NotFoundError,
};
