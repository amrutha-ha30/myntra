import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.cwd(), "public/products");
fs.mkdirSync(outDir, { recursive: true });

// Read products cleanly from prisma/seed-data.ts using dynamic import via tsx or simple parser.
// Run with: npx tsx scripts/generate-product-images.mjs
import { SEED_PRODUCTS } from "../prisma/seed-data.ts";

function patternOverlay(pattern, accent, id) {
  switch (pattern) {
    case "STRIPE":
      return `
        <pattern id="pat-${id}" width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill="transparent"/>
          <line x1="0" y1="0" x2="0" y2="14" stroke="${accent}" stroke-width="2.5" opacity="0.65"/>
        </pattern>`;
    case "CHECK":
      return `
        <pattern id="pat-${id}" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0V22" fill="none" stroke="${accent}" stroke-width="2" opacity="0.45"/>
          <path d="M11 0V22M0 11H22" fill="none" stroke="${accent}" stroke-width="0.9" opacity="0.28"/>
        </pattern>`;
    case "PRINT":
      return `
        <pattern id="pat-${id}" width="32" height="32" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="10" r="3" fill="${accent}" opacity="0.35"/>
          <ellipse cx="22" cy="22" rx="4.5" ry="2.2" transform="rotate(-25 22 22)" fill="${accent}" opacity="0.38"/>
          <circle cx="24" cy="7" r="1.5" fill="${accent}" opacity="0.25"/>
        </pattern>`;
    case "EMBROIDERED":
      return `
        <pattern id="pat-${id}" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M12 4L14 12L12 20L10 12Z" fill="${accent}" opacity="0.32"/>
          <circle cx="12" cy="12" r="1.8" fill="${accent}" opacity="0.5"/>
        </pattern>`;
    case "TEXTURED":
      return `
        <pattern id="pat-${id}" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="4" height="4" fill="${accent}" opacity="0.12"/>
          <rect x="4" y="4" width="4" height="4" fill="${accent}" opacity="0.12"/>
        </pattern>`;
    default:
      return "";
  }
}

function isDark(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 120;
}

