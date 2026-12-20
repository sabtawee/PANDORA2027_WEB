/**
 * Layout of the classic "worldmap 5.0" board: each map's minimap is a tile on a 50px grid,
 * placed so the tiles form the Rune-Midgard continent. Coordinates are [map, top, left] in px.
 * Dungeons and maps without a place on the board are listed in groups under it.
 *
 * Shared by the build script (which makes a minimap for every map named here) and the web page.
 */

export const TILE = 49;

export const WORLD_TILES: readonly (readonly [string, number, number])[] = [
  ["yuno", 0, 500], ["yuno_fild04", 50, 500], ["yuno_fild03", 50, 550], ["yuno_fild02", 50, 600], ["yuno_fild01", 100, 600],
  ["aldebaran", 150, 600], ["alde_gld", 150, 550],
  ["mjolnir_12", 200, 600], ["mjolnir_05", 250, 600], ["mjolnir_04", 250, 550], ["mjolnir_03", 250, 500], ["mjolnir_02", 250, 450],
  ["mjolnir_01", 250, 400], ["mjolnir_11", 300, 650], ["mjolnir_10", 300, 600], ["mjolnir_08", 300, 550], ["mjolnir_09", 350, 550],
  ["mjolnir_07", 300, 500], ["mjolnir_06", 300, 450],
  ["gef_fild05", 300, 350], ["gef_fild06", 300, 300], ["glast_01", 300, 250], ["geffen", 350, 400], ["gef_fild04", 300, 400],
  ["gef_fild07", 350, 350], ["gef_fild08", 350, 300], ["gef_fild00", 350, 450], ["gef_fild09", 400, 400], ["gef_fild13", 400, 350],
  ["gef_fild12", 400, 300], ["gef_fild01", 400, 450], ["gef_fild10", 450, 400], ["gef_fild11", 500, 400], ["gef_fild14", 450, 350],
  ["gef_fild03", 450, 450], ["gef_fild02", 450, 500],
  ["prt_fild01", 350, 600], ["prt_fild00", 350, 500], ["prt_fild02", 350, 650], ["prt_fild03", 350, 700], ["prt_fild11", 500, 450],
  ["prt_fild10", 500, 500], ["prt_fild09", 500, 550], ["prt_monk", 350, 750], ["prt_fild04", 400, 500], ["prt_fild05", 400, 550],
  ["prontera", 400, 600], ["prt_fild06", 400, 650], ["izlude", 450, 650], ["izlu2dun", 440, 720], ["prt_fild08", 450, 600],
  ["prt_fild07", 450, 550],
  ["moc_fild01", 500, 600], ["pay_fild04", 500, 650], ["pay_arche", 500, 750], ["moc_fild04", 550, 570], ["moc_fild05", 550, 520],
  ["moc_fild07", 570, 420], ["payon", 550, 720], ["morocc", 620, 420], ["moc_fild12", 670, 420], ["moc_fild18", 720, 420],
  ["moc_fild06", 570, 470], ["moc_fild10", 620, 470], ["moc_fild11", 670, 470], ["moc_fild17", 720, 470], ["moc_ruins", 570, 370],
  ["moc_fild19", 620, 370],
  ["cmd_fild05", 620, 320], ["cmd_fild06", 670, 320], ["cmd_fild07", 720, 320], ["cmd_fild08", 670, 370], ["cmd_fild09", 720, 370],
  ["cmd_fild03", 620, 270], ["cmd_fild01", 620, 220], ["beach_dun3", 620, 170], ["comodo", 620, 120], ["beach_dun2", 570, 120],
  ["beach_dun", 620, 70], ["cmd_fild04", 670, 270], ["cmd_fild02", 670, 220],
  ["moc_fild02", 550, 620], ["pay_gld", 550, 670], ["pay_fild08", 550, 770], ["pay_fild07", 600, 770], ["pay_fild03", 650, 770],
  ["pay_fild06", 700, 770], ["pay_fild09", 550, 820], ["pay_fild10", 600, 820], ["pay_fild11", 650, 670], ["moc_fild03", 600, 670],
  ["moc_fild09", 600, 520], ["moc_fild08", 600, 570], ["moc_fild13", 600, 620], ["moc_fild14", 650, 570], ["moc_fild15", 650, 520],
  ["moc_fild16", 700, 520], ["pay_fild01", 600, 720], ["pay_fild02", 650, 720], ["pay_fild05", 700, 720],
  ["alb2trea", 650, 890], ["alberta", 680, 820], ["tur_dun01", 700, 890],
  ["xmas", 50, 750], ["xmas_fild01", 100, 750],
];

