/** OpenAPI for chat, notifications, reports, dashboards, account and admin endpoints. */

type Method = 'get' | 'post' | 'patch' | 'delete';

const uuid = { type: 'string', format: 'uuid' };
const dateTime = { type: 'string', format: 'date-time' };
const text = { type: 'string' };
const count = { type: 'integer' };

const object = (properties: Record<string, unknown>, required?: string[]) => ({
  type: 'object',
  ...(required ? { required } : {}),
  properties
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (items: unknown) => ({ type: 'array', items });
const pageOf = (items: unknown) => object({ items: arrayOf(items), total: count });
const query = (name: string, schema: unknown) => ({ name, in: 'query', schema });

const pagination = [
  query('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 }),
  query('offset', { type: 'integer', minimum: 0, default: 0 })
];

function operation(options: {
  tag: string;
  summary: string;
  path: string;
  data?: unknown;
  body?: unknown;
  multipart?: boolean;
  parameters?: unknown[];
  status?: string;
  errors?: Record<string, string>;
  public?: boolean;
}) {
  const pathParams = [...options.path.matchAll(/\{(\w+)\}/g)].map((match) => ({
    name: match[1],
    in: 'path',
    required: true,
    schema: uuid
  }));

  return {
    tags: [options.tag],
    summary: options.summary,
    ...(options.public ? {} : { security: [{ bearerAuth: [] }] }),
    parameters: [...pathParams, ...(options.parameters ?? [])],
    ...(options.body
      ? {
          requestBody: {
            required: true,
            content: { [options.multipart ? 'multipart/form-data' : 'application/json']: { schema: options.body } }
          }
        }
      : {}),
    responses: {
      [options.status ?? '200']: {
        description: 'Success',
        content: {
          'application/json': {
            schema: { allOf: [ref('SuccessEnvelope'), object({ data: options.data ?? { type: 'object' } })] }
          }
        }
      },
      ...Object.fromEntries(
        Object.entries(options.errors ?? {}).map(([status, description]) => [status, { description }])
      )
    }
  };
}

function define(
  method: Method,
  path: string,
  options: Omit<Parameters<typeof operation>[0], 'path'>
): [string, Method, ReturnType<typeof operation>] {
  return [path, method, operation({ ...options, path })];
}

export const launchSchemas = {
  Message: object({
    id: uuid,
    conversation_id: uuid,
    sender_id: uuid,
    content: text,
    sent_at: dateTime,
    read_at: { ...dateTime, nullable: true }
  }),
  Conversation: object({
    id: uuid,
    match_id: uuid,
    created_at: dateTime,
    job: object({ id: uuid, title: text, status: text }),
    student: object({ id: uuid, full_name: text, avatar_url: { ...text, nullable: true } }),
    company: object({ id: uuid, company_name: text, logo_url: { ...text, nullable: true } }),
    last_message: { allOf: [ref('Message')], nullable: true },
    unread_count: count
  }),
  Notification: object({
    id: uuid,
    type: { ...text, enum: ['match', 'message', 'verification'] },
    payload: { type: 'object' },
    read_at: { ...dateTime, nullable: true },
    created_at: dateTime
  }),
  VerificationDocument: object({
    id: uuid,
    document_type: { ...text, enum: ['registration_certificate', 'pan_vat_certificate', 'other'] },
    file_name: { ...text, nullable: true },
    status: { ...text, enum: ['pending', 'approved', 'rejected'] },
    created_at: dateTime,
    reviewed_at: { ...dateTime, nullable: true }
  })
};

const email = object({ email: { ...text, format: 'email' } }, ['email']);
const signedUrl = object({ url: { ...text, format: 'uri' } });

const operations = [
  define('post', '/auth/resend-otp', { tag: 'Auth', summary: 'Send a new student verification code', body: email, public: true, errors: { '429': 'OTP_RESEND_TOO_SOON or RATE_LIMITED' } }),
  define('post', '/auth/forgot-password', { tag: 'Auth', summary: 'Email a password reset link', body: email, public: true }),
  define('post', '/auth/reset-password', { tag: 'Auth', summary: 'Set a new password with a reset token', body: object({ token: text, password: text }, ['token', 'password']), public: true, errors: { '400': 'INVALID_RESET_TOKEN' } }),
  define('post', '/auth/change-password', { tag: 'Auth', summary: 'Change password and sign out every device', body: object({ current_password: text, new_password: text }, ['current_password', 'new_password']), errors: { '400': 'INCORRECT_PASSWORD' } }),
  define('delete', '/auth/me', { tag: 'Auth', summary: 'Permanently delete my account', body: object({ password: text }, ['password']), errors: { '400': 'INCORRECT_PASSWORD' } }),

  define('get', '/conversations/me', { tag: 'Conversations', summary: 'List my conversations, latest activity first', data: arrayOf(ref('Conversation')) }),
  define('post', '/conversations/ensure', { tag: 'Conversations', summary: 'Get or create the conversation for a match', body: object({ match_id: uuid }, ['match_id']), data: ref('Conversation'), errors: { '404': 'MATCH_NOT_FOUND' } }),
  define('get', '/conversations/{id}', { tag: 'Conversations', summary: 'Get one conversation', data: ref('Conversation'), errors: { '404': 'CONVERSATION_NOT_FOUND' } }),
  define('get', '/conversations/{id}/messages', { tag: 'Conversations', summary: 'List messages, oldest first', parameters: [query('limit', { type: 'integer', minimum: 1, maximum: 100, default: 50 }), query('before', uuid)], data: arrayOf(ref('Message')), errors: { '404': 'CONVERSATION_NOT_FOUND or MESSAGE_NOT_FOUND' } }),
  define('post', '/conversations/{id}/messages', { tag: 'Conversations', summary: 'Send a message', body: object({ content: { ...text, minLength: 1, maxLength: 4000 } }, ['content']), status: '201', data: ref('Message'), errors: { '404': 'CONVERSATION_NOT_FOUND', '429': 'RATE_LIMITED' } }),
  define('post', '/conversations/{id}/read', { tag: 'Conversations', summary: 'Mark received messages as read', data: object({ updated: count }), errors: { '404': 'CONVERSATION_NOT_FOUND' } }),

  define('get', '/notifications', { tag: 'Notifications', summary: 'List my latest notifications', data: arrayOf(ref('Notification')) }),
  define('get', '/notifications/unread-count', { tag: 'Notifications', summary: 'Count unread notifications', data: object({ unread: count }) }),
  define('post', '/notifications/read-all', { tag: 'Notifications', summary: 'Mark every notification read' }),
  define('post', '/notifications/{id}/read', { tag: 'Notifications', summary: 'Mark one notification read', errors: { '404': 'NOTIFICATION_NOT_FOUND' } }),

  define('post', '/reports', { tag: 'Reports', summary: 'Report a company (student) or student (company)', body: object({ target_user_id: uuid, reason: { ...text, minLength: 10, maxLength: 1000 } }, ['target_user_id', 'reason']), status: '201', errors: { '404': 'REPORT_TARGET_NOT_FOUND', '409': 'REPORT_ALREADY_OPEN' } }),
  define('get', '/dashboard/student', { tag: 'Dashboard', summary: 'Student dashboard numbers' }),
  define('get', '/dashboard/company', { tag: 'Dashboard', summary: 'Company dashboard numbers' }),

  define('get', '/companies/me/verification-documents', { tag: 'Companies', summary: 'List my verification documents', data: arrayOf(ref('VerificationDocument')) }),
  define('post', '/companies/me/verification-documents', { tag: 'Companies', summary: 'Upload a verification document (PDF, JPEG or PNG, 10 MB)', multipart: true, body: object({ document_type: text, file: { ...text, format: 'binary' } }, ['document_type', 'file']), status: '201', data: ref('VerificationDocument'), errors: { '400': 'INVALID_DOCUMENT_TYPE or FILE_TOO_LARGE', '409': 'TOO_MANY_DOCUMENTS' } }),
  define('get', '/students/{id}/resume', { tag: 'Students', summary: 'Short-lived resume link for a student who liked my job', data: signedUrl, errors: { '404': 'RESUME_NOT_FOUND' } }),

  define('get', '/admin/overview', { tag: 'Admin', summary: 'Platform totals and top skills' }),
  define('get', '/admin/activity', { tag: 'Admin', summary: 'Daily activity', parameters: [query('days', { type: 'integer', minimum: 7, maximum: 90, default: 30 })] }),
  define('get', '/admin/companies', { tag: 'Admin', summary: 'Companies with their documents', parameters: [...pagination, query('status', { ...text, enum: ['pending', 'approved', 'rejected'] })], data: pageOf({ type: 'object' }) }),
  define('post', '/admin/companies/{id}/review', { tag: 'Admin', summary: 'Approve, or reject with a note', body: object({ status: { ...text, enum: ['approved', 'rejected'] }, note: text }, ['status']), errors: { '404': 'COMPANY_NOT_FOUND' } }),
  define('get', '/admin/verification-documents/{id}/url', { tag: 'Admin', summary: 'Short-lived link to a document', data: signedUrl, errors: { '404': 'DOCUMENT_NOT_FOUND' } }),
  define('get', '/admin/users', { tag: 'Admin', summary: 'Search users', parameters: [...pagination, query('role', { ...text, enum: ['STUDENT', 'COMPANY', 'ADMIN'] }), query('status', { ...text, enum: ['active', 'suspended'] }), query('q', text)], data: pageOf({ type: 'object' }) }),
  define('patch', '/admin/users/{id}/status', { tag: 'Admin', summary: 'Suspend (with a reason) or reactivate a user', body: object({ status: { ...text, enum: ['active', 'suspended'] }, reason: text }, ['status']), errors: { '404': 'USER_NOT_FOUND' } }),
  define('get', '/admin/reports', { tag: 'Admin', summary: 'User reports', parameters: [...pagination, query('status', { ...text, enum: ['open', 'reviewed', 'dismissed'] })], data: pageOf({ type: 'object' }) }),
  define('patch', '/admin/reports/{id}', { tag: 'Admin', summary: 'Close a report', body: object({ status: { ...text, enum: ['reviewed', 'dismissed'] } }, ['status']), errors: { '404': 'REPORT_NOT_FOUND' } }),
  define('get', '/admin/audit-logs', { tag: 'Admin', summary: 'Admin action history', parameters: pagination, data: pageOf({ type: 'object' }) })
];

export const launchPaths: Record<string, Partial<Record<Method, unknown>>> = {};
for (const [path, method, definition] of operations) {
  launchPaths[path] = { ...launchPaths[path], [method]: definition };
}
