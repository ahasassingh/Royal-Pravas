import { onRequest } from "firebase-functions/v2/https";
import { getRequestListener } from "@hono/node-server";
import app from "./boot";

export const api = onRequest({ cors: true, region: "us-central1" }, getRequestListener(app.fetch));
