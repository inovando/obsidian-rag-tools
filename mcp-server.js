const { handleQueryKnowledgeBase } = require('./lib/tools/query');
const { handleReadNote } = require('./lib/tools/read');
const { handleWriteNote } = require('./lib/tools/write');
const { handleMoveNote } = require('./lib/tools/move');
const { handleDeleteNote } = require('./lib/tools/delete');
const { handleValidateVault } = require('./lib/tools/validate');
const { handleReindexVault } = require('./lib/tools/reindex');
const { handleGetPendingReviews } = require('./lib/tools/pending');
const { handleListProjects } = require('./lib/tools/projects');
const { handleListSkills, handleReadSkill } = require('./lib/tools/skills');
const { handleManageAgentProfile } = require('./lib/tools/agents');
const { handleManageGuidelines } = require('./lib/tools/guidelines');
const { handleManageSessionMemory } = require('./lib/tools/memory');
const { handleGetMcpMetrics } = require('./lib/tools/metrics');
const { handleGetProjectStatus } = require('./lib/tools/status');
const session = require('./lib/session');
const { randomUUID } = require('crypto');
const { recordError } = require('./lib/metrics');
const yaml = require('js-yaml');
const { tools } = require('./lib/schemas');
const PKG_VERSION = require('./package.json').version;
const responsePages = new Map();
const TELEMETRY_ENABLED = process.env.OBSIDIAN_MCP_TELEMETRY === '1';
const processSessionId = randomUUID();

function appendTelemetry(event) {
  if (!TELEMETRY_ENABLED) return;
  try {
    const fs = require('fs');
    const path = require('path');
    const root = require('./lib/paths').WORKSPACE_ROOT;
    const dir = path.join(root, '.obsidian', 'mcp-telemetry');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, `${new Date().toISOString().slice(0, 10)}.jsonl`), `${JSON.stringify(event)}\n`);
  } catch (error) {
    console.error(`MCP telemetry disabled for this event: ${error.message}`);
  }
}

function pruneResponsePages() {
  const now = Date.now();
  for (const [key, value] of responsePages) if (value.expiresAt <= now) responsePages.delete(key);
}

function buildBoundedResponse(id, toolName, textContent, isError = false, requestedLimit, pageContext = {}) {
  pruneResponsePages();
  const limit = session.maxResponseChars(requestedLimit);
  const source = pageContext.source || String(textContent || '');
  const offset = pageContext.offset || 0;
  const total = pageContext.total || source.length;
  const points = Array.from(source.slice(offset));
  const nextCursor = randomUUID();
  let low = 0;
  let high = points.length;
  let result;
  let sentText = '';
  while (low <= high) {
    const count = Math.floor((low + high) / 2);
    const data = points.slice(0, count).join('');
    const hasMore = count < points.length;
    const state = session.summary();
    const envelope = {
      version: 2,
      tool: pageContext.displayTool || toolName,
      sessionId: state.sessionId,
      budget: { limitChars: limit, callsRemaining: state.remainingCalls, outputCharsRemaining: state.remainingOutputChars },
      page: { start: count ? offset + 1 : offset, shown: data.length, total, hasMore },
      omitted: hasMore ? { reason: 'output_limit', characters: Math.max(0, total - offset - data.length), canContinue: true } : null,
      ...(hasMore ? { nextCursor } : {}),
      estimatedOutputTokens: 0,
      data
    };
    let candidate;
    let serializedLength;
    for (let attempt = 0; attempt < 3; attempt++) {
      candidate = { content: [{ type: 'text', text: JSON.stringify(envelope) }], isError };
      serializedLength = JSON.stringify({ jsonrpc: '2.0', id, result: candidate }).length;
      const estimate = Math.ceil(serializedLength / 4);
      if (estimate === envelope.estimatedOutputTokens) break;
      envelope.estimatedOutputTokens = estimate;
    }
    candidate = { content: [{ type: 'text', text: JSON.stringify(envelope) }], isError };
    serializedLength = JSON.stringify({ jsonrpc: '2.0', id, result: candidate }).length;
    if (serializedLength <= limit) {
      result = candidate;
      sentText = data;
      low = count + 1;
    } else {
      high = count - 1;
    }
  }
  if (!result) {
    result = { content: [{ type: 'text', text: JSON.stringify({ version: 2, tool: toolName, error: 'Output budget must be at least 512 characters.' }) }], isError: true };
  } else {
    const resultText = result.content[0].text;
    const payload = JSON.parse(resultText);
    if (payload.page.hasMore) responsePages.set(nextCursor, {
      text: source,
      offset: offset + sentText.length,
      total,
      tool: pageContext.displayTool || toolName,
      expiresAt: Date.now() + 15 * 60 * 1000
    });
  }
  const responseChars = JSON.stringify({ jsonrpc: '2.0', id, result }).length;
  session.recordOutput(responseChars);
  appendTelemetry({
    timestamp: new Date().toISOString(),
    processSessionId,
    sessionId: session.summary().sessionId,
    tool: toolName,
    responseChars,
    estimatedOutputTokens: Math.ceil(responseChars / 4),
    error: isError
  });
  return result;
}

