import { supabaseAdmin } from '../config/supabase';

export type MessageRecord = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  read_at: string | null;
  sent_at: string;
};

export const messagesRepository = {
  async create(input: {
    conversationId: string;
    senderId: string;
    content: string;
  }): Promise<MessageRecord> {
    const { data, error } = await supabaseAdmin
      .from('messages')
      .insert({
        conversation_id: input.conversationId,
        sender_id: input.senderId,
        content: input.content
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  async listByConversation(conversationId: string): Promise<MessageRecord[]> {
    const { data, error } = await supabaseAdmin
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('sent_at', { ascending: true });

    if (error) {
      throw error;
    }

    return data ?? [];
  },

  async markRead(messageId: string, readAt: Date = new Date()): Promise<MessageRecord> {
    const { data, error } = await supabaseAdmin
      .from('messages')
      .update({ read_at: readAt.toISOString() })
      .eq('id', messageId)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  async findById(id: string): Promise<MessageRecord | null> {
    const { data, error } = await supabaseAdmin.from('messages').select('*').eq('id', id).maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },

  /** Newest `limit` messages (optionally older than `before`), returned oldest first. */
  async listPage(input: {
    conversationId: string;
    limit: number;
    before?: Pick<MessageRecord, 'id' | 'sent_at'>;
  }): Promise<MessageRecord[]> {
    let query = supabaseAdmin
      .from('messages')
      .select('*')
      .eq('conversation_id', input.conversationId)
      .order('sent_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(input.limit);

    if (input.before) {
      const { id, sent_at } = input.before;
      query = query.or(`sent_at.lt."${sent_at}",and(sent_at.eq."${sent_at}",id.lt.${id})`);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    return (data ?? []).reverse();
  },

  /** Marks everything the other participant sent as read; returns how many changed. */
  async markConversationRead(conversationId: string, readerId: string): Promise<number> {
    const { data, error } = await supabaseAdmin
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .neq('sender_id', readerId)
      .is('read_at', null)
      .select('id');

    if (error) {
      throw error;
    }

    return data?.length ?? 0;
  }
};
