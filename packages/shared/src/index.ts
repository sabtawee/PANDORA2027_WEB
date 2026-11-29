/**
 * Contract shared between the web app and the sync agent that runs on the
 * game server. Both sides import these types, so a change on one side that
 * the other does not follow fails to compile.
 */

export const SYNC_JOB_TYPES = [
  "CREATE_GAME_ACCOUNT",
  "CHANGE_PASSWORD",
  "DELIVER_REWARD",
  "BAN",
  "UNBAN",
  "LOCK_ACCOUNT",
  "UNLOCK_ACCOUNT",
  "TRANSFER_ACCOUNT",
] as const;

export type SyncJobType = (typeof SYNC_JOB_TYPES)[number];

export const SYNC_JOB_STATUSES = ["PENDING", "PROCESSING", "DONE", "FAILED"] as const;
export type SyncJobStatus = (typeof SYNC_JOB_STATUSES)[number];

/** Password is sealed with the agent's public key; the web never holds plaintext. */
export interface CreateGameAccountPayload {
  userId: string;
  username: string;
  sealedPassword: string;
  email: string;
  sex: "M" | "F";
}

export interface ChangePasswordPayload {
  rathenaAccountId: number;
  sealedPassword: string;
}

export interface DeliverRewardPayload {
  rathenaAccountId: number;
  charId: number;
  title: string;
  message: string;
  items: { itemId: number; amount: number }[];
}

export interface BanPayload {
  rathenaAccountId: number;
  /** Unix seconds; 0 = permanent (rAthena `state = 5`). */
  until: number;
}

export type SyncJobPayloadMap = {
  CREATE_GAME_ACCOUNT: CreateGameAccountPayload;
  CHANGE_PASSWORD: ChangePasswordPayload;
  DELIVER_REWARD: DeliverRewardPayload;
  BAN: BanPayload;
  UNBAN: { rathenaAccountId: number };
  LOCK_ACCOUNT: LockAccountPayload;
  UNLOCK_ACCOUNT: UnlockAccountPayload;
  TRANSFER_ACCOUNT: TransferAccountPayload;
};

/**
 * Freeze a game ID while it is being sold: nobody can log in, so nothing can
 * be moved out of it. The seller's current password (sealed) proves they own it.
 */
export interface LockAccountPayload {
  rathenaAccountId: number;
  sealedPassword: string;
}

/** Undo LOCK_ACCOUNT (trade cancelled / rejected). No-op if not locked. */
export interface UnlockAccountPayload {
  rathenaAccountId: number;
}

/**
 * Hand a locked ID to its buyer: new password (set by the buyer, sealed),
 * buyer's email, PIN and web token cleared, then unlocked.
 */
export interface TransferAccountPayload {
  rathenaAccountId: number;
  sealedPassword: string;
  email: string;
}

/** LOCK_ACCOUNT result: what the buyer is getting, read while the ID is frozen. */
export interface LockAccountResult {
  snapshot: GameAccountSnapshot;
  storage: { stacks: number; items: number };
}

export interface SyncJobDTO<T extends SyncJobType = SyncJobType> {
  id: string;
  type: T;
  idempotencyKey: string;
  payload: SyncJobPayloadMap[T];
  attempts: number;
  createdAt: string;
}

export interface SyncJobAck {
  status: "DONE" | "FAILED";
  error?: string;
  /**
   * FAILED only. false = the job can never succeed (e.g. the username is
   * already taken in game), so the web stops retrying at once. Default true.
   */
  retry?: boolean;
  /** e.g. the new rAthena account_id after CREATE_GAME_ACCOUNT */
  result?: Record<string, unknown>;
}

export interface CreateGameAccountResult {
  accountId: number;
}

/** Error codes the agent sends back in SyncJobAck.error for permanent failures. */
export const SYNC_ERRORS = {
  USERNAME_TAKEN: "USERNAME_TAKEN",
  BAD_PASSWORD: "BAD_PASSWORD",
  /** Seller's ownership proof did not match the game password */
  WRONG_PASSWORD: "WRONG_PASSWORD",
  /** A character is still logged in; the lock stays and the job retries */
  ACCOUNT_ONLINE: "ACCOUNT_ONLINE",
  ACCOUNT_NOT_FOUND: "ACCOUNT_NOT_FOUND",
  NOT_LOCKED: "NOT_LOCKED",
} as const;

/** Game username/password rules. Both the web form and the agent enforce them. */
export const GAME_USERNAME_RE = /^[A-Za-z0-9_]{4,23}$/;
/** Printable ASCII without spaces; rAthena stores up to 32 chars. */
export const GAME_PASSWORD_RE = /^[!-~]{6,24}$/;

/** Paths of the sync API on the web app. */
export const SYNC_API = {
  jobs: "/api/sync/jobs",
  ack: (id: string) => `/api/sync/jobs/${encodeURIComponent(id)}/ack`,
  /** Agent → web: character snapshots (POST GameDataPush) */
  gameData: "/api/sync/game-data",
} as const;

// ───────────────────────────── Game → Web snapshots ─────────────────────────────

/** One character as the agent reads it from rAthena `char` (+ guild/party names). */
export interface GameCharacterSnapshot {
  charId: number;
  slot: number;
  name: string;
  /** rAthena job id (`char.class`) */
  jobId: number;
  baseLevel: number;
  jobLevel: number;
  zeny: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  str: number;
  agi: number;
  vit: number;
  int: number;
  dex: number;
  luk: number;
  lastMap: string;
  online: boolean;
  guildName: string | null;
  partyName: string | null;
  /** ISO, or null if never logged in */
  lastLogin: string | null;
  /** Unix seconds when a pending deletion completes; 0 = not being deleted */
  deleteDate: number;
}

/** A game account plus all its characters. The web replaces what it had for this account. */
export interface GameAccountSnapshot {
  accountId: number;
  lastLogin: string | null;
  loginCount: number;
  /** rAthena login.state: 0 = ok, 5 = banned … */
  state: number;
  /** Unix seconds; 0 = not temporarily banned */
  unbanTime: number;
  characters: GameCharacterSnapshot[];
}

export interface GameDataPush {
  accounts: GameAccountSnapshot[];
}
