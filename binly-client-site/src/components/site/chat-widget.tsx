"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, User, X } from "lucide-react";
import { Spinner, Textarea } from "@/components/ui/form";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";

type Message = { role: "user" | "assistant"; content: string };

const GREETING =
  "Hi! I am Binly Assistant. Ask me about waste categories, how materials are recycled, what Binly accepts, or how pickup works.";

const SUGGESTIONS = ["Which bin for plastic bottles?", "How is glass recycled?", "How does pickup work?"];

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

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
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Launcher */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close Binly Assistant" : "Open Binly Assistant"}
        aria-expanded={open}
        className={cn(
          "group fixed bottom-5 right-5 z-50 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-primary to-[#8ad64f] text-white shadow-[0_10px_30px_-6px_rgba(29,107,72,0.55)] transition-all duration-300 hover:scale-105 hover:shadow-[0_14px_36px_-6px_rgba(29,107,72,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          open && "pointer-events-none scale-0 opacity-0"
        )}
      >
        <Bot className="h-5 w-5" />
        <span className="absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-white bg-[#c9ec6a]" />
        <span className="pointer-events-none absolute right-16 hidden whitespace-nowrap rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-100 sm:block">
          Ask Binly AI
        </span>
      </button>

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Binly Assistant"
        className={cn(
          "fixed bottom-5 right-5 z-50 flex h-[min(30rem,calc(100dvh-2.5rem))] w-[min(22rem,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-[0_24px_60px_-12px_rgba(15,42,29,0.35)] transition-all duration-300",
          open ? "scale-100 opacity-100" : "pointer-events-none scale-90 opacity-0"
        )}
      >
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#155338] via-primary to-[#2f8a5c] px-3.5 py-3 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
              <Bot className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="font-heading text-base font-semibold leading-tight">Binly Assistant</p>
              <p className="flex items-center gap-1.5 text-[11px] text-white/75">
                <span className="h-1.5 w-1.5 rounded-full bg-[#c9ec6a]" /> AI waste &amp; recycling helper
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close chat"
            className="cursor-pointer rounded-full p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-background/60 p-3.5">
          {messages.map((m, i) => (
            <div key={i} className={cn("flex items-start gap-2.5", m.role === "user" && "flex-row-reverse")}>
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                  m.role === "assistant" ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
                )}
              >
                {m.role === "assistant" ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
              </span>
              <div
                className={cn(
                  "max-w-[82%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed",
                  m.role === "assistant"
                    ? "rounded-tl-sm border border-border bg-card text-foreground"
                    : "rounded-tr-sm bg-primary text-primary-foreground"
                )}
              >
                {m.content}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-start gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Bot className="h-3.5 w-3.5" />
              </span>
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2 text-[13px] text-muted-foreground">
                <Spinner className="h-3 w-3" /> Thinking...
              </div>
            </div>
          )}
          {messages.length === 1 && !loading && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="cursor-pointer rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-medium text-foreground/80 transition hover:border-primary/40 hover:bg-secondary"
                >
                  <Sparkles className="mr-1 inline h-3 w-3 text-primary" />
                  {s}
                </button>
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && <p className="border-t border-border bg-card px-4 py-2 text-xs font-medium text-destructive">{error}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2 border-t border-border bg-card p-3"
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
            className="min-h-10 flex-1 resize-none py-2"
            rows={1}
            aria-label="Message Binly Assistant"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary text-white transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </>
  );
}
