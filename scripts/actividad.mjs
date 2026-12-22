// Genera assets/actividad.svg: la gráfica de contribuciones del perfil, con las cifras
// oficiales de GitHub (API GraphQL), y el resumen de actividad.
// El API no da el reparto oficial de commits, PR y revisiones cuando el trabajo está en
// repos privados, así que esos porcentajes se leen de actividad.json: cópialos de tu
// perfil (Activity overview) cuando quieras actualizarlos. Sin dependencias.
// Uso: GH_TOKEN=... GH_USER=lozavajuandev node scripts/actividad.mjs [salida.svg]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const token = process.env.GH_TOKEN;
const login = process.env.GH_USER ?? "lozavajuandev";
const salida = process.argv[2] ?? "assets/actividad.svg";
if (!token) throw new Error("Falta GH_TOKEN");

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel weekday } }
      }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "perfil-actividad" },
  body: JSON.stringify({ query, variables: { login } }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
const c = json.data.user.contributionsCollection;
const cal = c.contributionCalendar;

// ---------- Medidas ----------
const CELDA = 11, PASO = 14, IZQ = 40, ARRIBA_GRILLA = 62;
const semanas = cal.weeks;
const ancho = IZQ + semanas.length * PASO + 24;
const finGrilla = ARRIBA_GRILLA + 7 * PASO;
const yLeyenda = finGrilla + 22;
const yDivisor = yLeyenda + 18;
const alto = yDivisor + 285;

const fmt = (n) => n.toLocaleString("es-CO");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const NIVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

// ---------- Grilla ----------
let celdas = "";
let meses = "";
let ultimoMes = -1, ultimaCol = -10;
semanas.forEach((s, col) => {
  const x = IZQ + col * PASO;
  const primerDia = s.contributionDays[0];
  const mes = Number(primerDia.date.slice(5, 7)) - 1;
  if (mes !== ultimoMes) {
    if (col - ultimaCol >= 2) {
      meses += `<text x="${x}" y="${ARRIBA_GRILLA - 8}" class="t s">${MESES[mes]}</text>`;
      ultimaCol = col;
    }
    ultimoMes = mes;
  }
  for (const d of s.contributionDays) {
    const y = ARRIBA_GRILLA + d.weekday * PASO;
    const n = NIVEL[d.contributionLevel] ?? 0;
    const titulo = `${d.contributionCount} contribuciones el ${d.date}`;
    celdas += `<rect x="${x}" y="${y}" width="${CELDA}" height="${CELDA}" rx="2" class="l${n}"><title>${titulo}</title></rect>`;
  }
});
const dias = [["Lun", 1], ["Mié", 3], ["Vie", 5]]
  .map(([t, i]) => `<text x="${IZQ - 8}" y="${ARRIBA_GRILLA + i * PASO + 9}" class="t s" text-anchor="end">${t}</text>`)
  .join("");

const xLeyenda = ancho - 24 - 5 * PASO - 40;
const leyenda =
  `<text x="${xLeyenda - 8}" y="${yLeyenda + 9}" class="t s" text-anchor="end">Menos</text>` +
  [0, 1, 2, 3, 4].map((n) => `<rect x="${xLeyenda + n * PASO}" y="${yLeyenda}" width="${CELDA}" height="${CELDA}" rx="2" class="l${n}"/>`).join("") +
  `<text x="${xLeyenda + 5 * PASO + 4}" y="${yLeyenda + 9}" class="t s">Más</text>`;

// ---------- Resumen de actividad (radar) ----------
const pct = JSON.parse(readFileSync(process.env.ACTIVIDAD ?? "actividad.json", "utf8"));
const maxPct = Math.max(...Object.values(pct), 1);

const cx = ancho * 0.72, cy = yDivisor + 140, R = 80;
const r = (k) => (pct[k] / maxPct) * R;
const pts = {
  revision: [cx, cy - r("revision")],
  issues: [cx + r("issues"), cy],
  prs: [cx, cy + r("prs")],
  commits: [cx - r("commits"), cy],
};
const poligono = ["revision", "issues", "prs", "commits"].map((k) => pts[k].join(",")).join(" ");
const puntos = Object.entries(pts)
  .filter(([k]) => pct[k] > 0)
  .map(([, [x, y]]) => `<circle cx="${x}" cy="${y}" r="3.5" class="punto"/>`)
  .join("");
const etiqueta = (k, nombre, x, y, anchor) =>
  pct[k] > 0
    ? `<text x="${x}" y="${y}" class="t s" text-anchor="${anchor}">${pct[k]}%</text><text x="${x}" y="${y + 15}" class="t s" text-anchor="${anchor}">${nombre}</text>`
    : `<text x="${x}" y="${y + 15}" class="t s" text-anchor="${anchor}">${nombre}</text>`;

const radar = `
  <line x1="${cx - R - 8}" y1="${cy}" x2="${cx + R + 8}" y2="${cy}" class="eje"/>
  <line x1="${cx}" y1="${cy - R - 8}" x2="${cx}" y2="${cy + R + 8}" class="eje"/>
  <polygon points="${poligono}" class="area"/>
  ${puntos}
  ${etiqueta("revision", "Revisión de código", cx, cy - R - 38, "middle")}
  ${etiqueta("issues", "Issues", cx + R + 16, cy - 12, "start")}
  ${etiqueta("prs", "Pull requests", cx, cy + R + 20, "middle")}
  ${etiqueta("commits", "Commits", cx - R - 16, cy - 12, "end")}`;

const xTexto = 20, yTexto = yDivisor + 40;
const filas = [
  [`${pct.commits}%`, "commits"],
  [`${pct.prs}%`, "pull requests"],
  [`${pct.revision}%`, "revisión de código"],
  [`${pct.issues}%`, "issues"],
];
const resumen =
  `<text x="${xTexto}" y="${yTexto}" class="t m">Resumen de actividad</text>` +
  filas
    .map(([n, t], i) => `<text x="${xTexto}" y="${yTexto + 40 + i * 30}" class="t"><tspan class="n">${n}</tspan> ${t}</text>`)
    .join("") +
  `<line x1="${ancho * 0.44}" y1="${yDivisor + 20}" x2="${ancho * 0.44}" y2="${alto - 20}" class="div"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${fmt(cal.totalContributions)} contribuciones en el último año">
<style>
  :root { --fondo:#ffffff; --borde:#d0d7de; --texto:#1f2328; --suave:#59636e; --eje:#1a7f37;
          --l0:#ebedf0; --l1:#9be9a8; --l2:#40c463; --l3:#30a14e; --l4:#216e39; --area:rgba(64,196,99,.45); }
  @media (prefers-color-scheme: dark) {
    :root { --fondo:#0d1117; --borde:#3d444d; --texto:#f0f6fc; --suave:#9198a1; --eje:#26a641;
            --l0:#151b23; --l1:#033a16; --l2:#196c2e; --l3:#2ea043; --l4:#56d364; --area:rgba(46,160,67,.45); }
  }
  .t { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; fill: var(--texto); font-size: 14px; }
  .s { font-size: 12px; } .m { font-size: 16px; font-weight: 600; } .g { font-size: 18px; }
  .n { font-weight: 600; }
  .l0{fill:var(--l0)} .l1{fill:var(--l1)} .l2{fill:var(--l2)} .l3{fill:var(--l3)} .l4{fill:var(--l4)}
  rect[class^="l"] { stroke: rgba(27,31,35,.06); }
  .eje { stroke: var(--eje); stroke-width: 2; }
  .area { fill: var(--area); stroke: var(--eje); stroke-width: 1.5; }
  .punto { fill: var(--fondo); stroke: var(--eje); stroke-width: 2; }
  .caja { fill: var(--fondo); stroke: var(--borde); }
  .div { stroke: var(--borde); }
</style>
<rect x="0.5" y="0.5" width="${ancho - 1}" height="${alto - 1}" rx="8" class="caja"/>
<text x="20" y="30" class="t g">${fmt(cal.totalContributions)} contribuciones en el último año</text>
${meses}${dias}${celdas}${leyenda}
<line x1="0" y1="${yDivisor}" x2="${ancho}" y2="${yDivisor}" class="div"/>
${resumen}${radar}
</svg>
`;

mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, svg);
console.log(`OK ${salida}: ${cal.totalContributions} contribuciones;`, pct);
