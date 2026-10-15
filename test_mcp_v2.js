const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

function createVault() {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'obsidian-mcp-v2-'));
  const project = path.join(vault, 'references', 'proj-demo');
  fs.mkdirSync(project, { recursive: true });
  const projectAlpha = path.join(vault, 'references', 'proj-alpha');
  const ia = path.join(vault, 'references', 'proj-ia');
  const shared = path.join(vault, 'references', '_shared');
  fs.mkdirSync(projectAlpha, { recursive: true });
  fs.mkdirSync(ia, { recursive: true });
  fs.mkdirSync(shared, { recursive: true });
  fs.writeFileSync(path.join(project, '_project.md'), '# Demo\n\nStatus: [[estado-do-projeto]]\n');
  fs.writeFileSync(path.join(project, 'estado-do-projeto.md'), [
    '---', 'last_updated: 2026-10-14', 'verified_by_reviewer: false', '---',
    '# Estado verificado — checkpoint', 'Resumo atual.', '## Evidência', 'Gate aprovado.',
    ...Array(120).fill('Mais detalhe para testar respostas paginadas.')
  ].join('\n'));
  fs.writeFileSync(path.join(project, 'nota.md'), [
    '---', 'topic: Nota de teste', 'tags: [proj-demo]', 'last_updated: 2026-10-10', '---',
    '## Seção real', 'Texto visível.', '```gdscript', '# Não é um título', 'func executar() -> void: pass', '```',
    '#### Sub-seção', 'Mais texto.',
    '<!-- obsidian-rag:history:start -->', 'Histórico antigo.', '<!-- obsidian-rag:history:end -->'
  ].join('\n'));
  const writeTaggedNote = (dir, filename, tag) => fs.writeFileSync(path.join(dir, filename), [
    '---', `topic: ${filename}`, `tags: [${tag}]`, '---',
    'Filtro isolation test conteúdo de regressão.'
  ].join('\n'));
  writeTaggedNote(projectAlpha, 'project-tag.md', 'proj-alpha');
  writeTaggedNote(projectAlpha, 'api-exact.md', 'proj-alpha/backend/api');
  writeTaggedNote(projectAlpha, 'api-child.md', 'proj-alpha/backend/api/performance');
  writeTaggedNote(projectAlpha, 'tests-sibling.md', 'proj-alpha/backend/tests');
  writeTaggedNote(ia, 'project-ia.md', 'proj-ia/backend');
  writeTaggedNote(shared, 'auditoria.md', 'auditoria');
  writeTaggedNote(shared, 'project-alpha-shared.md', 'proj-alpha/shared');
  return vault;
}

const vault = createVault();
process.env.OBSIDIAN_VAULT_PATH = vault;
process.env.OBSIDIAN_MCP_PROFILE = 'full';
process.env.OBSIDIAN_MCP_TELEMETRY = '0';
const { handleMessage, tools } = require('./mcp-server');
const { toolsForProfile } = require('./lib/schemas');
const { handleQueryKnowledgeBase } = require('./lib/tools/query');
const { searchVectorStore } = require('./lib/rag/vectorStore');
const packageManifest = require('./package.json');
let nextId = 1;

async function call(method, params = {}) {
  const id = nextId++;
  return new Promise(resolve => {
    handleMessage({ jsonrpc: '2.0', id, method, params },
      (responseId, result) => resolve({ jsonrpc: '2.0', id: responseId, result }),
      (responseId, code, message) => resolve({ jsonrpc: '2.0', id: responseId, error: { code, message } }));
  });
}

function payload(response) {
  return JSON.parse(response.result.content[0].text);
}

