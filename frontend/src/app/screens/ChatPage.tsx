import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, MessageSquare, Send } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { Avatar } from '../../components/ui-app/Avatar';
import { EmptyState } from '../../components/ui-app/EmptyState';
import { ErrorBanner } from '../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../components/ui-app/LoadingSpinner';
import { ReportButton } from '../../components/ui-app/ReportButton';
import { primaryButton, secondaryButton } from '../../components/ui-app/styles';
import { conversationsApi, messageFromError, type ConversationDto, type MessageDto } from '../../lib/api';
import { emitNotificationsChanged } from '../../lib/api/notificationsApi';
import { useAuth } from '../../lib/auth';
import { formatWhen } from '../../lib/format';
import { mergeMessages } from '../../lib/mergeMessages';
import { usePolling } from '../../lib/usePolling';

const LIST_POLL_MS = 10_000;
const THREAD_POLL_MS = 4_000;
const PAGE_SIZE = 50;
const MAX_LENGTH = 4000;

function otherSide(conversation: ConversationDto, isCompany: boolean) {
  return isCompany
    ? { id: conversation.student.id, name: conversation.student.full_name, image: conversation.student.avatar_url }
    : { id: conversation.company.id, name: conversation.company.company_name, image: conversation.company.logo_url };
}

function Thread({ conversation, onActivity }: { conversation: ConversationDto; onActivity: () => Promise<void> }) {
  const { user } = useAuth();
  const isCompany = user?.role === 'COMPANY';
  const other = otherSide(conversation, isCompany);
  const [messages, setMessages] = useState<MessageDto[] | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);
  const loadedOnce = useRef(false);

  const poll = useCallback(async () => {
    try {
      const newest = await conversationsApi.listMessages(conversation.id, { limit: PAGE_SIZE });
      if (!loadedOnce.current) {
        loadedOnce.current = true;
        setHasOlder(newest.length === PAGE_SIZE);
      }
      setMessages((known) => mergeMessages(known ?? [], newest));
      setError('');

      if (newest.some((message) => message.sender_id !== user?.id && !message.read_at)) {
        await conversationsApi.markRead(conversation.id);
        emitNotificationsChanged();
        await onActivity();
      }
    } catch (err) {
      setError(messageFromError(err));
    }
  }, [conversation.id, onActivity, user?.id]);

  usePolling(poll, THREAD_POLL_MS);

  // Follow new messages unless the reader has scrolled up.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && pinnedToBottom.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  async function loadOlder() {
    const oldest = messages?.[0];
    const element = scroller.current;
    if (!oldest || !element) return;
    setLoadingOlder(true);
    try {
      const older = await conversationsApi.listMessages(conversation.id, { limit: PAGE_SIZE, before: oldest.id });
      const distanceFromBottom = element.scrollHeight - element.scrollTop;
      setHasOlder(older.length === PAGE_SIZE);
      setMessages((known) => mergeMessages(older, known ?? []));
      requestAnimationFrame(() => {
        element.scrollTop = element.scrollHeight - distanceFromBottom;
      });
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setError('');
    try {
      const sent = await conversationsApi.send(conversation.id, content);
      pinnedToBottom.current = true;
      setMessages((known) => mergeMessages(known ?? [], [sent]));
      setDraft('');
      void onActivity();
    } catch (err) {
      setError(messageFromError(err)); // the draft stays, so nothing typed is lost
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    // isComposing: Enter confirms a word when typing Nepali through an input method.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <section aria-label={`Conversation with ${other.name}`} className="flex min-w-0 flex-1 flex-col bg-white">
      <header className="flex items-center gap-3 border-b border-[#E5E7EB] px-4 py-3">
        <Link to="/app/chat" aria-label="All conversations" className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] md:hidden">
          <ArrowLeft size={18} />
        </Link>
        <Avatar name={other.name} src={other.image} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-[#111827]">{other.name}</h2>
          <Link
            to={isCompany ? `/app/job-post/${conversation.job.id}` : `/app/jobs/${conversation.job.id}`}
            className="block truncate text-xs text-[#6B7280] hover:text-[#2563EB]"
          >
            {conversation.job.title}
          </Link>
        </div>
        <ReportButton userId={other.id} name={other.name} />
      </header>

      <div
        ref={scroller}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          pinnedToBottom.current = scrollHeight - scrollTop - clientHeight < 80;
        }}
        className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#F8FAFC] p-4"
      >
        {messages === null && !error && <LoadingSpinner label="Loading messages…" />}
        {hasOlder && (
          <div className="text-center">
            <button type="button" className={secondaryButton} disabled={loadingOlder} onClick={() => void loadOlder()}>
              {loadingOlder ? 'Loading…' : 'Load older messages'}
            </button>
          </div>
        )}
        {messages?.length === 0 && (
          <p className="py-10 text-center text-sm text-[#6B7280]">You matched. Say hello to {other.name}.</p>
        )}
        <ol role="log" aria-label="Messages" className="space-y-2">
          {messages?.map((message) => {
            const mine = message.sender_id === user?.id;
            return (
              <li key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                    mine ? 'bg-[#2563EB] text-white' : 'border border-[#E5E7EB] bg-white text-[#111827]'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  <p className={`mt-1 text-[11px] ${mine ? 'text-blue-100' : 'text-[#6B7280]'}`}>
                    {formatWhen(message.sent_at)}
                    {mine && message.read_at && ' · Read'}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {error && (
        <div className="px-4 pt-3">
          <ErrorBanner message={error} onDismiss={() => setError('')} />
        </div>
      )}
      <form onSubmit={send} className="flex items-end gap-2 border-t border-[#E5E7EB] p-3">
        <textarea
          aria-label="Message"
          rows={2}
          maxLength={MAX_LENGTH}
          placeholder="Write a message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 resize-none rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm outline-none focus:border-[#2563EB]"
        />
        <button type="submit" className={primaryButton} disabled={sending || !draft.trim()}>
          <Send size={15} />
          {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </section>
  );
}

export function ChatPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const isCompany = user?.role === 'COMPANY';
  const [conversations, setConversations] = useState<ConversationDto[] | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setConversations(await conversationsApi.listMine());
      setError('');
    } catch (err) {
      setError(messageFromError(err));
    }
  }, []);

  usePolling(refresh, LIST_POLL_MS);

  // A conversation opened right after a match may not be in the list yet.
  useEffect(() => {
    if (conversationId) void refresh();
  }, [conversationId, refresh]);

  if (!conversations) {
    return error ? (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    ) : (
      <LoadingSpinner label="Loading conversations…" />
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <EmptyState
          title="No conversations yet"
          description={
            isCompany
              ? 'Match a student from Interest to start talking.'
              : 'A conversation opens when a company matches with you.'
          }
          icon={<MessageSquare className="text-[#E5E7EB]" size={40} />}
          action={
            <Link to={isCompany ? '/app/applicants' : '/app/discover'} className={primaryButton}>
              {isCompany ? 'Open Interest' : 'Go to Discover'}
            </Link>
          }
        />
      </div>
    );
  }

  const active = conversations.find(({ id }) => id === conversationId);

  return (
    <div className="flex h-full">
      <nav
        aria-label="Conversations"
        className={`${conversationId ? 'hidden md:block' : 'block'} w-full shrink-0 overflow-y-auto border-r border-[#E5E7EB] bg-white md:w-72`}
      >
        <h1 className="px-4 py-3 text-lg font-bold text-[#111827]">Messages</h1>
        <ul>
          {conversations.map((conversation) => {
            const other = otherSide(conversation, isCompany);
            const last = conversation.last_message;
            return (
              <li key={conversation.id}>
                <Link
                  to={`/app/chat/${conversation.id}`}
                  aria-current={conversation.id === conversationId ? 'page' : undefined}
                  className={`flex items-center gap-3 px-4 py-3 ${
                    conversation.id === conversationId ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Avatar name={other.name} src={other.image} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-[#111827]">{other.name}</p>
                      <span className="shrink-0 text-xs text-[#6B7280]">
                        {formatWhen(last?.sent_at ?? conversation.created_at)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#6B7280]">
                      {last ? `${last.sender_id === user?.id ? 'You: ' : ''}${last.content}` : conversation.job.title}
                    </p>
                  </div>
                  {conversation.unread_count > 0 && (
                    <span
                      aria-label={`${conversation.unread_count} unread`}
                      className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1.5 text-xs font-bold text-white"
                    >
                      {conversation.unread_count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {active ? (
        <Thread key={active.id} conversation={active} onActivity={refresh} />
      ) : (
        <div className={`${conversationId ? 'flex' : 'hidden md:flex'} flex-1 items-center justify-center p-6 text-sm text-[#6B7280]`}>
          {conversationId ? 'That conversation was not found.' : 'Choose a conversation.'}
        </div>
      )}
    </div>
  );
}
