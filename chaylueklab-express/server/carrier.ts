import type { Adapter } from "../src/carriers.ts";
// Bridge for jt-home-satuek-ops. Clients must be bound to an approved
// account and branch server-side. Never load an arbitrary module from HTTP.
type LegacyClient = {
  getTrackingStatus: (
    code: string,
  ) => Promise<{ status: string; source: string }>;
};
export function legacyAdapter(name: string, client: LegacyClient): Adapter {
  return {
    name,
    mode: "manual",
    track: async (code) => {
      if (!/^[a-zA-Z0-9-]{1,60}$/.test(code)) throw Error("Invalid reference");
      const result = await client.getTrackingStatus(code);
      if (!result?.source || !result.status)
        throw Error("Missing carrier evidence");
      return result;
    },
  };
}
