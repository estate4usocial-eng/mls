import { describe, expect, it, vi } from "vitest";
import { fetchViewableDocument, isPrivateAddress, sniffDocumentType } from "./fetchDocument";
import { documentViewUrl, isPdfHref } from "./viewUrl";

const PDF = new TextEncoder().encode("%PDF-1.7\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const HTML = new TextEncoder().encode("<!doctype html><title>x</title>");

const publicDns = async () => [{ address: "142.250.80.46" }];

function respond(body: Uint8Array | null, init: ResponseInit = {}) {
  return new Response(body as unknown as BodyInit, init);
}

describe("sniffDocumentType", () => {
  it("knows PDFs and images by their first bytes, nothing else", () => {
    expect(sniffDocumentType(PDF)).toBe("application/pdf");
    expect(sniffDocumentType(PNG)).toBe("image/png");
    expect(sniffDocumentType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffDocumentType(HTML)).toBeNull();
  });
});

describe("isPrivateAddress", () => {
  it("flags loopback, private, link-local and metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "142.250.80.46", "2607:f8b0::1"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});

describe("fetchViewableDocument", () => {
  it("passes on a PDF even when the server calls it octet-stream", async () => {
    const fetch = vi.fn(async () => respond(PDF, { headers: { "content-type": "application/octet-stream" } }));
    const result = await fetchViewableDocument("https://storage.googleapis.com/b/plan.pdf", { lookup: publicDns, fetch });
    expect(result).toMatchObject({ ok: true, type: "application/pdf" });
  });

  it("refuses anything that isn't a PDF or an image", async () => {
    const fetch = vi.fn(async () => respond(HTML, { headers: { "content-type": "application/pdf" } }));
    const result = await fetchViewableDocument("https://example.com/fake.pdf", { lookup: publicDns, fetch });
    expect(result).toMatchObject({ ok: false, status: 415 });
  });

  it("refuses private addresses, odd ports and other schemes without fetching", async () => {
    const fetch = vi.fn();
    const privateDns = async () => [{ address: "10.0.0.5" }];
    for (const src of [
      "http://169.254.169.254/computeMetadata/v1/",
      "http://localhost/x.pdf",
      "http://metadata.google.internal/x",
      "https://example.com:8443/x.pdf",
      "file:///etc/passwd",
      "https://user:pass@example.com/x.pdf",
    ]) {
      expect(await fetchViewableDocument(src, { lookup: publicDns, fetch }), src).toMatchObject({ ok: false, status: 403 });
    }
    expect(await fetchViewableDocument("https://internal.example.com/x.pdf", { lookup: privateDns, fetch })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("checks every redirect target again", async () => {
    const fetch = vi.fn(async () => respond(null, { status: 302, headers: { location: "http://127.0.0.1/secret.pdf" } }));
    const result = await fetchViewableDocument("https://example.com/x.pdf", { lookup: publicDns, fetch });
    expect(result).toMatchObject({ ok: false, status: 403 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("trusts our own API origin even on a private address", async () => {
    const fetch = vi.fn(async () => respond(PDF));
    const result = await fetchViewableDocument("http://localhost:8000/api/precon/document/?token=t", {
      trustedOrigins: ["http://localhost:8000"],
      lookup: publicDns,
      fetch,
    });
    expect(result).toMatchObject({ ok: true });
  });

  it("reports an expired link as 410 and a large file as 413", async () => {
    const expired = vi.fn(async () => respond(HTML, { status: 403 }));
    expect(await fetchViewableDocument("https://api.example.com/doc", { lookup: publicDns, fetch: expired })).toMatchObject({
      ok: false,
      status: 410,
    });
    const big = vi.fn(async () => respond(new Uint8Array(2048)));
    expect(
      await fetchViewableDocument("https://example.com/big.pdf", { lookup: publicDns, fetch: big, maxBytes: 1024 }),
    ).toMatchObject({ ok: false, status: 413 });
  });
});

describe("viewUrl helpers", () => {
  it("routes outside addresses through the viewer proxy and keeps site paths", () => {
    expect(documentViewUrl("/api/resources/guide/file")).toBe("/api/resources/guide/file");
    expect(documentViewUrl("https://x.test/a b.pdf")).toBe("/api/documents/view?src=https%3A%2F%2Fx.test%2Fa%20b.pdf");
    expect(documentViewUrl("//evil.test/x.pdf")).toMatch(/^\/api\/documents\/view\?src=/);
  });

  it("spots PDF links by path, ignoring query and hash", () => {
    expect(isPdfHref("https://x.test/Price%20List.PDF?v=2#page=3")).toBe(true);
    expect(isPdfHref("/files/brochure.pdf")).toBe(true);
    expect(isPdfHref("https://x.test/pdf-guide")).toBe(false);
    expect(isPdfHref("https://x.test/?file=a.pdf")).toBe(false);
  });
});
