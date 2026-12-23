// A distinct discovery URL for clients that discard query parameters.
// Reuse the exact transport, auth, quotas and registry of the full endpoint.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export { POST, GET, DELETE, OPTIONS } from "../../api/mcp/route";