function silhouettePath(kind, fill, accent, patId, stroke) {
  const patFill = patId ? `url(#${patId})` : "none";
  switch (kind) {
    case "shirt":
      return `
        <g transform="translate(100,82)">
          <path d="M135 28 L92 14 L32 62 L58 108 L90 88 L90 342 L310 342 L310 88 L342 108 L368 62 L308 14 L265 28 C250 56 150 56 135 28 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M135 28 L92 14 L32 62 L58 108 L90 88 L90 342 L310 342 L310 88 L342 108 L368 62 L308 14 L265 28 C250 56 150 56 135 28 Z" fill="${patFill}"/>` : ""}
          <!-- Collar -->
          <path d="M135 28 L175 68 L200 44 L225 68 L265 28" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <!-- Placket -->
          <line x1="200" y1="46" x2="200" y2="342" stroke="${stroke}" stroke-width="2" opacity="0.55"/>
          <circle cx="200" cy="100" r="3" fill="${accent}" opacity="0.8"/>
          <circle cx="200" cy="148" r="3" fill="${accent}" opacity="0.8"/>
          <circle cx="200" cy="196" r="3" fill="${accent}" opacity="0.8"/>
          <circle cx="200" cy="244" r="3" fill="${accent}" opacity="0.8"/>
          <circle cx="200" cy="292" r="3" fill="${accent}" opacity="0.8"/>
          <!-- Pocket -->
          <path d="M235 128 H282 V168 C282 174 274 180 258.5 180 C243 180 235 174 235 168 Z" fill="none" stroke="${stroke}" stroke-width="1.5" opacity="0.45"/>
          <!-- Sleeve cuffs -->
          <line x1="40" y1="74" x2="66" y2="102" stroke="${stroke}" stroke-width="1.5" opacity="0.35"/>
          <line x1="360" y1="74" x2="334" y2="102" stroke="${stroke}" stroke-width="1.5" opacity="0.35"/>
        </g>`;
    case "tee":
      return `
        <g transform="translate(100,98)">
          <path d="M142 20 L88 26 L26 86 L62 128 L96 104 L96 318 L304 318 L304 104 L338 128 L374 86 L312 26 L258 20 C244 52 156 52 142 20 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M142 20 L88 26 L26 86 L62 128 L96 104 L96 318 L304 318 L304 104 L338 128 L374 86 L312 26 L258 20 C244 52 156 52 142 20 Z" fill="${patFill}"/>` : ""}
          <path d="M142 20 C158 58 242 58 258 20" fill="none" stroke="${stroke}" stroke-width="3" opacity="0.5"/>
          <line x1="96" y1="304" x2="304" y2="304" stroke="${stroke}" stroke-width="1.5" opacity="0.25"/>
        </g>`;
    case "kurta":
      return `
        <g transform="translate(100,68)">
          <path d="M150 26 L98 18 L36 72 L60 120 L92 98 L82 380 L190 380 L190 310 L210 310 L210 380 L318 380 L308 98 L340 120 L364 72 L302 18 L250 26 C235 46 165 46 150 26 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M150 26 L98 18 L36 72 L60 120 L92 98 L82 380 L190 380 L190 310 L210 310 L210 380 L318 380 L308 98 L340 120 L364 72 L302 18 L250 26 C235 46 165 46 150 26 Z" fill="${patFill}"/>` : ""}
          <!-- Mandarin collar & embroidered placket -->
          <rect x="186" y="24" width="28" height="145" rx="6" fill="none" stroke="${accent}" stroke-width="3"/>
          <line x1="200" y1="40" x2="200" y2="160" stroke="${stroke}" stroke-width="1.5" opacity="0.5"/>
          <circle cx="200" cy="70" r="3" fill="${accent}"/>
          <circle cx="200" cy="105" r="3" fill="${accent}"/>
          <circle cx="200" cy="140" r="3" fill="${accent}"/>
          <!-- Hem accent -->
          <line x1="86" y1="364" x2="188" y2="364" stroke="${accent}" stroke-width="3" opacity="0.6"/>
          <line x1="212" y1="364" x2="314" y2="364" stroke="${accent}" stroke-width="3" opacity="0.6"/>
        </g>`;
    case "trousers":
      return `
        <g transform="translate(100,68)">
          <path d="M108 20 H292 L304 388 H216 L200 135 L184 388 H96 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M108 20 H292 L304 388 H216 L200 135 L184 388 H96 Z" fill="${patFill}"/>` : ""}
          <!-- Waistband -->
          <path d="M108 50 H292" stroke="${stroke}" stroke-width="2" opacity="0.5"/>
          <rect x="132" y="24" width="8" height="22" rx="2" fill="${stroke}" opacity="0.35"/>
          <rect x="196" y="24" width="8" height="22" rx="2" fill="${stroke}" opacity="0.35"/>
          <rect x="260" y="24" width="8" height="22" rx="2" fill="${stroke}" opacity="0.35"/>
          <circle cx="200" cy="35" r="4" fill="${accent}"/>
          <!-- Pleats / crease lines -->
          <line x1="146" y1="70" x2="140" y2="375" stroke="${stroke}" stroke-width="1.3" opacity="0.22"/>
          <line x1="254" y1="70" x2="260" y2="375" stroke="${stroke}" stroke-width="1.3" opacity="0.22"/>
          <!-- Side pocket slashes -->
          <path d="M108 62 Q132 82 126 112" fill="none" stroke="${stroke}" stroke-width="1.8" opacity="0.45"/>
          <path d="M292 62 Q268 82 274 112" fill="none" stroke="${stroke}" stroke-width="1.8" opacity="0.45"/>
        </g>`;
    case "shoe":
      return `
        <g transform="translate(82,165)">
          <path d="M62 120 L108 66 C132 90 176 92 216 62 L248 92 C292 106 346 110 374 134 C386 144 388 164 374 176 H66 C48 176 46 144 62 120 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M62 120 L108 66 C132 90 176 92 216 62 L248 92 C292 106 346 110 374 134 C386 144 388 164 374 176 H66 C48 176 46 144 62 120 Z" fill="${patFill}"/>` : ""}
          <!-- Sole -->
          <path d="M58 176 H380 C384 188 378 198 366 198 H68 C54 198 50 186 58 176 Z" fill="${accent}" opacity="0.85" stroke="${stroke}" stroke-width="1.8"/>
          <!-- Stitching & detail -->
          <path d="M126 118 Q186 140 250 106" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.7"/>
          <path d="M66 158 H372" stroke="${stroke}" stroke-width="1.5" opacity="0.25"/>
        </g>`;
    case "watch":
      return `
        <g transform="translate(150,90)">
          <rect x="115" y="18" width="70" height="115" rx="8" fill="${accent}" stroke="${stroke}" stroke-width="2"/>
          <rect x="115" y="230" width="70" height="115" rx="8" fill="${accent}" stroke="${stroke}" stroke-width="2"/>
          <circle cx="150" cy="182" r="82" fill="${fill}" stroke="${stroke}" stroke-width="5"/>
          <circle cx="150" cy="182" r="68" fill="#FFFFFF" opacity="0.92" stroke="${stroke}" stroke-width="1.5"/>
          <line x1="150" y1="182" x2="150" y2="132" stroke="#1E1F24" stroke-width="4" stroke-linecap="round"/>
          <line x1="150" y1="182" x2="192" y2="196" stroke="#1E1F24" stroke-width="3" stroke-linecap="round"/>
          <circle cx="150" cy="182" r="5" fill="#FF3F6C"/>
          <rect x="231" y="172" width="12" height="20" rx="3" fill="${stroke}"/>
        </g>`;
    case "belt":
      return `
        <g transform="translate(95,120)">
          <ellipse cx="205" cy="145" rx="158" ry="86" fill="none" stroke="${fill}" stroke-width="34"/>
          <ellipse cx="205" cy="145" rx="158" ry="86" fill="none" stroke="${stroke}" stroke-width="2" opacity="0.4"/>
          <rect x="44" y="122" width="58" height="46" rx="6" fill="#C4C7CE" stroke="${stroke}" stroke-width="2.5"/>
          <rect x="54" y="131" width="38" height="28" rx="3" fill="#F8F5F0" stroke="${stroke}" stroke-width="1.8"/>
          <line x1="72" y1="145" x2="98" y2="145" stroke="${stroke}" stroke-width="3" stroke-linecap="round"/>
          <circle cx="315" cy="145" r="4" fill="${accent}"/>
          <circle cx="334" cy="145" r="4" fill="${accent}"/>
          <circle cx="352" cy="145" r="4" fill="${accent}"/>
        </g>`;
    case "scarf":
      return `
        <g transform="translate(115,96)">
          <path d="M90 36 H276 L296 318 L228 292 L182 328 L128 296 L70 318 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M90 36 H276 L296 318 L228 292 L182 328 L128 296 L70 318 Z" fill="${patFill}"/>` : ""}
          <path d="M96 54 H270 M80 288 H286" stroke="${accent}" stroke-width="5" opacity="0.75"/>
          <rect x="115" y="110" width="136" height="115" rx="10" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="6 5" opacity="0.65"/>
        </g>`;
    case "glasses":
      return `
        <g transform="translate(90,185)">
          <path d="M40 50 Q42 18 110 18 Q182 18 184 52 Q184 114 114 114 Q42 114 40 50 Z" fill="${fill}" fill-opacity="0.78" stroke="${stroke}" stroke-width="10"/>
          <path d="M236 50 Q238 18 306 18 Q378 18 380 52 Q380 114 310 114 Q238 114 236 50 Z" fill="${fill}" fill-opacity="0.78" stroke="${stroke}" stroke-width="10"/>
          <path d="M182 44 Q210 26 238 44" fill="none" stroke="${stroke}" stroke-width="10" stroke-linecap="round"/>
          <path d="M64 38 L108 82" stroke="#FFFFFF" stroke-width="6" opacity="0.28" stroke-linecap="round"/>
          <path d="M262 38 L306 82" stroke="#FFFFFF" stroke-width="6" opacity="0.28" stroke-linecap="round"/>
        </g>`;
    case "bag":
    default:
      return `
        <g transform="translate(115,96)">
          <path d="M126 112 C126 42 244 42 244 112" fill="none" stroke="${accent}" stroke-width="16" stroke-linecap="round"/>
          <path d="M64 112 H306 L326 336 C326 350 314 362 298 362 H72 C56 362 44 350 44 336 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          ${patId ? `<path d="M64 112 H306 L326 336 C326 350 314 362 298 362 H72 C56 362 44 350 44 336 Z" fill="${patFill}"/>` : ""}
          <path d="M60 156 H310" stroke="${accent}" stroke-width="3" opacity="0.55"/>
          <rect x="165" y="140" width="40" height="32" rx="6" fill="${accent}" stroke="${stroke}" stroke-width="1.5"/>
          <circle cx="185" cy="156" r="4" fill="#F5F3EE"/>
        </g>`;
  }
}

