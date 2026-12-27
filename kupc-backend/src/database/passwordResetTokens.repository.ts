import { supabaseAdmin } from '../config/supabase';

export type PasswordResetTokenRecord = {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
};

export const passwordResetTokensRepository = {
  async create(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    const { error } = await supabaseAdmin.from('password_reset_tokens').insert({
      user_id: input.userId,
      token_hash: input.tokenHash,
      expires_at: input.expiresAt.toISOString()
    });

    if (error) {
      throw error;
    }
  },

  async countCreatedSince(userId: string, since: Date): Promise<number> {
    const { count, error } = await supabaseAdmin
      .from('password_reset_tokens')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', since.toISOString());

    if (error) {
      throw error;
    }

    return count ?? 0;
  },

  /**
   * Atomically claims an unused, unexpired token, so two requests with the same
   * link cannot both succeed.
   */
  async consume(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from('password_reset_tokens')
      .update({ consumed_at: now })
      .eq('token_hash', tokenHash)
      .is('consumed_at', null)
      .gt('expires_at', now)
      .select()
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  },

  async consumeAllForUser(userId: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from('password_reset_tokens')
      .update({ consumed_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('consumed_at', null);

    if (error) {
      throw error;
    }
  }
};
