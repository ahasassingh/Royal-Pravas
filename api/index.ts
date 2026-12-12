import { getRequestListener } from "@hono/node-server";
import app from "../server/boot";

export default getRequestListener(app.fetch);
