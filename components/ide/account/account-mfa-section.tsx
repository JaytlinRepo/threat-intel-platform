"use client";

import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { ideGetMfaStatusAction } from "@/lib/ide/actions";

export function AccountMfaSection() {
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ideGetMfaStatusAction()
      .then((status) => {
        if (cancelled) return;
        if (!status.enabled) {
          setAvailable(false);
          return;
        }
        setAvailable(true);
        setMaskedPhone(status.maskedPhone);
        setMaskedEmail("maskedEmail" in status ? status.maskedEmail : null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !available) return null;

  return (
    <section className="rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-5 shadow-[0_10px_30px_-20px_hsl(var(--brand-magenta)/0.3)]">
      <h2 className="flex items-center gap-2 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
        <Shield className="h-3.5 w-3.5" />
        Two-step verification
      </h2>
      <p className="mt-2 text-[14px] leading-relaxed text-foreground/70">
        Each time you sign in, you choose a 6-digit code by text
        {maskedPhone ? ` (${maskedPhone})` : ""} or email
        {maskedEmail ? ` (${maskedEmail})` : ""}. No authenticator app required.
      </p>
    </section>
  );
}
