import type { Locale } from "@/core/i18n/routing";
import { facts, membership as km } from "./data";

/** Texts of the player guides. Numbers come from data.ts, so they follow the game. */
type Point = { title: string; body: string };
type Faq = { q: string; a: string };

const n = (v: number) => v.toLocaleString("en-US");
const [free, second, third] = km.rerollCost;

const th = {
  hub: {
    title: "คู่มือผู้เล่น",
    subtitle: "ระบบพิเศษของ PANDORA-RO ทำอย่างไร ได้อะไร และเริ่มตรงไหน",
    read: "อ่านคู่มือ",
    where: "ปุ่มทั้งสองอยู่ด้านขวาของจอเกม ใต้ปุ่ม Cash Shop",
    cards: `สะสมการ์ด ${facts.cards} ใบ ${facts.sets} ชุด ครบชุดได้โบนัสถาวรทั้งไอดี`,
    membership: `ทำภารกิจรายวัน รายสัปดาห์ และตลอดกิจกรรม เก็บเลเวลสมาชิกถึง ${km.maxLevel} แลกคอสตูม`,
  },
  common: { back: "คู่มือทั้งหมด", steps: "เริ่มอย่างไร", rules: "ควรรู้ก่อนเล่น", faq: "คำถามที่พบบ่อย", note: "ถ้าข้อมูลในหน้านี้ไม่ตรงกับในเกม ให้ยึดตามในเกม" },
  cards: {
    title: "Card Collection",
    heading: "สมุดสะสมการ์ด",
    subtitle: `ใช้การ์ดที่ดรอปจากมอนสเตอร์มาลงทะเบียนในสมุด มีทั้งหมด ${facts.sets} ชุด ${facts.cards} ใบ ครบชุดไหนได้โบนัสของชุดนั้นถาวร`,
    shot: "หน้าต่างสมุดสะสมการ์ดในเกม",
    steps: [
      { title: "เปิดสมุด", body: "กดปุ่ม CARD ใต้ปุ่ม Kafra Membership ทางขวาของจอ หรือกด Ctrl+Shift+C หรือพิมพ์ @cards" },
      { title: "หาการ์ดที่ลงได้", body: "กดตัวกรอง “ลงทะเบียนได้” เพื่อดูเฉพาะชุดที่มีการ์ดอยู่ในกระเป๋าแล้ว หรือค้นหาจากชื่อการ์ด ชื่อชุด หรือรางวัล" },
      { title: "กดลงทะเบียน", body: "กดปุ่มสีส้มใต้การ์ดแล้วยืนยัน ระบบจะใช้การ์ดใบนั้น 1 ใบ" },
      { title: "ครบชุดรับโบนัส", body: "ลงครบทั้งชุดแล้วโบนัสทำงานทันที ไม่ต้องใส่อะไรเพิ่ม" },
    ] satisfies Point[],
    rules: [
      "การ์ดที่ลงทะเบียนแล้วจะหายไปและขอคืนไม่ได้",
      "ความคืบหน้าและโบนัสใช้ร่วมกันทุกตัวละครในไอดีเดียวกัน แต่ไม่ข้ามไปไอดีอื่น",
      "การ์ดต้องอยู่ในกระเป๋า การ์ดที่ใส่ในอุปกรณ์แล้ว หรืออยู่ในคลังหรือรถเข็น ใช้ไม่ได้",
      "การ์ดที่ล็อกเป็นรายการโปรด การ์ดเช่า และการ์ดที่ติดตัว (Bound) ใช้ไม่ได้",
      "ลงทะเบียนไม่ได้ระหว่างแลกเปลี่ยน ตั้งร้าน เปิดคลัง หรือคุยกับ NPC",
    ],
    all: "ชุดการ์ดและรางวัลทั้งหมด",
    search: "ค้นหาชื่อการ์ด ชุด หรือรางวัล",
    reward: "รางวัลครบชุด",
    found: "พบ {n} ชุด",
    empty: "ไม่พบชุดที่ค้นหา",
    drop: "กดที่การ์ดเพื่อดูว่าดรอปจากมอนสเตอร์ตัวไหน (ต้องเข้าสู่ระบบเว็บก่อน)",
    faq: [
      { q: "ลงทะเบียนการ์ดแค่บางใบได้โบนัสไหม", a: "ยังไม่ได้ ต้องครบทุกใบในชุดก่อน แต่ใบที่ลงแล้วจะบันทึกไว้ ค่อย ๆ เก็บได้" },
      { q: "มีการ์ดใบเดียวกันหลายใบ ลงซ้ำได้ไหม", a: "ไม่ได้ การ์ดแต่ละใบในสมุดลงได้ครั้งเดียว ใบที่เหลือเก็บไว้ใช้หรือขายได้ตามปกติ" },
      { q: "โบนัสจากหลายชุดรวมกันไหม", a: "รวมกัน ทุกชุดที่ครบจะทำงานพร้อมกัน" },
      { q: "มีการ์ดอยู่แต่ขึ้นว่า “ยังไม่มี”", a: "ดูว่าการ์ดอยู่ในกระเป๋าของตัวที่กำลังเล่น และไม่ได้ล็อกเป็นรายการโปรด" },
    ] satisfies Faq[],
  },
  membership: {
    title: "Kafra Membership",
    heading: "สมาชิก Kafra",
    subtitle: `ทำภารกิจสะสม EXP สมาชิก เพิ่มเลเวลจนถึง ${km.maxLevel} รับตั๋วและของรางวัลทุกช่วง แล้วนำตั๋วไปแลกคอสตูม`,
    phase: { soon: "เร็ว ๆ นี้", missions: "เปิดทำภารกิจอยู่", claim: "ปิดภารกิจแล้ว ยังรับรางวัลและแลกของได้", over: "จบกิจกรรมแล้ว" },
    dates: { begin: "เริ่ม", reward: "ปิดทำภารกิจ", expire: "วันสุดท้ายของการรับรางวัลและแลกของ" },
    steps: [
      { title: `เลเวล ${km.unlockLevel} ขึ้นไป`, body: `ตัวละครต้องมี Base Level ${km.unlockLevel} จึงเข้าร่วมได้ กดปุ่ม MEMBER SHIP ทางขวาของจอเพื่อเปิดหน้าต่าง` },
      { title: "กดรับภารกิจรายวัน", body: "ภารกิจรายวันต้องกด Accept ก่อนจึงจะเริ่มนับ ส่วนรายสัปดาห์และตลอดกิจกรรมเริ่มนับให้เอง" },
      { title: "ทำครบแล้วกดรับ EXP", body: "ภารกิจที่สำเร็จต้องกดรับ EXP เองที่หน้าภารกิจ" },
      { title: "รับรางวัลเลเวล", body: "เลเวลสมาชิกขึ้นแล้วกดรับของในหน้ารางวัล แล้วใช้ตั๋วแลกของที่ร้าน" },
    ] satisfies Point[],
    rules: [
      `รับ EXP สมาชิกได้ไม่เกิน ${n(km.weeklyExpLimit)} ต่อสัปดาห์ เลเวล ${km.maxLevel} ใช้ทั้งหมด ${n(km.totalExp)} จึงต้องใช้เวลาอย่างน้อย ${facts.minWeeks} สัปดาห์`,
      "ภารกิจรายวันเปลี่ยนใหม่ทุกเที่ยงคืน รายสัปดาห์เริ่มใหม่ทุกวันจันทร์ ภารกิจที่ทำเสร็จแต่ไม่กดรับก่อนเวลานั้นจะหายไป",
      "ความคืบหน้าใช้ร่วมกันทุกตัวละครในไอดี",
      "ภารกิจล่าที่มีป้าย “ปาร์ตี้” นับให้สมาชิกปาร์ตี้ที่อยู่ใกล้มอนสเตอร์ ยังไม่ตาย และมีภารกิจนั้นอยู่",
      `เปลี่ยนภารกิจรายวันที่ไม่ชอบได้วันละ ${km.rerollPerDay} ครั้ง ครั้งแรกของแต่ละช่อง${free === 0 ? "ฟรี" : ` ${n(free)} Zeny`} ครั้งที่สอง ${n(second)} Zeny และครั้งต่อไปครั้งละ ${n(third)} Zeny`,
      "ตั๋วและกุญแจพิเศษแลกเปลี่ยน ขาย หรือทิ้งไม่ได้",
    ],
    special: {
      title: "รางวัลสาย Special",
      body: `รางวัลมี 2 สาย สาย Basic รับได้ทุกคน ส่วนสาย Special ต้องใช้ Kafra Membership Special Key 1 ดอก ซึ่งได้ฟรีจากรางวัล Basic เลเวล ${facts.keyLevel} เปิดแล้วกดรับของสาย Special ย้อนหลังตั้งแต่เลเวลแรกได้`,
    },
    missions: "ภารกิจทั้งหมด",
    tabs: {
      daily: { title: "รายวัน", note: `สุ่มให้วันละ ${km.dailyShown} ภารกิจ จากรายการนี้ ทำครบได้ ${n(facts.dailyExp)} EXP ต่อวัน` },
      weekly: { title: "รายสัปดาห์", note: `ทำครบได้ ${n(facts.weeklyExp)} EXP ต่อสัปดาห์` },
      season: { title: "ตลอดกิจกรรม", note: `ทำได้ครั้งเดียวต่อกิจกรรม รวม ${n(facts.seasonExp)} EXP` },
    },
    party: "ปาร์ตี้",
    rewards: "รางวัลตามเลเวล",
    basic: "Basic",
    specialTrack: "Special",
    level: "เลเวล",
    ticketsTotal: `รับครบทุกเลเวลได้ตั๋ว ${facts.basicTickets} ใบจาก Basic และ ${facts.specialTickets} ใบจาก Special`,
    inside: "ในกล่อง:",
    shop: "ร้านแลกตั๋ว",
    shopNote: "คอสตูมเป็นของตกแต่ง ไม่เพิ่มค่าพลัง",
    ticket: "ตั๋ว",
    tips: "เคล็ดลับ",
    tipList: [
      "เปิดหน้าต่างกดรับภารกิจรายวันก่อนออกล่าทุกครั้ง มอนสเตอร์ที่ฆ่าก่อนกดรับจะไม่นับ",
      "ภารกิจตลอดกิจกรรมที่เสร็จแล้วไม่หมดอายุรายสัปดาห์ เก็บไว้กดรับในสัปดาห์ที่ EXP ยังไม่เต็มได้",
      "ถ้าโควตาสัปดาห์เหลือน้อยกว่า EXP ของภารกิจ ส่วนที่เกินจะหายไป ให้ดูโควตาก่อนกดรับภารกิจใหญ่",
      "เตรียมช่องว่างและน้ำหนักในกระเป๋าก่อนกดรับของหลายเลเวลพร้อมกัน",
    ],
    faq: [
      { q: "ต้องเติมเงินไหม", a: `ไม่ต้อง ทั้งสองสายเล่นได้ฟรี กุญแจสาย Special ได้จากเลเวล ${facts.keyLevel}` },
      { q: "EXP สมาชิกคือ EXP ตัวละครไหม", a: "คนละส่วนกัน EXP สมาชิกใช้เพิ่มเลเวลสมาชิกเท่านั้น" },
      { q: "จบกิจกรรมแล้วตั๋วที่เหลือทำอย่างไร", a: "แลกของให้หมดก่อนวันสุดท้ายที่ระบุไว้ด้านบน หลังจากนั้นร้านแลกตั๋วจะปิด" },
    ] satisfies Faq[],
  },
};

