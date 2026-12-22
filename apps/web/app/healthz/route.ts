/** Liveness check for Caddy and infra/vps/deploy.sh. Does not touch the API. */
export function GET() {
  return Response.json({ ok: true });
}
