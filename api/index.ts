import { getRequestListener } from "@hono/node-server";
import app from "../server/boot.js";

export default getRequestListener(app.fetch);
