import { expect, it } from 'vitest';
import type { MessageDto } from './api/types';
import { mergeMessages } from './mergeMessages';

const message = (id: string, second: number, read_at: string | null = null): MessageDto => ({
  id,
  conversation_id: 'c',
  sender_id: 's',
  content: id,
  sent_at: `2026-01-01T00:00:0${second}Z`,
  read_at,
});

it('adds new messages in order without duplicating known ones', () => {
  const merged = mergeMessages([message('b', 2), message('a', 1)], [message('b', 2), message('c', 3)]);
  expect(merged.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
});

it('takes the read receipt from the newer copy', () => {
  expect(mergeMessages([message('a', 1)], [message('a', 1, 'now')])[0]?.read_at).toBe('now');
});
