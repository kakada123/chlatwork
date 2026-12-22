import { build } from "esbuild";
await build({
  entryPoints: ["src/main.ts", "src/preload.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  outExtension: { ".js": ".cjs" },
  external: ["electron"],
});
import { copyFileSync } from "node:fs";
for (const [from, to] of [
  ["migrations/001.sql", "001.sql"],
  ["migrations/002.sql", "002.sql"],
  ["migrations/003.sql", "003.sql"],
  ["../app/assets/fonts/GoogleSans[GRAD,opsz,wght].ttf", "google.ttf"],
  ["../app/assets/fonts/GoogleSans-OFL.txt", "GoogleSans-OFL.txt"],
  ["node_modules/@fontsource/noto-sans-khmer/LICENSE", "Noto-OFL.txt"],
  [
    "node_modules/@fontsource/noto-sans-khmer/files/noto-sans-khmer-khmer-600-normal.woff2",
    "khmer.woff2",
  ],
])
  copyFileSync(from, "dist/" + to);
import { deflateSync } from "node:zlib";
import { crc32 } from "node:zlib";
import { writeFileSync } from "node:fs";
const int = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
function chunk(key, data) {
  const raw = Buffer.concat([Buffer.from(key), data]);
  return Buffer.concat([int(data.length), raw, int(crc32(raw))]);
}
for (const scale of [1, 16]) {
  const pixels = [];
  for (let row = 0; row < 32 * scale; row++) {
    const y = Math.floor(row / scale);
    pixels.push(0);
    for (let col = 0; col < 32 * scale; col++) {
      const x = Math.floor(col / scale);
      pixels.push(
        ...(x > 5 &&
        x < 26 &&
        ((y >= 7 && y < 12) ||
          (y >= 15 && y < 18) ||
          (y >= 21 && y < 24 && x < 20))
          ? [255, 255, 255, 255]
          : [13, 126, 111, 255]),
      );
    }
  }
  writeFileSync(
    scale === 1 ? "dist/tray.png" : "dist/icon.png",
    Buffer.concat([
      Buffer.from("89504e470d0a1a0a", "hex"),
      chunk(
        "IHDR",
        Buffer.concat([
          int(32 * scale),
          int(32 * scale),
          Buffer.from([8, 6, 0, 0, 0]),
        ]),
      ),
      chunk("IDAT", deflateSync(Buffer.from(pixels))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
