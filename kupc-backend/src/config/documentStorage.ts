import { env } from './env';
import { supabaseAdmin } from './supabase';

/** Long enough to click, short enough that a leaked link is useless soon after. */
const SIGNED_URL_TTL_SECONDS = 300;

export async function createSignedUrl(bucket: string, objectPath: string, downloadName?: string): Promise<string> {
  const { data, error } = await supabaseAdmin.storage
    .from(bucket)
    .createSignedUrl(objectPath, SIGNED_URL_TTL_SECONDS, downloadName ? { download: downloadName } : undefined);

  if (error) {
    throw error;
  }

  return data.signedUrl;
}

/** Private bucket holding company verification documents. */
export const documentStorage = {
  async upload(objectPath: string, buffer: Buffer, mimeType: string): Promise<void> {
    const { error } = await supabaseAdmin.storage
      .from(env.COMPANY_DOCUMENT_STORAGE_BUCKET)
      .upload(objectPath, buffer, { contentType: mimeType, upsert: false });

    if (error) {
      throw error;
    }
  },

  async deleteObjects(objectPaths: string[]): Promise<void> {
    if (objectPaths.length === 0) return;
    const { error } = await supabaseAdmin.storage.from(env.COMPANY_DOCUMENT_STORAGE_BUCKET).remove(objectPaths);

    if (error) {
      throw error;
    }
  },

  signedUrl(objectPath: string): Promise<string> {
    return createSignedUrl(env.COMPANY_DOCUMENT_STORAGE_BUCKET, objectPath);
  }
};
