import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router.js";
import { createContext } from "./context.js";
import { env } from "./lib/env.js";
import {
  loadUploadedImageById,
  saveUploadedImage,
} from "./lib/media.js";

const app = new Hono<{ Bindings: HttpBindings }>();

app.onError((err, c) => {
  console.error("Server error:", err);
  return c.json({ error: err.message || "Internal Server Error" }, 500);
});

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    hasDatabaseUrl: Boolean(env.databaseUrl),
    hasSupabaseUrl: Boolean(env.supabaseUrl),
    hasSupabaseAnonKey: Boolean(env.supabaseAnonKey),
  });
});
app.get("/api/images/:id", async (c) => {
  const id = Number.parseInt(c.req.param("id"), 10);
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: "Invalid image id" }, 400);
  }
  const image = await loadUploadedImageById(id);
  if (!image) {
    return c.json({ error: "Image not found" }, 404);
  }
  return new Response(new Uint8Array(image.data), {
    status: 200,
    headers: {
      "Content-Type": image.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
});

app.post("/api/admin/upload-image", async (c) => {
  const ctx = await createContext({
    req: c.req.raw,
    resHeaders: new Headers(),
    info: {} as Parameters<typeof createContext>[0]["info"],
  });
  if (!ctx.user) {
    return c.json({ error: "Authentication required" }, 401);
  }
  if (
    ctx.user.role !== "admin" ||
    (!ctx.user.isMasterAdmin &&
      !ctx.user.permissions?.managePackages &&
      !ctx.user.permissions?.manageLocalTours)
  ) {
    return c.json({ error: "Insufficient permissions to upload images" }, 403);
  }

  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) {
    return c.json({ error: "Missing image file field 'file'" }, 400);
  }

  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const saved = await saveUploadedImage({
      filename: file.name,
      mimeType: file.type,
      bytes: buffer,
      uploadedBy: ctx.user.email ?? null,
    });
    return c.json(saved, 201);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Failed to upload image" },
      400,
    );
  }
});

app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

export default app;

if (env.isProduction && !process.env.VERCEL) {
  (async () => {
    const { serve } = await import("@hono/node-server");
    const { serveStaticFiles } = await import("./lib/vite.js");
    serveStaticFiles(app);

    const port = parseInt(process.env.PORT || "3000");
    serve({ fetch: app.fetch, port }, () => {
      console.log(`Server running on http://localhost:${port}/`);
    });
  })();
}
