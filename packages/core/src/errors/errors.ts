// Domain failures. The server maps them to HTTP in one place (apps/server/src/http/).
export class NotFoundError extends Error {
  override readonly name = 'NotFoundError';
}

export class ValidationError extends Error {
  override readonly name = 'ValidationError';
}

export class ConflictError extends Error {
  override readonly name = 'ConflictError';
}

export class ForbiddenError extends Error {
  override readonly name = 'ForbiddenError';
}
