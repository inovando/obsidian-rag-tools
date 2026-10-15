# @inovan.do/obsidian-rag-tools (v2.0.2)

Ferramentas CLI e Servidor MCP avançados para criar, validar, indexar vetores, importar repositórios, gerenciar diretrizes e servir bases de conhecimento RAG (Retrieval-Augmented Generation) no Obsidian para IAs (Claude, Cursor, Antigravity, VS Code, OpenCode).

---

## ⚡ Recursos Principais da v2.0.2

- **🧠 Banco Vetorial & Busca Semântica Local (Local RAG)**:
  - Embeddings executados localmente via `@xenova/transformers` (modelo padrão ONNX `Xenova/multilingual-e5-small`). O primeiro uso pode baixar os arquivos do modelo; Ollama e OpenAI também podem ser configurados como provedores.
  - **Busca Híbrida RRF (Reciprocal Rank Fusion)**: Combina busca por palavras-chave/tags (BM25) com similaridade vetorial por significado (cosseno entre embeddings).
  - Se todos os resultados exibirem `Semantic Score: 0`, a busca pode estar usando apenas palavras-chave; verifique o modelo local ou o provedor de embeddings configurado.
- **🔄 Sincronização Automática com Disco (`syncIndexWithDisk`)**:
  - No modo de execução, sincroniza alterações recentes em notas e corrige `token_density` e `last_updated`. Os modos de consulta e auditoria não alteram o índice.
- **📁 Gerenciamento & Descoberta de Projetos (`list_projects` & Anchor Boosting)**:
  - Mapeia automaticamente a estrutura de projetos em `references/`, identifica notas âncora (`_project.md`) e aplica multiplicador de score (1.4x) para notas canônicas de projetos.
- **🧠 Memória Contínua Isolada por Projeto (`manage_session_memory`)**:
  - Armazena contexto ativo, decisões tomadas e próximos passos isolados por projeto (`project`), mantendo a memória de sessão limpa e organizada entre interações de IA.
- **📐 Sistema de Diretrizes de Projeto & Linguagem (`manage_guidelines`)**:
  - Armazena e compartilha padrões de código, convenções e regras por linguagem (`.agents/guidelines/languages/typescript.md`) e por projeto (`.agents/guidelines/projects/`).
- **👥 Time de Agentes Especializados Evolutivos (`.agents/profiles/`)**:
  - Salva e gerencia perfis de agentes no próprio vault (`architect.md`, `reviewer.md`). Ferramenta MCP `manage_agent_profile` para listar, ler e evoluir prompts de sistema.
- **🧠 Sistema de Skills Integrado (`.agents/skills/`)**:
  - Manuais técnicos e checklists por tecnologia (`react-query`, `chakra-ui`, etc.). Ferramentas MCP `list_skills` e `read_skill`.
- **📦 Importador Automático de Repositórios (`obsidian-rag-import`)**:
  - Converte pastas e repositórios markdown externos em notas RAG modulares com frontmatter YAML, dividindo automaticamente arquivos extensos em notas de <=200 linhas conectadas por `[[wiki-links]]`.
- **🔎 CLI Interativa de Busca (`obsidian-rag-query`)**:
  - Teste consultas semânticas vetoriais diretamente no terminal exibindo scores e trechos formatados.
- **📌 Relatório de Revisões Pendentes (`get_pending_reviews`)**:
  - Ferramenta 100% somente leitura que reporta notas que aguardam revisão humana (`verified_by_reviewer: false`) com paginação e suporte a filtro por subdiretório.
- **📖 Leitura Parcial de Notas (Economia de Tokens)**:
  - `obsidian_read_note` suporta título, linhas, resumo e índice de seções; leituras parciais omitem metadados por padrão (`includeMetadata: true` os inclui). Título inexistente retorna erro e sugestões, sem abrir a nota inteira.
- **🎯 Filtros de projeto e tags precisos**:
  - O filtro de projeto exige o slug exato; tags aceitam correspondência exata ou descendentes da hierarquia. Uma tag genérica como `proj-example` não satisfaz uma busca pela tag específica `proj-example/backend/api`.
- **📦 Respostas por páginas e orçamento de sessão**:
  - Cada resposta MCP inclui limite, estimativa e cursor. Continuar uma página recupera texto já salvo e não repete uma operação.
- **🧭 Modo por tarefa e status canônico**:
  - Consulta e auditoria são somente leitura; escrita exige modo de execução e confirmação do usuário. `obsidian_get_project_status` segue a nota apontada pela âncora e informa origem e data.
- **⚠️ Mudança incompatível da v2.0.0**:
  - Os nomes das ferramentas MCP agora começam com `obsidian_` e as respostas têm um envelope paginado. Atualize a configuração do cliente e as instruções do agente antes de trocar da versão 1.x.
- **🧰 Perfil de ferramentas reduzido**:
  - O conjunto inicial expõe as ferramentas de consulta mais usadas. `OBSIDIAN_MCP_PROFILE=full` habilita as ferramentas de manutenção.
- **📊 Telemetria opcional**:
  - `OBSIDIAN_MCP_TELEMETRY=1` grava tamanhos e estimativas por sessão e ferramenta, sem salvar o conteúdo consultado.

---

## 🚀 Guia de Instalação e Uso

