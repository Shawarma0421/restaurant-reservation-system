const { query } = require('../db/pool');

// Records an audit event (FR-14). Never throws: an audit failure must not
// break the main action, but it is logged to the console.
async function logAudit({ actorId = null, action, entityType, entityId = null, details = null, ip = null }, client) {
  const runner = client || { query };
  try {
    await runner.query(
      `INSERT INTO audit_events (actor_id, action, entity_type, entity_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [actorId, action, entityType, entityId, details ? JSON.stringify(details) : null, ip]
    );
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

module.exports = { logAudit };
