"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createAutocompleteClient, type ChatMessage } from "@hyperwrite/autocomplete";
import { Autocomplete } from "@hyperwrite/autocomplete/react";
import { Bot, Send, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner, Textarea } from "@/components/ui/form";
import { apiFetch } from "@/lib/api";
import { useSession, type AppUser } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

type Message = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Which category should I use for plastic bottles?",
  "How is glass recycled?",
  "What waste does Binly accept?",
  "How does the pickup process work?",
  "Give me tips to reduce household waste.",
];

export function Chatbot({ greeting }: { greeting?: string }) {
  const { data: session } = useSession();
  const userId = (session?.user as AppUser | undefined)?.id || "";
  const chatId = useId();
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        greeting ||
        "Hi! I am Binly Assistant. Ask me about waste categories, how materials are recycled, what Binly accepts, or how the pickup process works.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const client = useMemo(
    () =>
      createAutocompleteClient({
        baseUrl: "https://autocomplete.dev",
        getSession: async () => {
          if (!userId) throw new Error("signed out");
          const response = await fetch("/api/autocomplete-session", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
          });
          if (!response.ok) throw new Error("no session");
          return response.json();
        },
      }),
    [userId]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!userId) return;
    void client.warmSession().catch(() => {});
    return () => client.resetSession();
  }, [client, userId]);

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    setError("");
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const data = await apiFetch<{ reply: string }>("/api/ai/chat", {
        method: "POST",
        body: { messages: next.map((m) => ({ role: m.role, content: m.content })) },
      });
      setMessages((m) => [...m, { role: "assistant", content: data.reply }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The assistant is unavailable right now.";
      setError(msg);
      setMessages((m) => [...m, { role: "assistant", content: `Sorry, I could not answer that. ${msg}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-13rem)] min-h-[520px] flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => send(s)}
            disabled={loading}
            className="cursor-pointer rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground/80 transition hover:border-primary/40 hover:bg-secondary disabled:opacity-50"
          >
            <Sparkles className="mr-1 inline h-3 w-3 text-primary" />
            {s}
          </button>
        ))}
      </div>

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {messages.map((m, i) => (
            <div key={i} className={cn("flex items-start gap-3", m.role === "user" && "flex-row-reverse")}>
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                  m.role === "assistant" ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
                )}
              >
                {m.role === "assistant" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </span>
              <div
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  m.role === "assistant"
                    ? "rounded-tl-sm border border-border bg-background"
                    : "rounded-tr-sm bg-primary text-primary-foreground"
                )}
              >
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Bot className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border bg-background px-4 py-2.5 text-sm text-muted-foreground">
                <Spinner className="h-3.5 w-3.5" /> Thinking...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
        {error && !loading && <p className="border-t border-border px-4 py-2 text-xs font-medium text-destructive">{error}</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2 border-t border-border bg-card p-3"
        >
          <Autocomplete
            value={input}
            onValueChange={setInput}
            contextKey={`${userId}:${chatId}`}
            messages={messages as ChatMessage[]}
            getSuggestions={client.getSuggestions}
            getAvailability={client.getAvailability}
            enabled={Boolean(userId)}
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Ask about waste, recycling or pickups..."
              className="min-h-11 flex-1 resize-none"
              rows={1}
            />
          </Autocomplete>
          <Button type="submit" size="icon" disabled={loading || !input.trim()} aria-label="Send message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </Card>
    </div>
  );
}
