import { toast as sonner } from "sonner";

/** Summarize field-level errors into one toast + keep inline messages. */
export function toastFormErrors(
  errors: Record<string, string | null | undefined>,
  fallback = "Please fix the highlighted fields.",
) {
  const messages = Object.values(errors).filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  if (messages.length === 0) {
    sonner.error(fallback);
    return;
  }
  if (messages.length === 1) {
    sonner.error(messages[0]);
    return;
  }
  sonner.error(`Please fix ${messages.length} fields before continuing.`, {
    description: messages[0],
  });
}

export const toast = {
  success: (message: string, description?: string) =>
    sonner.success(message, description ? { description } : undefined),
  error: (message: string, description?: string) =>
    sonner.error(message, description ? { description } : undefined),
  info: (message: string, description?: string) =>
    sonner.message(message, description ? { description } : undefined),
  warning: (message: string, description?: string) =>
    sonner.warning(message, description ? { description } : undefined),
};
