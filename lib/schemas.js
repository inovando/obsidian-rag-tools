/**
 * Definições de ferramentas e seus respectivos schemas JSON-RPC para o Obsidian RAG MCP.
 * Compartilhado entre o servidor MCP e o gerador de configurações de setup.
 */

const baseTools = [
  {
    name: "query_knowledge_base",
    description: "Busca notas de referência no vault Obsidian combinando busca semântica e palavras-chave (RRF). 'project' usa slug exato; 'tags' aceita correspondência exata ou descendentes hierárquicos. Em modo execute, sincroniza alterações recentes; consult e audit não alteram o índice.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Texto da consulta livre ou pergunta conceitual (ex: 'Como funciona a reconciliação do Godot?')."
        },
        project: {
          type: "string",
          description: "Slug exato do projeto para restringir a busca (ex: 'project-a', 'webapp'); não usa correspondência parcial. Altamente recomendado em vaults multiprojeto."
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Filtro por lista de tags. Cada item corresponde à tag exata ou às tags descendentes (ex: 'proj-example/backend/api' também corresponde a 'proj-example/backend/api/performance'), mas não aos pais ou namespaces irmãos."
        },
        topic: {
          type: "string",
          description: "Pré-filtro estrito por tópico no frontmatter."
        },
        resultMode: {
          type: "string",
          enum: ["metadata", "chunks"],
          default: "chunks"
        },
        excerptChars: { type: "integer", default: 280 },
        updatedAfter: { type: "string" },
        updatedBefore: { type: "string" },
        limit: { type: "integer", default: 3 },
        minScore: {
          type: "number",
          description: "Pontuação mínima de relevância RRF para filtrar notas irrelevantes. Faixa típica: 0.005–0.05 (scores RRF são geralmente entre 0 e 0.06). Exemplo: 0.01 descarta resultados com baixa relevância."
        }
      }
    }
  },
  {
    name: "list_projects",
    description: "Lista todos os projetos cadastrados no vault com suas notas-âncora, contagem de notas e tags. Ferramenta essencial para agentes descobrirem o mapa do vault ao iniciar uma nova sessão.",
    inputSchema: {
      type: "object",
      properties: {
        targetDir: {
          type: "string",
          description: "Diretório opcional do vault."
        }
      }
    }
  },
  {
    name: "read_note",
    description: "Lê o conteúdo de uma nota no vault. Suporta filtro por seção (heading), intervalo de linhas ou modo resumo para economia de tokens.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: {
          type: "string",
          description: "Caminho relativo da nota dentro do vault (ex: nodejs/event-loop.md)."
        },
        heading: {
          type: "string",
          description: "Nome de um cabeçalho/seção específico para ler apenas esse bloco (ex: 'Exemplo Prático')."
        },
        startLine: {
          type: "integer",
          description: "Linha inicial para leitura parcial."
        },
        endLine: {
          type: "integer",
          description: "Linha final para leitura parcial."
        },
        summaryOnly: {
          type: "boolean",
          description: "Se true, retorna apenas a lista de seções sem o corpo do texto. Metadados são omitidos, salvo includeMetadata=true."
        },
        outline: { type: "boolean" },
        excludeHistory: { type: "boolean" },
        includeCode: { type: "boolean", default: true },
        includeMetadata: { type: "boolean", description: "Inclui o frontmatter na resposta. Por padrão, leituras parciais omitem metadados; leituras integrais os mantêm." }
      },
      required: ["filePath"]
    }
  },
  {
    name: "write_note",
    description: "Cria ou atualiza uma nota de referência no vault. Valida frontmatter, limites de linha (máx 200), links e reindexa vetores automaticamente.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: {
          type: "string",
          description: "Caminho relativo da nota dentro do vault (ex: references/nodejs/event-loop.md)."
        },
        topic: {
          type: "string",
          description: "O tópico da nota (metadados)."
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "Array de tags aplicáveis."
        },
        sources: {
          type: "array",
          items: { type: "string" },
          description: "Array de links de fontes oficiais."
        },
        content: {
          type: "string",
          description: "O corpo principal da nota em markdown."
        }
      },
      required: ["filePath", "topic", "tags", "sources", "content"]
    }
  },
  {
    name: "manage_guidelines",
    description: "Gerencia e consulta as diretrizes de código do projeto e da linguagem (.agents/guidelines/). Permite listar, ler ou criar/atualizar diretrizes de estilo, linguagens (ex: typescript, python) e projetos.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "read", "write", "delete"],
          description: "Ação: 'list' (listar diretrizes), 'read' (ler diretriz), 'write' (salvar/atualizar diretriz), 'delete' (remover diretriz)."
        },
        type: {
          type: "string",
          enum: ["global", "language", "project"],
          description: "Tipo de diretriz: 'global' (estilo geral), 'language' (linguagem específica), 'project' (projeto específico)."
        },
        name: {
          type: "string",
          description: "Nome da diretriz ou linguagem (ex: 'typescript', 'python', 'code-style', 'project-webapp')."
        },
        content: {
          type: "string",
          description: "Conteúdo markdown da diretriz para ação 'write'."
        }
      }
    }
  },
  {
    name: "get_pending_reviews",
    description: "Retorna o relatório de notas que aguardam revisão humana (verified_by_reviewer: false) com suporte a paginação e resumo agrupado por pasta.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          description: "Quantidade máxima de notas pendentes a retornar (padrão: 20, máximo: 50)."
        },
        offset: {
          type: "integer",
          description: "Índice inicial para paginação (padrão: 0)."
        },
        pathPrefix: {
          type: "string",
          description: "Filtro por caminho/pasta (ex: 'imported/', '_shared/', 'proj-example/')."
        }
      }
    }
  },
  {
    name: "list_skills",
    description: "Lista todas as skills técnicas e manuais especializados disponíveis em .agents/skills/.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "read_skill",
    description: "Carrega o manual, checklist e diretrizes de uma skill técnica específica salva no vault.",
    inputSchema: {
      type: "object",
      properties: {
        skillId: {
          type: "string",
          description: "O ID/nome da skill a ser carregada (ex: 'langchain', 'spec-driven-dev')."
        }
      },
      required: ["skillId"]
    }
  },
  {
    name: "manage_agent_profile",
    description: "Gerencia e evolui os perfis do time de agentes especializados (.agents/profiles/). Permite listar, ler, criar e editar prompts de agentes.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "read", "write", "delete"],
          description: "Ação a executar: 'list' (listar agentes), 'read' (ler prompt), 'write' (criar/evoluir agente), 'delete' (remover agente)."
        },
        agentId: {
          type: "string",
          description: "ID do agente (ex: 'architect', 'reviewer', 'langchain-specialist')."
        },
        role: {
          type: "string",
          description: "Papel/título do agente."
        },
        description: {
          type: "string",
          description: "Descrição da especialidade do agente."
        },
        content: {
          type: "string",
          description: "Conteúdo markdown completo com o prompt de sistema e instruções atualizadas."
        }
      }
    }
  },
  {
    name: "manage_session_memory",
    description: "Gerencia a memória contínua de sessão (.obsidian/session_memory.json) com isolamento por projeto. RECOMENDADO: passe o parâmetro 'project' (ex: 'cicatriz-eterna') para evitar sobrescrever o contexto de outros projetos no mesmo vault.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["get", "save", "clear"],
          description: "Ação a executar: 'get' (recuperar memória), 'save' (salvar memória), 'clear' (limpar)."
        },
        project: {
          type: "string",
          description: "Nome ou slug do projeto (ex: 'project-a', 'webapp'). RECOMENDADO para manter contextos isolados por projeto."
        },
        context: {
          type: "string",
          description: "Resumo do contexto ativo da sessão."
        },
        decisions: {
          type: "array",
          items: { type: "string" },
          description: "Lista de decisões técnicas tomadas na sessão."
        },
        nextSteps: {
          type: "array",
          items: { type: "string" },
          description: "Lista de próximos passos pendentes."
        }
      }
    }
  },
  {
    name: "move_note",
    description: "Move ou renomeia uma nota (arquivo) no vault RAG.",
    inputSchema: {
      type: "object",
      properties: {
        oldFilePath: { type: "string" },
        newFilePath: { type: "string" }
      },
      required: ["oldFilePath", "newFilePath"]
    }
  },
  {
    name: "delete_note",
    description: "Remove/deleta uma nota (arquivo) no vault RAG.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string" }
      },
      required: ["filePath"]
    }
  },
  {
    name: "validate_vault",
    description: "Executa a ferramenta de validação automatizada no vault RAG.",
    inputSchema: {
      type: "object",
      properties: {
        targetDir: { type: "string", description: "Diretório opcional a ser validado, relativo à raiz do projeto." },
        verbose: { type: "boolean", description: "Se true, exibe a lista detalhada de warnings por arquivo. Padrão é false (exibe resumo compacto)." }
      }
    }
  },
  {
    name: "reindex_vault",
    description: "Sincroniza/reindexa as notas no índice vetorial (.obsidian/rag-index.json). Por padrão realiza sincronização incremental ultrarrápida dos arquivos alterados em disco. Passe force: true para reconstrução completa.",
    inputSchema: {
      type: "object",
      properties: {
        targetDir: { type: "string" },
        force: { type: "boolean", description: "Se true, força a reindexação completa de todo o vault. Padrão é false (sincronização incremental rápida)." }
      }
    }
  },
  {
    name: "get_mcp_metrics",
    description: "Retorna o relatório operacional de métricas e latência do MCP.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  }
];

