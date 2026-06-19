"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  catalogByCategory,
  credentialFieldsForEntry,
  getCatalogEntry,
  type CatalogEntry,
} from "@/lib/integration-catalog";
import {
  loadVendorCredentialsAction,
  saveVendorCredentialsAction,
} from "@/lib/integrations/actions";
import { useStore } from "@/lib/store";
import type { IntegrationKind } from "@/lib/types";
import { SecretCredentialField } from "@/components/integrations/secret-credential-field";
import { CheckCircle2, X } from "lucide-react";

function configsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if ((a[key] ?? "") !== (b[key] ?? "")) return false;
  }
  return true;
}

function VendorCredentialPanel({
  entry,
  integrationIds,
  onClose,
  onDirtyChange,
}: {
  entry: CatalogEntry;
  integrationIds: string[];
  onClose: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const fields = credentialFieldsForEntry(entry);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [savedSnapshot, setSavedSnapshot] = useState<Record<string, string>>({});
  const [serverConfigured, setServerConfigured] = useState(false);
  const [saved, setSaved] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void loadVendorCredentialsAction({ role: user.role, kind: entry.kind })
      .then(({ config: loaded, configured }) => {
        if (cancelled) return;
        setConfig(loaded);
        setSavedSnapshot(loaded);
        setServerConfigured(configured);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entry.kind, user.role]);

  const isDirty = !configsEqual(config, savedSnapshot);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  function updateField(key: string, value: string) {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  async function handleSave() {
    await saveVendorCredentialsAction({
      role: user.role,
      kind: entry.kind,
      config,
      integrationIds,
    });
    const reloaded = await loadVendorCredentialsAction({ role: user.role, kind: entry.kind });
    setConfig(reloaded.config);
    setSavedSnapshot(reloaded.config);
    setServerConfigured(reloaded.configured);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  function requestClose() {
    setConfirmClose(true);
  }

  function confirmDismiss() {
    setConfirmClose(false);
    onClose();
  }

  const hasNewValues = fields.some((f) => (config[f.key] ?? "").length > 0);

  return (
    <div className="relative w-full rounded-xl border border-white/10 bg-card">
      <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
        <div>
          <div className="text-[15px] font-medium text-[#D6D8D8]">{entry.displayName}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[12px] text-[#D6D8D8]/55">
            <span>{entry.vendor}</span>
            {integrationIds.length > 0 && (
              <Link
                href={`/profile/integrations/${integrationIds[0]}`}
                className="underline underline-offset-2 hover:text-[#D6D8D8]"
              >
                Connector settings
              </Link>
            )}
            {serverConfigured && !hasNewValues && (
              <span className="text-emerald-300/90">Configured on server</span>
            )}
            {!serverConfigured && !loading && (
              <span className="text-[#D6D8D8]/40">Not configured</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close"
          className="shrink-0 rounded-md p-1.5 text-[#D6D8D8]/55 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-5 py-5">
        {loading ? (
          <p className="text-[13px] text-[#D6D8D8]/55">Loading…</p>
        ) : (
          <div className="w-full space-y-3">
            {serverConfigured && (
              <p className="text-[12px] text-[#D6D8D8]/55">
                Leave fields blank to keep existing secrets. Enter a new value only to rotate.
              </p>
            )}
            {fields.map((field) => (
              <SecretCredentialField
                key={field.key}
                label={field.label}
                value={config[field.key] ?? ""}
                onChange={(v) => updateField(field.key, v)}
                placeholder={
                  serverConfigured && field.kind === "secret"
                    ? "••••••••  (configured)"
                    : field.helper
                }
                kind={field.kind}
                helper={field.helper && field.kind !== "secret" ? field.helper : undefined}
              />
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={loading}
            className="rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8] hover:bg-white/[0.04] disabled:opacity-50"
          >
            Save to server
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-[12px] text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved
            </span>
          )}
          {isDirty && !saved && (
            <span className="text-[12px] text-[#D6D8D8]/45">Unsaved changes</span>
          )}
        </div>
      </div>

      {confirmClose && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-lg border border-white/10 bg-[#0F1523] p-5 shadow-xl">
            <p className="text-[15px] font-medium text-[#D6D8D8]">Close this integration?</p>
            <p className="mt-2 text-[13px] text-[#D6D8D8]/70">
              Are you sure you want to close {entry.displayName}?
              {isDirty && " Any unsaved changes will be discarded."}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClose(false)}
                className="rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8] hover:bg-white/[0.04]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDismiss}
                className="rounded-md bg-[#D6D8D8] px-3 py-1.5 text-[13px] font-medium text-[#0F1523] hover:bg-white"
              >
                Yes, close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function VendorCredentialsSection({
  integrationIdsByKind,
}: {
  integrationIdsByKind: Record<string, string[]>;
}) {
  const threatIntel = catalogByCategory("threat_intel");
  const detection = catalogByCategory("detection_response");

  const [selectedKind, setSelectedKind] = useState<IntegrationKind | "">("");
  const [pendingKind, setPendingKind] = useState<IntegrationKind | "">("");
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [panelDirty, setPanelDirty] = useState(false);

  const selectedEntry = selectedKind ? getCatalogEntry(selectedKind) : undefined;
  const pendingEntry = pendingKind ? getCatalogEntry(pendingKind) : undefined;

  const integrationIds = useMemo(
    () => (selectedKind ? integrationIdsByKind[selectedKind] ?? [] : []),
    [selectedKind, integrationIdsByKind]
  );

  function handleSelectChange(next: IntegrationKind | "") {
    if (!next) {
      if (selectedKind && panelDirty) {
        setPendingKind("");
        setConfirmSwitch(true);
        return;
      }
      setSelectedKind("");
      return;
    }
    if (next === selectedKind) return;
    if (selectedKind && panelDirty) {
      setPendingKind(next);
      setConfirmSwitch(true);
      return;
    }
    setSelectedKind(next);
  }

  function confirmSwitchAction() {
    setSelectedKind(pendingKind);
    setPendingKind("");
    setConfirmSwitch(false);
    setPanelDirty(false);
  }

  function cancelSwitch() {
    setPendingKind("");
    setConfirmSwitch(false);
  }

  function handlePanelClose() {
    setSelectedKind("");
    setPanelDirty(false);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label
          htmlFor="vendor-integration-select"
          className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70"
        >
          Integration credentials (server-side)
        </label>
        <select
          id="vendor-integration-select"
          value={selectedKind}
          onChange={(e) => handleSelectChange(e.target.value as IntegrationKind | "")}
          className="h-10 w-full rounded-md border border-white/10 bg-black/30 px-3 text-[14px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
        >
          <option value="">Choose an integration…</option>
          <optgroup label="Threat intelligence feeds">
            {threatIntel.map((entry) => (
              <option key={entry.kind} value={entry.kind}>
                {entry.displayName}
              </option>
            ))}
          </optgroup>
          {detection.length > 0 && (
            <optgroup label="Detection & response">
              {detection.map((entry) => (
                <option key={entry.kind} value={entry.kind}>
                  {entry.displayName}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {selectedEntry && (
        <VendorCredentialPanel
          key={selectedEntry.kind}
          entry={selectedEntry}
          integrationIds={integrationIds}
          onClose={handlePanelClose}
          onDirtyChange={setPanelDirty}
        />
      )}

      {confirmSwitch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg border border-white/10 bg-[#0F1523] p-5 shadow-xl">
            <p className="text-[15px] font-medium text-[#D6D8D8]">Discard changes?</p>
            <p className="mt-2 text-[13px] text-[#D6D8D8]/70">
              {pendingKind === ""
                ? `Are you sure you want to close ${selectedEntry?.displayName ?? "this integration"}? Unsaved changes will be discarded.`
                : `Switch to ${pendingEntry?.displayName ?? "another integration"}? Unsaved changes to ${selectedEntry?.displayName ?? "the current integration"} will be discarded.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={cancelSwitch}
                className="rounded-md border border-white/15 px-3 py-1.5 text-[13px] text-[#D6D8D8] hover:bg-white/[0.04]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmSwitchAction}
                className="rounded-md bg-[#D6D8D8] px-3 py-1.5 text-[13px] font-medium text-[#0F1523] hover:bg-white"
              >
                Yes, continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
