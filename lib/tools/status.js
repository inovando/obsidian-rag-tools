const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { REFERENCES_DIR } = require('../paths');

function parseMarkdownFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  let frontmatter = {};
  let bodyStart = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
    if (end > 0) {
      try { frontmatter = yaml.load(lines.slice(1, end).join('\n')) || {}; } catch { frontmatter = {}; }
      bodyStart = end + 1;
    }
  }
  return { raw, frontmatter, body: lines.slice(bodyStart).join('\n').trim(), lines: lines.slice(bodyStart) };
}

function extractCanonicalStatusLink(markdown) {
  const links = [...markdown.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)]
    .map(match => match[1].trim())
    .filter(link => /(^|\/)(estado-do-projeto|project-status|status)(\.md)?$/i.test(link));
  return [...new Set(links)];
}

function resolveStatusPath(projectDir, link) {
  const clean = link.replace(/\\/g, '/').replace(/\.md$/i, '');
  if (path.isAbsolute(clean) || clean.split('/').includes('..')) return null;
  const base = clean.includes('/') ? path.resolve(projectDir, clean) : path.resolve(projectDir, `${clean}.md`);
  const relative = path.relative(projectDir, base);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return base;
}

function pickSummary(body) {
  const lines = body.split(/\r?\n/);
  let active = false;
  let activeLevel = 0;
  let fence = null;
  const selected = [];
  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1][0];
      else if (fenceMatch[1][0] === fence) fence = null;
    }
    if (!fence) {
      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        const level = heading[1].length;
        const title = heading[2].trim();
        if (active && level <= activeLevel) break;
        if (!active && /^(estado verificado|evid[eê]ncia|estado atual|status)(\b|\s*[—:-])/i.test(title)) {
          active = true;
          activeLevel = level;
        }
      }
    }
    if (active) selected.push(line);
  }
  return (selected.length ? selected : lines.slice(0, 12)).join('\n').trim();
}

function handleGetProjectStatus(args = {}) {
  const project = String(args.project || '').trim().replace(/^proj-/i, '');
  if (!project || !/^[a-z0-9_-]+$/i.test(project)) {
    return { success: false, error: 'project is required and must be a project slug.' };
  }

  const projectDir = path.resolve(REFERENCES_DIR, `proj-${project}`);
  const anchorPath = path.join(projectDir, '_project.md');
  if (!fs.existsSync(anchorPath)) return { success: false, error: `Project anchor not found: proj-${project}/_project.md` };

  const anchor = parseMarkdownFile(anchorPath);
  let statusRef = typeof anchor.frontmatter.status_note === 'string' ? [anchor.frontmatter.status_note] : [];
  if (statusRef.length === 0) statusRef = extractCanonicalStatusLink(anchor.body);
  if (statusRef.length !== 1) {
    return {
      success: false,
      error: statusRef.length === 0 ? 'The project anchor does not name one canonical status note.' : 'The project anchor names multiple possible status notes.',
      candidates: statusRef
    };
  }

  const statusPath = resolveStatusPath(projectDir, statusRef[0]);
  if (!statusPath || !fs.existsSync(statusPath) || !fs.statSync(statusPath).isFile()) {
    return { success: false, error: 'The canonical status note linked by the project anchor could not be found.', statusRef: statusRef[0] };
  }

  const status = parseMarkdownFile(statusPath);
  const lastUpdated = status.frontmatter.last_updated || null;
  const statusRelativePath = path.relative(REFERENCES_DIR, statusPath).split(path.sep).join('/');
  const anchorRelativePath = path.relative(REFERENCES_DIR, anchorPath).split(path.sep).join('/');
  return {
    success: true,
    project,
    status: pickSummary(status.body),
    provenance: {
      canonicalBy: anchorRelativePath,
      source: statusRelativePath,
      lastUpdated,
      verifiedByReviewer: status.frontmatter.verified_by_reviewer === true
    },
    limitation: 'A data de atualização informa quando a nota foi editada; sozinha, não confirma que o status foi revalidado.'
  };
}

module.exports = { handleGetProjectStatus };
