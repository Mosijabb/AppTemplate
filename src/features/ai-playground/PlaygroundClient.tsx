"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bot, Download, Lock, Send, Square, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { SignOutButton } from "@/features/auth/SignInForm";
import { parseChatStream, readApiErrorMessage } from "@/lib/ai/chat-stream";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  tokensIn?: number | null;
  tokensOut?: number | null;
}

/** Secret-free AI configuration, resolved on the server by the page. */
export interface PlaygroundStatus {
  configured: boolean;
  defaultModel: string;
  allowedModels: string[];
  /** An `Auth` implementation is configured (src/lib/auth). */
  authRequired?: boolean;
  /** The current visitor has a valid session. */
  signedIn?: boolean;
}

/** Friendly names for well-known router IDs; anything else shows its raw ID. */
const MODEL_LABELS: Record<string, string> = {
  "openrouter/auto": "Auto (OpenRouter)",
  "openrouter/free": "Free tier",
};

/**
 * The chat route caps request bodies at 16 KB. History is trimmed from the
 * oldest message so a long conversation degrades gracefully (less context)
 * instead of failing with 413.
 */
const HISTORY_CHAR_BUDGET = 10_000;

function trimHistory(messages: Array<Pick<Message, "role" | "content">>) {
  const kept: Array<Pick<Message, "role" | "content">> = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!;
    used += message.content.length;
    if (used > HISTORY_CHAR_BUDGET && kept.length > 0) {
      break;
    }
    kept.unshift(message);
  }
  return kept;
}

function parseBounded(raw: string, fallback: number, min: number, max: number) {
  const value = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Client-side AI Playground.
 *
 * Chat history lives in React state only — there is no server persistence in
 * this template. Every AI request goes through `POST /api/ai/chat`, which is
 * backed by the shared OpenRouter service (server-side only).
 *
 * The configuration `status` is resolved by the server page, so the correct
 * UI (setup instructions or chat) renders on first paint without a client
 * round trip, and the model picker only offers allowlisted models.
 */
export function PlaygroundClient({ status }: { status: PlaygroundStatus }) {
  if (!status.configured) {
    return <NotConfigured />;
  }
  if (status.authRequired && !status.signedIn) {
    return <SignInRequired />;
  }
  return <Playground status={status} />;
}

function SignInRequired() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-full bg-surface-secondary text-foreground">
          <Lock className="size-6" aria-hidden />
        </div>
        <h1 className="mb-3 text-xl font-semibold text-foreground">Sign in to use the AI Playground</h1>
        <p className="mb-6 text-muted-foreground">
          AI requests on this deployment are limited to signed-in users.
        </p>
        <Button asChild>
          <Link href="/login?next=/playground">Sign in</Link>
        </Button>
      </div>
    </div>
  );
}

function NotConfigured() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-full bg-warning/15 text-foreground">
          <AlertTriangle className="size-6" aria-hidden />
        </div>
        <h1 className="mb-3 text-xl font-semibold text-foreground">OpenRouter not configured</h1>
        <p className="mb-6 text-muted-foreground">
          The AI Playground requires a server-side OpenRouter API key. To enable it:
        </p>
        <div className="mb-6 rounded-lg border border-border bg-surface-secondary p-4 text-left">
          <p className="mb-3 text-xs font-medium text-muted-foreground">Create a .env file with:</p>
          <pre className="overflow-x-auto rounded-md bg-background p-3 font-mono text-sm">
            {`OPENROUTER_API_KEY=sk-your-key
OPENROUTER_DEFAULT_MODEL=openrouter/free
OPENROUTER_ALLOWED_MODELS=openrouter/free
AI_API_ENABLED=true`}
          </pre>
        </div>
        <p className="text-sm text-muted-foreground">
          Never expose <code className="font-mono">OPENROUTER_API_KEY</code> to the browser — it
          must remain server-side only.
        </p>
      </div>
    </div>
  );
}

