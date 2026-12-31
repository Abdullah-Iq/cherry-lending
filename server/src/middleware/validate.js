import { ApiError } from './errors.js';

/** validate(schema) checks req.body; validate(schema, 'query') checks the query string. Result: req.valid */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    const err = new ApiError(400, details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join('; '));
    err.details = details;
    throw err;
  }
  req.valid = result.data;
  next();
};