async function run() {
  const init = await call('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.strictEqual(init.result.serverInfo.version, '2.0.2');
  assert.strictEqual(tools.length, 18);
  assert.ok(tools.every(tool => tool.name.startsWith('obsidian_')));
  assert.ok(toolsForProfile('core').length < toolsForProfile('full').length);
  assert.ok(toolsForProfile('core').some(tool => tool.name === 'obsidian_get_project_status'));
  assert.ok(!toolsForProfile('core').some(tool => tool.name === 'obsidian_delete_note'));
  assert.ok(!packageManifest.files.some(file => file === '.agents' || file.startsWith('.agents/')),
    'the npm package must not include this vault’s agent profiles or guidelines');
  assert.ok(!packageManifest.files.includes('AGENTS.md') && !packageManifest.files.includes('PROJECT.md'),
    'vault-specific instructions and project metadata must not be distributed');
  assert.ok(packageManifest.files.includes('docs/agent-usage-v2.md'));

  const listed = await call('tools/list');
  assert.strictEqual(listed.result.tools.length, 18);

  const started = await call('tools/call', { name: 'obsidian_session_control', arguments: { action: 'start', mode: 'consult', maxOutputChars: 2048 } });
  assert.ok(payload(started).data.includes('"mode":"consult"'));

  const status = await call('tools/call', { name: 'obsidian_get_project_status', arguments: { project: 'demo', maxOutputChars: 768 } });
  const statusPage = payload(status);
  assert.ok(statusPage.data.includes('estado-do-projeto.md'));
  assert.strictEqual(statusPage.page.hasMore, true);
  assert.ok(JSON.stringify(status).length <= 768, 'serialized JSON-RPC response must obey the requested ceiling');

  const beforeContinue = await call('tools/call', { name: 'obsidian_session_control', arguments: { action: 'status', maxOutputChars: 6000 } });
  const callCount = JSON.parse(payload(beforeContinue).data).session.calls;
  const next = await call('tools/call', { name: 'obsidian_continue_response', arguments: { cursor: statusPage.nextCursor, maxOutputChars: 768 } });
  const nextPage = payload(next);
  assert.ok(nextPage.page.start > statusPage.page.start);
  assert.ok(JSON.stringify(next).length <= 768);
  const afterContinue = await call('tools/call', { name: 'obsidian_session_control', arguments: { action: 'status', maxOutputChars: 6000 } });
  assert.strictEqual(JSON.parse(payload(afterContinue).data).session.calls, callCount, 'continuing a response must not repeat an operation');
  let responseText = statusPage.data + nextPage.data;
  let page = nextPage;
  while (page.page.hasMore) {
    const continued = await call('tools/call', { name: 'obsidian_continue_response', arguments: { cursor: page.nextCursor, maxOutputChars: 768 } });
    page = payload(continued);
    assert.ok(JSON.stringify(continued).length <= 768);
    responseText += page.data;
  }
  assert.strictEqual(responseText.length, statusPage.page.total, 'pages must reproduce the complete saved response without gaps');
  assert.ok(responseText.includes('Mais detalhe para testar respostas paginadas.'));

  const missingHeading = await call('tools/call', { name: 'obsidian_read_note', arguments: { filePath: 'proj-demo/nota.md', heading: 'Missing' } });
  assert.strictEqual(missingHeading.result.isError, true);
  const errorData = JSON.parse(payload(missingHeading).data);
  assert.strictEqual(errorData.code, 'HEADING_NOT_FOUND');
  assert.ok(errorData.availableHeadings.includes('Seção real'));

  const section = await call('tools/call', { name: 'obsidian_read_note', arguments: {
    filePath: 'proj-demo/nota.md', heading: 'Seção real', excludeHistory: true, includeCode: false
  } });
  const sectionText = payload(section).data;
  assert.ok(sectionText.includes('Sub-seção'));
  assert.ok(!sectionText.includes('tags:'), 'section reads should omit repeated frontmatter by default');
  assert.ok(!sectionText.includes('# Não é um título'));
  assert.ok(!sectionText.includes('Histórico antigo.'));

  const sectionWithMetadata = await call('tools/call', { name: 'obsidian_read_note', arguments: {
    filePath: 'proj-demo/nota.md', heading: 'Seção real', includeMetadata: true
  } });
  assert.ok(payload(sectionWithMetadata).data.includes('tags:'), 'callers can request metadata for a partial read');

  const outline = await call('tools/call', { name: 'obsidian_read_note', arguments: { filePath: 'proj-demo/nota.md', outline: true } });
  const outlineText = payload(outline).data;
  assert.ok(outlineText.includes('Seção real'));
  assert.ok(outlineText.includes('Sub-seção'));
  assert.ok(!outlineText.includes('Não é um título'), 'headings inside fenced code must not enter the outline');

  const recentQuery = await handleQueryKnowledgeBase({
    query: 'Texto visível', project: 'demo', tags: ['proj-demo'], updatedAfter: '2026-10-01', limit: 3, syncIndex: false
  });
  assert.ok(recentQuery.results.some(result => result.filePath === 'proj-demo/nota.md'));
  const tooRecentQuery = await handleQueryKnowledgeBase({
    query: 'Texto visível', project: 'demo', tags: ['proj-demo'], updatedAfter: '2026-10-11', limit: 3, syncIndex: false
  });
  assert.ok(!tooRecentQuery.results.some(result => result.filePath === 'proj-demo/nota.md'));

  const projectAlphaQuery = await handleQueryKnowledgeBase({
    query: 'Filtro isolation test', project: 'alpha', limit: 10, syncIndex: false
  });
  assert.ok(projectAlphaQuery.results.some(result => result.filePath === 'proj-alpha/api-exact.md'));
  assert.ok(projectAlphaQuery.results.every(result => !result.filePath.startsWith('proj-ia/') && result.filePath !== '_shared/auditoria.md'),
    'project filters must not match similarly named project tags or unrelated project folders');
  assert.ok(projectAlphaQuery.results.some(result => result.filePath === '_shared/project-alpha-shared.md'),
    'project filters may include explicitly project-tagged notes outside the project folder');

  const iaQuery = await handleQueryKnowledgeBase({
    query: 'Filtro isolation test', project: 'ia', limit: 10, syncIndex: false
  });
  assert.deepStrictEqual(iaQuery.results.map(result => result.filePath), ['proj-ia/project-ia.md'],
    'short project slugs must match the exact project, not substrings such as auditoria');

  const tosTagQuery = await handleQueryKnowledgeBase({
    query: 'Filtro isolation test', tags: ['proj-alpha/backend/api'], limit: 10, syncIndex: false
  });
  const tosTagPaths = tosTagQuery.results.map(result => result.filePath);
  assert.ok(tosTagPaths.includes('proj-alpha/api-exact.md'));
  assert.ok(tosTagPaths.includes('proj-alpha/api-child.md'), 'a tag may include more specific descendants');
  assert.ok(!tosTagPaths.includes('proj-alpha/project-tag.md'), 'a specific tag must not match its generic parent');
  assert.ok(!tosTagPaths.includes('proj-alpha/tests-sibling.md'), 'a tag must not match a sibling namespace');

  const indexPath = path.join(vault, '.obsidian', 'rag-index.json');
  fs.mkdirSync(path.dirname(indexPath), { recursive: true });
  const orphanIndex = {
    version: '1.0.0', model: 'Xenova/multilingual-e5-small', updatedAt: new Date().toISOString(),
    chunks: [{ chunkId: 'gone#chunk-1', filePath: 'proj-demo/gone.md', heading: 'Gone', topic: '', tags: [], embedding: [1], content: 'Gone' }]
  };
  fs.writeFileSync(indexPath, JSON.stringify(orphanIndex));
  const indexBeforeConsult = fs.readFileSync(indexPath, 'utf8');
  await searchVectorStore(vault, '', 3, null, false);
  assert.strictEqual(fs.readFileSync(indexPath, 'utf8'), indexBeforeConsult, 'consult searches must not synchronize or rewrite the index');
  assert.ok(!fs.existsSync(path.join(vault, '.agents', 'mcp-metrics.json')), 'consult searches must not persist metrics by default');

  const blockedDelete = await call('tools/call', { name: 'obsidian_delete_note', arguments: { filePath: 'proj-demo/nota.md' } });
  assert.strictEqual(blockedDelete.result.isError, true);
  assert.ok(fs.existsSync(path.join(vault, 'references', 'proj-demo', 'nota.md')), 'consult mode must not delete notes');

  const unconfirmed = await call('tools/call', { name: 'obsidian_session_control', arguments: { action: 'set_mode', mode: 'execute', scope: 'test' } });
  assert.strictEqual(JSON.parse(payload(unconfirmed).data).confirmationRequired, true);

  process.env.OBSIDIAN_MCP_TELEMETRY = '1';
  delete require.cache[require.resolve('./mcp-server')];
  const telemetryServer = require('./mcp-server');
  await new Promise(resolve => telemetryServer.handleMessage(
    { jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name: 'obsidian_session_control', arguments: { action: 'status' } } },
    () => resolve(), () => resolve()
  ));
  const telemetryDir = path.join(vault, '.obsidian', 'mcp-telemetry');
  const telemetryFile = path.join(telemetryDir, `${new Date().toISOString().slice(0, 10)}.jsonl`);
  const telemetry = fs.readFileSync(telemetryFile, 'utf8');
  assert.ok(telemetry.includes('obsidian_session_control'));
  assert.ok(!telemetry.includes('Mais detalhe para testar respostas paginadas.'), 'telemetry must not store response contents');
  process.env.OBSIDIAN_MCP_TELEMETRY = '0';
  console.log('MCP v2 profiles, status source, output ceiling, pagination, read safety, date filters, and opt-in telemetry passed.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
