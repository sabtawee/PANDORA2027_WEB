import "server-only";
import { prisma } from "@/core/db/prisma";
import { equipmentSlots, toItemViews } from "./view";

/** A character's items for its owner, or null if the character isn't theirs. */
export async function characterItemsForUser(userId: string, charId: number, locale: string) {
  const character = await prisma.gameCharacter.findFirst({
    where: { charId, account: { userId, status: "ACTIVE" } },
    include: { account: { select: { id: true, username: true, gameSyncedAt: true } } },
  });
  if (!character) return null;

  const rows = await prisma.gameItem.findMany({
    where: {
      rathenaAccountId: character.rathenaAccountId,
      OR: [{ charId: character.charId }, { location: "STORAGE" }],
    },
    orderBy: { id: "asc" },
  });
  const views = await toItemViews(rows, locale);
  const inv = views.filter((_, i) => rows[i].location === "INVENTORY");
  return {
    character,
    equipment: equipmentSlots(inv),
    inventory: inv.filter((i) => i.equip === 0),
    cart: views.filter((_, i) => rows[i].location === "CART"),
    storage: views.filter((_, i) => rows[i].location === "STORAGE"),
  };
}
