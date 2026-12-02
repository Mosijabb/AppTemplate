"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { toast } from "@/lib/feedback/toast";
import { ChevronLeft, ChevronRight, Plus, Trash2, Edit2, Send, Bot, Download } from "lucide-react";

interface Chat {
  id: string;
  title: string;
  model: string;
  updatedAt: string;
  _count: { messages: number };
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  tokensIn?: number | null;
  tokensOut?: number | null;
  createdAt: string;
}

const MODELS = [
  { id: "openrouter/auto", label: "Auto (OpenRouter)" },
  { id: "openrouter/free", label: "Free tier" },
  { id: "openai/gpt-4.1", label: "GPT-4.1" },
  { id: "openai/gpt-4o", label: "GPT-4o" },
  { id: "google/gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
];

function formatDate(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  if (diff < 86400000) return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (diff < 604800000) return date.toLocaleDateString([], { weekday: "short" });
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

async function streamResponse(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  assistantTempId: string,
  userContent: string,
  currentChatId: string | null,
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>
) {
  const decoder = new TextDecoder();
  let assistantContent = "";
  let done = false;

  while (!done) {
    const { value, done: readerDone } = await reader.read();
    done = readerDone;
    if (value) {
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n\n");
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "delta" && data.content) {
              assistantContent += data.content;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantTempId ? { ...m, content: assistantContent } : m))
              );
            } else if (data.type === "done" && data.result) {
              const finalMsg: Message = {
                id: data.result.requestId || assistantTempId,
                role: "assistant",
                content: data.result.text,
                tokensIn: data.result.usage?.promptTokens,
                tokensOut: data.result.usage?.completionTokens,
                createdAt: new Date().toISOString(),
              };
              setMessages((prev) => prev.map((m) => (m.id === assistantTempId ? finalMsg : m)));

              await fetch(`/api/playground/chats/${currentChatId}/messages`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  messages: [
                    { role: "user", content: userContent },
                    { role: "assistant", content: data.result.text, tokensIn: data.result.usage?.promptTokens, tokensOut: data.result.usage?.completionTokens },
                  ],
                }),
              });
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  }
}

