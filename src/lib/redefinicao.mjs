import { createHash, randomBytes } from "node:crypto";
export const resumo = (t) => createHash("sha256").update(t).digest("hex");
export const novoToken = () => randomBytes(32).toString("base64url");
