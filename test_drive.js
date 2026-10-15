const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { generateSyncScript } = require('./bin/drive');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'obsidian-rag-drive-'));

try {
  generateSyncScript(root);
  const syncScript = fs.readFileSync(path.join(root, 'sync-gdrive.sh'), 'utf8');
  assert.match(syncScript, /rclone bisync/);
  assert.doesNotMatch(syncScript, /--resync(?:\s|\\)|-mode/,
    'the recurring sync must not request a resync or resync mode');

  const guide = fs.readFileSync(path.join(__dirname, 'docs', 'GOOGLE_DRIVE_RCLONE_GUIDE.md'), 'utf8');
  assert.match(guide, /--resync(?:\s|\\)/,
    'the initial bisync instructions must explicitly resync once');
  assert.doesNotMatch(guide, /--resync-mode\s+touch/);
  console.log('Drive sync script and first-run instructions passed.');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
