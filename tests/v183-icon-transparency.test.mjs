import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url));
const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");

test("Client Compass and EVO Brain have separate icons and install identities", () => {
  const apps = [
    ["client-compass", "src/app/layout.tsx", "/"],
    ["evo-brain", "src/app/evo-brain/layout.tsx", "/evo-brain/"],
  ];

  for (const [name, layoutPath, scope] of apps) {
    const layout = read(layoutPath).toString();
    assert.ok(layout.includes(`/${name}.ico?`));
    assert.ok(layout.includes(`/${name}-icon.png?`));
    assert.ok(layout.includes(`/${name}.webmanifest?`));

    const manifest = JSON.parse(read(`public/${name}.webmanifest`));
    assert.equal(manifest.id, scope);
    assert.equal(manifest.scope, scope);
    assert.equal(manifest.start_url, scope);
    assert.deepEqual(manifest.icons.map(icon => icon.sizes), ["192x192", "512x512"]);

    for (const [filePath, size] of [
      [`public/${name}-icon.png`, 180],
      ...manifest.icons.map(icon => [`public${icon.src.split("?")[0]}`, parseInt(icon.sizes, 10)]),
    ]) {
      const png = read(filePath);
      assert.deepEqual(png.subarray(0, 8), pngSignature);
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
      assert.equal(png[25], 6, "PNG includes an alpha channel");
    }

    const ico = read(`public/${name}.ico`);
    assert.equal(ico.readUInt16LE(2), 1);
    const frames = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
      const entry = 6 + i * 16;
      const offset = ico.readUInt32LE(entry + 12);
      assert.deepEqual(ico.subarray(offset, offset + 8), pngSignature);
      assert.equal(ico[offset + 25], 6, "ICO frame includes an alpha channel");
      return ico[entry] || 256;
    });
    assert.deepEqual(frames, [16, 32, 48, 64, 128, 256]);
  }

  assert.notDeepEqual(read("public/client-compass.ico"), read("public/evo-brain.ico"));
  assert.deepEqual(read("public/favicon.ico"), read("public/client-compass.ico"));
});
