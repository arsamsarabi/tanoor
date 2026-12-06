// The API answers errors as `{ error }`. unwrap turns openapi-fetch's `{ data, error, response }` into
// the data or a thrown ApiError, so queries and mutations see failures with their status.

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The data of a successful call; throws an ApiError with the server's message (or '') otherwise. */
export function unwrap<T>(res: { data?: T; error?: { error?: string } | unknown; response: Response }): T {
  if (res.response.ok) return res.data as T;
  const error = res.error as { error?: unknown } | undefined;
  throw new ApiError(typeof error?.error === 'string' ? error.error : '', res.response.status);
}
