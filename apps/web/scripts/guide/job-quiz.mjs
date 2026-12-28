/**
 * Questions and right answers of the 2-1 job quests, read from the NPC scripts (npc/jobs/2-1).
 * The Thai and English texts are scored apart in the scripts, so each language keeps its own answers.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const clean = (s) => s.replace(/\^[0-9a-f]{6}/gi, "").replace(/\s+/g, " ").trim().replace(/^(\d+\.\s*)+/, "");

/** The last sentences only: some English questions come after a long story */
function short(q) {
  const parts = q.match(/[^.?!]+[.?!]+\s*|[^.?!]+$/g) ?? [q];
  let out = parts.pop();
  while (parts.length && out.length + parts.at(-1).length <= 130) out = parts.pop() + out;
  return out.trim();
}

/** Every select() of one NPC and language: question, options, accepted numbers (scored questions only) */
function selects(server, job, npc, lang) {
  const lines = new TextDecoder("windows-874").decode(readFileSync(path.join(server, `npc/jobs/2-1/${job}.txt`))).split(/\r?\n/);
  const start = lines.findIndex((l) => /\tscript\t/.test(l) && l.split("\t")[2] === npc);
  if (start < 0) throw new Error(`${job}: NPC ${npc} not found`);
  const next = lines.findIndex((l, i) => i > start && /\tscript\t/.test(l));
  const end = next < 0 ? lines.length : next;
  const split = lines.findIndex((l, i) => i > start && i < end && /^\} else \{/.test(l));
  if (split < 0) throw new Error(`${job}: ${npc} has no English part`);
  const L = lang === "th" ? lines.slice(start, split) : lines.slice(split, end);
  const out = [];
  let mes = [];
  L.forEach((l, i) => {
    let m;
    if ((m = l.match(/^\s*mes "(.*)";/))) {
      if (/^\[/.test(m[1])) mes = [];
      else {
        if (/^\d+\./.test(m[1])) mes = [];
        mes.push(m[1]);
      }
      return;
    }
    if (!(m = l.match(/^(\s*)(if|switch) ?\( ?select\( ?"(.*)" ?\)(?: (==|!=) (\d))?\s*\)/))) return;
    const [, indent, kind, list, op, num] = m;
    const options = (list.includes('", "') ? list.split('", "') : list.split(":")).map(clean);
    let ok = [];
    if (kind === "if") {
      if (/\.@\w+ ?(\+=|[,=].*\+)/.test(L[i + 1])) ok = options.map((_, k) => k + 1).filter((k) => (op === "==" ? k === +num : k !== +num));
    } else {
      let open = [], done = false;
      for (let j = i + 1; j < L.length && !(L[j].startsWith(`${indent}}`)); j++) {
        const c = L[j].match(/^(\s*)(?:case (\d)|default):/);
        if (c && c[1] === indent) {
          if (done) open = [];
          done = false;
          if (c[2]) open.push(+c[2]);
        } else if (/break;/.test(L[j])) done = true;
        else if (/\.@\w+ ?(\+=|[,=].*\+)/.test(L[j])) { ok.push(...open); done = true; }
      }
    }
    out.push({ q: clean(mes.join(" ")), options, ok, line: i });
  });
  return out;
}

export function jobQuiz(server) {
  const both = (job, npc, pick) => {
    const [th, en] = ["th", "en"].map((lang) => pick(selects(server, job, npc, lang)).map((s) => ({ q: lang === "en" ? short(s.q) : s.q, a: s.ok.map((k) => s.options[k - 1]) })));
    if (!th.length || th.length !== en.length) throw new Error(`${npc}: ${th.length} Thai and ${en.length} English questions`);
    return th.map((t, i) => ({ th: t, en: en[i] }));
  };
  const scored = (n) => (all) => all.filter((s) => s.ok.length).slice(0, n);
  const cut = (list, sizes) => {
    let from = 0;
    return sizes.map((n) => list.slice(from, (from += n)));
  };
  // Sir Siracuse stops at the first wrong answer instead of counting points
  const right = [4, 3, 3, 1, 2, 1, 1, 1];
  const siracuse = (all) => all.filter((s) => s.options.length > 2).map((s, i) => ({ ...s, ok: [right[i]] }));
  return {
    siracuse: [both("knight", "Sir Siracuse#knt", siracuse)],
    amy: [both("knight", "Lady Amy#knt", scored(10))],
    sherin: [both("hunter", "Hunter Guildsman#hnt", scored(10))],
    // One question of set 1, 2 and 4 takes any answer and is left out
    geschupenschte: cut(both("blacksmith", "Guildsman#alberta", scored(18)), [9, 9]),
    guildsman: cut(both("blacksmith", "Blacksmith Guildsman#moc", scored(14)), [5, 4, 5]),
    raulel: cut(both("wizard", "Gloomy Wizard", scored(30)), [10, 10, 10]),
    anonymous: cut(both("assassin", "nameless_one", scored(30)), [10, 10, 10]),
  };
}
