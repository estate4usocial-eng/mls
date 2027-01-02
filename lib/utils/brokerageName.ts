/**
 * The listing brokerage exactly as the board sent it. Its name is listing
 * content, which the boards do not allow us to change.
 */
export function brokerageName(name: string | null | undefined): string {
  return (name ?? "").replace(/\s+/g, " ").trim();
}
