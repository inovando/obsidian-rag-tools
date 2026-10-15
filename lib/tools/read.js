const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { recordQuery } = require('../metrics');
const { REFERENCES_DIR } = require('../paths');
const { normalizeRelPath } = require('../rag/vectorStore');

const HISTORY_START = '<!-- obsidian-rag:history:start -->';
const HISTORY_END = '<!-- obsidian-rag:history:end -->';

function resolveVaultPath(filePath) {
  const normalized = normalizeRelPath(filePath);
  const vaultRoot = path.resolve(REFERENCES_DIR, '..');
  const candidates = [path.resolve(REFERENCES_DIR, normalized), path.resolve(vaultRoot, filePath)];
  const fullPath = candidates.find(candidate => {
    const relative = path.relative(vaultRoot, candidate);
    return !relative.startsWith('..') && !path.isAbsolute(relative) && fs.existsSync(candidate);
  });
  return { fullPath, cleanRel: normalized };
}

function splitFrontmatter(raw) {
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
  return { frontmatter, lines: lines.slice(bodyStart), bodyStart };
}

function findHeadings(lines) {
  const headings = [];
  let fenceChar = null;
  let fenceLength = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const fence = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (!fenceChar) {
        fenceChar = fence[1][0];
        fenceLength = fence[1].length;
      } else if (fence[1][0] === fenceChar && fence[1].length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }
    if (fenceChar) continue;

    const atx = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (atx) {
      headings.push({ line: index, level: atx[1].length, text: atx[2].trim() });
      continue;
    }
    if (index > 0 && line.trim() && /^\s{0,3}(=+|-+)\s*$/.test(line)) {
      const previous = lines[index - 1].trim();
      if (previous && !/^\s{0,3}(?:[-*_]\s*){3,}$/.test(previous)) {
        headings.push({ line: index - 1, level: line.includes('=') ? 1 : 2, text: previous });
      }
    }
  }
  return headings;
}

function normalizeHeading(value) {
  return String(value).trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function extractSection(lines, headings, targetHeading) {
  const target = normalizeHeading(targetHeading);
  const index = headings.findIndex(heading => normalizeHeading(heading.text) === target);
  if (index < 0) return null;
  const selected = headings[index];
  const next = headings.slice(index + 1).find(heading => heading.level <= selected.level);
  return lines.slice(selected.line, next ? next.line : lines.length).join('\n').trim();
}

function removeHistorySections(content) {
  const marker = new RegExp(`${HISTORY_START}[\\s\\S]*?${HISTORY_END}`, 'g');
  return content.replace(marker, '[Seção histórica omitida; use excludeHistory=false para incluí-la.]');
}

function removeCodeBlocks(content) {
  return content.replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\s*\1\s*$/gm, '[Bloco de código omitido; use includeCode=true para incluí-lo.]');
}

function handleReadNote(args = {}) {
  const startTime = Date.now();
  const { filePath, heading, startLine, endLine, summaryOnly, outline } = args;
  if (!filePath || typeof filePath !== 'string') {
    return { success: false, error: 'filePath is required and must be a string.' };
  }
  if ([heading, summaryOnly, outline].filter(Boolean).length > 1 || ((startLine || endLine) && (heading || summaryOnly || outline))) {
    return { success: false, error: 'Choose one reading mode: heading, line range, summary, or outline.' };
  }

  const { fullPath, cleanRel } = resolveVaultPath(filePath);
  if (!fullPath) return { success: false, error: `Note not found inside the vault: ${filePath}` };
  if (!fs.statSync(fullPath).isFile()) return { success: false, error: `Path is not a note file: ${filePath}` };

  const raw = fs.readFileSync(fullPath, 'utf8');
  const { frontmatter, lines } = splitFrontmatter(raw);
  const headings = findHeadings(lines);
  let content = lines.join('\n').trim();
  let filterApplied = 'full';
  let sections;

  if (outline) {
    sections = headings.slice(0, 80).map(item => ({ level: item.level, heading: item.text, line: item.line + 1 }));
    content = sections.map(item => `${'#'.repeat(item.level)} ${item.heading} (line ${item.line})`).join('\n') || 'No headings found.';
    filterApplied = 'outline';
  } else if (summaryOnly) {
    content = headings.slice(0, 80).map(item => `${'#'.repeat(item.level)} ${item.text}`).join('\n') || 'No headings found.';
    filterApplied = 'summary';
  } else if (heading) {
    content = extractSection(lines, headings, heading);
    if (content === null) {
      return {
        success: false,
        error: `Heading not found: ${heading}`,
        code: 'HEADING_NOT_FOUND',
        availableHeadings: headings.slice(0, 80).map(item => item.text)
      };
    }
    filterApplied = `heading:${heading}`;
  } else if (startLine !== undefined || endLine !== undefined) {
    const start = Number.isInteger(startLine) ? Math.max(1, startLine) : 1;
    const end = Number.isInteger(endLine) ? Math.min(lines.length, endLine) : lines.length;
    if (end < start) return { success: false, error: 'endLine must be greater than or equal to startLine.' };
    content = lines.slice(start - 1, end).join('\n');
    filterApplied = `lines:${start}-${end}`;
  }

  if (args.excludeHistory === true) content = removeHistorySections(content);
  if (args.includeCode === false) content = removeCodeBlocks(content);

  const partialRead = filterApplied !== 'full';
  const includeMetadata = typeof args.includeMetadata === 'boolean'
    ? args.includeMetadata
    : !partialRead;

  const latency = Date.now() - startTime;
  recordQuery(latency, 1, Math.ceil(content.length / 4));
  return {
    success: true,
    filePath: cleanRel,
    frontmatter,
    includeMetadata,
    content,
    filterApplied,
    lineCount: raw.split(/\r?\n/).length,
    characterCount: raw.length,
    sections
  };
}

module.exports = { handleReadNote, findHeadings, extractSection };