export type GuideContent = typeof th;

const en: GuideContent = {
  hub: {
    title: "Player guides",
    subtitle: "PANDORA-RO's special systems: how they work, what you get and where to start",
    read: "Read the guide",
    where: "Both buttons are on the right side of the game screen, below the Cash Shop button",
    cards: `Collect ${facts.cards} cards in ${facts.sets} sets. Each finished set gives a permanent bonus to your whole game ID`,
    membership: `Do daily, weekly and event missions, reach membership level ${km.maxLevel} and trade tickets for costumes`,
  },
  common: { back: "All guides", steps: "How to start", rules: "Good to know", faq: "FAQ", note: "If this page and the game disagree, the game is right" },
  cards: {
    title: "Card Collection",
    heading: "Card album",
    subtitle: `Register the cards your monsters drop. There are ${facts.sets} sets with ${facts.cards} cards, and every finished set gives its bonus for good`,
    shot: "The card album window in the game (Thai)",
    steps: [
      { title: "Open the album", body: "Press the CARD button below Kafra Membership on the right side of the screen, press Ctrl+Shift+C, or type @cards" },
      { title: "Find cards you can use", body: "The second filter shows only sets you have a card for in your inventory. You can also search by card, set or reward" },
      { title: "Register", body: "Press the orange button below a card and confirm. One card is used up" },
      { title: "Finish the set", body: "The bonus starts as soon as the set is complete. There is nothing to equip" },
    ],
    rules: [
      "A registered card is gone and cannot be returned",
      "Progress and bonuses are shared by all characters of the same game ID, but not with other IDs",
      "The card must be in your inventory. Cards inside equipment, storage or a cart cannot be used",
      "Favorite, rented and bound cards cannot be used",
      "You cannot register while trading, vending, using storage or talking to an NPC",
    ],
    all: "All sets and rewards",
    search: "Search by card, set or reward",
    reward: "Set reward",
    found: "{n} sets found",
    empty: "No set found",
    drop: "Select a card to see which monsters drop it (website login needed)",
    faq: [
      { q: "Do I get part of the bonus for part of a set?", a: "No, the whole set is needed. Registered cards are kept, so you can take your time" },
      { q: "Can I register the same card twice?", a: "No, each card in the album is registered once. Use or sell your spare ones as usual" },
      { q: "Do bonuses of several sets add up?", a: "Yes, all finished sets work at the same time" },
      { q: "I have the card but the album says I don't", a: "Check that it is in the inventory of the character you are playing and is not marked as a favorite" },
    ],
  },
  membership: {
    title: "Kafra Membership",
    heading: "Kafra Membership",
    subtitle: `Missions give membership EXP. Level up to ${km.maxLevel}, claim tickets and items on the way, then trade the tickets for costumes`,
    phase: { soon: "Coming soon", missions: "Missions are open", claim: "Missions are closed, rewards and shop still open", over: "This event is over" },
    dates: { begin: "Start", reward: "Missions close", expire: "Last day for rewards and shop" },
    steps: [
      { title: `Base Level ${km.unlockLevel}+`, body: `Your character needs Base Level ${km.unlockLevel} to join. Press the MEMBER SHIP button on the right side of the screen` },
      { title: "Accept daily missions", body: "Daily missions only count after you press Accept. Weekly and event missions count by themselves" },
      { title: "Claim the EXP", body: "Finished missions give their EXP when you claim them on the mission page" },
      { title: "Claim level rewards", body: "Claim items on the reward page after a level up, then spend the tickets in the shop" },
    ],
    rules: [
      `You can earn up to ${n(km.weeklyExpLimit)} membership EXP per week. Level ${km.maxLevel} needs ${n(km.totalExp)}, so it takes at least ${facts.minWeeks} weeks`,
      "Daily missions change at midnight and weekly missions restart on Monday (Thai time). Finished missions you have not claimed by then are lost",
      "Progress is shared by all characters of the same game ID",
      "Hunting missions marked “Party” also count for party members who are near the monster, alive and have that mission",
      `You can swap daily missions ${km.rerollPerDay} times a day. The first swap of each slot is ${free === 0 ? "free" : `${n(free)} Zeny`}, the second costs ${n(second)} Zeny, later ones ${n(third)} Zeny each`,
      "Tickets and the special key cannot be traded, sold or dropped",
    ],
    special: {
      title: "The Special track",
      body: `There are two reward tracks. Basic is open to everybody. Special needs one Kafra Membership Special Key, a free Basic reward at level ${facts.keyLevel}. After unlocking it you can claim the Special rewards of all earlier levels too`,
    },
    missions: "All missions",
    tabs: {
      daily: { title: "Daily", note: `You get ${km.dailyShown} random missions a day from this list, ${n(facts.dailyExp)} EXP in total` },
      weekly: { title: "Weekly", note: `${n(facts.weeklyExp)} EXP per week in total` },
      season: { title: "Event", note: `Once per event, ${n(facts.seasonExp)} EXP in total` },
    },
    party: "Party",
    rewards: "Level rewards",
    basic: "Basic",
    specialTrack: "Special",
    level: "Level",
    ticketsTotal: `All levels together give ${facts.basicTickets} tickets from Basic and ${facts.specialTickets} from Special`,
    inside: "Inside:",
    shop: "Ticket shop",
    shopNote: "Costumes are cosmetic and give no stats",
    ticket: "tickets",
    tips: "Tips",
    tipList: [
      "Accept your daily missions before you go hunting. Monsters defeated earlier do not count",
      "Finished event missions do not expire weekly. Keep them for a week in which you still have EXP left to earn",
      "If less EXP is left this week than the mission gives, the rest is lost. Check before claiming a big mission",
      "Make room in your inventory before claiming several levels at once",
    ],
    faq: [
      { q: "Do I have to pay?", a: `No, both tracks are free. The Special key comes from level ${facts.keyLevel}` },
      { q: "Is membership EXP the same as character EXP?", a: "No, it only raises your membership level" },
      { q: "What about tickets left after the event?", a: "Spend them before the last day shown above. The ticket shop closes after that" },
    ],
  },
};

export const guideContent = (locale: Locale): GuideContent => (locale === "th" ? th : en);
