import { SYNC_API, type CashPush, type GameAccountSnapshot, type ItemDbPush, type PvpWeekSnapshot, type SyncJobAck, type SyncJobDTO, type SyncJobType, type WarSeasonSnapshot } from "@pandora/shared";
import { SYNC_SIGNATURE_HEADER, SYNC_TIMESTAMP_HEADER, syncSignature } from "@pandora/shared/crypto";
import type { AgentConfig } from "./env.ts";

/** Signed calls to the web's /api/sync/* endpoints. */
export function webClient(cfg: AgentConfig) {
  async function call(method: "GET" | "POST", pathWithQuery: string, body = "") {
    const ts = String(Math.floor(Date.now() / 1000));
    const res = await fetch(cfg.webUrl + pathWithQuery, {
      method,
      headers: {
        [SYNC_TIMESTAMP_HEADER]: ts,
        [SYNC_SIGNATURE_HEADER]: syncSignature(cfg.secret, ts, method, pathWithQuery, body),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body || undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${pathWithQuery} → ${res.status} ${text.slice(0, 200)}`);
    return JSON.parse(text) as unknown;
  }

  return {
    async claim(types: SyncJobType[], limit: number): Promise<SyncJobDTO[]> {
      const q = new URLSearchParams({ types: types.join(","), limit: String(limit) });
      const data = (await call("GET", `${SYNC_API.jobs}?${q}`)) as { jobs: SyncJobDTO[] };
      return data.jobs;
    },
    async ack(id: string, ack: SyncJobAck): Promise<void> {
      await call("POST", SYNC_API.ack(id), JSON.stringify(ack));
    },
    async pushItemDb(push: ItemDbPush): Promise<void> {
      await call("POST", SYNC_API.itemDb, JSON.stringify(push));
    },
    async pushGameData(accounts: GameAccountSnapshot[]): Promise<void> {
      await call("POST", SYNC_API.gameData, JSON.stringify({ accounts }));
    },
    async pushPvp(weeks: PvpWeekSnapshot[]): Promise<void> {
      await call("POST", SYNC_API.pvp, JSON.stringify({ weeks }));
    },
    async pushWar(seasons: WarSeasonSnapshot[]): Promise<void> {
      await call("POST", SYNC_API.war, JSON.stringify({ seasons }));
    },
    async pushCashPaid(paid: CashPush["paid"]): Promise<void> {
      await call("POST", SYNC_API.cash, JSON.stringify({ paid }));
    },
  };
}
