import session from 'express-session';
import { db } from './db.js';

type StoredSession = session.SessionData;

export class SQLiteSessionStore extends session.Store {
  private readonly getStatement = db.prepare('SELECT sess, expires_at FROM sessions WHERE sid = ?');
  private readonly setStatement = db.prepare(`INSERT INTO sessions (sid, sess, expires_at) VALUES (?, ?, ?)
    ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires_at = excluded.expires_at`);
  private readonly deleteStatement = db.prepare('DELETE FROM sessions WHERE sid = ?');
  private readonly touchStatement = db.prepare('UPDATE sessions SET expires_at = ? WHERE sid = ?');

  constructor(private readonly ttlMs: number) {
    super();
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  }

  override get(sid: string, callback: (err: unknown, session?: StoredSession | null) => void): void {
    try {
      const row = this.getStatement.get(sid) as { sess: string; expires_at: number } | undefined;
      if (!row || row.expires_at <= Date.now()) {
        if (row) this.deleteStatement.run(sid);
        callback(null, null);
        return;
      }
      callback(null, JSON.parse(row.sess) as StoredSession);
    } catch (error) { callback(error); }
  }

  override set(sid: string, value: StoredSession, callback?: (err?: unknown) => void): void {
    try {
      const expires = value.cookie?.expires ? new Date(value.cookie.expires).getTime() : Date.now() + this.ttlMs;
      this.setStatement.run(sid, JSON.stringify(value), expires);
      callback?.();
    } catch (error) { callback?.(error); }
  }

  override touch(sid: string, value: StoredSession, callback?: (err?: unknown) => void): void {
    try {
      const expires = value.cookie?.expires ? new Date(value.cookie.expires).getTime() : Date.now() + this.ttlMs;
      this.touchStatement.run(expires, sid);
      callback?.();
    } catch (error) { callback?.(error); }
  }

  override destroy(sid: string, callback?: (err?: unknown) => void): void {
    try { this.deleteStatement.run(sid); callback?.(); }
    catch (error) { callback?.(error); }
  }

  clearExpired(): void { db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now()); }
}
