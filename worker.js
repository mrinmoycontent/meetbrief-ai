/*
 * MeetBrief AI
 * Demonstration prototype only.
 *
 * AI generation and account access are disabled.
 * Meeting records are not stored by this Worker.
 */

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer"
};

function apiResponse(body, status = 200, extraHeaders = {}) {
  return Response.json(body, {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...extraHeaders
    }
  });
}

function apiError(message, status, extraHeaders = {}) {
  return apiResponse(
    { error: message },
    status,
    extraHeaders
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Account registration and login are not available.
    if (
      url.pathname === "/api/auth" ||
      url.pathname.startsWith("/api/auth/")
    ) {
      return apiError(
        "Account access is not available in this demonstration.",
        503
      );
    }

    // AI generation is intentionally disabled.
    // No request content is sent to an AI model.
    if (url.pathname === "/api/brief") {
      return apiError(
        "AI brief generation is disabled in this demonstration version.",
        503
      );
    }

    // Basic service and database health check.
    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return apiError(
          "Method not allowed.",
          405,
          { "Allow": "GET" }
        );
      }

      try {
        if (!env.DB) {
          return apiError(
            "Database health check is unavailable.",
            503
          );
        }

        const result = await env.DB
          .prepare("SELECT 1 AS ok")
          .first();

        if (result?.ok !== 1) {
          return apiError(
            "Database health check failed.",
            503
          );
        }

        return apiResponse({
          service: "MeetBrief AI",
          status: "ok",
          mode: "demonstration",
          database: "connected",
          ai: "disabled",
          accounts: "disabled"
        });
      } catch {
        console.error(
          "MeetBrief database health check failed."
        );

        return apiError(
          "Service health check is temporarily unavailable.",
          503
        );
      }
    }

    return apiError(
      "API endpoint not found.",
      404
    );
  }
};
