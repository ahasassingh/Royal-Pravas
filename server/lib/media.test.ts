import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { inArray } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { computeTripDurationLabel } from "../../contracts/duration.js";
import app from "../boot.js";
import { getDb } from "../queries/connection.js";
import { detectImageMimeFromMagicBytes } from "./media.js";

describe("computeTripDurationLabel helper", () => {
  it("calculates single-day and multi-day durations from departure & return dates", () => {
    expect(computeTripDurationLabel("2026-12-20", "2026-12-20")).toBe("1 Day");
    expect(computeTripDurationLabel("2026-12-20", "2026-12-21")).toBe(
      "2 Days / 1 Night",
    );
    expect(computeTripDurationLabel("2026-12-20", "2026-12-26")).toBe(
      "7 Days / 6 Nights",
    );
    expect(computeTripDurationLabel("2026-12-26", "2026-12-20")).toBeNull();
    expect(computeTripDurationLabel("", "2026-12-20")).toBeNull();
    expect(computeTripDurationLabel("2026-02-30", "2026-03-01")).toBeNull();
  });
});

describe("Image magic-byte detection", () => {
  it("recognizes valid PNG/JPEG/WebP headers and rejects invalid bytes", () => {
    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const jpgHeader = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const svgBytes = new TextEncoder().encode("<svg onload='alert(1)'></svg>");

    expect(detectImageMimeFromMagicBytes(pngHeader)).toBe("image/png");
    expect(detectImageMimeFromMagicBytes(jpgHeader)).toBe("image/jpeg");
    expect(detectImageMimeFromMagicBytes(svgBytes)).toBeNull();
  });
});

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)(
  "Admin Image Upload & Public Binary Media Endpoint",
  () => {
    const insertedIds: number[] = [];

    afterAll(async () => {
      if (insertedIds.length > 0) {
        const db = getDb();
        await db
          .delete(schema.uploadedImages)
          .where(inArray(schema.uploadedImages.id, insertedIds));
      }
    });

    it("rejects unauthenticated uploads and invalid SVG/spoofed files, then uploads and serves a PNG via /api/images/:id", async () => {
      // Tiny valid 1x1 PNG
      const pngBytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
        0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
        0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
        0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
        0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
      ]);

      // Unauthenticated upload rejected
      const unauthForm = new FormData();
      unauthForm.append(
        "file",
        new File([pngBytes], "hero.png", { type: "image/png" }),
      );
      const unauthRes = await app.fetch(
        new Request("http://localhost/api/admin/upload-image", {
          method: "POST",
          body: unauthForm,
        }),
      );
      expect(unauthRes.status).toBe(401);

      // Spoofed/SVG file rejected even with dev mock admin token
      const prevNodeEnv = process.env.NODE_ENV;
      const prevVercel = process.env.VERCEL;
      delete process.env.NODE_ENV;
      delete process.env.VERCEL;
      try {
        const spoofForm = new FormData();
        spoofForm.append(
          "file",
          new File([new TextEncoder().encode("<svg></svg>")], "evil.png", {
            type: "image/png",
          }),
        );
        const spoofRes = await app.fetch(
          new Request("http://localhost/api/admin/upload-image", {
            method: "POST",
            headers: { Authorization: "Bearer mock_admin_token" },
            body: spoofForm,
          }),
        );
        expect(spoofRes.status).toBe(400);

        // Valid PNG upload succeeds and serves cleanly
        const okForm = new FormData();
        okForm.append(
          "file",
          new File([pngBytes], "hero-test.png", { type: "image/png" }),
        );
        const uploadRes = await app.fetch(
          new Request("http://localhost/api/admin/upload-image", {
            method: "POST",
            headers: { Authorization: "Bearer mock_admin_token" },
            body: okForm,
          }),
        );
        expect(uploadRes.status).toBe(201);
        const body = (await uploadRes.json()) as { id: number; url: string };
        insertedIds.push(body.id);
        expect(body.url).toBe(`/api/images/${body.id}`);

        const getRes = await app.fetch(
          new Request(`http://localhost${body.url}`),
        );
        expect(getRes.status).toBe(200);
        expect(getRes.headers.get("content-type")).toBe("image/png");
        expect(getRes.headers.get("x-content-type-options")).toBe("nosniff");
        const servedBytes = new Uint8Array(await getRes.arrayBuffer());
        expect(servedBytes.byteLength).toBe(pngBytes.byteLength);
      } finally {
        if (prevNodeEnv !== undefined) process.env.NODE_ENV = prevNodeEnv;
        if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      }
    });
  },
);
