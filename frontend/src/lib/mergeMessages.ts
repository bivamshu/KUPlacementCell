import type { MessageDto } from './api/types';

/** Combines two sets of messages without duplicates, oldest first. `incoming` wins (it has newer read receipts). */
export function mergeMessages(known: MessageDto[], incoming: MessageDto[]): MessageDto[] {
  const byId = new Map(known.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.sent_at) - Date.parse(b.sent_at) || (a.id < b.id ? -1 : 1)
  );
}
