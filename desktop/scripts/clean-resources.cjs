// Only touch the packaged copies. Keep artwork pixels intact; exclude prompt and seed metadata.
const fs = require('node:fs');
const path = require('node:path');

module.exports = async ({ appOutDir, electronPlatformName, packager }) => {
  const resources = electronPlatformName === 'darwin'
    ? path.join(appOutDir, `${packager.appInfo.productFilename}.app`, 'Contents', 'Resources')
    : path.join(appOutDir, 'resources');
  const assets = path.join(resources, 'gui', 'assets');
  const manifest = path.join(assets, 'sprites', 'manifest.json');
  const { version, characters } = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  for (const [id, { label, display_name, sprites }] of Object.entries(characters)) {
    characters[id] = { label, display_name, sprites };
  }
  fs.writeFileSync(manifest, JSON.stringify({ version, characters }, null, 2) + '\n');
  for (const name of fs.readdirSync(assets, { recursive: true })) {
    if (!name.endsWith('.png')) continue;
    const file = path.join(assets, name);
    const bytes = fs.readFileSync(file);
    const chunks = [bytes.subarray(0, 8)];
    for (let i = 8; i < bytes.length;) {
      const end = i + 12 + bytes.readUInt32BE(i);
      if (end > bytes.length) throw new Error(`Invalid PNG: ${name}`);
      const type = bytes.toString('ascii', i + 4, i + 8);
      if (!['tEXt', 'iTXt', 'zTXt', 'eXIf'].includes(type)) chunks.push(bytes.subarray(i, end));
      i = end;
    }
    fs.writeFileSync(file, Buffer.concat(chunks));
  }
};
