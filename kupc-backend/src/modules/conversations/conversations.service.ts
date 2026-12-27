import type { ConversationSummaryRecord } from '../../database/conversations.repository';
import { conversationsRepository } from '../../database/conversations.repository';
import { matchesRepository } from '../../database/matches.repository';
import { messagesRepository } from '../../database/messages.repository';
import { notificationsRepository } from '../../database/notifications.repository';
import { logger } from '../../utils/logger';
import { Role } from '../auth';
import { matchNotFoundError } from '../matches/matches.errors';
import { notifyNewMessage } from '../notifications/notifications.service';
import { conversationNotFoundError, messageNotFoundError } from './conversations.errors';
import { toConversationSummaryDto, toMessageDto } from './conversations.mapper';
import type {
  ConversationDto,
  CreateMessageServiceInput,
  EnsureConversationServiceInput,
  MarkReadResult,
  MessageDto
} from './conversations.types';

export type ConversationViewer = {
  id: string;
  role: Role;
};

const DEFAULT_PAGE_SIZE = 50;

/** Outsiders get the same 404 as unknown ids, so conversation ids cannot be probed. */
async function requireConversation(
  viewer: ConversationViewer,
  conversationId: string
): Promise<ConversationSummaryRecord> {
  const conversation = await conversationsRepository.findForUser(viewer.id, conversationId);

  if (!conversation) {
    throw conversationNotFoundError();
  }

  return conversation;
}

export const conversationsService = {
  async listMine(viewer: ConversationViewer): Promise<ConversationDto[]> {
    return (await conversationsRepository.listForUser(viewer.id)).map(toConversationSummaryDto);
  },

  async ensure(
    viewer: ConversationViewer,
    input: EnsureConversationServiceInput
  ): Promise<ConversationDto> {
    const match = await matchesRepository.findById(input.matchId);

    if (!match || (match.student_id !== viewer.id && match.company_id !== viewer.id)) {
      throw matchNotFoundError();
    }

    const conversation = await conversationsRepository.ensureForMatch(match.id);
    return toConversationSummaryDto(await requireConversation(viewer, conversation.id));
  },

  async getById(viewer: ConversationViewer, conversationId: string): Promise<ConversationDto> {
    return toConversationSummaryDto(await requireConversation(viewer, conversationId));
  },

  async listMessages(
    viewer: ConversationViewer,
    conversationId: string,
    query?: { limit?: number; before?: string }
  ): Promise<MessageDto[]> {
    await requireConversation(viewer, conversationId);

    const before = query?.before ? await messagesRepository.findById(query.before) : undefined;
    if (query?.before && before?.conversation_id !== conversationId) {
      throw messageNotFoundError();
    }

    const messages = await messagesRepository.listPage({
      conversationId,
      limit: query?.limit ?? DEFAULT_PAGE_SIZE,
      before: before ?? undefined
    });

    return messages.map(toMessageDto);
  },

  async sendMessage(
    viewer: ConversationViewer,
    conversationId: string,
    input: CreateMessageServiceInput
  ): Promise<MessageDto> {
    const conversation = await requireConversation(viewer, conversationId);

    const message = await messagesRepository.create({
      conversationId,
      senderId: viewer.id,
      content: input.content
    });

    const sentByStudent = conversation.student_id === viewer.id;
    await notifyNewMessage(sentByStudent ? conversation.company_id : conversation.student_id, {
      conversation_id: conversationId,
      sender_name: sentByStudent ? conversation.student_name : conversation.company_name
    });

    return toMessageDto(message);
  },

  async markRead(viewer: ConversationViewer, conversationId: string): Promise<MarkReadResult> {
    await requireConversation(viewer, conversationId);
    const updated = await messagesRepository.markConversationRead(conversationId, viewer.id);

    await notificationsRepository
      .markConversationRead(viewer.id, conversationId)
      .catch((error) => logger.error('Failed to clear message notification', error));

    return { updated };
  }
};
