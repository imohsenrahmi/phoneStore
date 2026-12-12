import { randomBytes, randomUUID } from 'node:crypto';
import { db } from './db.js';

export const newId = (): string => randomUUID();
export const newTicketNumber = (): string => `AF-${randomBytes(4).toString('hex').toUpperCase()}`;
export const newInvoiceNumber = (): string => `INV-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;

export function audit(actorId: string | null, action: string, entityType: string, entityId: string | null, metadata: unknown = {}): void {
  db.prepare(`INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?)`)
    .run(newId(), actorId, action, entityType, entityId, JSON.stringify(metadata));
}

export function parseSetting<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value_json FROM shop_settings WHERE key = ?').get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try { return JSON.parse(row.value_json) as T; } catch { return fallback; }
}