/** Dungeons and other areas, listed under the board. */
export const WORLD_GROUPS: readonly { name: string; maps: readonly string[] }[] = [
  { name: "Ant Hell", maps: ["anthell01", "anthell02"] },
  { name: "Clock Tower", maps: ["c_tower1", "c_tower2", "c_tower3", "c_tower4", "alde_dun01", "alde_dun02", "alde_dun03", "alde_dun04"] },
  { name: "Geffen Dungeon", maps: ["gef_dun00", "gef_dun01", "gef_dun02", "gef_dun03"] },
  {
    name: "Glast Heim",
    maps: [
      "gl_in01", "gl_step", "gl_cas01", "gl_cas02", "gl_knt01", "gl_knt02", "gl_prison", "gl_prison1", "gl_church", "gl_chyard",
      "gl_sew01", "gl_sew02", "gl_sew03", "gl_sew04", "gl_dun01", "gl_dun02",
    ],
  },
  { name: "Labyrinth Forest", maps: ["prt_maze01", "prt_maze02", "prt_maze03"] },
  { name: "Mjolnir Dead Pit", maps: ["mjo_dun01", "mjo_dun02", "mjo_dun03"] },
  { name: "Magma Dungeon", maps: ["mag_dun01", "mag_dun02"] },
  { name: "Orc Dungeon", maps: ["orcsdun01", "orcsdun02"] },
  { name: "Prontera Culvert", maps: ["prt_sewb1", "prt_sewb2", "prt_sewb3", "prt_sewb4"] },
  { name: "Payon Cave", maps: ["pay_dun00", "pay_dun01", "pay_dun02", "pay_dun03", "pay_dun04"] },
  { name: "Pyramid", maps: ["moc_pryd01", "moc_pryd02", "moc_pryd03", "moc_pryd04", "moc_pryd05", "moc_pryd06"] },
  { name: "Sphinx", maps: ["in_sphinx1", "in_sphinx2", "in_sphinx3", "in_sphinx4", "in_sphinx5"] },
  { name: "Sunken Ship", maps: ["treasure01", "treasure02"] },
  { name: "Toy Factory", maps: ["xmas_dun01", "xmas_dun02"] },
  { name: "Turtle Island", maps: ["tur_dun02", "tur_dun03", "tur_dun04", "tur_dun05"] },
  { name: "Undersea Tunnel", maps: ["iz_dun00", "iz_dun01", "iz_dun02", "iz_dun03", "iz_dun04"] },
  { name: "Juno Fields", maps: ["yuno_fild05", "yuno_fild06", "yuno_fild07", "yuno_fild08", "yuno_fild09", "yuno_fild11", "yuno_fild12"] },
  { name: "Amatsu", maps: ["ama_fild01", "ama_dun01", "ama_dun02", "ama_dun03"] },
  { name: "Gonryun", maps: ["gon_dun01", "gon_dun02", "gon_dun03"] },
  { name: "Louyang", maps: ["lou_dun01", "lou_dun02", "lou_dun03"] },
  { name: "Ayothaya", maps: ["ayo_dun01", "ayo_dun02"] },
];

/** Spawn maps never shown on the world map (job tests, PvP, novice grounds). */
export const WORLD_SKIP = /^(job_|pvp_|new_\d)/;

export const worldMapNames = (): string[] => [...WORLD_TILES.map((t) => t[0]), ...WORLD_GROUPS.flatMap((g) => g.maps)];
