import session from 'express-session';
import { db } from './db.js';
export class SQLiteSessionStore extends session.Store {
    private readonly getStmt = db.prepare('SELECT sess,expires_at FROM sessions WHERE sid=?');
    private readonly setStmt = db.prepare(`INSERT INTO sessions (sid,sess,expires_at) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess,expires_at=excluded.expires_at`);
    constructor(private readonly ttlMs: number) { super(); db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(Date.now()); }
    override get(sid: string, callback: (err?: unknown, value?: session.SessionData | null) => void): void {
        try {
            const row = this.getStmt.get(sid) as {
                sess: string;
                expires_at: number;
            } | undefined;
            if (!row || row.expires_at <= Date.now()) {
                callback(null, null);
                return;
            }
            callback(null, JSON.parse(row.sess) as session.SessionData);
        }
        catch (e) {
            callback(e);
        }
    }
    override set(sid: string, value: session.SessionData, callback?: (err?: unknown) => void): void {
        try {
            const expiry = value.cookie?.expires ? new Date(value.cookie.expires).getTime() : Date.now() + this.ttlMs;
            this.setStmt.run(sid, JSON.stringify(value), expiry);
            callback?.();
        }
        catch (e) {
            callback?.(e);
        }
    }
    override touch(sid: string, value: session.SessionData, callback?: (err?: unknown) => void): void {
        try {
            const expiry = value.cookie?.expires ? new Date(value.cookie.expires).getTime() : Date.now() + this.ttlMs;
            db.prepare('UPDATE sessions SET expires_at=? WHERE sid=?').run(expiry, sid);
            callback?.();
        }
        catch (e) {
            callback?.(e);
        }
    }
    override destroy(sid: string, callback?: (err?: unknown) => void): void { try {
        db.prepare('DELETE FROM sessions WHERE sid=?').run(sid);
        callback?.();
    }
    catch (e) {
        callback?.(e);
    } }
}

