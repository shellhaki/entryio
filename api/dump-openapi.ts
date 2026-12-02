import app from "./src/index";
import { writeFileSync } from "node:fs";

const env = {
  DATABASE_URL: "postgresql://localhost:5432/entryio",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  CONSOLE_URL: "http://localhost:3000/console/login",
  RESEND_API_KEY: "re_test",
  CONFIRMATION_FROM: "Entryio <hello@example.com>",
};
const res = await app.fetch(new Request("http://local/doc"), env);
const doc = await res.json();
writeFileSync("openapi.json", JSON.stringify(doc, null, 2));
console.log("wrote openapi.json");
