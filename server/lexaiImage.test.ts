import { describe, it, expect, vi } from "vitest";
import {
  decodeLexaiUpload,
  lexaiImageKey,
  loadLexaiImage,
  LEXAI_MAX_IMAGE_BYTES,
} from "../backend/services/lexai-image.service";
const base = "https://videos.example.invalid";
const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=",
  "base64"
);
describe("owned bounded LexAI image transport", () => {
  it("detects the actual image type and rejects oversized/noncanonical/nonimage inputs", () => {
    expect(decodeLexaiUpload(image.toString("base64")).contentType).toBe(
      "image/png"
    );
    expect(() => decodeLexaiUpload("not a canonical base64 payload")).toThrow();
    expect(() =>
      decodeLexaiUpload(Buffer.from("<html>no image</html>").toString("base64"))
    ).toThrow();
    expect(() =>
      decodeLexaiUpload(
        Buffer.alloc(LEXAI_MAX_IMAGE_BYTES + 1).toString("base64")
      )
    ).toThrow();
  });
  it.each([
    base + "/lexai/43/chart.png",
    base + "/support/42/chart.png",
    "https://elsewhere.invalid/lexai/42/chart.png",
    base + "/lexai/42/chart.png?secret=1",
    base + "/lexai/42/../43/chart.png",
    base + "/lexai/42/nested/chart.png",
  ])("rejects non-owned or foreign objects%s", url => {
    expect(() => lexaiImageKey(url, 42, base)).toThrow();
  });
  it("reads the owned bytes directly once, avoiding provider public-URL downloads", async () => {
    const get = vi
      .fn()
      .mockResolvedValue({
        size: image.length,
        arrayBuffer: async () => Uint8Array.from(image).buffer,
      });
    const data = await loadLexaiImage(
      { get } as any,
      base + "/lexai/42/chart.png",
      42,
      base
    );
    expect(data).toBe("data:image/png;base64," + image.toString("base64"));
    expect(get).toHaveBeenCalledOnce();
    expect(get).toHaveBeenCalledWith("lexai/42/chart.png");
  });
  it("rejects a missing/oversized/truncated object before any provider work", async () => {
    const read = vi.fn();
    await expect(
      loadLexaiImage(
        {
          get: async () => ({
            size: LEXAI_MAX_IMAGE_BYTES + 1,
            arrayBuffer: read,
          }),
        } as any,
        base + "/lexai/42/chart.png",
        42,
        base
      )
    ).rejects.toThrow();
    expect(read).not.toHaveBeenCalled();
    await expect(
      loadLexaiImage(
        {
          get: async () => ({
            size: image.length + 1,
            arrayBuffer: async () => image.buffer,
          }),
        } as any,
        base + "/lexai/42/chart.png",
        42,
        base
      )
    ).rejects.toThrow();
  });
});
