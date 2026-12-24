import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import {
  ChatLayout,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
} from "@astryxdesign/core/Chat";
import { Stack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { ChartLineData01Icon, File02Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { AssistantAvatar } from "../components/AssistantAvatar";
import { IconPlus, IconSidebar, IconX } from "../components/Icons";
import ContextMeter from "../components/react-bits/ContextMeter";
import PromptBar from "../components/react-bits/PromptBar";
import ThoughtLine from "../components/react-bits/ThoughtLine";
import {
  deleteChatConversation,
  getChatConversation,
  getChatConversations,
  getConfig,
  renameChatConversation,
  sendChat,
} from "../lib/api";
import type {
  ChatConversationInfo,
  ChatHistoryMessage,
  ChatUsage,
} from "../lib/api";
import { getErrorMessage } from "../lib/format";
import { CLOUD_PROVIDERS, findProvider } from "../lib/providers";
import { toast } from "../ui";

interface ChatItem extends ChatHistoryMessage {
  id: string;
  thoughtSeconds?: number;
  usage?: ChatUsage | null;
}

interface PromptModel {
  key: string;
  name: string;
  tag: string;
}

const SUGGESTIONS = [
  "帮我把一段 JD 拆成必备、核心与加分项",
  "设计 5 个考察 AI 产品经理的结构化面试问题",
  "如何搭建三轮面试的评分锚点与通过标准？",
  "告诉我一次完整初筛流程需要准备哪些材料",
];

const THOUGHT_STEPS = ["读取对话上下文与指令", "请求模型生成回复", "整理回复"];
const CONTEXT_LIMIT_FALLBACK = 128000;

const PROMPT_SOURCES = [
  {
    key: "jd",
    name: "JD 拆解",
    description: "把岗位描述拆成必备、核心、加分与职责",
    icon: File02Icon,
  },
  {
    key: "interview",
    name: "面试问题",
    description: "基于简历与岗位生成结构化追问",
    icon: ChartLineData01Icon,
  },
  {
    key: "rubric",
    name: "评分标准",
    description: "设计 1–5 分行为锚点与通过标准",
    icon: SparklesIcon,
  },
];

const PROMPT_COMMANDS = [
  { key: "jd", name: "/jd", description: "拆解一段 JD" },
  { key: "questions", name: "/questions", description: "生成结构化面试问题" },
  { key: "rubric", name: "/rubric", description: "生成评分锚点" },
];

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function estimateTokens(text: string): number {
  let cjk = 0;
  for (const ch of text) {
    if ((ch.codePointAt(0) ?? 0) >= 0x2e80) cjk += 1;
  }
  const other = Math.max(0, text.length - cjk);
  return Math.max(1, cjk + Math.ceil(other / 4));
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function createDictation(): (() => Promise<string>) | undefined {
  const globalWindow = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const Ctor = globalWindow.SpeechRecognition ?? globalWindow.webkitSpeechRecognition;
  if (!Ctor) return undefined;
  return () =>
    new Promise<string>((resolve, reject) => {
      const recognition = new Ctor();
      recognition.lang = "zh-CN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) =>
        resolve(event.results?.[0]?.[0]?.transcript?.trim() ?? "");
      recognition.onerror = (event) =>
        reject(new Error(event.error ? `语音识别失败：${event.error}` : "语音识别失败"));
      recognition.start();
    });
}

export function ChatPage() {
  const [conversations, setConversations] = useState<ChatConversationInfo[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [pendingSteps, setPendingSteps] = useState<string[]>([]);
  const [usage, setUsage] = useState<ChatUsage | null>(null);
  const [models, setModels] = useState<PromptModel[]>([]);
  const [defaultModel, setDefaultModel] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 860px)").matches : false,
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const timersRef = useRef<number[]>([]);
  const initializedRef = useRef(false);
  const dictation = useMemo(() => {
    const recognize = createDictation();
    if (!recognize) return undefined;
    return () =>
      recognize().catch((cause) => {
        toast.error(getErrorMessage(cause));
        throw cause;
      });
  }, []);

  const loadConversations = useCallback(async () => {
    setConversationsLoading(true);
    try {
      const items = await getChatConversations();
      setConversations(items);
      return items;
    } catch (cause) {
      setError(getErrorMessage(cause));
      return [] as ChatConversationInfo[];
    } finally {
      setConversationsLoading(false);
    }
  }, []);

  const selectConversation = useCallback(async (id: number) => {
    setActiveId(id);
    setLoadingConversation(true);
    setError("");
    if (window.matchMedia("(max-width: 860px)").matches) setSidebarCollapsed(true);
    try {
      const detail = await getChatConversation(id);
      setMessages(
        detail.messages.map((message) => ({
          id: `server-${message.id}`,
          role: message.role,
          content: message.content,
          thoughtSeconds: message.thought_seconds ?? undefined,
          usage: message.usage ?? null,
        })),
      );
      const lastUsage = [...detail.messages]
        .reverse()
        .find((message) => message.role === "assistant" && message.usage?.items?.length)?.usage;
      setUsage(lastUsage ?? null);
    } catch (cause) {
      setError(getErrorMessage(cause));
      setMessages([]);
    } finally {
      setLoadingConversation(false);
    }
  }, []);

  useEffect(() => {
    void getConfig()
      .then((config) => {
        const provider = findProvider(config.llm.provider);
        const nextModels: PromptModel[] = provider.models.map((model) => ({
          key: model.id,
          name: model.label,
          tag: provider.name,
        }));
        if (config.llm.model && !nextModels.some((item) => item.key === config.llm.model)) {
          nextModels.push({ key: config.llm.model, name: config.llm.model, tag: provider.name });
        }
        setModels(nextModels);
        setDefaultModel(config.llm.model || nextModels[0]?.key || "");
      })
      .catch(() => {
        const fallback = CLOUD_PROVIDERS[0];
        setModels(
          fallback.models.map((model) => ({ key: model.id, name: model.label, tag: fallback.name })),
        );
        setDefaultModel(fallback.models[0]?.id ?? "");
      });
  }, []);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadConversations().then((items) => {
      if (items.length > 0) void selectConversation(items[0].id);
    });
  }, [loadConversations, selectConversation]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  const contextItems = useMemo(() => {
    if (usage) {
      return usage.items.map((item) => ({ label: item.label, tokens: item.tokens }));
    }
    const conversationTokens = messages.reduce(
      (total, message) => total + estimateTokens(message.content),
      0,
    );
    return [{ label: "对话记录", tokens: conversationTokens }];
  }, [usage, messages]);

  const activeConversation = conversations.find((item) => item.id === activeId);

  async function submitMessage(raw: string, meta: { model?: PromptModel; effort?: string } = {}) {
    const content = raw.trim();
    if (!content || sending) return;
    const userMessage: ChatItem = { id: newId(), role: "user", content };
    const outgoing: ChatHistoryMessage[] =
      activeId === null
        ? [
            ...messages.map(({ role, content: text }) => ({ role, content: text })),
            { role: "user", content },
          ]
        : [{ role: "user", content }];
    setMessages((previous) => [...previous, userMessage]);
    setError("");
    setUsage(null);
    setSending(true);
    setPendingSteps([THOUGHT_STEPS[0]]);
    const startedAt = performance.now();
    const timers = [
      window.setTimeout(() => setPendingSteps([THOUGHT_STEPS[0], THOUGHT_STEPS[1]]), 260),
      window.setTimeout(
        () => setPendingSteps([THOUGHT_STEPS[0], THOUGHT_STEPS[1], THOUGHT_STEPS[2]]),
        900,
      ),
    ];
    timersRef.current = timers;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await sendChat(outgoing, {
        conversationId: activeId,
        model: meta.model?.key,
        effort: meta.effort,
        signal: controller.signal,
      });
      const seconds = result.thought_seconds ?? Math.max(0.1, (performance.now() - startedAt) / 1000);
      setMessages((previous) => [
        ...previous,
        {
          id: `server-${result.message_id}`,
          role: "assistant",
          content: result.reply,
          thoughtSeconds: seconds,
          usage: result.usage,
        },
      ]);
      setUsage(result.usage ?? null);
      if (activeId === null) {
        setActiveId(result.conversation_id);
      }
      void loadConversations();
    } catch (cause) {
      if (controller.signal.aborted) {
        setError("已停止本次回复");
      } else {
        setError(getErrorMessage(cause));
      }
    } finally {
      timers.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
      abortRef.current = null;
      setSending(false);
    }
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  function startNewConversation() {
    setActiveId(null);
    setMessages([]);
    setUsage(null);
    setError("");
    if (window.matchMedia("(max-width: 860px)").matches) setSidebarCollapsed(true);
  }

  async function handleDeleteConversation(id: number) {
    try {
      await deleteChatConversation(id);
      if (activeId === id) startNewConversation();
      await loadConversations();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  async function handleRenameSave(id: number) {
    const title = editingTitle.trim();
    setEditingId(null);
    if (!title) return;
    try {
      await renameChatConversation(id, title);
      await loadConversations();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  }

  const promptBarProps = {
    placeholder: "询问 JD 拆解、筛选标准、面试问题…（Enter 发送，Shift+Enter 换行）",
    sources: PROMPT_SOURCES,
    commands: PROMPT_COMMANDS,
    models,
    defaultModel,
    efforts: ["低", "中", "高", "最高"],
    defaultEffort: "最高",
    busy: sending,
    onSend: (text: string, meta: { model?: PromptModel; effort?: string }) => {
      void submitMessage(text, meta);
    },
    onStop: handleStop,
    background: "#ffffff",
    color: "#1d1d1f",
    menuBackground: "#ffffff",
    sparkColor: "#0071e3",
    width: 720,
    radius: 22,
    className: "mx-auto",
    maxRows: 5,
    morphDuration: 240,
    squash: 0.12,
    tilt: 8,
    pressScale: 0.96,
    sparkBoost: 1,
  };

  return (
    <div className={`assistant-shell${sidebarCollapsed ? " is-collapsed" : ""}`}>
      <aside className="assistant-sidebar">
        <div className="assistant-sidebar-head">
          <Button
            variant="secondary"
            size="sm"
            label="新对话"
            icon={<IconPlus size={14} />}
            width="100%"
            onClick={startNewConversation}
          />
        </div>
        <div className="assistant-sidebar-label">最近对话</div>
        <div className="assistant-conversations">
          {conversationsLoading ? (
            <Text type="supporting" color="secondary">
              正在加载对话…
            </Text>
          ) : conversations.length === 0 ? (
            <Text type="supporting" color="secondary">
              还没有历史对话
            </Text>
          ) : (
            conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`assistant-conv${activeId === conversation.id ? " is-active" : ""}`}
              >
                {editingId === conversation.id ? (
                  <input
                    className="assistant-conv-input"
                    value={editingTitle}
                    autoFocus
                    aria-label="重命名对话"
                    onChange={(event) => setEditingTitle(event.target.value)}
                    onBlur={() => void handleRenameSave(conversation.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void handleRenameSave(conversation.id);
                      if (event.key === "Escape") setEditingId(null);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="assistant-conv-main"
                    title={conversation.title}
                    onClick={() => void selectConversation(conversation.id)}
                    onDoubleClick={() => {
                      setEditingId(conversation.id);
                      setEditingTitle(conversation.title);
                    }}
                  >
                    <span className="assistant-conv-title">{conversation.title}</span>
                    {conversation.preview && (
                      <span className="assistant-conv-preview">{conversation.preview}</span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  className="assistant-conv-delete"
                  aria-label={`删除对话：${conversation.title}`}
                  onClick={() => void handleDeleteConversation(conversation.id)}
                >
                  <IconX size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      <main className="assistant-main">
        <header className="assistant-topbar">
          <Stack direction="horizontal" gap={2} vAlign="center" className="assistant-topbar-title">
            <Button
              variant="ghost"
              size="sm"
              isIconOnly
              icon={<IconSidebar size={16} />}
              label={sidebarCollapsed ? "展开侧栏" : "折叠侧栏"}
              onClick={() => setSidebarCollapsed((value) => !value)}
            />
            <Heading level={1}>{activeConversation?.title || "新对话"}</Heading>
          </Stack>
          <div className="assistant-context-slot">
            <ContextMeter
              title="上下文窗口"
              limit={usage?.context_limit ?? CONTEXT_LIMIT_FALLBACK}
              items={contextItems}
              segments={48}
              width={260}
              radius={14}
              duration={200}
              surfaceColor="#ffffff"
              color="var(--color-text-secondary)"
              className="assistant-context-meter"
            />
          </div>
        </header>

        {error && (
          <div className="assistant-banner">
            <Banner status="error" title={error} isDismissable onDismiss={() => setError("")} />
          </div>
        )}

        <div className="assistant-chat-area">
          <ChatLayout
            density="spacious"
            emptyState={
              <Stack gap={4} hAlign="center" padding={6}>
                <AssistantAvatar size="xl" />
                <Stack gap={1} hAlign="center">
                  <Heading level={2}>今天想先处理哪件事？</Heading>
                  <Text type="supporting" color="secondary">
                    对话会自动保存；上下文与 Token 用量显示在右上角。
                  </Text>
                </Stack>
                <Stack direction="horizontal" gap={2} wrap="wrap" hAlign="center">
                  {SUGGESTIONS.map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="secondary"
                      size="sm"
                      label={suggestion}
                      onClick={() => void submitMessage(suggestion)}
                    />
                  ))}
                </Stack>
              </Stack>
            }
            composer={
              dictation ? (
                <PromptBar
                  key={defaultModel || "default"}
                  {...promptBarProps}
                  onDictate={dictation}
                />
              ) : (
                <PromptBar key={defaultModel || "default"} {...promptBarProps} />
              )
            }
          >
            {messages.length === 0 && !sending && !loadingConversation ? null : (
              <ChatMessageList isStreaming={sending}>
                {loadingConversation && (
                  <Stack hAlign="center" padding={4}>
                    <Text type="supporting" color="secondary">
                      正在加载对话…
                    </Text>
                  </Stack>
                )}
                {messages.map((message) => (
                  <ChatMessage
                    key={message.id}
                    sender={message.role}
                    avatar={
                      message.role === "assistant" ? <AssistantAvatar size="md" /> : undefined
                    }
                  >
                    {message.role === "assistant" && typeof message.thoughtSeconds === "number" && (
                      <ChatMessageBubble variant="ghost">
                        <ThoughtLine
                          working={false}
                          elapsed={message.thoughtSeconds}
                          steps={THOUGHT_STEPS}
                          label="正在思考…"
                          doneLabel="已思考"
                          fontSize={13}
                          color="var(--color-text-secondary)"
                          collapsible
                          collapseOnSettle
                          showTimer
                        />
                      </ChatMessageBubble>
                    )}
                    <ChatMessageBubble variant={message.role === "assistant" ? "ghost" : "filled"}>
                      <span className="chat-text">{message.content}</span>
                    </ChatMessageBubble>
                  </ChatMessage>
                ))}
                {sending && (
                  <ChatMessage sender="assistant" avatar={<AssistantAvatar size="md" />}>
                    <ChatMessageBubble variant="ghost">
                      <ThoughtLine
                        working
                        steps={pendingSteps}
                        label="正在思考…"
                        doneLabel="已思考"
                        fontSize={13}
                        color="var(--color-text-secondary)"
                        collapsible
                        showTimer
                      />
                    </ChatMessageBubble>
                  </ChatMessage>
                )}
              </ChatMessageList>
            )}
          </ChatLayout>
        </div>
      </main>
    </div>
  );
}