function continueResponse(args = {}) {
  pruneResponsePages();
  const page = typeof args.cursor === 'string' ? responsePages.get(args.cursor) : null;
  if (!page) return { success: false, error: 'Cursor expired or unknown.' };
  return { success: true, text: page.text, offset: page.offset, total: page.total, tool: page.tool };
}

function formatToolResult(name, result) {
  name = name.replace(/^obsidian_/, '');
  let textContent = '';
  let isError = false;

  if (!result) {
    return {
      content: [{ type: 'text', text: 'Nenhum resultado retornado da ferramenta.' }],
      isError: false
    };
  }

  if (result.success === false && name !== 'validate_vault') {
    isError = true;
    if (result.code || result.candidates || result.availableHeadings || result.confirmationRequired) {
      textContent = JSON.stringify(result);
    } else if (result.error) {
      textContent = `Erro: ${result.error}`;
    } else if (result.errors && Array.isArray(result.errors)) {
      textContent = `Erros de validação:\n${result.errors.map(e => `- ${e}`).join('\n')}`;
    } else {
      textContent = 'Ocorreu um erro desconhecido na execução da ferramenta.';
    }
  } else {
    if (name === 'query_knowledge_base') {
      if (!result.results || result.results.length === 0) {
        textContent = 'Nenhuma nota encontrada para os critérios informados.';
      } else {
        textContent = result.results.map(r => {
          const tagsStr = (r.frontmatter && Array.isArray(r.frontmatter.tags)) ? r.frontmatter.tags.join(', ') : 'Nenhuma';
          const topicStr = (r.frontmatter && r.frontmatter.topic) || 'Nenhum';
          const excerptBlock = r.excerpt !== undefined ? `\n\n**Trecho:**\n${r.excerpt}` : '';
          return `### Nota: ${r.filePath} (Score RRF: ${r.score})\n- **Tópico:** ${topicStr}\n- **Tags:** ${tagsStr}\n- **Semantic Score:** ${r.semanticScore} | **Keyword Score:** ${r.keywordScore}${excerptBlock}\n\n---`;
        }).join('\n\n');
      }
      // R2b: Exibir aviso de índice desatualizado
      if (result.indexWarning) {
        textContent = `${result.indexWarning}\n\n${textContent}`;
      }
    } else if (name === 'read_note') {
      const fmYaml = result.includeMetadata && result.frontmatter && Object.keys(result.frontmatter).length > 0
        ? `---\n${yaml.dump(result.frontmatter)}---\n`
        : '';
      const filterMsg = result.filterApplied !== 'full' ? ` [Filtro Aplicado: ${result.filterApplied}]` : '';
      textContent = `**Arquivo:** ${result.filePath}${filterMsg}\n**Linhas do Vault:** ${result.lineCount} | **Caracteres:** ${result.characterCount}\n\n${fmYaml}${result.content || ''}`;
    } else if (name === 'write_note') {
      textContent = `✅ Nota escrita com sucesso!\n- **Arquivo:** ${result.filePath}\n- **Total de Linhas:** ${result.lineCount}`;
      if (result.warnings && result.warnings.length > 0) {
        textContent += `\n\n⚠️ **Avisos (${result.warnings.length}):**\n${result.warnings.map(w => `- ${w}`).join('\n')}`;
      }
    } else if (name === 'manage_guidelines') {
      if (result.guidelines) {
        textContent = `📐 **Diretrizes de Código e Projeto Registradas (${result.guidelines.length}):**\n\n`;
        textContent += result.guidelines.map(g => `- **[${g.type.toUpperCase()}]** \`${g.name}\` (${g.path})`).join('\n');
      } else {
        textContent = result.message || `📐 **Diretriz ${result.name} (${result.type}):**\n\n${result.content}`;
      }
    } else if (name === 'get_pending_reviews') {
      if (result.totalPending === 0) {
        if (result.pathPrefix) {
          textContent = `ℹ️ Nenhuma nota pendente de revisão para o filtro '${result.pathPrefix}' (o vault possui ${result.vaultTotalPending} pendências no total).`;
        } else {
          textContent = `✅ Nenhuma nota pendente de revisão humana! Todas as notas estão aprovadas (verified_by_reviewer: true).`;
        }
      } else {
        const start = result.offset + 1;
        const end = Math.min(result.totalPending, result.offset + result.pendingNotes.length);
        const folderSummary = Object.entries(result.pendingByFolder || {})
          .map(([folder, count]) => `- \`${folder}/\`: ${count} notas pendentes`)
          .join('\n');

        const totalLabel = result.pathPrefix ? `Pendências no Filtro ('${result.pathPrefix}')` : 'Pendências no Vault';
        textContent = `📌 **Relatório de Notas Pendentes de Revisão Humana:**\n`;
        textContent += `- **Total de ${totalLabel}:** ${result.totalPending}${result.pathPrefix ? ` (de ${result.vaultTotalPending} no vault)` : ''}\n`;
        textContent += `- **Exibindo:** ${start} a ${end} (Offset: ${result.offset} | Limite: ${result.limit})\n\n`;
        if (folderSummary && (result.offset === 0 || !result.offset)) {
          textContent += `📊 **Resumo de Pendências por Pasta:**\n${folderSummary}\n\n`;
        }
        textContent += `📋 **Lista Paginada de Pendências:**\n`;
        textContent += result.pendingNotes.map(n => `- **${n.filePath}** | Tópico: ${n.topic} | Modificado: ${n.last_updated}`).join('\n');
        if (result.hasMore) {
          textContent += `\n\n💡 *Existem mais notas pendentes. Use limit=${result.limit} e offset=${result.offset + result.limit} para avançar.*`;
        }
      }
    } else if (name === 'list_projects') {
      if (!result.projects || result.projects.length === 0) {
        textContent = `Nenhum projeto encontrado no diretório references/.`;
      } else {
        textContent = `📁 **Projetos Encontrados no Vault (${result.totalProjects}):**\n\n`;
        textContent += result.projects.map(p => {
          const anchorStr = p.anchorNote ? ` | Âncora: \`${p.anchorNote}\`` : '';
          const tagsStr = (p.tags && p.tags.length > 0) ? ` | Tags: [${p.tags.join(', ')}]` : '';
          return `### 📦 \`${p.slug}\` (${p.noteCount} notas)\n- **Título:** ${p.title}\n- **Caminho:** \`${p.relativePath}\`${anchorStr}${tagsStr}`;
        }).join('\n\n');
      }
    } else if (name === 'list_skills') {
      if (!result.skills || result.skills.length === 0) {
        textContent = `Nenhuma skill cadastrada em .agents/skills/`;
      } else {
        textContent = `🧠 **Skills Especializadas Disponíveis (${result.skills.length}):**\n\n`;
        textContent += result.skills.map(s => `- **ID:** \`${s.id}\` | Nome: ${s.name} (${s.path})`).join('\n');
      }
    } else if (name === 'read_skill') {
      textContent = `📖 **Skill: ${result.skillId}** (${result.path})\n\n${result.content}`;
    } else if (name === 'manage_agent_profile') {
      if (result.profiles) {
        textContent = `👥 **Time de Agentes Especializados no Vault (${result.profiles.length}):**\n\n`;
        textContent += result.profiles.map(p => `- **ID:** \`${p.agentId}\` | Papel: ${p.role}`).join('\n');
      } else {
        textContent = result.message || `**Agente ${result.agentId}:**\n\n${result.content}`;
      }
    } else if (name === 'manage_session_memory') {
      if (result.memory) {
        const mem = result.memory;
        const projStr = result.project ? ` (Projeto: \`${result.project}\`)` : '';
        const warningBlock = result.warning ? `${result.warning}\n\n` : '';
        textContent = `${warningBlock}🧠 **Memória de Sessão Ativa${projStr}:**\n- **Projeto:** ${result.project || 'global'}\n- **Atualizado em:** ${mem.updatedAt || 'Nunca'}\n- **Contexto:** ${mem.context || 'N/A'}\n- **Decisões (${(mem.decisions || []).length}):**\n${(mem.decisions || []).map(d => `  * ${d}`).join('\n')}\n- **Próximos Passos (${(mem.nextSteps || []).length}):**\n${(mem.nextSteps || []).map(n => `  * ${n}`).join('\n')}`;
      } else {
        textContent = result.message || JSON.stringify(result, null, 2);
      }
    } else if (name === 'move_note') {
      textContent = `✅ Nota movida com sucesso!\n- **Origem:** ${result.oldFilePath}\n- **Destino:** ${result.newFilePath}`;
    } else if (name === 'delete_note') {
      textContent = `✅ Nota deletada com sucesso!\n- **Arquivo:** ${result.filePath}`;
    } else if (name === 'reindex_vault') {
      if (result.mode === 'incremental') {
        textContent = `✅ Vault sincronizado incrementalmente com sucesso!\n- **Notas atualizadas:** ${result.updatedFilesCount}\n- **Chunks ativos no índice:** ${result.totalChunks}`;
      } else {
        textContent = `✅ Vault reindexado completamente com sucesso!\n- **Arquivos processados:** ${result.totalFiles}\n- **Chunks vetoriais gerados:** ${result.totalChunks}`;
      }
    } else if (name === 'validate_vault') {
      isError = !result.success;
      const statusEmoji = result.success ? '✅ PASSED' : '❌ FAILED';
      textContent = `**Validação do Vault: ${statusEmoji}** (Exit Code: ${result.exitCode})\n\n`;
      if (result.stdout) textContent += `**Saída (stdout):**\n\`\`\`\n${result.stdout.trim()}\n\`\`\`\n\n`;
      if (result.stderr) textContent += `**Erros (stderr):**\n\`\`\`\n${result.stderr.trim()}\n\`\`\`\n`;
    } else if (name === 'get_mcp_metrics') {
      textContent = result.report || JSON.stringify(result, null, 2);
    } else if (name === 'get_project_status') {
      textContent = result.success
        ? `Status do projeto ${result.project}\nFonte canônica: ${result.provenance.source}\nIndicada por: ${result.provenance.canonicalBy}\nAtualizada em: ${result.provenance.lastUpdated || 'data ausente'}\nRevisão humana: ${result.provenance.verifiedByReviewer ? 'confirmada' : 'não confirmada'}\n\n${result.status}\n\nLimite: ${result.limitation}`
        : JSON.stringify(result);
    } else if (name === 'session_control') {
      textContent = JSON.stringify(result);
    } else if (name === 'continue_response') {
      textContent = result.success ? result.text.slice(result.offset) : JSON.stringify(result);
    } else {
      textContent = JSON.stringify(result, null, 2);
    }
  }

  return {
    content: [{ type: 'text', text: textContent }],
    isError
  };
}

