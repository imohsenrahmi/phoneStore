import { db } from '../db.js';
import { newId } from '../utils.js';

type NotificationEvent = 'intake.requested' | 'ticket.created' | 'ticket.status_changed' | 'ticket.delivered' | 'invoice.payment_received' | 'organization.requested' | 'ticket.quote_sent' | 'ticket.quote_approved' | 'ticket.quote_rejected';

export async function dispatchNotification(eventName: NotificationEvent, recipient: string | null, payload: Record<string, unknown>): Promise<void> {
  const id = newId();
  const endpoint = process.env.NOTIFICATION_WEBHOOK_URL?.trim();
  if (!endpoint) {
    db.prepare(`INSERT INTO notifications (id, event_name, recipient, payload_json, status)
      VALUES (?, ?, ?, ?, 'SKIPPED')`).run(id, eventName, recipient, JSON.stringify(payload));
    return;
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(process.env.NOTIFICATION_WEBHOOK_TOKEN ? { authorization: `Bearer ${process.env.NOTIFICATION_WEBHOOK_TOKEN}` } : {}),
      },
      body: JSON.stringify({ id, event: eventName, recipient, occurredAt: new Date().toISOString(), data: payload }),
      signal: AbortSignal.timeout(5000),
    });
    db.prepare(`INSERT INTO notifications (id, event_name, recipient, payload_json, status, error_message)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, eventName, recipient, JSON.stringify(payload), response.ok ? 'SENT' : 'FAILED', response.ok ? null : `HTTP ${response.status}`);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 300) : 'Unknown webhook error';
    db.prepare(`INSERT INTO notifications (id, event_name, recipient, payload_json, status, error_message)
      VALUES (?, ?, ?, ?, 'FAILED', ?)`).run(id, eventName, recipient, JSON.stringify(payload), message);
  }
}
