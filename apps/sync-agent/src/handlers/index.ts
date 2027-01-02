import type { SyncJobDTO, SyncJobType } from "@pandora/shared";
import type { AgentConfig } from "../env.ts";
import { lockAccount, transferAccount, unlockAccount } from "./account-lock.ts";
import { cancelCash, deliverCash } from "./cash.ts";
import { changePassword } from "./change-password.ts";
import { createGameAccount } from "./create-account.ts";
import { deliverReward } from "./deliver-reward.ts";
import { applyItemCollection } from "./item-collection.ts";
import { applyItemDb, pullItemDb } from "./item-db.ts";

type Handler<T extends SyncJobType> = (job: SyncJobDTO<T>, cfg: AgentConfig) => Promise<Record<string, unknown>>;

/**
 * Job types this agent can run. The agent only claims these, so jobs for
 * types not built yet (BAN …) stay queued on the web.
 */
export const handlers: { [T in SyncJobType]?: Handler<T> } = {
  CREATE_GAME_ACCOUNT: async (job, cfg) => ({ ...(await createGameAccount(job, cfg)) }),
  CHANGE_PASSWORD: async (job, cfg) => ({ ...(await changePassword(job, cfg)) }),
  DELIVER_REWARD: async (job, cfg) => ({ ...(await deliverReward(job, cfg)) }),
  LOCK_ACCOUNT: async (job, cfg) => ({ ...(await lockAccount(job, cfg)) }),
  UNLOCK_ACCOUNT: async (job) => ({ ...(await unlockAccount(job)) }),
  TRANSFER_ACCOUNT: async (job, cfg) => ({ ...(await transferAccount(job, cfg)) }),
  PULL_ITEM_DB: async (job, cfg) => ({ ...(await pullItemDb(job, cfg)) }),
  APPLY_ITEM_DB: async (job, cfg) => ({ ...(await applyItemDb(job, cfg)) }),
  DELIVER_CASH: async (job) => ({ ...(await deliverCash(job)) }),
  CANCEL_CASH: async (job) => ({ ...(await cancelCash(job)) }),
  APPLY_ITEM_COLLECTION: async (job, cfg) => ({ ...(await applyItemCollection(job, cfg)) }),
};

export const supportedTypes = Object.keys(handlers) as SyncJobType[];
