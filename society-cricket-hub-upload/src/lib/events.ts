import { prisma } from "./prisma";

export type LiveTopic =
  | "member"
  | "presence"
  | "activity"
  | "collection"
  | "finance"
  | "task"
  | "pool"
  | "team"
  | "auction"
  | "match"
  | "rules";

type Listener = (event: { topic: LiveTopic; payload?: unknown; ts: number }) => void;

const globalBus = globalThis as unknown as {
  __liveListeners?: Set<Listener>;
};

function getListeners(): Set<Listener> {
  if (!globalBus.__liveListeners) {
    globalBus.__liveListeners = new Set();
  }
  return globalBus.__liveListeners;
}

export function subscribeLive(listener: Listener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitLiveEvent(topic: LiveTopic, payload?: unknown): void {
  const event = { topic, payload, ts: Date.now() };
  for (const listener of getListeners()) {
    try {
      listener(event);
    } catch {
      // Ignore closed stream listeners
    }
  }
}

export async function recordActivity(params: {
  memberId?: string | null;
  memberTag: string;
  memberName: string;
  module:
    | "MEMBER"
    | "COLLECTION"
    | "FINANCE"
    | "TASK"
    | "POOL"
    | "TEAM"
    | "AUCTION"
    | "SCORING"
    | "SETTINGS";
  action: string;
  details?: string;
  topic?: LiveTopic;
}): Promise<void> {
  const entry = await prisma.activityLog.create({
    data: {
      memberId: params.memberId ?? null,
      memberTag: params.memberTag,
      memberName: params.memberName,
      module: params.module,
      action: params.action,
      details: params.details ?? "",
    },
  });
  emitLiveEvent("activity", entry);
  if (params.topic && params.topic !== "activity") {
    emitLiveEvent(params.topic);
  }
}
