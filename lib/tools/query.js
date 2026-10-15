const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { recordQuery } = require('../metrics');
const { REFERENCES_DIR } = require('../paths');
const { searchVectorStore, normalizeRelPath } = require('../rag/vectorStore');

const STOPWORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'com', 'em', 'no', 'na', 'nos', 'nas',
  'a', 'o', 'as', 'os', 'e', 'ou', 'para', 'por', 'que', 'como', 'um', 'uma',
  'uns', 'umas', 'se', 'seu', 'sua', 'seus', 'suas', 'mais', 'menos',
  'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'of'
]);

function getAllNotes() {
  const notes = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) {
        const content = fs.readFileSync(p, 'utf8');
        const relPath = normalizeRelPath(path.relative(REFERENCES_DIR, p));
        const fm = extractFrontmatter(content);
        if (fm && fm.topic) {
          notes.push({ filePath: relPath, content, frontmatter: fm, fullPath: p });
        }
      }
    }
  }
  walk(REFERENCES_DIR);
  return notes;
}

function extractFrontmatter(content) {
  const lines = content.split('\n');
  if (lines[0].trim() !== '---') return {};
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (end === -1) return {};
  try {
    return yaml.load(lines.slice(1, end).join('\n')) || {};
  } catch {
    return {};
  }
}

/**
 * Identifica se uma nota é uma Nota Âncora canônica do projeto.
 */
function isAnchorNote(note) {
  if (!note) return false;
  const relPath = normalizeRelPath(note.filePath || '');
  const basename = path.basename(relPath).toLowerCase();
  if (basename === '_project.md' || basename === '_anchor.md' || basename === 'overview.md') {
    return true;
  }
  const fm = note.frontmatter || {};
  if (fm.is_anchor === true) return true;
  const tags = (fm.tags || []).map(t => String(t).toLowerCase());
  if (tags.some(t => t === 'meta/project' || t === 'anchor')) return true;
  return false;
}

function normalizeTag(tag) {
  return String(tag || '').toLowerCase().trim().replace(/^proj-/, '');
}

function tagMatches(requestedTag, noteTag) {
  const requested = normalizeTag(requestedTag);
  const actual = normalizeTag(noteTag);
  return Boolean(requested && actual && (actual === requested || actual.startsWith(`${requested}/`)));
}

/**
 * Pré-filtro por tags, tópicos e escopo de projeto.
 */
function filterNotes(notes, tags, topic, project, updatedAfter, updatedBefore) {
  const hasTags = tags && Array.isArray(tags) && tags.length > 0;
  const hasTopic = topic && typeof topic === 'string' && topic.trim().length > 0;
  const hasProject = project && typeof project === 'string' && project.trim().length > 0;
  const minUpdated = updatedAfter ? new Date(updatedAfter).getTime() : null;
  const maxUpdated = updatedBefore ? new Date(updatedBefore).getTime() : null;

  if (!hasTags && !hasTopic && !hasProject && !minUpdated && !maxUpdated) return notes;

  const reqProjectBare = hasProject ? project.toLowerCase().trim().replace(/^proj-/, '') : null;

  return notes.filter(n => {
    const fm = n.frontmatter || {};
    const relPath = normalizeRelPath(n.filePath);
    const noteTags = (Array.isArray(fm.tags) ? fm.tags : []).filter(t => typeof t === 'string');
    const updatedAt = fm.last_updated ? new Date(fm.last_updated).getTime() : null;
    if (minUpdated && (!updatedAt || updatedAt < minUpdated)) return false;
    if (maxUpdated && (!updatedAt || updatedAt > maxUpdated)) return false;

    if (hasProject) {
      const projectTag = `proj-${reqProjectBare}`;
      const matchFolder = relPath.startsWith(`${projectTag}/`) ||
                          relPath.startsWith(`projects/${reqProjectBare}/`) ||
                          relPath.startsWith(`${reqProjectBare}/`);
      const matchTag = noteTags.some(t => {
        const normalized = t.toLowerCase().trim();
        return normalized === reqProjectBare || normalized === projectTag || normalized.startsWith(`${projectTag}/`);
      });
      if (!matchFolder && !matchTag) return false;
    }

    if (hasTags) {
      const hasMatchingTag = tags.some(reqTag => noteTags.some(noteTag => tagMatches(reqTag, noteTag)));
      if (!hasMatchingTag) return false;
    }

    if (hasTopic) {
      const noteTopic = (fm.topic || '').toLowerCase();
      const reqTopic = topic.toLowerCase().trim();
      if (!noteTopic.includes(reqTopic)) return false;
    }

    return true;
  });
}

