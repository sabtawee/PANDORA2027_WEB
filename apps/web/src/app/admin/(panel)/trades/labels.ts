import type { TradeStatus } from "@/generated/prisma/client";

export const TRADE_LABEL: Record<TradeStatus, string> = {
  PENDING_LOCK: "กำลังล็อก ID",
  LISTED: "ล็อกแล้ว · ลงขาย",
  RESERVED: "กำลังล็อก (เก่า)",
  LOCKED: "มีผู้ซื้อ · รอยืนยัน",
  AWAITING_ADMIN: "รออนุมัติ",
  TRANSFERRING: "กำลังส่งมอบ",
  COMPLETED: "สำเร็จ",
  CANCELLED: "ยกเลิก",
  REJECTED: "ไม่อนุมัติ",
  FAILED: "ส่งมอบขัดข้อง",
};
export const TRADE_TONE: Record<TradeStatus, "default" | "gold" | "danger" | "success"> = {
  PENDING_LOCK: "default",
  LISTED: "default",
  RESERVED: "default",
  LOCKED: "default",
  AWAITING_ADMIN: "gold",
  TRANSFERRING: "gold",
  COMPLETED: "success",
  CANCELLED: "default",
  REJECTED: "danger",
  FAILED: "danger",
};
