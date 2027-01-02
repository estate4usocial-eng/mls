"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Save } from "lucide-react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { useModuleGates, ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { Banner, PageHeader, StatusBadge, type StudioTone } from "@/components/studio/ui";
import { Field, Input, PasswordInput, Textarea } from "@/components/ui/Field";
import { cn } from "@/lib/utils/cn";
import type { ConnectionDocument, ConnectionField } from "@/lib/api/integrations";

const LONG = new Set([
  "ampreBearerToken",
  "webPushPrivateKey",
  "cacheUrl",
  "facebookAllowedRedirectUris",
  "secretKey",
  "databaseUrl",
  "cloudinaryUrl",
  "sendgridApiKey",
  "celeryBrokerUrl",
  "celeryResultBackend",
]);

const FLAGS = new Set(["debug", "emailUseTls", "celeryTaskAlwaysEager", "celeryTaskEagerPropagates"]);

const STATUS: Record<ConnectionField["status"], { label: string; tone: StudioTone }> = {
  console: { label: "Saved here", tone: "success" },
  server: { label: "On the server", tone: "info" },
  default: { label: "Default", tone: "neutral" },
  empty: { label: "Not set", tone: "warning" },
};

type Block = { title: string; keys: string[] };

const LAYOUT: Record<string, { note: string; blocks: Block[] }> = {
  Website: {
    note: "Addresses the public site calls, and the analytics IDs that load after a visitor accepts cookies.",
    blocks: [
      { title: "Addresses", keys: ["apiBaseUrl", "siteUrl", "whatsappNumber"] },
      { title: "Analytics", keys: ["gaMeasurementId", "metaPixelId", "googleAdsId"] },
    ],
  },
  "Sign-in": {
    note: "Google and Facebook buttons appear on sign-in only after their ids are saved. Leave a provider blank to hide it.",
    blocks: [
      { title: "Google", keys: ["googleClientId", "googleClientSecret"] },
      { title: "Facebook", keys: ["facebookAppId", "facebookAppSecret", "facebookGraphVersion", "facebookRedirectUri", "facebookAllowedRedirectUris"] },
    ],
  },
  Email: {
    note: "SendGrid sends verification mail, alerts, and lead notices. SMTP is only used if the sender is not SendGrid.",
    blocks: [
      { title: "SendGrid", keys: ["emailBackend", "sendgridApiKey", "sendgridBaseUrl", "sendgridTimeoutSeconds", "defaultFromEmail"] },
      { title: "SMTP", keys: ["emailHost", "emailPort", "emailHostUser", "emailHostPassword", "emailUseTls"] },
      { title: "Who receives mail", keys: ["realtorInboxEmail", "frontendUrl", "newsletterSiteUrl", "emailVerificationExpiryHours"] },
    ],
  },
  CRM: {
    note: "GoHighLevel account the site writes new contacts into.",
    blocks: [{ title: "Account", keys: ["ghlApiKey", "ghlLocationId", "ghlUserId", "ghlWorkflowId"] }],
  },
  "Phone verification": {
    note: "Twilio Verify. Codes are sent only when the account, token, and service are all set.",
    blocks: [{ title: "Twilio", keys: ["twilioAccountSid", "twilioAuthToken", "twilioVerifyServiceSid", "twilioPhoneNumber"] }],
  },
  AI: {
    note: "Gemini key for search, listing summaries, and the assistant.",
    blocks: [
      { title: "Access", keys: ["openaiApiKey", "openaiBaseUrl"] },
      { title: "Models", keys: ["openaiSearchModel", "openaiSummaryModel", "openaiEmbeddingModel", "openaiEmbeddingDimensions"] },
      { title: "Limits", keys: ["aiAssistAnonRate", "aiAssistUserRate", "aiSearchAnonRate", "aiSearchUserRate"] },
    ],
  },
  Photos: {
    note: "Cloudinary account for uploaded photos and files, plus the size limits.",
    blocks: [
      { title: "Cloudinary", keys: ["cloudinaryCloudName", "cloudinaryApiKey", "cloudinaryApiSecret", "cloudinaryUrl", "estateCloudinaryPickerPrefix"] },
      { title: "Limits", keys: ["estateImageMaxUploadMb", "preconAssetMaxUploadMb", "estateDocumentAllowedHosts", "estateDocumentAccessMaxAge", "estateDocumentMaxBytes"] },
    ],
  },
  Listings: {
    note: "CREA DDF credentials. Used when the listing feed is synced.",
    blocks: [{ title: "Feed", keys: ["ddfClientId", "ddfClientSecret"] }],
  },
  "Market trends": {
    note: "AMPRE sold-price feed. Market trend charts read sold prices with this token.",
    blocks: [{ title: "Sold data", keys: ["ampreBaseUrl", "ampreBearerToken"] }],
  },
  "Browser alerts": {
    note: "VAPID key pair for browser push. The contact must be a mailto address.",
    blocks: [{ title: "Push", keys: ["webPushPublicKey", "webPushPrivateKey", "webPushSubject"] }],
  },
  Server: {
    note: "A new database, cache, or job broker is picked up the next time the server starts.",
    blocks: [
      { title: "Process", keys: ["secretKey", "debug", "databaseUrl", "publicBackendUrl", "localNetworkIp", "cacheUrl"] },
      { title: "Background jobs", keys: ["celeryBrokerUrl", "celeryResultBackend", "celeryTaskAlwaysEager", "celeryTaskEagerPropagates", "celeryTimezone"] },
    ],
  },
  Advanced: {
    note: "Cache times, scheduled jobs, and recommendation weights. Most of these apply after a restart.",
    blocks: [
      { title: "Cache", keys: ["djangoCacheKeyPrefix", "djangoCacheTimeout", "featuredCacheTtlSeconds", "listingCacheTtlSeconds", "mapViewCacheTtlSeconds", "nearestSchoolCacheTtlSeconds", "recommendationCacheTtlSeconds"] },
      { title: "Schedules", keys: ["dailyNewsletterBeatEnabled", "dailyNewsletterHour", "dailyNewsletterMinute", "homepageBeatEnabled", "savedSearchAlertsBeatEnabled", "savedSearchAlertsHour", "savedSearchAlertsMinute", "soldTrendsWarmBeatEnabled"] },
      { title: "Recommendations", keys: ["maxSavedSearchesPerUser", "newsletterMaxPerSection", "recEnableCollab", "recEnablePersonal", "recWeightCollab", "recWeightContent", "recWeightFreshness", "recWeightPersonal"] },
      { title: "Map and deploy checks", keys: ["mapGeocoderUserAgent", "smokeBaseUrl", "smokeTestEmail", "smokeTestPassword", "smokeTimeoutSeconds"] },
    ],
  },
};

export function ConnectionsEditor({ initial }: { initial: ConnectionDocument }) {
  const feedback = useStudioFeedback();
  // Saving or removing a value needs integrations.edit; without it the settings are view-only.
  const canEdit = useModuleGates("integrations").edit;
  const [doc, setDoc] = useState(initial);
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.fields.map((field) => [field.key, field.value])),
  );
  const [active, setActive] = useState(initial.groups[0] ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const byGroup = useMemo(() => {
    const map = new Map<string, ConnectionField[]>();
    for (const group of doc.groups) map.set(group, []);
    for (const field of doc.fields) {
      const list = map.get(field.group) ?? [];
      list.push(field);
      map.set(field.group, list);
    }
    return map;
  }, [doc]);

  const group = doc.groups.includes(active) ? active : doc.groups[0] ?? "";
  const fields = byGroup.get(group) ?? [];
  const blocks = blocksFor(group, fields);

  async function persist(values: Record<string, string>, clear: string[] = []) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/studio/integrations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values, clear }),
      });
      const body = (await response.json()) as ConnectionDocument & { error?: string };
      if (!response.ok) {
        const fail = body.error || "Could not save.";
        setError(fail);
        feedback.toast(fail, { error: true });
        return;
      }
      setDoc(body);
      setDraft(Object.fromEntries(body.fields.map((field) => [field.key, field.value])));
      const ok = clear.length ? "Removed." : "Saved.";
      setMessage(ok);
      feedback.toast(ok);
    } catch {
      const fail = "Could not save. Check your connection and try again.";
      setError(fail);
      feedback.toast(fail, { error: true });
    } finally {
      setSaving(false);
    }
  }

  async function clearField(field: ConnectionField) {
    const copy = FIELD_COPY[field.key];
    const label = copy?.label || field.key;
    const accepted = await feedback.confirm({
      title: "Remove saved value?",
      message: `Clear the saved value for “${label}”? The console override will be removed until you save a new one.`,
      destructive: true,
      confirmLabel: "Remove value",
    });
    if (!accepted) return;
    await persist({}, [field.key]);
  }

  const missingTotal = doc.fields.filter((field) => field.status === "empty").length;
  const changed = doc.fields.filter((field) => (draft[field.key] ?? "") !== field.value).length;
  const groupCounts = {
    console: fields.filter((field) => field.status === "console").length,
    server: fields.filter((field) => field.status === "server").length,
    empty: fields.filter((field) => field.status === "empty").length,
  };

  function selectGroup(name: string) {
    setActive(name);
    setMessage("");
    setError("");
  }

  const saveButton = canEdit ? (
    <StudioButton type="submit" size="md" loading={saving}>
      <Save className="h-3.5 w-3.5" aria-hidden />
      {saving ? "Saving…" : "Save changes"}
    </StudioButton>
  ) : null;

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (canEdit) void persist(draft);
      }}
    >
      <PageHeader
        eyebrow="Settings"
        title="Connections"
        description="Keys and addresses the live site uses. Saved values override the server; Remove clears only that setting."
        meta={
          missingTotal > 0 ? (
            <StatusBadge tone="warning">{missingTotal} not set</StatusBadge>
          ) : (
            <StatusBadge tone="success">All set</StatusBadge>
          )
        }
        actions={saveButton}
      />

      {canEdit ? null : <ViewOnlyBanner />}
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {error ? <Banner tone="critical">{error}</Banner> : null}
        {message ? <Banner tone="success">{message}</Banner> : null}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[245px_minmax(0,1fr)] lg:gap-6">
        <nav aria-label="Connection groups" className="min-w-0 lg:sticky lg:top-4">
          <div
            role="tablist"
            aria-label="Connection groups"
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:rounded-studio-card lg:border lg:border-studio-line lg:bg-white lg:p-2 lg:shadow-studio"
          >
            {doc.groups.map((name, index) => {
              const selected = name === group;
              const missing = (byGroup.get(name) ?? []).filter((field) => field.status === "empty").length;
              return (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  id={`connection-tab-${slug(name)}`}
                  aria-selected={selected}
                  aria-controls={`connection-panel-${slug(name)}`}
                  onClick={() => selectGroup(name)}
                  className={cn(
                    "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg border px-3 py-2 text-left text-small transition-colors lg:w-full lg:border-transparent",
                    selected
                      ? "border-studio-ink bg-studio-ink text-white lg:border-transparent lg:bg-studio-chip lg:text-studio-ink"
                      : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover hover:text-studio-ink lg:bg-transparent",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "hidden h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] text-[0.6875rem] tabular-nums lg:grid",
                      selected ? "bg-studio-ink text-white" : "bg-studio-line-soft text-studio-ink-soft",
                    )}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate", selected && "font-semibold")}>{name}</span>
                  {missing > 0 ? (
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums",
                        selected ? "bg-studio-warning-soft text-studio-warning" : "bg-studio-chip text-studio-muted",
                      )}
                    >
                      <span className="sr-only">Not set: </span>
                      {missing}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>

        <div
          role="tabpanel"
          id={`connection-panel-${slug(group)}`}
          aria-labelledby={`connection-tab-${slug(group)}`}
          className="min-w-0 space-y-[17px]"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-[1.125rem] font-[650] tracking-[-0.025em] text-studio-ink">{group}</h2>
              {LAYOUT[group]?.note ? (
                <p className="mt-0.5 max-w-3xl text-small text-studio-muted">{LAYOUT[group].note}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap gap-1.5">
              {groupCounts.console ? <StatusBadge tone="success">{groupCounts.console} saved here</StatusBadge> : null}
              {groupCounts.server ? <StatusBadge tone="info">{groupCounts.server} on server</StatusBadge> : null}
              {groupCounts.empty ? <StatusBadge tone="warning">{groupCounts.empty} not set</StatusBadge> : null}
            </div>
          </div>

          {blocks.map((block, index) => (
            <DetailCard
              key={block.title || "fields"}
              number={index + 1}
              title={block.title || group}
              description={`${block.fields.length} ${block.fields.length === 1 ? "setting" : "settings"}`}
            >
              <div className="grid gap-x-4 gap-y-5 md:grid-cols-2">
                {block.fields.map((field) => (
                  <ConnectionControl
                    key={field.key}
                    field={field}
                    value={draft[field.key] ?? ""}
                    disabled={saving || !canEdit}
                    onChange={(value) => setDraft((current) => ({ ...current, [field.key]: value }))}
                    onClear={canEdit ? () => void clearField(field) : undefined}
                  />
                ))}
              </div>
            </DetailCard>
          ))}

          {canEdit ? (
          <div className="sticky bottom-0 z-10 -mx-1 px-1 pb-1">
            <div className="flex flex-col gap-3 rounded-studio-card border border-studio-line bg-white/95 p-3 shadow-studio backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-4">
              <p className="text-caption text-studio-muted">
                {changed > 0 ? (
                  <span className="font-semibold text-studio-ink">
                    {changed} unsaved {changed === 1 ? "change" : "changes"}
                  </span>
                ) : (
                  "No unsaved changes."
                )}{" "}
                Save applies every group at once.
              </p>
              {saveButton}
            </div>
          </div>
          ) : null}
        </div>
      </div>
    </form>
  );
}

function DetailCard({
  number,
  title,
  description,
  children,
}: {
  number: number;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-studio-card border border-studio-line bg-white p-4 shadow-studio sm:p-5">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-studio-chip text-caption font-semibold tabular-nums text-studio-ink-soft">
          {String(number).padStart(2, "0")}
        </span>
        <div className="min-w-0">
          <h3 className="text-[1rem] font-semibold text-studio-ink">{title}</h3>
          <p className="text-caption text-studio-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const FIELD_COPY: Record<string, { label: string; hint: string; env?: string }> = {
  openaiApiKey: {
    label: "Gemini API key",
    hint: "Paste the Gemini key. Search, listing summaries, and the assistant use it.",
    env: "GEMINI_API_KEY",
  },
  openaiBaseUrl: {
    label: "Gemini address",
    hint: "https://generativelanguage.googleapis.com/v1beta/openai",
  },
  openaiSearchModel: { label: "Search model", hint: "gemini-3.8-flash" },
  openaiSummaryModel: { label: "Summary model", hint: "gemini-3.8-flash" },
  openaiEmbeddingModel: {
    label: "Embedding model",
    hint: "gemini-embedding-001. Re-embed listings after changing this.",
  },
  openaiEmbeddingDimensions: { label: "Embedding size", hint: "512" },
};

function presentField(field: ConnectionField): ConnectionField {
  const copy = FIELD_COPY[field.key];
  if (!copy) return field;
  return { ...field, label: copy.label, hint: copy.hint, env: copy.env ?? field.env };
}

function blocksFor(group: string, fields: ConnectionField[]) {
  const shown = fields.map(presentField);
  const layout = LAYOUT[group];
  if (!layout) return [{ title: "", fields: shown }];
  const used = new Set<string>();
  const blocks = layout.blocks
    .map((block) => {
      const matched = block.keys
        .map((key) => shown.find((field) => field.key === key))
        .filter((field): field is ConnectionField => Boolean(field));
      matched.forEach((field) => used.add(field.key));
      return { title: block.title, fields: matched };
    })
    .filter((block) => block.fields.length > 0);
  const rest = shown.filter((field) => !used.has(field.key));
  if (rest.length) blocks.push({ title: blocks.length ? "Other" : "", fields: rest });
  if (blocks.length === 0) return [{ title: "", fields: shown }];
  return blocks;
}

function ConnectionControl({
  field,
  value,
  disabled,
  onChange,
  onClear,
}: {
  field: ConnectionField;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  /** Absent for viewers who can't change settings: no Remove button. */
  onClear?: () => void;
}) {
  const id = `connection-${field.key}`;
  const wide = LONG.has(field.key) || value.length > 80;
  const status = STATUS[field.status];
  return (
    <div className={cn("min-w-0", wide && "md:col-span-2")}>
      <Field label={field.label} htmlFor={id} hint={field.hint || undefined}>
        {FLAGS.has(field.key) ? (
          <FlagControl id={id} label={field.label} value={value} disabled={disabled} onChange={onChange} />
        ) : wide ? (
          <Textarea
            id={id}
            value={value}
            rows={field.secret ? 2 : 3}
            disabled={disabled}
            autoComplete="off"
            spellCheck={false}
            placeholder="Not set"
            className="min-h-16 font-mono text-caption"
            onChange={(event) => onChange(event.target.value)}
          />
        ) : field.secret ? (
          <PasswordInput id={id} value={value} disabled={disabled} autoComplete="off" placeholder="Not set" onChange={(event) => onChange(event.target.value)} />
        ) : (
          <Input id={id} type="text" value={value} disabled={disabled} autoComplete="off" spellCheck={false} placeholder="Not set" onChange={(event) => onChange(event.target.value)} />
        )}
      </Field>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        {field.env ? (
          <code className="max-w-full truncate rounded-md bg-studio-chip px-1.5 py-0.5 font-mono text-[0.6875rem] text-studio-muted">
            {field.env}
          </code>
        ) : null}
        {field.status === "console" && onClear ? (
          <button
            type="button"
            className="ml-auto text-caption font-semibold text-studio-danger hover:underline disabled:opacity-50"
            onClick={onClear}
            disabled={disabled}
          >
            Remove saved value
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Not set / True / False switcher for boolean settings; keeps any other stored value selectable. */
function FlagControl({
  id,
  label,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const options: Array<{ value: string; label: string }> = [
    ...(value !== "True" && value !== "False" && value !== "" ? [{ value, label: value }] : []),
    { value: "", label: "Not set" },
    { value: "True", label: "True" },
    { value: "False", label: "False" },
  ];
  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={label}
      className="inline-flex h-10 max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-studio-input bg-white p-0.5"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value || "unset"}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center rounded-md px-3 text-caption font-semibold transition-colors disabled:opacity-50",
              selected ? "bg-studio-ink text-white" : "text-studio-ink-soft hover:bg-studio-hover",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