function Playground({ status }: { status: PlaygroundStatus }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [model, setModel] = useState(status.defaultModel);
  const [temperature, setTemperature] = useState("0.7");
  const [maxTokens, setMaxTokens] = useState("512");
  const [systemPrompt, setSystemPrompt] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const idRef = useRef(0);

  const nextId = () => `msg-${++idRef.current}`;

  // Keep the newest message in view while streaming, but only if the user is
  // already near the bottom — never yank them away from text they scrolled
  // up to read. Instant (not smooth) scrolling avoids queuing an animation
  // per streamed token.
  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 160) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  // Abort an in-flight request when leaving the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  function handleExport() {
    const data = {
      model,
      temperature: parseBounded(temperature, 0.7, 0, 2),
      maxTokens: parseBounded(maxTokens, 512, 1, 4096),
      systemPrompt,
      messages,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleClear() {
    abortRef.current?.abort();
    setMessages([]);
  }

  async function send() {
    const userContent = input.trim();
    if (!userContent || streaming) return;

    const history = trimHistory([
      ...messages.filter((m) => m.content).map(({ role, content }) => ({ role, content })),
      { role: "user" as const, content: userContent },
    ]);

    const userId = nextId();
    const assistantId = nextId();
    setInput("");
    setMessages((prev) => [...prev, { id: userId, role: "user", content: userContent }]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: systemPrompt.trim()
            ? [{ role: "system", content: systemPrompt.trim() }, ...history]
            : history,
          temperature: parseBounded(temperature, 0.7, 0, 2),
          maxTokens: Math.round(parseBounded(maxTokens, 512, 1, 4096)),
          stream: true,
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(res.ok ? "No response stream" : await readApiErrorMessage(res));
      }

      setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);

      let content = "";
      for await (const event of parseChatStream(res.body)) {
        if (event.type === "delta") {
          content += event.content;
          const snapshot = content;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
          );
        } else {
          const { result } = event;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: result.text || content,
                    tokensIn: result.usage?.promptTokens,
                    tokensOut: result.usage?.completionTokens,
                  }
                : m
            )
          );
        }
      }
    } catch (err) {
      if (controller.signal.aborted) {
        // Stopped by the user: keep whatever already streamed.
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content));
      } else {
        toast.error(err instanceof Error ? err.message : "Request failed");
        // Drop the failed turn and give the user their text back to retry.
        setMessages((prev) => prev.filter((m) => m.id !== userId && m.id !== assistantId));
        setInput((current) => current || userContent);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="AI Playground"
        description="Chat with any allowlisted model through the server-side OpenRouter integration. History is kept in this tab only."
        actions={
          <>
            {status.signedIn ? <SignOutButton /> : null}
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={messages.length === 0}
            >
              <Download className="size-4" aria-hidden />
              Export
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleClear}
              disabled={messages.length === 0}
            >
              <Trash2 className="size-4" aria-hidden />
              Clear chat
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Card className="flex h-[calc(100dvh-14rem)] min-h-[26rem] flex-col overflow-hidden">
          <div
            ref={logRef}
            role="log"
            aria-label="Conversation"
            aria-busy={streaming}
            className="flex-1 space-y-4 overflow-y-auto p-4"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
                <Bot className="mb-4 size-10" aria-hidden />
                <h2 className="mb-1 text-base font-medium text-foreground">Start a conversation</h2>
                <p className="text-sm">Pick a model and type a message below.</p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div className={cn("max-w-[85%]", msg.role === "user" && "text-right")}>
                    <span className="sr-only">{msg.role === "user" ? "You:" : "Assistant:"}</span>
                    <div
                      className={cn(
                        "inline-block whitespace-pre-wrap break-words rounded-lg px-4 py-2 text-left text-sm",
                        msg.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "bg-surface-secondary text-foreground"
                      )}
                    >
                      {msg.content ||
                        (streaming && msg.role === "assistant" ? (
                          <span className="flex items-center gap-1.5 text-muted-foreground">
                            <Spinner size="sm" label="Generating response" /> Thinking…
                          </span>
                        ) : null)}
                    </div>
                    {msg.tokensIn != null || msg.tokensOut != null ? (
                      <div className="mt-1 flex gap-2 text-xs text-muted-foreground">
                        {msg.tokensIn != null ? <Badge variant="neutral">In: {msg.tokensIn}</Badge> : null}
                        {msg.tokensOut != null ? <Badge variant="neutral">Out: {msg.tokensOut}</Badge> : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="border-t border-border p-3 sm:p-4"
          >
            <div className="flex items-end gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  // Enter sends; Shift+Enter inserts a newline. Ignore Enter
                  // while an IME composition is active.
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder="Type a message…"
                aria-label="Message"
                aria-describedby="playground-composer-hint"
                rows={2}
                className="max-h-48 min-h-[2.75rem] flex-1 resize-none"
              />
              {streaming ? (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Stop generating"
                  onClick={() => abortRef.current?.abort()}
                >
                  <Square className="size-4" aria-hidden />
                </Button>
              ) : (
                <Button type="submit" size="icon" aria-label="Send message" disabled={!input.trim()}>
                  <Send className="size-4" aria-hidden />
                </Button>
              )}
            </div>
            <p id="playground-composer-hint" className="mt-2 text-xs text-muted-foreground">
              Enter to send · Shift+Enter for a new line · {MODEL_LABELS[model] ?? model}
            </p>
          </form>
        </Card>

        {/* Settings render after the chat in the DOM (the chat is the primary
            content, shown first on mobile) and move to the left column on
            large screens. */}
        <Card className="h-fit lg:order-first">
          <CardHeader className="pb-2">
            <CardTitle>Settings</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="playground-model">Model</Label>
              <Select value={model} onValueChange={setModel} disabled={streaming}>
                <SelectTrigger id="playground-model">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {status.allowedModels.map((id) => (
                    <SelectItem key={id} value={id}>
                      {MODEL_LABELS[id] ?? id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <div className="space-y-1.5">
                <Label htmlFor="playground-temperature">Temperature</Label>
                <Input
                  id="playground-temperature"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={2}
                  step={0.1}
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  aria-describedby="playground-temperature-hint"
                />
                <p id="playground-temperature-hint" className="text-xs text-muted-foreground">
                  0 – 2
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="playground-max-tokens">Max tokens</Label>
                <Input
                  id="playground-max-tokens"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={4096}
                  step={1}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(e.target.value)}
                  aria-describedby="playground-max-tokens-hint"
                />
                <p id="playground-max-tokens-hint" className="text-xs text-muted-foreground">
                  1 – 4096
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="playground-system-prompt">System prompt</Label>
              <Textarea
                id="playground-system-prompt"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Optional system instruction…"
                rows={3}
              />
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
