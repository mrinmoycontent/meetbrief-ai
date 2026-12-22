import { betterAuth } from "better-auth";

const APP_URL =
  "https://meetbrief-ai-demo.mrinmoychoudhury2009.workers.dev";

export function createAuth(env) {
  if (!env.DB) {
    throw new Error("D1 database binding is missing.");
  }

  if (!env.BETTER_AUTH_SECRET) {
    throw new Error("Authentication secret is missing.");
  }

  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: APP_URL,
    trustedOrigins: [APP_URL],

    emailAndPassword: {
      enabled: true
    },

    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"]
      }
    }
  });
}
