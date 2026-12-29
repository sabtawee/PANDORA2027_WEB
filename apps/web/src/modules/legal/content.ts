import type { Locale } from "@/core/i18n/routing";

/**
 * Privacy policy and terms of service. Plain data so the page component stays
 * dumb; edit the text here (both languages) when what the site collects changes.
 * Thai is the binding version (see terms → "language").
 */

export type LegalSection = { heading: string; body?: string[]; list?: string[] };
export type LegalDoc = { title: string; description: string; updated: string; intro: string; sections: LegalSection[] };

/** Bump when the text changes in a way players should notice. */
export const LEGAL_UPDATED = "2026-12-19";

const privacy: Record<Locale, LegalDoc> = {
  th: {
    title: "นโยบายความเป็นส่วนตัว",
    description: "PANDORA-RO เก็บ ใช้ และดูแลข้อมูลส่วนบุคคลของผู้เล่นอย่างไร",
    updated: "ปรับปรุงล่าสุด 19 ธันวาคม 2569",
    intro:
      "PANDORA-RO (“เรา”) ให้ความสำคัญกับข้อมูลส่วนบุคคลของผู้เล่น นโยบายนี้อธิบายว่าเราเก็บข้อมูลอะไรเมื่อคุณใช้เว็บไซต์ ro-pandora.com นำไปใช้ทำอะไร และคุณมีสิทธิ์อะไรบ้าง ตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA)",
    sections: [
      {
        heading: "1. ข้อมูลที่เราเก็บ",
        list: [
          "ข้อมูลบัญชีจาก Google หรือ Discord ที่คุณเลือกใช้เข้าสู่ระบบ: ชื่อที่แสดง อีเมล รูปโปรไฟล์ และรหัสผู้ใช้ของบริการนั้น เราไม่ได้รับรหัสผ่าน Google หรือ Discord ของคุณ",
          "ข้อมูลการใช้งาน: ภารกิจที่ทำ แต้มที่ได้ รหัสแนะนำเพื่อนและผู้ที่คุณชวน รางวัลที่รับ",
          "ข้อมูล ID เกม: ชื่อ ID และข้อมูลตัวละคร (อาชีพ เลเวล Zeny แผนที่ ไอเทม) ที่ซิงก์มาจากเซิร์ฟเวอร์เกม รหัสผ่าน ID เกมถูกเข้ารหัสก่อนส่งไปยังเซิร์ฟเวอร์เกม และเราไม่เก็บไว้ในรูปแบบที่อ่านได้",
          "ข้อมูลการเติมเครดิตและซื้อขาย: จำนวนเงิน ข้อมูลธนาคาร/เวลาที่คุณกรอก รูปสลิปการโอน (เห็นได้เฉพาะทีมงาน) ราคาและช่องทางติดต่อที่คุณใส่ในประกาศซื้อขาย",
          "ข้อมูลทางเทคนิค: หมายเลข IP ชนิดเบราว์เซอร์/อุปกรณ์ และเวลาที่ใช้งาน เพื่อป้องกันบอท การสมัครซ้ำ และการโกง",
          "ข้อมูลแคมเปญโฆษณา: แหล่งที่มาของการเข้าเว็บ (เช่น UTM, fbclid, gclid, ttclid) และหน้าแรกที่เข้า",
        ],
      },
      {
        heading: "2. เราใช้ข้อมูลเพื่ออะไร",
        list: [
          "สร้างและดูแลบัญชีสมาชิก ID เกม เครดิต และรายการซื้อขายของคุณ",
          "นับภารกิจ แต้ม ผลการชวนเพื่อน และมอบรางวัลลงทะเบียนล่วงหน้า",
          "พาคุณเข้า Discord server ของ PANDORA-RO และให้ยศผู้ลงทะเบียน เมื่อคุณเชื่อมต่อ Discord (สิทธิ์ guilds.join)",
          "ป้องกันบอท บัญชีปลอม การใช้งานผิดเงื่อนไข และตรวจสอบย้อนหลังเมื่อมีข้อพิพาท",
          "วัดผลและปรับปรุงโฆษณา เฉพาะเมื่อคุณกดยอมรับคุกกี้วิเคราะห์/โฆษณา",
          "ติดต่อคุณเรื่องบัญชี รางวัล หรือการเปิดเซิร์ฟเวอร์",
        ],
      },
      {
        heading: "3. คุกกี้และเครื่องมือวัดผล",
        body: [
          "เราใช้คุกกี้ที่จำเป็นต่อการทำงานของเว็บเสมอ เช่น คุกกี้การเข้าสู่ระบบและภาษา",
          "คุกกี้วิเคราะห์และโฆษณา ได้แก่ Meta Pixel, Google Analytics 4 และ TikTok Pixel จะโหลดเฉพาะหลังคุณกด “ยอมรับทั้งหมด” ในแถบคุกกี้ หากเลือก “เฉพาะที่จำเป็น” จะไม่มีการโหลดเครื่องมือเหล่านี้ เมื่อคุณสมัครสมาชิก เราอาจส่งเหตุการณ์การสมัครไปยัง Meta Conversions API ตามความยินยอมเดียวกัน",
          "หน้าสมัครสมาชิกใช้ Cloudflare Turnstile เพื่อตรวจว่าเป็นคนจริง ซึ่ง Cloudflare อาจประมวลผลข้อมูลอุปกรณ์ของคุณตามนโยบายของ Cloudflare",
        ],
      },
      {
        heading: "4. การเปิดเผยข้อมูล",
        body: [
          "เราไม่ขายข้อมูลส่วนบุคคลของคุณ เราเปิดเผยข้อมูลเฉพาะกับ: ผู้ให้บริการที่จำเป็นต่อการทำงานของเว็บ (Google, Discord, Cloudflare, ผู้ให้บริการเซิร์ฟเวอร์) เครื่องมือโฆษณาตามข้อ 3 เมื่อคุณยินยอม ผู้ซื้อหรือผู้ขายในรายการซื้อขายของคุณ (เฉพาะข้อมูลที่จำเป็นต่อการส่งมอบ เช่น ช่องทางติดต่อที่คุณกรอก) และหน่วยงานรัฐเมื่อกฎหมายกำหนด",
          "ชื่อที่แสดงของคุณอาจปรากฏบนกระดานผู้ชวนเพื่อนสูงสุด (Leaderboard)",
        ],
      },
      {
        heading: "5. ระยะเวลาเก็บรักษา",
        body: [
          "เราเก็บข้อมูลตลอดเวลาที่คุณมีบัญชี และอาจเก็บข้อมูลธุรกรรม สลิป และบันทึกความปลอดภัยต่อไปอีกไม่เกิน 2 ปีหลังปิดบัญชี เพื่อแก้ข้อพิพาท ป้องกันการโกง และปฏิบัติตามกฎหมาย จากนั้นจะลบหรือทำให้ระบุตัวตนไม่ได้",
        ],
      },
      {
        heading: "6. ความปลอดภัย",
        body: [
          "เราใช้การเชื่อมต่อแบบเข้ารหัส (HTTPS) จำกัดสิทธิ์ทีมงานตามหน้าที่ บันทึกการเข้าถึงของทีมงาน แยกฐานข้อมูลเว็บออกจากฐานข้อมูลเกม และเข้ารหัสรหัสผ่าน ID เกม อย่างไรก็ตามไม่มีระบบใดปลอดภัย 100% โปรดอย่าใช้รหัสผ่าน ID เกมซ้ำกับบริการอื่น",
        ],
      },
      {
        heading: "7. สิทธิ์ของคุณ",
        list: [
          "ขอเข้าถึงหรือขอสำเนาข้อมูลของคุณ",
          "ขอแก้ไขข้อมูลที่ไม่ถูกต้อง",
          "ขอลบข้อมูลหรือปิดบัญชี (ยกเว้นข้อมูลที่ต้องเก็บตามข้อ 5)",
          "ถอนความยินยอมคุกกี้วิเคราะห์/โฆษณาได้ทุกเมื่อ โดยลบคุกกี้ของเว็บในเบราว์เซอร์แล้วเลือกใหม่",
          "คัดค้านหรือขอระงับการใช้ข้อมูล และร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคล",
        ],
      },
      {
        heading: "8. ผู้เยาว์",
        body: [
          "หากคุณอายุต่ำกว่า 20 ปี โปรดให้ผู้ปกครองอ่านและยินยอมตามนโยบายนี้ก่อนสมัครสมาชิก และก่อนเติมเครดิตหรือซื้อขาย ID",
        ],
      },
      {
        heading: "9. การเปลี่ยนแปลงนโยบายและการติดต่อ",
        body: [
          "เราอาจปรับปรุงนโยบายนี้และจะแสดงวันที่ปรับปรุงล่าสุดไว้ด้านบน หากเปลี่ยนแปลงสาระสำคัญจะแจ้งบนเว็บไซต์หรือ Discord",
          "ติดต่อเรื่องข้อมูลส่วนบุคคลได้ทางเพจ Facebook หรือ Discord ของ PANDORA-RO ที่ลิงก์ไว้ท้ายเว็บไซต์",
        ],
      },
    ],
  },
  en: {
    title: "Privacy Policy",
    description: "How PANDORA-RO collects, uses and protects players' personal data",
    updated: "Last updated 19 December 2026",
    intro:
      "PANDORA-RO (“we”) cares about players' personal data. This policy explains what we collect when you use ro-pandora.com, what we use it for, and your rights under Thailand's Personal Data Protection Act B.E. 2562 (PDPA).",
    sections: [
      {
        heading: "1. Data we collect",
        list: [
          "Account data from the Google or Discord account you sign in with: display name, email, profile picture and that service's user ID. We never receive your Google or Discord password.",
          "Activity: quests completed, points, your referral code and the friends you invite, rewards claimed.",
          "Game ID data: ID names and character data (job, level, Zeny, map, items) synced from the game server. Game ID passwords are encrypted before they are sent to the game server and are not stored in readable form.",
          "Top-up and trading data: amounts, the bank/time details you enter, transfer slip images (visible to staff only), prices and contact details you put in a listing.",
          "Technical data: IP address, browser/device type and timestamps, to stop bots, duplicate sign-ups and fraud.",
          "Campaign data: where your visit came from (e.g. UTM, fbclid, gclid, ttclid) and the first page you landed on.",
        ],
      },
      {
        heading: "2. How we use it",
        list: [
          "To create and run your member account, game IDs, credits and trades.",
          "To track quests, points and referrals, and to deliver pre-registration rewards.",
          "To add you to the PANDORA-RO Discord server and give you the pre-registered role when you connect Discord (guilds.join permission).",
          "To prevent bots, fake accounts and abuse, and to investigate disputes.",
          "To measure and improve our ads — only if you accept analytics/advertising cookies.",
          "To contact you about your account, rewards or the server launch.",
        ],
      },
      {
        heading: "3. Cookies and measurement tools",
        body: [
          "We always use cookies the site needs to work, such as sign-in and language cookies.",
          "Analytics and advertising tools — Meta Pixel, Google Analytics 4 and TikTok Pixel — load only after you click “Accept all” in the cookie bar. If you choose “Necessary only”, none of them load. When you sign up, we may send the sign-up event to the Meta Conversions API under the same consent.",
          "The sign-up page uses Cloudflare Turnstile to check you are human; Cloudflare may process your device data under its own policy.",
        ],
      },
      {
        heading: "4. Sharing",
        body: [
          "We do not sell your personal data. We share it only with: service providers the site needs (Google, Discord, Cloudflare, our hosting provider); the advertising tools in section 3 when you consent; the other party in your trade (only what is needed to hand over the ID, such as the contact details you entered); and authorities when the law requires it.",
          "Your display name may appear on the top-referrer leaderboard.",
        ],
      },
      {
        heading: "5. Retention",
        body: [
          "We keep your data while you have an account, and may keep transaction records, slips and security logs for up to 2 years after the account is closed to resolve disputes, prevent fraud and meet legal duties. After that it is deleted or anonymised.",
        ],
      },
      {
        heading: "6. Security",
        body: [
          "We use encrypted connections (HTTPS), limit staff access by role, log staff access, keep the web database separate from the game database, and encrypt game ID passwords. No system is 100% secure, so please do not reuse your game ID password elsewhere.",
        ],
      },
      {
        heading: "7. Your rights",
        list: [
          "Access your data or get a copy of it.",
          "Correct inaccurate data.",
          "Delete your data or close your account (except data we must keep under section 5).",
          "Withdraw analytics/advertising cookie consent at any time by clearing this site's cookies and choosing again.",
          "Object to or restrict processing, and complain to Thailand's Personal Data Protection Committee.",
        ],
      },
      {
        heading: "8. Minors",
        body: [
          "If you are under 20, please have a parent or guardian read and agree to this policy before you sign up, top up credits or trade IDs.",
        ],
      },
      {
        heading: "9. Changes and contact",
        body: [
          "We may update this policy and will show the last-updated date at the top. We will announce material changes on the website or Discord.",
          "For anything about your personal data, contact us via the PANDORA-RO Facebook page or Discord linked at the bottom of the site.",
        ],
      },
    ],
  },
};