export function PlaygroundClient({ initialChats, userId: _userId }: { initialChats: Chat[]; userId: string }) {
  const [chats, setChats] = useState<Chat[]>(initialChats);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [model, setModel] = useState("openrouter/auto");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(512);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  function handleExport() {
    const data = {
      title: chats.find((c) => c.id === currentChatId)?.title || "New Chat",
      model,
      temperature,
      maxTokens,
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

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (chats.length > 0 && !currentChatId) {
      loadChat(chats[0]!.id);
    }
  }, [chats, currentChatId]);

  async function loadChat(chatId: string) {
    setCurrentChatId(chatId);
    setStreaming(true);
    try {
      const res = await fetch(`/api/playground/chats/${chatId}`);
      if (!res.ok) throw new Error("Failed to load chat");
      const data = await res.json();
      setMessages(data.messages || []);
      setModel(data.model || "openrouter/auto");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load chat");
    } finally {
      setStreaming(false);
    }
  }

  async function createChat() {
    setStreaming(true);
    try {
      const res = await fetch("/api/playground/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New Chat", model: "openrouter/auto" }),
      });
      if (!res.ok) throw new Error("Failed to create chat");
      const chat = await res.json();
      setChats((prev) => [chat, ...prev]);
      setCurrentChatId(chat.id);
      setMessages([]);
      setModel("openrouter/auto");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create chat");
    } finally {
      setStreaming(false);
    }
  }

  async function deleteChat(chatId: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm("Delete this chat?")) return;
    try {
      await fetch(`/api/playground/chats/${chatId}`, { method: "DELETE" });
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (currentChatId === chatId) {
        setCurrentChatId(null);
        setMessages([]);
      }
    } catch (_err) {
      toast.error("Failed to delete chat");
    }
  }

  async function handleModelChange(newModel: string) {
    setModel(newModel);
    if (currentChatId) {
      try {
        await fetch(`/api/playground/chats/${currentChatId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: newModel }),
        });
        setChats((prev) => prev.map((c) => (c.id === currentChatId ? { ...c, model: newModel } : c)));
      } catch {
        toast.error("Failed to update model");
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || streaming) return;

    const userContent = input;
    setInput("");

    if (!currentChatId) {
      await createChat();
      if (!currentChatId) return;
    }

    const tempId = `temp-${Date.now()}`;
    const userMsg: Message = { id: tempId, role: "user", content: userContent, createdAt: new Date().toISOString() };
    setMessages((prev) => [...prev, userMsg]);
    setStreaming(true);

    let res: Response;
    try {
      res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: systemPrompt
            ? [{ role: "system", content: systemPrompt }, { role: "user", content: userContent }]
            : [{ role: "user", content: userContent }],
          temperature,
          maxTokens: Number(maxTokens),
          stream: true,
        }),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
      setMessages((prev) => prev.filter((m) => m.id !== tempId && m.id !== `temp-${Date.now() + 1}`));
      setStreaming(false);
      return;
    }

    if (!res.ok) {
      const err = await res.json();
      toast.error(err.error?.message || `HTTP ${res.status}`);
      setMessages((prev) => prev.filter((m) => m.id !== tempId && m.id !== `temp-${Date.now() + 1}`));
      setStreaming(false);
      return;
    }

    const reader = res.body?.getReader();
    if (!reader) {
      toast.error("No response stream");
      setMessages((prev) => prev.filter((m) => m.id !== tempId && m.id !== `temp-${Date.now() + 1}`));
      setStreaming(false);
      return;
    }

    const assistantTempId = `temp-${Date.now() + 1}`;
    setMessages((prev) => [...prev, { id: assistantTempId, role: "assistant", content: "", createdAt: new Date().toISOString() }]);

    // Streaming loop with error handling
    try {
      await streamResponse(reader, assistantTempId, userContent, currentChatId, setMessages);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
      setMessages((prev) => prev.filter((m) => m.id !== tempId && m.id !== `temp-${Date.now() + 1}`));
    } finally {
      setStreaming(false);
    }
      
  }
      
  return (
    <div className="h-screen bg-background flex">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? "w-80" : "w-16"} border-r border-border bg-surface flex flex-col transition-all duration-200`}>
        <div className="p-4 border-b border-border flex items-center justify-between">
          {sidebarOpen && <h2 className="font-semibold">Chats</h2>}
          <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)}>
            {sidebarOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chats.map((chat) => (
            <div key={chat.id} className="relative group">
              <button
                onClick={() => loadChat(chat.id)}
                className={`w-full text-left p-2 rounded-lg transition-colors ${
                  currentChatId === chat.id
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-surface-secondary"
                }`}
              >
                {sidebarOpen && (
                  <>
                    <div className="font-medium truncate">{chat.title || "Untitled"}</div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                      <Badge variant="neutral" className="text-[10px]">{chat.model}</Badge>
                      <span>{formatDate(chat.updatedAt)}</span>
                    </div>
                  </>
                )}
                {!sidebarOpen && <span className="mx-auto">{chat.title?.[0] || "?"}</span>}
              </button>
              {sidebarOpen && currentChatId === chat.id && (
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button variant="ghost" size="icon" onClick={() => { setEditingTitle(chat.id); setEditTitleValue(chat.title); }}>
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={(e) => deleteChat(chat.id, e)}>
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="p-2 border-t border-border">
          <Button variant="outline" className="w-full" onClick={createChat} disabled={streaming}>
            <Plus className="h-4 w-4 mr-2" /> {sidebarOpen ? "New Chat" : "+"}
          </Button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10">
          <div className="mx-auto max-w-4xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {currentChatId && sidebarOpen && (
                <div>
                  {editingTitle === currentChatId ? (
                    <Input
                      value={editTitleValue}
                      onChange={(e) => setEditTitleValue(e.target.value)}
                      onBlur={async () => {
                        if (editTitleValue.trim() && editTitleValue !== chats.find((c) => c.id === currentChatId)?.title) {
                          try {
                            await fetch(`/api/playground/chats/${currentChatId}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ title: editTitleValue.trim() }),
                            });
                            setChats((prev) => prev.map((c) => (c.id === currentChatId ? { ...c, title: editTitleValue.trim() } : c)));
                          } catch {
                            toast.error("Failed to update title");
                          }
                        }
                        setEditingTitle(null);
                      }}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      autoFocus
                      className="w-48 text-sm"
                    />
                  ) : (
                    <h1 className="font-semibold truncate max-w-[300px]" onDoubleClick={() => setEditingTitle(currentChatId)}>
                      {chats.find((c) => c.id === currentChatId)?.title || "New Chat"}
                    </h1>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2">
                <select value={model} onChange={(e) => handleModelChange(e.target.value)} disabled={streaming} className="text-sm border border-border rounded px-2 py-1 bg-background w-48">
                  {MODELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                <ThemeToggle />
              </div>

              <div className="mt-2 space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Temperature</label>
                  <Input
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value) || 0.7)}
                    placeholder="0.7"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Max Tokens</label>
                  <Input
                    type="number"
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Math.max(1, Math.min(4096, Number(e.target.value) || 512)))}
                    placeholder="512"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">System Prompt</label>
                  <Textarea
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    placeholder="Optional system instruction..."
                    rows={3}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col overflow-hidden">
          <ScrollArea className="flex-1 p-4 space-y-6">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                <Bot className="h-12 w-12 mb-4 opacity-50" />
                <h3 className="text-lg font-medium mb-2">Start a conversation</h3>
                <p className="text-sm">Select a model and type a message below</p>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                    <div className={`flex-1 max-w-[85%] ${msg.role === "user" ? "text-right" : ""}`}>
                      <div className={`inline-block px-4 py-2 rounded-2xl text-sm ${msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        {msg.content || (streaming && msg.role === "assistant" && <span className="flex items-center gap-1.5"><Spinner className="h-4 w-4" /> Streaming&hellip;</span>)}
                      </div>
                      {(msg.tokensIn || msg.tokensOut) && (
                        <div className="mt-1 flex gap-2 justify-end text-xs text-muted-foreground">
                          {msg.tokensIn && <Badge variant="neutral" className="text-[10px]">In: {msg.tokensIn}</Badge>}
                          {msg.tokensOut && <Badge variant="neutral" className="text-[10px]">Out: {msg.tokensOut}</Badge>}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </ScrollArea>

          <div className="border-t border-border p-4 bg-background/50">
            <form onSubmit={handleSubmit} className="mx-auto max-w-4xl">
              <div className="flex gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={streaming ? "Streaming&hellip;" : "Type a message&hellip;"}
                  disabled={streaming || !currentChatId}
                  className="flex-1 min-h-[60px] max-h-[200px] resize-none"
                  rows={1}
                />
                <Button type="button" variant="outline" onClick={handleExport} disabled={messages.length === 0} className="self-end mb-1">
                  <Download className="h-4 w-4" />
                </Button>
                <Button type="submit" disabled={streaming || !input.trim() || !currentChatId} className="self-end mb-1">
                  {streaming ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground text-center mt-2">
                Powered by OpenRouter &bull; {MODELS.find((m) => m.id === model)?.label} &bull; Messages persist across sessions
              </p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