/**
 * BM25 Keyword Scoring com suporte a Underscore (N2) e Lookbehind/Lookahead Unicode para Acentos (N3)
 */
function scoreNoteBM25(note, query) {
  if (!query) return 0;
  let score = 0;
  const body = note.content.toLowerCase();
  
  // N2: Preserva underscore _ no tokenizador: [^a-z0-9_\-À-ÿ]
  const queryWords = query.toLowerCase()
    .split(/\s+/)
    .map(w => w.replace(/[^a-z0-9_\-À-ÿ]/gi, '').trim())
    .filter(w => w.length > 1 && !STOPWORDS.has(w));

  const lineCount = (note.frontmatter && note.frontmatter.token_density && note.frontmatter.token_density.line_count) || note.content.split('\n').length || 50;

  for (const word of queryWords) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // N3: Lookbehind/Lookahead Unicode sem consumir caracteres vizinhos
    const regex = new RegExp(`(?<=^|[^a-zA-Z0-9_\\u00C0-\\u00FF])${escaped}(?=$|[^a-zA-Z0-9_\\u00C0-\\u00FF])`, 'gi');
    const matches = body.match(regex);
    if (matches) {
      const count = matches.length;
      const tf = (count * 2.2) / (count + 1.2);
      score += tf / Math.log2(2 + lineCount);
    }
  }

  const exactPhrases = query.toLowerCase().match(/"([^"]+)"/g);
  if (exactPhrases) {
    for (const phrase of exactPhrases) {
      const cleanPhrase = phrase.slice(1, -1).trim();
      if (cleanPhrase && body.includes(cleanPhrase)) {
        score += 15 / Math.log2(2 + lineCount);
      }
    }
  }

  return Math.round(score * 1000) / 1000;
}

