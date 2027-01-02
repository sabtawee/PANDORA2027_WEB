import Image from "next/image";
import { getTranslations } from "next-intl/server";
import type { GameCharacter } from "@/generated/prisma/client";
import { Link } from "@/core/i18n/navigation";
import type { Locale } from "@/core/i18n/routing";
import { changeGamePassword, createGameAccount, removeGameAccount } from "./actions";
import { AutoRefresh } from "./AutoRefresh";
import { jobArt, jobName, jobTier } from "./jobs";
import { prisma } from "@/core/db/prisma";
import { CancelTradeButton } from "@/modules/market/CancelTradeButton";
import { isMarketEnabled, sellBlock, type SellBlock } from "@/modules/market/service";
import { passwordChangeState, type PasswordChangeState } from "./password-change";
import { listGameAccounts, maxGameAccounts, type GameAccountWithCharacters } from "./service";

const RESULTS = ["ok", "disabled", "username", "password", "mismatch", "taken", "limit", "banned", "rate"] as const;
const PASSWORD_ERRORS = ["current", "password", "mismatch", "same", "disabled", "notFound", "banned", "inTrade", "pending", "rate"] as const;
type PasswordError = (typeof PASSWORD_ERRORS)[number];
const input = "mt-1 w-full rounded-lg border border-line-strong bg-bg-sunken px-3 py-2 outline-none focus:border-gold";
const TIER_ACCENT = { novice: "border-l-line-strong", first: "border-l-arcane", second: "border-l-gold", trans: "border-l-gold-bright" } as const;

type T = Awaited<ReturnType<typeof getTranslations<"gameAccount">>>;

