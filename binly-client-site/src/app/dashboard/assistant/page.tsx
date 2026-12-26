"use client";

import { Bot } from "lucide-react";
import { PageHeader } from "@/components/ui/form";
import { Chatbot } from "@/components/chatbot";

export default function AssistantPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Waste Management Assistant">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary">
          <Bot className="h-3.5 w-3.5" /> AI powered
        </span>
      </PageHeader>
      <Chatbot />
    </div>
  );
}
