/**
 * Contract shared between the web app and the sync agent that runs on the
 * game server. Both sides import these types, so a change on one side that
 * the other does not follow fails to compile.
 */
import type { ItemColSet } from "./item-collection.ts";

export const SYNC_JOB_TYPES = [
  "CREATE_GAME_ACCOUNT",
  "CHANGE_PASSWORD",
  "DELIVER_REWARD",
  "BAN",
  "UNBAN",
  "LOCK_ACCOUNT",
  "UNLOCK_ACCOUNT",
  "TRANSFER_ACCOUNT",
  "PULL_ITEM_DB",
  "APPLY_ITEM_DB",
  "DELIVER_CASH",
  "CANCEL_CASH",
  "APPLY_ITEM_COLLECTION",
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

/** Both sealed. The agent checks the current password before it writes the new one. */
export interface ChangePasswordPayload {
  rathenaAccountId: number;
  sealedCurrentPassword: string;
  sealedPassword: string;
}

/**
 * Send items to one character's RoDEX mailbox. Long lists are split into
 * several mails (rAthena allows only a few attachments per mail). Title and
 * message should be plain ASCII: rAthena's tables and the game client do not
 * use UTF-8, so the agent drops any other character.
 */
export interface DeliverRewardPayload {
  rathenaAccountId: number;
  /** Must belong to rathenaAccountId; the agent checks */
  charId: number;
  title: string;
  message: string;
  /** Sender shown in RoDEX (default "PANDORA") */
  sender?: string;
  /** stackable = false (weapons, armor, pet eggs …) → one attachment per piece */
  items: { itemId: number; amount: number; stackable?: boolean }[];
}

export interface DeliverRewardResult {
  /** rAthena mail.id of every mail this job wrote */
  mailIds: number[];
}

/** Bounds both sides enforce on a DELIVER_REWARD job (a bad payload must not flood a mailbox). */
export const DELIVER_LIMITS = { maxLines: 30, maxAmount: 30_000, maxMails: 20 } as const;

export interface BanPayload {
  rathenaAccountId: number;
  /** Unix seconds; 0 = permanent (rAthena `state = 5`). */
  until: number;
}

/**
 * DELIVER_CASH puts Cash Points in the game's queue (web_cash_delivery); the
 * web_cash NPC adds them when the ID is online. CANCEL_CASH drops them again
 * if they were not paid yet.
 */
export interface CashPayload {
  /** CashPurchase.id */
  ref: string;
  rathenaAccountId: number;
  amount: number;
}

/** amount: Cash Points in one purchase; push: rows in one CashPush */
export const CASH_MAX = { amount: 10_000_000, push: 200 } as const;

/** Agent → web: purchases the game has paid */
export interface CashPush {
  /** paidAt in Unix seconds */
  paid: { ref: string; paidAt: number }[];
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
  PULL_ITEM_DB: PullItemDbPayload;
  APPLY_ITEM_DB: ApplyItemDbPayload;
  DELIVER_CASH: CashPayload;
  CANCEL_CASH: CashPayload;
  APPLY_ITEM_COLLECTION: ApplyItemCollectionPayload;
};

// ───────────────────────────── Item Collection ─────────────────────────────

/** Replace all sets of the in-game item book (itemcol_* tables). The map server loads them by itself. */
export interface ApplyItemCollectionPayload {
  /** ItemColRelease.id; the agent never writes a release older than the one in the game */
  releaseId: number;
  sets: ItemColSet[];
  /** Item id → picture key of /item-img/collection/<key>.png; the agent copies the pictures for the game window */
  pictures: Record<string, string>;
}

export interface ApplyItemCollectionResult {
  written: boolean;
  /** true when a newer release was already in the game, so this one was skipped */
  skipped?: boolean;
  sets: number;
  /** "done" = live in the game; "pending" = the map server did not answer in time (it loads them when it starts) */
  reload: "done" | "pending" | "not_requested";
  /** Sets the map server refused (hidden in the game) */
  problems: string[];
  /** Pictures that could not be copied (the window shows a placeholder) */
  missingPictures: number;
}

// ───────────────────────────── Item DB editor ─────────────────────────────

/** Ask the agent to read rAthena's item_db YAML and upload it (SYNC_API.itemDb). */
export interface PullItemDbPayload {
  /** Who asked, for the agent log */
  requestedBy: string;
}

/**
 * Write every published web override to db/import/item_db_web.yml (the whole
 * file is replaced, so re-running a job is safe) and optionally hot-reload.
 */
export interface ApplyItemDbPayload {
  /** ItemDbRelease.id; the agent refuses to write a release older than the one on disk */
  releaseId: number;
  /** "now" = @reloaditemdb via the web_reload NPC; "restart" = picked up on the next map-server start */
  reload: "now" | "restart";
  /** Each entry: Id + only the keys to set (rAthena merges them over the base item) */
  entries: ({ Id: number } & Record<string, unknown>)[];
}

export interface ApplyItemDbResult {
  written: boolean;
  /** true when a newer release was already on disk, so this one was skipped */
  skipped?: boolean;
  entries: number;
  /** "done" = the map server reloaded; "pending" = the NPC did not answer in time; "not_requested" = reload on restart */
  reload: "done" | "pending" | "not_requested";
}

/** One chunk of the base item_db upload (agent → web). */
export interface ItemDbPush {
  /** Hash of all YAML files read; rows of other revisions are dropped after the final chunk */
  revision: string;
  /** Chunk number, from 0 */
  part: number;
  final: boolean;
  /** Total entries in this revision (sent with every chunk) */
  total: number;
  /** Server mode the files were read in */
  mode: "renewal" | "prerenewal";
  items: ({ Id: number } & Record<string, unknown>)[];
}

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
  /** LOCK_ACCOUNT / CHANGE_PASSWORD: the current password given did not match the game */
  WRONG_PASSWORD: "WRONG_PASSWORD",
  /** A character is still logged in; the lock stays and the job retries */
  ACCOUNT_ONLINE: "ACCOUNT_ONLINE",
  ACCOUNT_NOT_FOUND: "ACCOUNT_NOT_FOUND",
  NOT_LOCKED: "NOT_LOCKED",
  /** CHANGE_PASSWORD: the ID is frozen for a sale */
  ACCOUNT_LOCKED: "ACCOUNT_LOCKED",
  /** DELIVER_REWARD: the character is gone, being deleted, or not on that account */
  CHAR_NOT_FOUND: "CHAR_NOT_FOUND",
  BAD_PAYLOAD: "BAD_PAYLOAD",
  /** CANCEL_CASH: the game already added the points */
  ALREADY_PAID: "ALREADY_PAID",
  /** DELIVER_CASH: the purchase was cancelled before */
  CANCELLED: "CANCELLED",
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
  /** Agent → web: base item_db upload in chunks (POST ItemDbPush) */
  itemDb: "/api/sync/item-db",
  /** Agent → web: weekly Party PvP ranking (POST PvpPush) */
  pvp: "/api/sync/pvp",
  /** Agent → web: War season ranking (POST WarPush) */
  war: "/api/sync/war",
  /** Agent → web: Cash Points the game has paid (POST CashPush) */
  cash: "/api/sync/cash",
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

export type GameItemLocation = "INVENTORY" | "CART" | "STORAGE";

/** One rAthena item row (inventory / cart_inventory / storage). */
export interface GameItemSnapshot {
  location: GameItemLocation;
  /** null for account storage */
  charId: number | null;
  itemId: number;
  amount: number;
  /** rAthena EQP_* bitmask where it is worn; 0 = not equipped */
  equip: number;
  identify: boolean;
  refine: number;
  /** 1 = broken */
  attribute: number;
  cards: [number, number, number, number];
  /** Random options that are set (id ≠ 0) */
  options: { id: number; value: number; param: number }[];
  enchantGrade: number;
  bound: number;
  /** Unix seconds; 0 = permanent */
  expireTime: number;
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
  /** Every item of the account (all characters + storage). Omitted by older agents → web keeps what it had. */
  items?: GameItemSnapshot[];
}

export interface GameDataPush {
  accounts: GameAccountSnapshot[];
}

/** One character in the weekly Party PvP ranking, best first. Public: no account ids or addresses. */
export interface PvpRankRow {
  name: string;
  jobId: number;
  level: number;
  points: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface PvpWeekSnapshot {
  /** Monday of the week in Thai time, "2026-12-21" */
  week: string;
  /** Fights that gave points */
  matches: number;
  rows: PvpRankRow[];
}

export interface PvpPush {
  weeks: PvpWeekSnapshot[];
}

export const PVP_TOP = 20;

/** One guild in a War season, best first */
export interface WarRankRow {
  guild: string;
  points: number;
  /** Castles owned at the end of a War */
  ends: number;
  /** 10-minute marks as owner */
  holds: number;
}

export interface WarSeasonSnapshot {
  id: number;
  /** First and last day in Thai time, "2026-12-21" */
  startsOn: string;
  endsOn: string;
  finished: boolean;
  /** Rounds that counted */
  rounds: number;
  rows: WarRankRow[];
}

export interface WarPush {
  seasons: WarSeasonSnapshot[];
}

export const WAR_TOP = 20;
