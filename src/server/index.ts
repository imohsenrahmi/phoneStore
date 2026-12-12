import 'dotenv/config';
import { app } from './app.js';
import { db } from './db.js';

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '127.0.0.1';
const server = app.listen(port, host, () => {
  console.info(`[afshar] API listening on http://${host}:${port}`);
  console.info(`[afshar] SQLite database: ${process.env.DATABASE_PATH ?? './data/afshar.sqlite'}`);
});

function shutdown(signal: string): void {
  console.info(`[afshar] ${signal} received; closing server.`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
