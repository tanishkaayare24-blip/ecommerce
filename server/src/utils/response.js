/**
 * Every response uses the same envelope: { success, data, error, meta }.
 */
function ok(res, data, meta = null, status = 200) {
  return res.status(status).json({ success: true, data, error: null, meta });
}

function created(res, data, meta = null) {
  return ok(res, data, meta, 201);
}

function fail(res, status, error) {
  return res.status(status).json({ success: false, data: null, error, meta: null });
}

module.exports = { ok, created, fail };