const terms: Record<Locale, LegalDoc> = {
  th: {
    title: "ข้อกำหนดการใช้งาน",
    description: "เงื่อนไขการใช้เว็บไซต์ ID เกม เครดิต และตลาดซื้อขายของ PANDORA-RO",
    updated: "ปรับปรุงล่าสุด 19 ธันวาคม 2569",
    intro:
      "การสมัครสมาชิกหรือใช้งานเว็บไซต์ ro-pandora.com และเซิร์ฟเวอร์เกม PANDORA-RO ถือว่าคุณได้อ่านและยอมรับข้อกำหนดนี้ รวมถึงนโยบายความเป็นส่วนตัว",
    sections: [
      {
        heading: "1. เกี่ยวกับบริการ",
        body: [
          "PANDORA-RO เป็นเซิร์ฟเวอร์ Ragnarok Online อิสระที่ทำโดยแฟนเกม ไม่มีส่วนเกี่ยวข้องหรือได้รับการรับรองจาก Gravity Co., Ltd. หรือผู้ให้บริการ Ragnarok Online อย่างเป็นทางการ ชื่อและเครื่องหมายการค้าต่างๆ เป็นของเจ้าของแต่ละราย",
        ],
      },
      {
        heading: "2. บัญชีสมาชิก",
        list: [
          "สมัครได้ 1 บัญชีต่อ 1 คน ผ่าน Google หรือ Discord ห้ามสร้างบัญชีปลอมหรือบัญชีสำรองเพื่อเก็บแต้มหรือรางวัล",
          "คุณต้องดูแลบัญชีและ ID เกมของคุณเอง กิจกรรมที่เกิดจากบัญชีของคุณถือเป็นความรับผิดชอบของคุณ",
          "ผู้ที่อายุต่ำกว่า 20 ปีต้องได้รับความยินยอมจากผู้ปกครองก่อนเติมเครดิตหรือซื้อขาย ID",
        ],
      },
      {
        heading: "3. ภารกิจ แต้ม และรางวัลลงทะเบียนล่วงหน้า",
        list: [
          "แต้ม รางวัล และสิทธิ์จากการชวนเพื่อนไม่มีมูลค่าเป็นเงิน แลกเป็นเงินหรือโอนให้ผู้อื่นไม่ได้",
          "การชวนเพื่อนนับเฉพาะเพื่อนที่เป็นคนจริงและทำเงื่อนไขครบ การชวนตัวเอง ใช้บอท หรือปั่นยอดจะถูกตัดสิทธิ์",
          "ทีมงานอาจปรับเปลี่ยนภารกิจ เงื่อนไข หรือรางวัลได้ โดยจะแจ้งบนเว็บไซต์",
        ],
      },
      {
        heading: "4. ID เกมและการเล่น",
        list: [
          "ผู้เล่นต้องปฏิบัติตามกฎของเซิร์ฟเวอร์ที่ประกาศบนเว็บไซต์และ Discord",
          "ห้ามใช้โปรแกรมช่วยเล่น บอท โปรแกรมโกง หรือใช้ช่องโหว่ของเกม หากพบช่องโหว่โปรดแจ้งทีมงาน",
          "ข้อมูล ไอเทม และความคืบหน้าในเกมเป็นส่วนหนึ่งของบริการ ไม่ใช่ทรัพย์สินของผู้เล่น ทีมงานอาจรีเซ็ตเซิร์ฟเวอร์ (เช่น หลังช่วงทดสอบ) หรือแก้ไขข้อมูลที่เกิดจากบั๊กได้",
        ],
      },
      {
        heading: "5. เครดิตและการเติมเงิน",
        list: [
          "เครดิตใช้ซื้อของบนเว็บไซต์เท่านั้น อัตรา 1 บาท = 1 เครดิต ถอนเป็นเงินหรือโอนให้ผู้อื่นไม่ได้",
          "เครดิตใช้ซื้อ Cash Point (CC) เข้า ID เกมได้ตามเรทที่แสดงในหน้าแพ็กเติมเงิน CC ที่เข้าเกมแล้วแลกกลับเป็นเครดิตหรือเงินไม่ได้",
          "การเติมเครดิตจะสำเร็จเมื่อทีมงานตรวจสลิปแล้ว สลิปปลอม แก้ไข หรือใช้ซ้ำ จะถูกปฏิเสธและอาจถูกระงับบัญชี",
          "ไม่คืนเงินสำหรับเครดิตที่เติมสำเร็จแล้ว ยกเว้นกรณีความผิดพลาดของระบบหรือกฎหมายกำหนด",
        ],
      },
      {
        heading: "6. ตลาดซื้อขาย ID เกม",
        list: [
          "ระหว่างซื้อขาย ID จะถูกล็อกในเกม และทีมงานตรวจรายการก่อนส่งมอบ",
          "รายการที่จ่ายด้วยเครดิต ระบบจะถือเครดิตไว้ตรงกลาง ผู้ขายได้รับเครดิตหลังพ้นช่วงแจ้งปัญหา โดยหักค่าธรรมเนียมตามที่แสดงในหน้ารายการ",
          "รายการแบบ “จ่ายกันเอง” เว็บรับประกันเฉพาะการส่งมอบ ID ไม่รับผิดชอบเรื่องการชำระเงินนอกเว็บ",
          "ผู้ขายต้องเป็นเจ้าของ ID จริง ห้ามขาย ID ที่ได้มาโดยมิชอบหรือหลอกลวงผู้ซื้อ ทีมงานมีสิทธิ์ยกเลิกรายการ คืนเครดิต หรือระงับบัญชีที่ทุจริต",
        ],
      },
      {
        heading: "7. การระงับและปิดบัญชี",
        body: [
          "ทีมงานอาจเตือน ระงับชั่วคราว ยึดรางวัล หรือแบนบัญชีและ ID เกมที่ละเมิดข้อกำหนดนี้หรือกฎของเซิร์ฟเวอร์ ตามความร้ายแรงของการกระทำ คุณขอปิดบัญชีได้ทุกเมื่อโดยติดต่อทีมงาน",
        ],
      },
      {
        heading: "8. ข้อจำกัดความรับผิด",
        body: [
          "บริการให้ตาม “สภาพที่เป็นอยู่” เราพยายามให้เว็บและเซิร์ฟเวอร์ทำงานต่อเนื่อง แต่ไม่รับประกันว่าจะไม่มีการหยุดชะงัก ข้อผิดพลาด หรือข้อมูลสูญหาย เท่าที่กฎหมายอนุญาต เราไม่รับผิดต่อความเสียหายทางอ้อมจากการใช้บริการ",
        ],
      },
      {
        heading: "9. การเปลี่ยนแปลงข้อกำหนด",
        body: [
          "เราอาจปรับปรุงข้อกำหนดนี้และจะแสดงวันที่ปรับปรุงล่าสุดไว้ด้านบน การใช้บริการต่อหลังการเปลี่ยนแปลงถือว่าคุณยอมรับข้อกำหนดใหม่",
        ],
      },
      {
        heading: "10. กฎหมายที่ใช้และภาษา",
        body: [
          "ข้อกำหนดนี้อยู่ภายใต้กฎหมายไทย หากฉบับภาษาไทยและภาษาอังกฤษไม่ตรงกัน ให้ถือฉบับภาษาไทยเป็นหลัก ติดต่อทีมงานได้ทางเพจ Facebook หรือ Discord ที่ลิงก์ไว้ท้ายเว็บไซต์",
        ],
      },
    ],
  },
  en: {
    title: "Terms of Service",
    description: "Terms for using the PANDORA-RO website, game IDs, credits and ID market",
    updated: "Last updated 19 December 2026",
    intro:
      "By signing up for or using ro-pandora.com and the PANDORA-RO game server, you confirm that you have read and agree to these terms and to our Privacy Policy.",
    sections: [
      {
        heading: "1. About the service",
        body: [
          "PANDORA-RO is an independent, fan-run Ragnarok Online server. It is not affiliated with or endorsed by Gravity Co., Ltd. or any official Ragnarok Online publisher. All names and trademarks belong to their respective owners.",
        ],
      },
      {
        heading: "2. Member accounts",
        list: [
          "One account per person, through Google or Discord. Fake or alternate accounts made to farm points or rewards are not allowed.",
          "You are responsible for your account and game IDs and for everything done with them.",
          "If you are under 20, you need a parent's or guardian's consent before topping up credits or trading IDs.",
        ],
      },
      {
        heading: "3. Quests, points and pre-registration rewards",
        list: [
          "Points, rewards and referral benefits have no cash value and cannot be exchanged for money or transferred.",
          "Referrals count only for real people who meet the conditions. Self-referrals, bots or inflated referrals will be disqualified.",
          "Staff may change quests, conditions or rewards and will announce changes on the website.",
        ],
      },
      {
        heading: "4. Game IDs and play",
        list: [
          "Players must follow the server rules published on the website and Discord.",
          "Bots, macros, cheat programs and exploiting bugs are prohibited. Please report any bug you find.",
          "In-game data, items and progress are part of the service, not players' property. Staff may reset the server (for example after a test period) or correct data caused by bugs.",
        ],
      },
      {
        heading: "5. Credits and top-ups",
        list: [
          "Credits can only be spent on the website, at 1 baht = 1 credit. They cannot be withdrawn as cash or transferred to others.",
          "Credits can buy Cash Points (CC) for a game ID at the rate shown on the donate pack page. CC already in the game cannot be turned back into credits or money.",
          "A top-up completes once staff have checked the slip. Fake, edited or reused slips are rejected and may lead to suspension.",
          "Credits that have been topped up are non-refundable, except for system errors or where the law requires.",
        ],
      },
      {
        heading: "6. Game ID market",
        list: [
          "During a trade the ID is locked in game, and staff check each trade before hand-over.",
          "For credit trades, the system holds the credits in escrow; the seller receives them after the dispute window, minus the fee shown on the listing.",
          "For “pay off-site” trades, the website guarantees only the ID hand-over and is not responsible for payments made outside the site.",
          "Sellers must genuinely own the ID. Selling IDs obtained improperly or deceiving buyers is prohibited; staff may cancel trades, refund credits or suspend fraudulent accounts.",
        ],
      },
      {
        heading: "7. Suspension and closing accounts",
        body: [
          "Staff may warn, temporarily suspend, revoke rewards from, or ban accounts and game IDs that break these terms or the server rules, depending on severity. You may ask staff to close your account at any time.",
        ],
      },
      {
        heading: "8. Limitation of liability",
        body: [
          "The service is provided “as is”. We try to keep the website and server running, but do not guarantee they will be uninterrupted, error-free or free of data loss. To the extent the law allows, we are not liable for indirect damages arising from use of the service.",
        ],
      },
      {
        heading: "9. Changes to these terms",
        body: [
          "We may update these terms and will show the last-updated date at the top. Continuing to use the service after a change means you accept the new terms.",
        ],
      },
      {
        heading: "10. Governing law and language",
        body: [
          "These terms are governed by Thai law. If the Thai and English versions differ, the Thai version prevails. Contact staff via the Facebook page or Discord linked at the bottom of the site.",
        ],
      },
    ],
  },
};

export function getLegalDoc(kind: "privacy" | "terms", locale: Locale): LegalDoc {
  return (kind === "privacy" ? privacy : terms)[locale];
}