for (const prod of SEED_PRODUCTS) {
  const accent = prod.accentHex ?? (isDark(prod.imageHex) ? "#E6E2DC" : "#383A40");
  const stroke = isDark(prod.imageHex) ? "#111216" : "#8A8479";
  const safeId = prod.slug.replace(/[^a-z0-9]/gi, "");
  const hasPattern = prod.pattern !== "SOLID";
  const patDef = hasPattern ? patternOverlay(prod.pattern, accent, safeId) : "";
  const patId = hasPattern ? `pat-${safeId}` : null;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720" role="img" aria-label="${prod.imageAlt.replace(/"/g, "&quot;")}">
  <defs>
    <linearGradient id="bg-${safeId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FAF8F5"/>
      <stop offset="100%" stop-color="#EFECE6"/>
    </linearGradient>
    <filter id="sh-${safeId}" x="-10%" y="-10%" width="120%" height="125%">
      <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#1A1A1A" flood-opacity="0.10"/>
    </filter>
    ${patDef}
  </defs>
  <rect width="600" height="720" fill="url(#bg-${safeId})"/>
  <ellipse cx="300" cy="548" rx="165" ry="22" fill="#000000" opacity="0.06"/>
  <g filter="url(#sh-${safeId})">
    ${silhouettePath(prod.silhouette, prod.imageHex, accent, patId, stroke)}
  </g>
  <text x="36" y="646" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" letter-spacing="1.4" fill="#6F6A63">${prod.brand.toUpperCase()}</text>
  <text x="36" y="676" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="500" fill="#232220">${prod.primaryColor} · ${prod.pattern[0] + prod.pattern.slice(1).toLowerCase()}</text>
</svg>`;

  fs.writeFileSync(path.join(outDir, `${prod.slug}.svg`), svg, "utf8");
}

// Placeholder SVG for image fallback
fs.writeFileSync(
  path.join(outDir, "placeholder.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 720">
    <rect width="600" height="720" fill="#F4F1EC"/>
    <rect x="200" y="250" width="200" height="220" rx="18" fill="#E6E0D8"/>
    <text x="300" y="520" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" fill="#6F6A63">FitTogether Product</text>
  </svg>`,
  "utf8",
);

console.log(`Generated ${SEED_PRODUCTS.length + 1} local product SVGs in public/products/`);