### Opção A: Instalação Global (Recomendado)
A forma mais simples e rápida de usar as ferramentas CLI no terminal:
```bash
npm i -g @inovan.do/obsidian-rag-tools
```

Após instalar globalmente, execute os comandos diretamente no diretório do seu vault:
```bash
obsidian-rag-init       # 1. Inicializar estrutura do vault (templates/, references/, AGENTS.md)
obsidian-rag-setup      # 2. Configurar MCP e regras no Claude, Cursor, Antigravity, VS Code, OpenCode
obsidian-rag-index      # 3. Gerar/Atualizar o banco vetorial RAG (.obsidian/rag-index.json)
obsidian-rag-validate   # 4. Validar integridade e links do vault
```

---

## ☁️ Sincronização e Repositório Unificado no Google Drive (via Rclone)

Você pode transformar o seu vault em um **repositório unificado no Google Drive pessoal**, acessível 24/7 por qualquer agente de IA (*Claude, Antigravity, CODEX, Cursor, OpenCode, etc.*) em qualquer máquina.

A integração utiliza a **Abordagem de Pasta Espelhada via Rclone (`bisync`)**:
- Mantém a performance máxima do RAG local (embeddings e busca semântica em milissegundos).
- Sincroniza bidirecionalmente com seu Google Drive em segundo plano.

### 1. Inicializar Pasta Espelhada
```bash
npx obsidian-rag-drive init ~/GoogleDrive/obsidian-rag
```

### 2. Configurar Agentes de IA para a Pasta do Drive
```bash
npx obsidian-rag-setup ~/GoogleDrive/obsidian-rag
```

### 3. Diagnóstico e Gerador de Script Sync
```bash
npx obsidian-rag-drive status      # Verifica rclone e variáveis do vault
npx obsidian-rag-drive gen-script  # Gera scripts automatizados sync-gdrive.sh e daemon systemd
```

📖 **Guia Completo**: Para o passo a passo de configuração do OAuth2 e Rclone daemon, consulte [docs/GOOGLE_DRIVE_RCLONE_GUIDE.md](docs/GOOGLE_DRIVE_RCLONE_GUIDE.md).

---

### Opção B: Uso Sem Instalação via `npx` (Usando `-p`)
Caso prefira não instalar globalmente, use o parâmetro `-p` (`--package`) para informar o pacote escopado ao `npx`:

```bash
npx -p @inovan.do/obsidian-rag-tools obsidian-rag-init
npx -p @inovan.do/obsidian-rag-tools obsidian-rag-setup
npx -p @inovan.do/obsidian-rag-tools obsidian-rag-index
npx -p @inovan.do/obsidian-rag-tools obsidian-rag-validate
```

---

## 🛠️ Ferramentas MCP 2.0

| Ferramenta MCP | Descrição |
| :--- | :--- |
| `obsidian_session_control` | Inicia e acompanha modo, escopo e orçamento da sessão. |
| `obsidian_get_project_status` | Lê o status indicado como canônico pela âncora do projeto. |
| `obsidian_query_knowledge_base` | Busca notas por significado e palavras, com filtro por projeto e trechos curtos. |
| `obsidian_read_note` | Lê uma seção ou intervalo; pode listar títulos e suprimir histórico marcado. |
| `obsidian_continue_response` | Entrega a próxima página sem repetir a operação. |
| `obsidian_manage_session_memory` | Lê ou grava memória isolada por projeto. |
| `obsidian_list_projects` | Lista projetos e notas âncora. |
| `obsidian_manage_guidelines` | Gerencia diretrizes de linguagem e projeto. |
| `obsidian_read_skill` | Lê uma skill técnica. |
| `obsidian_manage_agent_profile` | Gerencia perfis de agentes. |
| `obsidian_write_note` | Cria ou atualiza uma nota validada. |
| `obsidian_get_pending_reviews` | Lista notas aguardando revisão. |
| `obsidian_list_skills` | Lista skills disponíveis. |
| `obsidian_move_note` | Move uma nota e atualiza o índice. |
| `obsidian_delete_note` | Remove uma nota e atualiza o índice. |
| `obsidian_validate_vault` | Valida notas e links. |
| `obsidian_reindex_vault` | Atualiza ou reconstrói o índice. |
| `obsidian_get_mcp_metrics` | Lê métricas agregadas. |

O perfil inicial inclui as ferramentas de consulta e orientação de sessão. Use `OBSIDIAN_MCP_PROFILE=full` para habilitar todas as ferramentas. Os detalhes de uso estão em [docs/agent-usage-v2.md](docs/agent-usage-v2.md).

### Verificações

Rode `npm run test:mcp-v2` e `npm run test:drive` para verificar os limites de resposta, filtros de projeto e tags, leituras parciais e os comandos de sincronização gerados. Esses testes não acessam serviços externos nem modificam um vault real.

### Preparar publicação no npm

Confirme a versão em `package.json`, execute `npm run test:mcp-v2` e `npm pack --dry-run`. A v2.0.0 muda nomes de ferramentas e formato de resposta, então clientes configurados para a série 1.x precisam ser reconfigurados. A v2.0.2 corrige o escopo dos filtros de projeto e tags. A publicação é uma ação separada: use `npm publish --access public` quando o pacote e a conta estiverem prontos.

---

## 📄 Licença

ISC - **inovan.do**