async function handleMessage(message, responseWriter = sendResponse, errorWriter = sendError) {
  if (message.jsonrpc !== '2.0') {
    errorWriter(message.id || null, -32600, "Invalid Request: missing jsonrpc 2.0");
    return;
  }

  if (message.method === 'initialize') {
    responseWriter(message.id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "obsidian-rag-mcp-server", version: PKG_VERSION }
    });
    return;
  }

  if (message.method === 'notifications/initialized') return;

  if (message.method === 'tools/list') {
    responseWriter(message.id, { tools });
    return;
  }

  if (message.method === 'tools/call') {
    const { name, arguments: args } = message.params || {};
    let result;
    const logicalName = String(name || '').replace(/^obsidian_/, '');
    const toolAvailable = tools.some(tool => tool.name === name);
    if (!name || !name.startsWith('obsidian_') || !toolAvailable) {
      errorWriter(message.id, -32602, 'Unknown tool for this MCP profile. Select a tool from tools/list.');
      return;
    }

    const policy = session.beginCall(logicalName, args || {});
    if (!policy.allowed) {
      const blocked = formatToolResult(name, { success: false, error: policy.reason });
      responseWriter(message.id, buildBoundedResponse(message.id, name, blocked.content[0].text, true, args?.maxOutputChars));
      return;
    }

    try {
      if (logicalName === 'session_control') {
        result = session.handleSessionControl(args || {});
      } else if (logicalName === 'get_project_status') {
        result = handleGetProjectStatus(args || {});
      } else if (logicalName === 'continue_response') {
        result = continueResponse(args || {});
      } else if (logicalName === 'query_knowledge_base') {
        result = await handleQueryKnowledgeBase({ ...(args || {}), syncIndex: session.summary().mode === 'execute' });
      } else if (logicalName === 'read_note') {
        result = handleReadNote(args || {});
      } else if (logicalName === 'write_note') {
        result = await handleWriteNote(args || {});
      } else if (logicalName === 'move_note') {
        result = await handleMoveNote(args || {});
      } else if (logicalName === 'delete_note') {
        result = await handleDeleteNote(args || {});
      } else if (logicalName === 'manage_guidelines') {
        result = handleManageGuidelines(args || {});
      } else if (logicalName === 'get_pending_reviews') {
        result = handleGetPendingReviews(args || {});
      } else if (logicalName === 'list_projects') {
        result = handleListProjects(args || {});
      } else if (logicalName === 'list_skills') {
        result = handleListSkills(args || {});
      } else if (logicalName === 'read_skill') {
        result = handleReadSkill(args || {});
      } else if (logicalName === 'manage_agent_profile') {
        result = handleManageAgentProfile(args || {});
      } else if (logicalName === 'manage_session_memory') {
        result = handleManageSessionMemory(args || {});
      } else if (logicalName === 'reindex_vault') {
        result = await handleReindexVault(args || {});
      } else if (logicalName === 'validate_vault') {
        result = await handleValidateVault(args || {});
      } else if (logicalName === 'get_mcp_metrics') {
        result = handleGetMcpMetrics();
      } else {
        errorWriter(message.id, -32601, `Method not found: tool ${name}`);
        return;
      }
    } catch (err) {
      recordError();
      result = { success: false, error: `Internal error: ${err.message}` };
    }

    const finalResult = formatToolResult(name, result);
    const response = logicalName === 'continue_response' && result.success
      ? buildBoundedResponse(message.id, name, '', false, args?.maxOutputChars, {
        source: result.text, offset: result.offset, total: result.total, displayTool: result.tool
      })
      : buildBoundedResponse(message.id, name, finalResult.content[0].text, finalResult.isError, args?.maxOutputChars);
    responseWriter(message.id, response);
    return;
  }

  errorWriter(message.id || null, -32601, `Method not found: ${message.method}`);
}

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + '\n');
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + '\n');
}

function start() {
  let buffer = '';
  process.stdin.on('data', (chunk) => {
    buffer += chunk.toString();
    let lineEnd;
    while ((lineEnd = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, lineEnd).trim();
      buffer = buffer.slice(lineEnd + 1);
      if (line) {
        try {
          handleMessage(JSON.parse(line));
        } catch (err) {
          sendError(null, -32700, "Parse error: " + err.message);
        }
      }
    }
  });
  process.stdin.resume();
  console.error(`Obsidian RAG MCP Server v${PKG_VERSION} iniciado. Ready.`);
}

if (require.main === module) start();

module.exports = { start, handleMessage, formatToolResult, tools };
