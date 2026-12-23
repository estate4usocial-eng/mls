import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import * as forgot from "@/app/api/auth/password-reset/route";
import * as confirm from "@/app/api/auth/password-reset/confirm/route";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
  return { ...actual, apiFetch: (...args: unknown[]) => apiFetch(...args) };
});


const post = (body: unknown) =>
  new Request("http://test/api", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  apiFetch.mockReset();
});

describe("forgot password", () => {
  it("answers the same way whether or not the email has an account", async () => {
    apiFetch.mockResolvedValue({ detail: "anything" });
    const res = await forgot.POST(post({ email: " someone@example.com " }));
    expect(res.status).toBe(200);
    expect((await res.json()).detail).toMatch(/If an account exists/);
    expect(apiFetch).toHaveBeenCalledWith("/api/auth/password-reset/", {
      method: "POST",
      body: { email: "someone@example.com" },
    });
  });

  it("asks for an email when none is given", async () => {
    const res = await forgot.POST(post({}));
    expect(res.status).toBe(400);
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe("reset password from the emailed link", () => {
  it("sets the new password", async () => {
    apiFetch.mockResolvedValue({ detail: "Your password has been reset. You can now sign in." });
    const res = await confirm.POST(post({ token: "abc", password: "a-long-new-pass" }));
    expect(res.status).toBe(200);
    expect(apiFetch).toHaveBeenCalledWith("/api/auth/password-reset/confirm/", {
      method: "POST",
      body: { token: "abc", password: "a-long-new-pass" },
    });
  });

  it("flags a dead link so the page can offer a new one", async () => {
    apiFetch.mockImplementation(async () => {
      throw new ApiError("bad", 400, { detail: "This reset link is invalid or has expired." });
    });
    const res = await confirm.POST(post({ token: "old", password: "a-long-new-pass" }));
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.expired).toBe(true);
  });

  it("returns a weak-password message against the password field", async () => {
    apiFetch.mockImplementation(async () => {
      throw new ApiError("bad", 400, { password: ["This password is too common."] });
    });
    const res = await confirm.POST(post({ token: "abc", password: "password1" }));
    const body = await res.json();
    expect(body.fieldErrors.password).toBe("This password is too common.");
    expect(body.expired).toBeUndefined();
  });
});
