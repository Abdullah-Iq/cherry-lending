export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const badRequest = (m) => new ApiError(400, m);
export const forbidden = (m = 'You are not allowed to do this.') => new ApiError(403, m);
export const notFound = (m = 'Not found.') => new ApiError(404, m);
export const conflict = (m) => new ApiError(409, m);
export const notConfigured = (what) => new ApiError(503, `${what} is not configured on the server yet.`);

export function errorHandler(err, _req, res, _next) {
  const status = err.status ?? 500;
  if (status >= 500 && !(err instanceof ApiError)) console.error(err);
  // Internal details never reach the client.
  const message = err instanceof ApiError || status < 500 ? err.message : 'Something went wrong. Please try again.';
  res.status(status).json({ error: message, ...(err.details ? { details: err.details } : {}) });
}
