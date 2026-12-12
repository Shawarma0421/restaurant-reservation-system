const AppError = require('../utils/AppError');

// Validates req.body / req.query / req.params against zod schemas.
// Usage: validate({ body: schema, params: schema, query: schema })
function validate(schemas) {
  return (req, res, next) => {
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (!result.success) {
        const details = result.error.issues.map((i) => ({
          field: i.path.join('.') || part,
          message: i.message,
        }));
        return next(new AppError(400, 'Validation failed', details));
      }
      // Express 5: req.query is a getter, so store parsed values separately
      req.validated = { ...(req.validated || {}), [part]: result.data };
    }
    next();
  };
}

module.exports = validate;
