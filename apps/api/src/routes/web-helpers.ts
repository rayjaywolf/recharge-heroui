import type { Context } from "hono";

/** `?paginate=1` / `?exportAll=1` flags sent by the web dashboard tables. */
export function readFetchFlags(c: Context): {
  paginate: boolean;
  exportAll: boolean;
} {
  return {
    paginate: c.req.query("paginate") === "1",
    exportAll: c.req.query("exportAll") === "1",
  };
}
