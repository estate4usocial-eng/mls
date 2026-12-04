"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ChipToggle, Input } from "@/components/ui/Field";
import { KEYWORD_OPTIONS } from "@/lib/search/listingFilterOptions";

export function splitKeywords(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

export function presetTokens(option: { value: string }): string[] {
  return splitKeywords(option.value).map((token) => token.toLowerCase());
}

/**
 * Multi-select keyword picker. The stored value stays a comma-separated string
 * (same `keywords` URL param, OR'ed server-side) — presets expand to their
 * synonym tokens and custom phrases are appended as-is.
 */
export function KeywordPicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const [text, setText] = useState("");
  const tokens = splitKeywords(value);
  const lower = new Set(tokens.map((token) => token.toLowerCase()));

  const activePresets = KEYWORD_OPTIONS.filter((option) =>
    presetTokens(option).every((token) => lower.has(token)),
  );
  const covered = new Set(activePresets.flatMap(presetTokens));
  const custom = tokens.filter((token) => !covered.has(token.toLowerCase()));

  function commit(next: string[]) {
    const seen = new Set<string>();
    const unique = next.filter((token) => {
      const key = token.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    onChange(unique.join(","));
  }

  function togglePreset(option: { value: string }) {
    const optionTokens = presetTokens(option);
    if (optionTokens.every((token) => lower.has(token))) {
      const drop = new Set(optionTokens);
      commit(tokens.filter((token) => !drop.has(token.toLowerCase())));
    } else {
      commit([...tokens, ...splitKeywords(option.value)]);
    }
  }

  function addCustom() {
    // The API ignores single-character terms, so don't offer them as chips.
    const added = text
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part.length > 1);
    if (added.length === 0) return;
    commit([...tokens, ...added]);
    setText("");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {KEYWORD_OPTIONS.map((option) => (
          <ChipToggle
            key={option.value}
            active={activePresets.includes(option)}
            onClick={() => togglePreset(option)}
          >
            {option.label}
          </ChipToggle>
        ))}
      </div>

      {custom.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {custom.map((token) => (
            <button
              key={token}
              type="button"
              onClick={() =>
                commit(tokens.filter((item) => item.toLowerCase() !== token.toLowerCase()))
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-navy bg-navy-tint px-3 py-1 text-caption font-medium text-ink"
              aria-label={`Remove keyword ${token}`}
            >
              {token}
              <span aria-hidden="true" className="text-ink-muted">
                ×
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2">
        <Input
          id={id}
          value={text}
          placeholder="Type a keyword and press Enter"
          maxLength={60}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              addCustom();
            }
          }}
        />
        <Button variant="secondary" onClick={addCustom} disabled={!text.trim()}>
          Add
        </Button>
      </div>

      {tokens.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-caption font-medium text-ink-muted underline-offset-2 hover:text-navy hover:underline"
        >
          Clear keywords
        </button>
      ) : null}
    </div>
  );
}
