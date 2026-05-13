"use client";
import { Badge } from "@/components/ui/badge";
import { ArrowDown, ArrowUp, Workflow } from "lucide-react";

const INTEGRATIONS = [
  { name: "Splunk Enterprise Security", kind: "siem", push: "Indicators", pull: "Encounter telemetry", lastSync: "2m ago" },
  { name: "Microsoft Defender XDR", kind: "edr", push: "Indicators", pull: "Block/encounter outcomes", lastSync: "1m ago" },
  { name: "Palo Alto Panorama", kind: "ngfw", push: "External Dynamic List", pull: "Syslog", lastSync: "30s ago" },
  { name: "Proofpoint TAP", kind: "email_gateway", push: "URLs / domains", pull: "Click + block telemetry", lastSync: "5m ago" },
  { name: "Zscaler Internet Access", kind: "proxy", push: "URL / IP categories", pull: "Encounter logs", lastSync: "3m ago" },
  { name: "Cisco Umbrella", kind: "dns_security", push: "Domains", pull: "Block telemetry", lastSync: "4m ago" },
];

export default function ProfileIntegrations() {
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[#D6D8D8]/65 max-w-2xl">
        Every integration is bidirectional (§2.3) — without encounter telemetry pulled back,
        closed-loop disposition can&apos;t function.
      </p>

      <ul className="space-y-2">
        {INTEGRATIONS.map((i) => (
          <li key={i.name} className="rounded-xl border border-white/10 bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Workflow className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
                  <span className="text-[14px] font-medium text-[#D6D8D8]">{i.name}</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-[#D6D8D8]/55">
                  <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
                    {i.kind.replace(/_/g, " ")}
                  </Badge>
                  <span>Last sync {i.lastSync}</span>
                </div>
              </div>
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]">
                Healthy
              </Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-[12px] text-[#D6D8D8]/80">
              <div className="flex items-center gap-2">
                <ArrowUp className="h-3 w-3 text-[#D6D8D8]/55" />
                <span>
                  <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/55">Push</span>{" "}
                  {i.push}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <ArrowDown className="h-3 w-3 text-[#D6D8D8]/55" />
                <span>
                  <span className="text-[10px] uppercase tracking-widest text-[#D6D8D8]/55">Pull</span>{" "}
                  {i.pull}
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
