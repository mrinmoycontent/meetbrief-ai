
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return Response.json(
          { error: "Method not allowed" },
          {
            status: 405,
            headers: { "Allow": "GET", "Cache-Control": "no-store" }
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
            database: result?.ok === 1 ? "connected" : "unavailable"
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
