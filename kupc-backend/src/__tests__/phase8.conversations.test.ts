import request from 'supertest';

jest.mock('../database/conversations.repository', () => ({
  conversationsRepository: { ensureForMatch: jest.fn(), listForUser: jest.fn(), findForUser: jest.fn() }
}));
jest.mock('../database/messages.repository', () => ({
  messagesRepository: { create: jest.fn(), findById: jest.fn(), listPage: jest.fn(), markConversationRead: jest.fn() }
}));
jest.mock('../database/matches.repository', () => ({ matchesRepository: { findById: jest.fn() } }));
jest.mock('../database/notifications.repository', () => ({
  notificationsRepository: {
    create: jest.fn(),
    hasUnreadForConversation: jest.fn(),
    markConversationRead: jest.fn()
  }
}));
jest.mock('../middleware/authenticate', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { id: req.get('x-test-id'), role: req.get('x-test-role'), sessionId: 's', status: 'active' };
    next();
  }
}));

import app from '../app';
import { conversationsRepository } from '../database/conversations.repository';
import { matchesRepository } from '../database/matches.repository';
import { messagesRepository } from '../database/messages.repository';
import { notificationsRepository } from '../database/notifications.repository';

const studentId = '550e8400-e29b-41d4-a716-446655440001';
const companyId = '550e8400-e29b-41d4-a716-446655440002';
const outsiderId = '550e8400-e29b-41d4-a716-446655440003';
const matchId = '550e8400-e29b-41d4-a716-446655440004';
const conversationId = '550e8400-e29b-41d4-a716-446655440005';
const messageId = '550e8400-e29b-41d4-a716-446655440006';
const url = `/api/v1/conversations/${conversationId}`;

const row = {
  id: conversationId,
  match_id: matchId,
  created_at: '2026-12-01T00:00:00Z',
  job_id: 'job',
  job_title: 'Backend Intern',
  job_status: 'open',
  student_id: studentId,
  student_name: 'Asha',
  student_avatar_url: null,
  company_id: companyId,
  company_name: 'Acme',
  company_logo_url: null,
  last_message: null,
  unread_count: 0
};
const message = {
  id: messageId,
  conversation_id: conversationId,
  sender_id: studentId,
  content: 'Hello',
  sent_at: '2026-12-01T00:00:01Z',
  read_at: null
};

const as = (id: string, role: string) => ({ 'x-test-id': id, 'x-test-role': role });
const student = as(studentId, 'STUDENT');
const outsider = as(outsiderId, 'STUDENT');

beforeEach(() => {
  (conversationsRepository.findForUser as jest.Mock).mockImplementation(async (userId: string) =>
    userId === studentId || userId === companyId ? row : null
  );
  (messagesRepository.create as jest.Mock).mockResolvedValue(message);
  (messagesRepository.listPage as jest.Mock).mockResolvedValue([message]);
  (notificationsRepository.markConversationRead as jest.Mock).mockResolvedValue(undefined);
});

describe('conversations API', () => {
  it('opens the conversation for a match participant', async () => {
    (matchesRepository.findById as jest.Mock).mockResolvedValue({ id: matchId, student_id: studentId, company_id: companyId });
    (conversationsRepository.ensureForMatch as jest.Mock).mockResolvedValue({ id: conversationId });

    const res = await request(app).post('/api/v1/conversations/ensure').set(student).send({ match_id: matchId });

    expect(res.status).toBeLessThan(300);
    expect(res.body.data).toMatchObject({ id: conversationId, company: { company_name: 'Acme' }, unread_count: 0 });
  });

  it('hides a match from outsiders and creates nothing', async () => {
    (matchesRepository.findById as jest.Mock).mockResolvedValue({ id: matchId, student_id: studentId, company_id: companyId });

    const res = await request(app).post('/api/v1/conversations/ensure').set(outsider).send({ match_id: matchId });

    expect(res.status).toBe(404);
    expect(conversationsRepository.ensureForMatch).not.toHaveBeenCalled();
  });

  it.each([
    ['get', url],
    ['get', `${url}/messages`],
    ['post', `${url}/messages`],
    ['post', `${url}/read`]
  ] as const)('answers 404 to outsiders: %s %s', async (method, path) => {
    const res = await request(app)[method](path).set(outsider).send(method === 'post' ? { content: 'hi' } : undefined);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('CONVERSATION_NOT_FOUND');
    expect(messagesRepository.create).not.toHaveBeenCalled();
  });

  it('sends as the signed-in user and notifies the other side', async () => {
    const res = await request(app).post(`${url}/messages`).set(student).send({ content: '  Hello ', sender_id: outsiderId });

    expect(res.status).toBe(201);
    expect(messagesRepository.create).toHaveBeenCalledWith({ conversationId, senderId: studentId, content: 'Hello' });
    expect(notificationsRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: companyId, type: 'message' })
    );
  });

  it('does not stack notifications while one is unread', async () => {
    (notificationsRepository.hasUnreadForConversation as jest.Mock).mockResolvedValueOnce(true);
    await request(app).post(`${url}/messages`).set(student).send({ content: 'Again' });
    expect(notificationsRepository.create).not.toHaveBeenCalled();
  });

  it('still delivers the message when the notification fails', async () => {
    (notificationsRepository.create as jest.Mock).mockRejectedValueOnce(new Error('db'));
    const res = await request(app).post(`${url}/messages`).set(student).send({ content: 'Hello' });
    expect(res.status).toBe(201);
  });

  it('rejects a paging cursor from another conversation', async () => {
    (messagesRepository.findById as jest.Mock).mockResolvedValue({ ...message, conversation_id: 'other' });
    const res = await request(app).get(`${url}/messages?before=${messageId}`).set(student);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MESSAGE_NOT_FOUND');
  });

  it('marks only received messages read', async () => {
    (messagesRepository.markConversationRead as jest.Mock).mockResolvedValue(3);
    const res = await request(app).post(`${url}/read`).set(student);
    expect(res.body.data).toEqual({ updated: 3 });
    expect(messagesRepository.markConversationRead).toHaveBeenCalledWith(conversationId, studentId);
  });
});