const SHORT_DESCRIPTIONS = {
  query_knowledge_base: 'Search project notes by meaning and keywords.',
  list_projects: 'List projects and their canonical notes.',
  read_note: 'Read a note, section, line range, or outline.',
  write_note: 'Create or update a validated note.',
  manage_guidelines: 'List or manage project and language rules.',
  get_pending_reviews: 'List notes awaiting human review.',
  list_skills: 'List available technical skills.',
  read_skill: 'Read one technical skill.',
  manage_agent_profile: 'List or manage agent profiles.',
  manage_session_memory: 'Read or update project session memory.',
  move_note: 'Move a note and update its index entry.',
  delete_note: 'Delete a note and update its index entry.',
  validate_vault: 'Check vault notes and links.',
  reindex_vault: 'Update or rebuild the local search index.',
  get_mcp_metrics: 'Read aggregate server metrics.'
};

function trimSchema(schema) {
  const result = { ...schema, properties: { ...(schema.properties || {}) } };
  for (const [name, property] of Object.entries(result.properties)) {
    const { description, ...shortProperty } = property;
    result.properties[name] = shortProperty;
  }
  result.properties.maxOutputChars = { type: 'integer', minimum: 768, maximum: 16000 };
  return result;
}

const renamedTools = baseTools.map(tool => ({
  name: `obsidian_${tool.name}`,
  description: SHORT_DESCRIPTIONS[tool.name],
  inputSchema: trimSchema(tool.inputSchema)
}));

