import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { sanitizeInboundMedia } from "./sanitize-inbound";

const png = () =>
  sharp({ create: { width: 40, height: 30, channels: 4, background: "#ff0000" } }).png().toBuffer();

describe("sanitizeInboundMedia", () => {
  it("redraws a photo into a fresh JPEG and drops trailing bytes", async () => {
    const withPayload = Buffer.concat([await png(), Buffer.from("<script>alert(1)</script>")]);
    const out = await sanitizeInboundMedia(withPayload, "image/png");
    expect(out?.mimeType).toBe("image/jpeg");
    expect(out!.buffer.includes(Buffer.from("<script>"))).toBe(false);
    const meta = await sharp(out!.buffer).metadata();
    expect([meta.width, meta.height]).toEqual([40, 30]);
  });

  it("keeps animated stickers animated", async () => {
    const frames = await Promise.all(
      ["#f00", "#0f0", "#00f"].map((c) =>
        sharp({ create: { width: 64, height: 64, channels: 4, background: c } }).png().toBuffer(),
      ),
    );
    const anim = await sharp(frames, { join: { animated: true } })
      .webp({ loop: 0, delay: [100, 100, 100] })
      .toBuffer();
    const out = await sanitizeInboundMedia(anim, "image/webp");
    expect(out?.mimeType).toBe("image/webp");
    const meta = await sharp(out!.buffer, { animated: true }).metadata();
    expect(meta.pages).toBe(3);
  });

  it("refuses a fake image", async () => {
    expect(await sanitizeInboundMedia(Buffer.from("<html>hi</html>"), "image/jpeg")).toBeNull();
  });

  it("accepts real voice notes and refuses disguised ones", async () => {
    const ogg = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(20)]);
    expect((await sanitizeInboundMedia(ogg, "audio/ogg; codecs=opus"))?.mimeType).toBe("audio/ogg");
    expect(await sanitizeInboundMedia(Buffer.from("MZ\x90\x00exe"), "audio/ogg")).toBeNull();
  });

  it("only lets known document types through", async () => {
    expect(await sanitizeInboundMedia(Buffer.from("%PDF-1.7 ..."), "application/pdf")).not.toBeNull();
    expect(await sanitizeInboundMedia(Buffer.from("%PDF-1.7"), "application/x-msdownload")).toBeNull();
    expect(await sanitizeInboundMedia(Buffer.from("not a pdf"), "application/pdf")).toBeNull();
  });
});
