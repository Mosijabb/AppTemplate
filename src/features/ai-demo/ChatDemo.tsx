"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { parseChatStream, readApiErrorMessage } from "@/lib/ai/chat-stream";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
}

/**
 * Minimal streaming chat used on the landing page.
 *
 * This is the only interactive island on `/`; everything around it is a
 * Server Component. The request omits `model`, so the server uses
 * `OPENROUTER_DEFAULT_MODEL` (model selection lives in the AI Playground).
 */
export function ChatDemo() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const idRef = useRef(0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const content = input.trim();
    if (!content || streaming) return;

    const userId = ++idRef.current;
    const assistantId = ++idRef.current;
    setMessages((prev) => [...prev, { id: userId, role: "user", content }]);
    setInput("");
    setStreaming(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content }], stream: true }),
      });

      if (!res.ok || !res.body) {
        throw new Error(res.ok ? "No response stream" : await readApiErrorMessage(res));
      }

      setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);

      let text = "";
      for await (const event of parseChatStream(res.body)) {
        if (event.type === "delta") {
          text += event.content;
          const snapshot = text;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m))
          );
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
      // Drop the failed turn and restore the text so the user can retry.
      setMessages((prev) => prev.filter((m) => m.id !== userId && m.id !== assistantId));
      setInput((current) => current || content);
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="space-y-4">
      <div
        className="max-h-[400px] space-y-4 overflow-y-auto pr-2"
        role="log"
        aria-label="Conversation"
        aria-busy={streaming}
      >
        {messages.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            <p className="mb-2 text-foreground">Start a conversation</p>
            <p className="text-sm">Type a message below to test streaming.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}
            >
              <span className="sr-only">{msg.role === "user" ? "You:" : "Assistant:"}</span>
              <div
                className={cn(
                  "max-w-[80%] whitespace-pre-wrap break-words rounded-lg px-4 py-2 text-sm",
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
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a message…"
          disabled={streaming}
          className="flex-1"
          aria-label="Message"
        />
        <Button type="submit" disabled={!input.trim()} loading={streaming} loadingText="Sending">
          <Send className="size-4" aria-hidden />
          Send
        </Button>
      </form>
    </div>
  );
}