const newTools = [
  {
    name: 'obsidian_session_control',
    description: 'Set task mode and read the session budget.',
    inputSchema: { type: 'object', properties: {
      action: { type: 'string', enum: ['start', 'status', 'set_mode'] },
      mode: { type: 'string', enum: ['consult', 'execute', 'audit'] },
      scope: { type: 'string' },
      confirmedByUser: { type: 'boolean' },
      sessionId: { type: 'string' },
      maxCalls: { type: 'integer' },
      maxOutputChars: { type: 'integer', minimum: 768, maximum: 16000 },
      maxSessionOutputChars: { type: 'integer', minimum: 768, maximum: 250000 }
    } }
  },
  {
    name: 'obsidian_get_project_status',
    description: 'Read the status note named by a project anchor.',
    inputSchema: { type: 'object', required: ['project'], properties: {
      project: { type: 'string' },
      maxOutputChars: { type: 'integer', minimum: 768, maximum: 16000 }
    } }
  },
  {
    name: 'obsidian_continue_response',
    description: 'Continue a saved response page without repeating its action.',
    inputSchema: { type: 'object', required: ['cursor'], properties: {
      cursor: { type: 'string' },
      maxOutputChars: { type: 'integer', minimum: 768, maximum: 16000 }
    } }
  }
];

const allTools = [...newTools, ...renamedTools];
const CORE_TOOLS = new Set([
  'obsidian_session_control', 'obsidian_query_knowledge_base', 'obsidian_read_note',
  'obsidian_get_project_status', 'obsidian_continue_response', 'obsidian_list_projects',
  'obsidian_manage_guidelines', 'obsidian_read_skill', 'obsidian_manage_agent_profile',
  'obsidian_manage_session_memory'
]);
function toolsForProfile(profile = process.env.OBSIDIAN_MCP_PROFILE || 'core') {
  return String(profile).toLowerCase() === 'full' ? allTools : allTools.filter(tool => CORE_TOOLS.has(tool.name));
}
const tools = toolsForProfile();

module.exports = { tools, allTools, CORE_TOOLS, toolsForProfile };
