"use client";

import { useAgent } from "@/components/agent/agent-provider";
import { MODEL_CATALOG } from "@/lib/ai/model-registry";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function AgentModelPicker() {
  const { selectedModel, setSelectedModel } = useAgent();

  return (
    <Select value={selectedModel} onValueChange={setSelectedModel}>
      <SelectTrigger
        className="h-8 w-[9.5rem] border-white/15 bg-white/[0.03] text-[12px]"
        aria-label="Agent model"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {MODEL_CATALOG.map((opt) => (
          <SelectItem key={opt.id} value={opt.id}>
            <span>{opt.label}</span>
            <span className="ml-2 text-[#D6D8D8]/50">— {opt.hint}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
