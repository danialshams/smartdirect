export type QuickReplyFlowMessage = {
  id: string;
  quickReplies: Array<{ id: string; nextMessageId: string | null }>;
};

export function resolveQuickReplyDestination(messages: QuickReplyFlowMessage[], selectedQuickReplyId: string): string | null {
  const reply = messages.flatMap((message) => message.quickReplies).find((item) => item.id === selectedQuickReplyId);
  if (!reply) throw new Error("Quick reply not found");
  return reply.nextMessageId;
}

export function resolveNextSequentialMessage<T extends { id: string }>(messages: T[], currentMessageId: string): T | null {
  const index = messages.findIndex((message) => message.id === currentMessageId);
  if (index < 0) throw new Error("Current automation message not found");
  return messages[index + 1] ?? null;
}

type StoredReply = { id: string; payload: string; replyText: string | null };
type StoredReplyMessage = { id: string; quickReplies: StoredReply[] };
type ReplyNode = Record<string, unknown>;

function findNestedReply(node: unknown, payload: string): ReplyNode | null {
  if (!node || typeof node !== "object" || Array.isArray(node)) return null;
  const record = node as ReplyNode;
  if (record.payload === payload) return record;
  const children = [
    ...(Array.isArray(record.quickReplies) ? record.quickReplies : []),
    ...(Array.isArray(record.destinationQuickReplies) ? record.destinationQuickReplies : []),
  ];
  for (const child of children) {
    const found = findNestedReply(child, payload);
    if (found) return found;
  }
  return null;
}

// The root message owns the entire nested question tree. Never resume from
// the beginning of the automation or from a different form in the sequence.
export function resolveStoredReply<T extends StoredReplyMessage>(
  messages: T[], selectedId: string | null | undefined, selectedPayload: string | null,
): { message: T; reply: StoredReply; node: ReplyNode } | null {
  const rootId = selectedId?.split("::")[0];
  const nested = Boolean(selectedId?.includes("::"));
  for (const message of messages) {
    for (const reply of message.quickReplies) {
      if ((rootId && reply.id !== rootId) || !reply.replyText) continue;
      try {
        const parsed: unknown = JSON.parse(reply.replyText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
        const node = (!nested && (rootId || reply.payload === selectedPayload))
          ? parsed as ReplyNode
          : selectedPayload ? findNestedReply(parsed, selectedPayload) : null;
        if (node) return { message, reply, node };
      } catch {
        // Ignore malformed legacy reply metadata.
      }
    }
  }
  return null;
}

export function resolveAfterForm<T extends { id: string }>(
  messages: T[], ownerMessageId: string, destinationType: string | null,
  hasFollowupOptions: boolean, isExit: boolean,
): T | null {
  if (isExit || destinationType === "FORM" || hasFollowupOptions) return null;
  return resolveNextSequentialMessage(messages, ownerMessageId);
}
