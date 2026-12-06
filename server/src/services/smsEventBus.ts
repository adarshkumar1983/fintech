import { EventEmitter } from 'events';

export interface SmsWebhookEvent {
  userId: string;
  status: string;
  message: string;
  receivedAt: string;
}

class SmsEventBus extends EventEmitter {}

export const smsEventBus = new SmsEventBus();
smsEventBus.setMaxListeners(100);

export function emitSmsWebhookEvent(event: SmsWebhookEvent): void {
  smsEventBus.emit(`user:${event.userId}`, event);
}
