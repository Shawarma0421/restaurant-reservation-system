const app = require('./app');
const { port } = require('./config/env');
const { pool } = require('./db/pool');

const server = app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});

function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