export async function GameAccountsDashboard({
  userId,
  locale,
  result,
  passwordError,
  selectedId,
}: {
  userId: string;
  locale: Locale;
  result?: string;
  /** Why the last password change was refused (ChangePasswordError) */
  passwordError?: string;
  selectedId?: string;
}) {
  const [t, accounts, max, market] = await Promise.all([getTranslations("gameAccount"), listGameAccounts(userId), maxGameAccounts(), isMarketEnabled()]);
  const shown = RESULTS.find((r) => r === result);
  const owned = accounts.filter((a) => a.status !== "FAILED").length;
  const chars = accounts.flatMap((a) => a.characters);
  const online = chars.filter((c) => c.online).length;
  const zeny = chars.reduce((sum, c) => sum + c.zeny, 0);
  const selected = accounts.find((a) => a.id === selectedId) ?? accounts.find((a) => a.status === "ACTIVE") ?? accounts[0];
  const nf = new Intl.NumberFormat(locale === "th" ? "th-TH" : "en-US");
  // Why the selected ID can't be sold yet, so the button can say so instead of failing after the form.
  const block = market && selected?.status === "ACTIVE" ? await sellBlock(selected) : null;
  // The selling side can withdraw straight from here while the trade is still open.
  const activeTrade = selected?.activeTradeId
    ? await prisma.gameAccountTrade.findUnique({ where: { id: selected.activeTradeId }, select: { id: true, status: true, sellerId: true } })
    : null;
  const cancellable = activeTrade && activeTrade.sellerId === userId && ["PENDING_LOCK", "LISTED", "LOCKED"].includes(activeTrade.status) ? activeTrade : null;
  const passwordState = selected?.status === "ACTIVE" ? await passwordChangeState(selected.id) : null;
  const tt = await getTranslations("trade");
  const cancelSlot = cancellable ? (
    <CancelTradeButton
      tradeId={cancellable.id}
      locale={locale}
      compact
      back={`/game-accounts?id=${selected!.id}`}
      label={tt("cancelSale")}
      note={cancellable.status === "LOCKED" ? tt("cancelNoteSellerBuyer") : tt("cancelNoteSeller")}
    />
  ) : null;
  const canCreate = owned < max;
  // Open the form when there is nothing yet, or when the last try failed validation.
  const formOpen = accounts.length === 0 || (!!shown && shown !== "ok");

  return (
    <div className="mt-8 space-y-6">
      {(accounts.some((a) => a.status === "PENDING") || passwordState === "pending") && <AutoRefresh />}

      {shown && (
        <p
          className={`rounded-lg border px-4 py-2 text-sm ${
            shown === "ok" ? "border-success/40 bg-success/10 text-success" : "border-ember/40 bg-ember/10 text-ember"
          }`}
        >
          {t(`result.${shown}`)}
        </p>
      )}

      {/* ───── Summary ───── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("stat.ids")} value={`${owned} / ${max}`} />
        <Stat label={t("stat.characters")} value={nf.format(chars.length)} />
        <Stat label={t("stat.online")} value={nf.format(online)} accent={online > 0 ? "text-success" : undefined} />
        <Stat label={t("stat.zeny")} value={nf.format(zeny)} accent="text-gold-bright" />
      </div>

      {/* ───── Create ───── */}
      {canCreate ? (
        <details open={formOpen} className="panel group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5">
            <span>
              <span className="font-medium">＋ {t("create")}</span>
              <span className="mt-0.5 block text-xs text-faint">{t("hint", { max })}</span>
            </span>
            <span aria-hidden className="text-muted transition-transform group-open:rotate-45">＋</span>
          </summary>
          <form action={createGameAccount} className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <label className="block sm:col-span-2">
              <span className="text-sm text-muted">{t("username")}</span>
              <input name="username" required minLength={4} maxLength={23} pattern="[A-Za-z0-9_]{4,23}" autoComplete="off" className={input} />
              <span className="mt-1 block text-xs text-faint">{t("usernameHint")}</span>
            </label>
            <label className="block">
              <span className="text-sm text-muted">{t("password")}</span>
              <input name="password" type="password" required minLength={6} maxLength={24} autoComplete="new-password" className={input} />
            </label>
            <label className="block">
              <span className="text-sm text-muted">{t("confirm")}</span>
              <input name="confirm" type="password" required minLength={6} maxLength={24} autoComplete="new-password" className={input} />
            </label>
            <span className="block text-xs text-faint sm:col-span-2">{t("passwordHint")}</span>
            <fieldset className="sm:col-span-2">
              <legend className="text-sm text-muted">{t("sex")}</legend>
              <div className="mt-1 flex gap-6">
                <label className="flex items-center gap-2">
                  <input type="radio" name="sex" value="M" defaultChecked /> {t("male")}
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="sex" value="F" /> {t("female")}
                </label>
              </div>
            </fieldset>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-gold">
                {t("create")}
              </button>
            </div>
          </form>
        </details>
      ) : (
        <p className="panel p-4 text-sm text-muted">{t("result.limit")}</p>
      )}

      {/* ───── Accounts + detail ───── */}
      {accounts.length > 0 && selected && (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <nav aria-label={t("listTitle")} className="space-y-2">
            <h2 className="px-1 text-xs tracking-wide text-faint uppercase">{t("listTitle")}</h2>
            {accounts.map((a) => (
              <Link
                key={a.id}
                href={{ pathname: "/game-accounts", query: { id: a.id } }}
                scroll={false}
                aria-current={a.id === selected.id ? "page" : undefined}
                className={`panel block p-4 transition-colors hover:border-gold ${a.id === selected.id ? "border-gold bg-bg-raised" : ""}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono">{a.username}</span>
                  <StatusBadge t={t} account={a} />
                </span>
                {a.activeTradeId && <span className="mt-1 block text-xs text-arcane-bright">⇄ {t("inTrade")}</span>}
                <span className="mt-1 block text-xs text-faint">
                  {a.status === "ACTIVE" ? t("charCount", { count: a.characters.length }) : t(`statusHint.${a.status}`)}
                  {a.characters.some((c) => c.online) && <span className="ml-2 text-success">● {t("onlineNow")}</span>}
                </span>
              </Link>
            ))}
          </nav>

          <AccountDetail t={t} account={selected} locale={locale} nf={nf} market={market} block={block} cancelSlot={cancelSlot}>
            {selected.status === "ACTIVE" && !selected.activeTradeId && (
              <PasswordPanel key={selected.id} t={t} linkId={selected.id} username={selected.username} locale={locale} state={passwordState} error={PASSWORD_ERRORS.find((e) => e === passwordError)} />
            )}
          </AccountDetail>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="panel p-4">
      <p className="text-xs text-faint">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${accent ?? ""}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ t, account }: { t: T; account: GameAccountWithCharacters }) {
  const banned = account.status === "ACTIVE" && account.gameState !== 0;
  const [tone, label] = banned
    ? ["border-ember/60 bg-ember/10 text-ember", t("status.BANNED")]
    : account.status === "ACTIVE"
      ? ["border-success/50 text-success", t("status.ACTIVE")]
      : account.status === "PENDING"
        ? ["border-gold/50 text-gold-bright", t("status.PENDING")]
        : ["border-ember/60 bg-ember/10 text-ember", t(account.error === "USERNAME_TAKEN" ? "status.TAKEN" : "status.FAILED")];
  return <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${tone}`}>{label}</span>;
}

function fmt(d: Date | null, locale: Locale) {
  if (!d) return "-";
  return d.toLocaleString(locale === "th" ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
}

function AccountDetail({
  t,
  account,
  locale,
  nf,
  market,
  block,
  cancelSlot,
  children,
}: {
  t: T;
  account: GameAccountWithCharacters;
  locale: Locale;
  nf: Intl.NumberFormat;
  market: boolean;
  block: SellBlock | null;
  cancelSlot: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-4">
      <div className="panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs text-faint">{t("username")}</p>
            <h2 className="font-mono text-2xl text-gilded">{account.username}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge t={t} account={account} />
            {account.activeTradeId ? (
              <Link href={`/trades/${account.activeTradeId}`} className="rounded border border-arcane/60 px-2 py-0.5 text-xs text-arcane-bright hover:bg-arcane/10">
                {t("inTrade")} · {t("viewTrade")}
              </Link>
            ) : (
              market &&
              account.status === "ACTIVE" &&
              !block && (
                <Link href={{ pathname: "/trades/new", query: { link: account.id } }} className="btn-ghost py-1 text-xs">
                  {t("sell")}
                </Link>
              )
            )}
            {cancelSlot}
            {market && block && block.code !== "inTrade" && block.code !== "notFound" && (
              <span className="cursor-not-allowed rounded border border-line px-2 py-0.5 text-xs text-faint" aria-disabled title={t(`sellBlocked.${block.code}`, { ...block.params, date: fmt(block.until ?? null, locale) })}>
                {t("sell")}
              </span>
            )}
          </div>
        </div>
        {market && block && block.code !== "inTrade" && block.code !== "notFound" && (
          <p className="mt-2 text-right text-xs text-faint">{t(`sellBlocked.${block.code}`, { ...block.params, date: fmt(block.until ?? null, locale) })}</p>
        )}

        {account.status === "PENDING" && <p className="mt-4 text-sm text-muted">{t("pendingNote")}</p>}

        {account.status === "FAILED" && (
          <form action={removeGameAccount} className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-ember">{t(account.error === "USERNAME_TAKEN" ? "failedTaken" : "failedNote")}</p>
            <input type="hidden" name="id" value={account.id} />
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="btn-ghost py-1 text-sm">
              {t("remove")}
            </button>
          </form>
        )}

        {account.status === "ACTIVE" && (
          <>
            {account.gameState !== 0 && <p className="mt-4 rounded-lg border border-ember/40 bg-ember/10 px-3 py-2 text-sm text-ember">{t("bannedNote")}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
              <Info label={t("info.accountId")} value={<span className="tabular-nums">{account.rathenaAccountId}</span>} />
              <Info label={t("info.lastLogin")} value={fmt(account.lastGameLoginAt, locale)} />
              <Info label={t("info.loginCount")} value={nf.format(account.gameLoginCount)} />
              <Info label={t("info.created")} value={fmt(account.createdAt, locale)} />
            </dl>
          </>
        )}
      </div>

      {children}

      {account.status === "ACTIVE" && (
        <>
          <div className="flex items-baseline justify-between px-1">
            <h3 className="font-medium">{t("charactersTitle")}</h3>
            <p className="text-xs text-faint">{account.gameSyncedAt ? t("syncedAt", { time: fmt(account.gameSyncedAt, locale) }) : t("notSyncedYet")}</p>
          </div>
          {account.characters.length === 0 ? (
            <p className="panel p-8 text-center text-sm text-muted">{t("noCharacters")}</p>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {account.characters.map((c) => (
                <CharacterCard key={c.charId} t={t} c={c} nf={nf} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

const PASSWORD_TONE = {
  pending: "border-gold/40 bg-gold/10 text-gold-bright",
  done: "border-success/40 bg-success/10 text-success",
  wrong: "border-ember/40 bg-ember/10 text-ember",
  failed: "border-ember/40 bg-ember/10 text-ember",
} as const;

/** Change this ID's game password. The agent checks the current one, so the outcome arrives a few seconds later. */
function PasswordPanel({
  t,
  linkId,
  username,
  locale,
  state,
  error,
}: {
  t: T;
  linkId: string;
  username: string;
  locale: Locale;
  state: PasswordChangeState | null;
  error?: PasswordError;
}) {
  // "Still pending" is only true until that change ends; its state then says more.
  const notice = error && error !== "pending" ? { tone: PASSWORD_TONE.failed, text: t(`changePassword.error.${error}`) } : state ? { tone: PASSWORD_TONE[state], text: t(`changePassword.state.${state}`) } : null;
  return (
    <div id="password" className="scroll-mt-24 space-y-3">
      {notice && (
        <p role="status" className={`rounded-lg border px-4 py-2 text-sm ${notice.tone}`}>
          {notice.text}
        </p>
      )}
      {state !== "pending" && (
        <details open={(!!error && error !== "pending") || state === "wrong"} className="panel group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4">
            <span className="font-medium">{t("changePassword.title")}</span>
            <span aria-hidden className="text-muted transition-transform group-open:rotate-45">＋</span>
          </summary>
          <form action={changeGamePassword} className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
            <input type="hidden" name="id" value={linkId} />
            <input type="hidden" name="locale" value={locale} />
            {/* Tells password managers which game ID these passwords are for */}
            <input type="text" name="username" value={username} readOnly hidden autoComplete="username" />
            <label className="block sm:col-span-2">
              <span className="text-sm text-muted">{t("changePassword.current")}</span>
              <input name="current" type="password" required maxLength={32} autoComplete="current-password" className={input} />
              <span className="mt-1 block text-xs text-faint">{t("changePassword.forgot")}</span>
            </label>
            <label className="block">
              <span className="text-sm text-muted">{t("changePassword.new")}</span>
              <input name="password" type="password" required minLength={6} maxLength={24} autoComplete="new-password" className={input} />
            </label>
            <label className="block">
              <span className="text-sm text-muted">{t("changePassword.confirm")}</span>
              <input name="confirm" type="password" required minLength={6} maxLength={24} autoComplete="new-password" className={input} />
            </label>
            <span className="block text-xs text-faint sm:col-span-2">{t("passwordHint")}</span>
            <div className="sm:col-span-2">
              <button type="submit" className="btn-gold">
                {t("changePassword.submit")}
              </button>
            </div>
          </form>
        </details>
      )}
    </div>
  );
}

function CharacterCard({ t, c, nf }: { t: T; c: GameCharacter; nf: Intl.NumberFormat }) {
  const art = jobArt(c.jobId);
  return (
    <article className={`panel border-l-4 p-4 ${TIER_ACCENT[jobTier(c.jobId)]}`}>
      <header className="flex items-start gap-4">
        {art && (
          <div className="relative h-32 w-24 shrink-0 overflow-hidden rounded-lg bg-bg-sunken">
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-gold/15 to-transparent" />
            <Image
              src={art}
              alt={jobName(c.jobId)}
              fill
              sizes="96px"
              className="object-contain object-bottom p-1 drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)]"
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="truncate text-lg font-medium">{c.name}</h4>
              <p className="text-sm text-gold-bright">{jobName(c.jobId)}</p>
            </div>
            <span className={`flex shrink-0 items-center gap-1.5 text-xs ${c.online ? "text-success" : "text-faint"}`}>
              <span className={`inline-block size-2 rounded-full ${c.online ? "bg-success" : "bg-line-strong"}`} />
              {c.online ? t("onlineNow") : t("offline")}
            </span>
          </div>

          <div className="mt-3 flex gap-6 text-sm">
            <p>
              <span className="text-xs text-faint">Base Lv </span>
              <span className="text-lg font-semibold tabular-nums">{c.baseLevel}</span>
            </p>
            <p>
              <span className="text-xs text-faint">Job Lv </span>
              <span className="text-lg font-semibold tabular-nums">{c.jobLevel}</span>
            </p>
          </div>
        </div>
      </header>

      <div className="mt-3 space-y-1.5">
        <Bar label="HP" value={c.hp} max={c.maxHp} color="bg-success" nf={nf} />
        <Bar label="SP" value={c.sp} max={c.maxSp} color="bg-arcane-bright" nf={nf} />
      </div>

      <dl className="mt-3 grid grid-cols-6 gap-1 text-center">
        {(["str", "agi", "vit", "int", "dex", "luk"] as const).map((k) => (
          <div key={k} className="rounded-md bg-bg-sunken py-1">
            <dt className="text-[10px] text-faint uppercase">{k}</dt>
            <dd className="text-sm tabular-nums">{c[k]}</dd>
          </div>
        ))}
      </dl>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        <Info label="Zeny" value={<span className="text-gold-bright tabular-nums">{nf.format(c.zeny)}</span>} />
        <Info label={t("char.map")} value={<span className="font-mono">{c.lastMap || "-"}</span>} />
        <Info label={t("char.guild")} value={c.guildName ?? "-"} />
        <Info label={t("char.party")} value={c.partyName ?? "-"} />
      </dl>

      {c.deleteDate > 0 && <p className="mt-3 text-xs text-ember">{t("char.deleting")}</p>}

      <Link href={`/game-accounts/characters/${c.charId}`} className="btn-ghost mt-3 block py-1.5 text-center text-sm">
        {t("char.viewItems")} →
      </Link>
    </article>
  );
}

function Bar({ label, value, max, color, nf }: { label: string; value: number; max: number; color: string; nf: Intl.NumberFormat }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-5 text-faint">{label}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-sunken">
        <span className={`block h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="w-24 text-right text-muted tabular-nums">
        {nf.format(value)} / {nf.format(max)}
      </span>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-faint">{label}</dt>
      <dd className="truncate">{value}</dd>
    </div>
  );
}
