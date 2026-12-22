import { createAuth } from "./auth.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Better Auth endpoints
    if (
      url.pathname === "/api/auth" ||
      url.pathname.startsWith("/api/auth/")
    ) {
      try {
        const auth = createAuth(env);
        return await auth.handler(request);
      } catch (error) {
        console.error("Authentication request failed:", error);

        return Response.json(
          { error: "Authentication service unavailable" },
          {
            status: 500,
            headers: { "Cache-Control": "no-store" }
          }
        );
      }
    }

    // Database health check
    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed" },
          {
            status: 405,
            headers: {
              "Allow": "GET",
              "Cache-Control": "no-store"
            }
          }
        );
      }

      try {
        const result = await env.DB
          .prepare("SELECT 1 AS ok")
          .first();

        return Response.json(
          {
            service: "MeetBrief AI",
            status: "ok",
            database: result?.ok === 1
              ? "connected"
              : "unavailable"
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      } catch (error) {
        console.error("D1 health check failed:", error);

        return Response.json(
          {
            service: "MeetBrief AI",
            status: "error",
            database: "unavailable"
          },
          {
            status: 503,
            headers: { "Cache-Control": "no-store" }
          }
        );
      }
    }

    return Response.json(
      { error: "API endpoint not found" },
      { status: 404 }
    );
  }
};