async function handleQueryKnowledgeBase(args) {
  const startTime = Date.now();
  const query = (args.query || '').trim();
  if (args.resultMode && !['metadata', 'chunks'].includes(args.resultMode)) {
    return { success: false, error: "resultMode must be 'metadata' or 'chunks'." };
  }
  for (const field of ['updatedAfter', 'updatedBefore']) {
    if (args[field] && !Number.isFinite(new Date(args[field]).getTime())) {
      return { success: false, error: `${field} must be a valid ISO date.` };
    }
  }
  const tags = args.tags || [];
  const topic = (args.topic || '').trim();
  const project = (args.project || '').trim();
  const resultMode = args.resultMode || 'chunks';
  const excerptChars = Math.min(800, Math.max(100, parseInt(args.excerptChars || 280, 10)));
  const limit = Math.min(10, Math.max(1, parseInt(args.limit || 3, 10)));
  const minScore = parseFloat(args.minScore || 0);

  const targetDir = path.resolve(REFERENCES_DIR, '..');

  // Auto-sincroniza alterações em disco antes de ler as notas
  if (args.syncIndex !== false) {
    try {
      const { syncIndexWithDisk } = require('../rag/vectorStore');
      await syncIndexWithDisk(targetDir);
    } catch (e) {
      // A search can continue using the last valid index.
    }
  }

  const hasFilter = (tags && tags.length > 0) || (topic && topic.length > 0) || (project && project.length > 0) || args.updatedAfter || args.updatedBefore;
  const allNotes = getAllNotes();
  const filteredNotes = filterNotes(allNotes, tags, topic, project, args.updatedAfter, args.updatedBefore);

  // Set de caminhos válidos pós-filtro (N1)
  const validPathSet = new Set(filteredNotes.map(n => normalizeRelPath(n.filePath)));

  // 1. Ranking BM25 (top 50)
  const keywordScored = filteredNotes
    .map(n => ({ note: n, score: scoreNoteBM25(n, query) }))
    .filter(n => n.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);

  const keywordRanks = new Map();
  keywordScored.forEach((item, idx) => {
    keywordRanks.set(normalizeRelPath(item.note.filePath), { rank: idx + 1, score: item.score, note: item.note });
  });

  // 2. Ranking Vetorial Semântico (N6: 150 chunks, N1: passa validPathSet se houver filtro)
  let vectorResults = [];
  if (query) {
    try {
      const { searchVectorStore } = require('../rag/vectorStore');
      vectorResults = await searchVectorStore(targetDir, query, 150, hasFilter ? validPathSet : null, false);
    } catch (e) {
      vectorResults = [];
    }
  }

  const vectorRanks = new Map();
  vectorResults.forEach((item, idx) => {
    let fileKey = normalizeRelPath(item.chunk.filePath);
    if (!vectorRanks.has(fileKey)) {
      vectorRanks.set(fileKey, { rank: idx + 1, score: item.semanticScore, chunk: item.chunk });
    }
  });

  // 3. Reciprocal Rank Fusion (N6: K = 20) com Anchor Note Boosting (N5)
  const combinedMap = new Map();
  const K = 20;
  const allCandidatePaths = new Set([...keywordRanks.keys(), ...vectorRanks.keys()]);

  // N1 Fallback: Se houver filtro de tag/tópico/projeto e a query zerou candidatos, inclui notas do filtro
  if (hasFilter && allCandidatePaths.size === 0) {
    filteredNotes.forEach(n => allCandidatePaths.add(normalizeRelPath(n.filePath)));
  }

  allCandidatePaths.forEach(filePath => {
    const kw = keywordRanks.get(filePath);
    const vec = vectorRanks.get(filePath);

    const rrfKw = kw ? 1 / (K + kw.rank) : 0;
    const rrfVec = vec ? 1 / (K + vec.rank) : 0;
    let rrfScore = (0.6 * rrfVec) + (0.4 * rrfKw);

    const noteObj = filteredNotes.find(n => normalizeRelPath(n.filePath) === filePath);

    if (noteObj) {
      // N5: Boost de 40% para nota âncora do projeto
      if (isAnchorNote(noteObj)) {
        rrfScore *= 1.4;
      }

      combinedMap.set(filePath, {
        filePath,
        frontmatter: noteObj.frontmatter,
        content: noteObj.content,
        keywordScore: kw ? kw.score : 0,
        semanticScore: vec ? Math.round(vec.score * 1000) / 1000 : 0,
        rrfScore,
        matchedChunk: vec ? vec.chunk.content : null
      });
    }
  });

  const finalSorted = Array.from(combinedMap.values())
    .filter(s => s.rrfScore >= minScore)
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, limit);

  const results = finalSorted.map(s => {
    const fm = s.frontmatter;

    if (resultMode === 'metadata') {
      // Modo compacto otimizado para tokens: omite excerpt e simplifica frontmatter
      return {
        filePath: s.filePath,
        score: Math.round(s.rrfScore * 1000) / 1000,
        keywordScore: s.keywordScore,
        semanticScore: s.semanticScore,
        frontmatter: {
          topic: fm.topic || 'N/A',
          tags: fm.tags || []
        }
      };
    }

    const body = s.content;
    const fmEnd = body.indexOf('---', body.indexOf('---') + 1);
    const bodyText = fmEnd !== -1 ? body.slice(fmEnd + 3).trim() : body;
    let excerpt = s.matchedChunk || bodyText;
    if (excerpt.length > excerptChars) excerpt = excerpt.slice(0, excerptChars) + '…';

    return {
      filePath: s.filePath,
      score: Math.round(s.rrfScore * 1000) / 1000,
      keywordScore: s.keywordScore,
      semanticScore: s.semanticScore,
      frontmatter: {
        topic: fm.topic || 'N/A',
        tags: Array.isArray(fm.tags) ? fm.tags : [],
        last_updated: fm.last_updated || null,
        verified_by_reviewer: fm.verified_by_reviewer === true
      },
      excerpt
    };
  });

  const latency = Date.now() - startTime;
  const payloadStr = JSON.stringify(results);
  const tokens = Math.round(payloadStr.length / 4);
  recordQuery(latency, results.length, tokens);

  let indexWarning = null;
  if (!(tags && tags.length > 0) && !(project && project.length > 0)) {
    indexWarning = "Search has no project or tag filter; results may mix projects. Use obsidian_list_projects to choose a scope.";
  }

  const response = { results };
  if (indexWarning) response.indexWarning = indexWarning;
  return response;
}

module.exports = { handleQueryKnowledgeBase };
