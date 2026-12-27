import { supabaseAdmin } from '../config/supabase';
import type { MessageRecord } from './messages.repository';

export type ConversationRecord = {
  id: string;
  match_id: string;
  created_at: string;
};

/** Row shape of the list_conversations() SQL function. */
export type ConversationSummaryRecord = ConversationRecord & {
  job_id: string;
  job_title: string;
  job_status: string;
  student_id: string;
  student_name: string;
  student_avatar_url: string | null;
  company_id: string;
  company_name: string;
  company_logo_url: string | null;
  last_message: MessageRecord | null;
  unread_count: number;
};

export const conversationsRepository = {
  async createForMatch(matchId: string): Promise<ConversationRecord> {
    const { data, error } = await supabaseAdmin
      .from('conversations')
      .insert({ match_id: matchId })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  /** Idempotent and safe under concurrency: match_id is unique. */
  async ensureForMatch(matchId: string): Promise<ConversationRecord> {
    const { error } = await supabaseAdmin
      .from('conversations')
      .upsert({ match_id: matchId }, { onConflict: 'match_id', ignoreDuplicates: true });

    if (error) {
      throw error;
    }

    const conversation = await this.findByMatchId(matchId);
    if (!conversation) {
      throw new Error(`Conversation for match ${matchId} could not be created`);
    }

    return conversation;
  },

  async findById(id: string): Promise<ConversationRecord | null> {
    const { data, error } = await supabaseAdmin.from('conversations').select('*').eq('id', id).maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },

  async findByMatchId(matchId: string): Promise<ConversationRecord | null> {
    const { data, error } = await supabaseAdmin
      .from('conversations')
      .select('*')
      .eq('match_id', matchId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },

  /** Conversations the user takes part in, latest activity first. */
  async listForUser(userId: string): Promise<ConversationSummaryRecord[]> {
    const { data, error } = await supabaseAdmin.rpc('list_conversations', { p_user_id: userId });

    if (error) {
      throw error;
    }

    return (data ?? []) as ConversationSummaryRecord[];
  },

  /** Null when the conversation does not exist or the user is not part of it. */
  async findForUser(userId: string, conversationId: string): Promise<ConversationSummaryRecord | null> {
    const { data, error } = await supabaseAdmin.rpc('list_conversations', {
      p_user_id: userId,
      p_conversation_id: conversationId
    });

    if (error) {
      throw error;
    }

    return ((data ?? []) as ConversationSummaryRecord[])[0] ?? null;
  }
};
