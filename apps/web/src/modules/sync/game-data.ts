import "server-only";
import type { GameAccountSnapshot } from "@pandora/shared";
import { z } from "zod";
import { prisma } from "@/core/db/prisma";

const int = z.number().int();
const str = (max: number) => z.string().max(max);
const isoOrNull = z.string().datetime({ offset: true }).nullable();

const characterSchema = z.object({
  charId: int.positive(),
  slot: int.min(0),
  name: str(30),
  jobId: int.min(0),
  baseLevel: int.min(0),
  jobLevel: int.min(0),
  zeny: int.min(0),
  hp: int.min(0),
  maxHp: int.min(0),
  sp: int.min(0),
  maxSp: int.min(0),
  str: int,
  agi: int,
  vit: int,
  int: int,
  dex: int,
  luk: int,
  lastMap: str(16),
  online: z.boolean(),
  guildName: str(30).nullable(),
  partyName: str(30).nullable(),
  lastLogin: isoOrNull,
  deleteDate: int.min(0),
});

export const gameDataSchema = z.object({
  accounts: z
    .array(
      z.object({
        accountId: int.positive(),
        lastLogin: isoOrNull,
        loginCount: int.min(0),
        state: int.min(0),
        unbanTime: int.min(0),
        characters: z.array(characterSchema).max(30),
      }),
    )
    .max(500),
});

const date = (iso: string | null) => (iso ? new Date(iso) : null);

/**
 * Store character snapshots from the agent. Each account's snapshot replaces
 * what the web had (characters missing from it were deleted in game).
 * Accounts not linked to a web member are ignored.
 */
export async function applyGameData(accounts: GameAccountSnapshot[]) {
  if (!accounts.length) return { updated: 0, ignored: 0 };
  const links = await prisma.gameAccountLink.findMany({
    where: { rathenaAccountId: { in: accounts.map((a) => a.accountId) } },
    select: { rathenaAccountId: true },
  });
  const linked = new Set(links.map((l) => l.rathenaAccountId));
  const now = new Date();
  let updated = 0;

  for (const a of accounts) {
    if (!linked.has(a.accountId)) continue;
    await prisma.$transaction(async (tx) => {
      await tx.gameAccountLink.update({
        where: { rathenaAccountId: a.accountId },
        data: {
          lastGameLoginAt: date(a.lastLogin),
          gameLoginCount: a.loginCount,
          gameState: a.state,
          gameUnbanTime: a.unbanTime,
          gameSyncedAt: now,
        },
      });
      await tx.gameCharacter.deleteMany({
        where: { rathenaAccountId: a.accountId, charId: { notIn: a.characters.map((c) => c.charId) } },
      });
      for (const c of a.characters) {
        const data = { ...c, rathenaAccountId: a.accountId, lastLogin: date(c.lastLogin) };
        await tx.gameCharacter.upsert({ where: { charId: c.charId }, create: data, update: data });
      }
    });
    updated++;
  }
  return { updated, ignored: accounts.length - updated };
}
