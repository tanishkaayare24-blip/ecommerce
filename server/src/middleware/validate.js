/**
 * Validate req.body / req.query / req.params against Zod schemas.
 * Parsed (coerced, defaulted, stripped) values replace the raw ones on `req.valid`.
 *
 *   router.post('/', validate({ body: createSchema }), controller.create)
 */
function validate(schemas) {
  return (req, res, next) => {
    req.valid = req.valid || {};
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) {
        req.valid[part] = schemas[part].parse(req[part] ?? {});
      }
    }
    next();
  };
}

module.exports = validate;
