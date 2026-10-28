---
topic: EAI Framework — Arquitetura Consolidada (AdonisJS 7 + Inertia.js + MCP Hub)
tags:
  - proj-kanban
  - spec
  - arquitetura
  - adonisjs7
  - inertiajs
  - react
  - mcp
  - rag
  - skills
  - eai
sources:
  - user-request
  - github:jeanc-alves/eai-framework-autonomo-agent
verified_by_reviewer: true
last_updated: '2026-10-17T08:52:00.000Z'
token_density:
  line_count: 92
  character_count: 5264
---

# EAI Framework — Arquitetura Consolidada & Conciliação

> Síntese consolidada das especificações do **Kanban for LLMs / EAI Framework**, alinhando o repositório oficial (`github:jeanc-alves/eai-framework-autonomo-agent`) com a base de conhecimento do Obsidian RAG.

---

## 1. Stack Oficial Consagrada (Monólito Moderno)

Após debate e mediação técnica entre perspectivas de arquitetura (ADR 0004), a stack foi simplificada e unificada para máxima velocidade e zero atrito:

- **Monólito Moderno**: **AdonisJS 7** integrado nativamente com **Inertia.js** (`@adonisjs/inertia`) + **React**, **Tailwind CSS** e **shadcn/ui**.
  - A aplicação roda em uma única porta (`3333`), eliminando a necessidade de construir dezenas de controllers REST intermediários redundantes apenas para alimentar a interface.
  - Os controllers do Adonis entregam os dados do banco diretamente como *props* para os componentes React (`return inertia.render('kanban/board', { cards })`).
  - Zero problemas de CORS, cookies cross-domain ou duplicação de rotas.
- **Persistência & Modelagem**: **Lucid ORM** com PostgreSQL (ou SQLite local) e migrations tipadas.
- **Validação de Schemas**: **VineJS** (nativa do AdonisJS 7, com altíssima performance para validação JSON).
- **Servidor MCP com Transporte Isolado**: O servidor MCP (Model Context Protocol) é executado via comando CLI dedicado (`bin/mcp.ts` ou `node ace mcp:start`), mantendo o `stdout` 100% puro para JSON-RPC (logs no `stderr`), sem interferência do logger Pino do servidor HTTP. Suporta também transporte HTTP/SSE.
- **Workers & Filas em Background**: **BullMQ + Redis** para desacoplamento do loop dos agentes e orquestração assíncrona.
- **RAG & Dynamic Skills**: Interface agnóstica `ContextProvider` com suporte a `LocalProjectProvider` e plugin especializado `ObsidianVaultProvider` integrado ao pacote `@inovan.do/obsidian-rag-tools`.

---

## 2. Pipeline Canônico de 5 Colunas (Template de Tecnologia)

1. **Exploração (Discovery)**: Inbox aberto para requisitos de negócio e visão de produto não técnica.
2. **Refinamento & Planejamento**: Refinamento da demanda pelo **PO Agent** via Dynamic Skills.
   - 🔒 **Gate 1**: Bloqueio ativo. Exige aprovação explícita do Usuário (Product Owner).
3. **Refinamento Técnico**: Tradução em arquitetura e lógica técnica agnóstica de código pelo **Architect Agent**, consultando o Obsidian RAG.
   - 🔒 **Gate 2**: Bloqueio ativo. Exige aprovação explícita do Usuário (Tech Lead).
4. **Enriquecimento Técnico**: Decomposição em tarefas granulares pelo **Spec Specialist Agent**.
   - 📋 **Definition of Ready (DoR)**: Spec completa, critérios de conclusão e exemplos práticos de I/O (Entradas/Saídas esperadas).
5. **Executando (Doing)**: Desenvolvimento TDD pelo **Coder Agent**, validação com **QA Agent** (com loop de auto-cura de até **2 tentativas** e **Imutabilidade do Teste**), execução no **Local Workspace Runner** e abertura de PR no GitHub.

---

## 3. Integração com Obsidian RAG e Memória

- O backend AdonisJS carrega o `@inovan.do/obsidian-rag-tools` via `ObsidianRagProvider`.
- As IAs utilizam as tools nativas para:
  - `obsidian_query_knowledge_base`: Busca semântica por padrões arquiteturais e notas de projeto.
  - `obsidian_read_note`: Leitura precisa de especificações prévias.
  - `obsidian_manage_session_memory`: Gravação de decisões e aprendizados na memória do projeto `proj-kanban`.

---

## 4. Repositório Oficial do Código

- **GitHub**: [jeanc-alves/eai-framework-autonomo-agent](https://github.com/jeanc-alves/eai-framework-autonomo-agent)
- **Localização Local**: `/home/jean/Projects/IA/IAFrameWork`
- **ADR de Referência**: `docs/architecture/adr/0004-monolith-inertia-adonisjs7.md`

---

## 5. Diretrizes de Qualidade, Padrões de Projeto & SonarQube

- **Documento no Repositório**: `docs/engineering/code-standards-and-patterns.md`
- **Normas Obrigatórias do Backend (Sonar Profile `_shared/sonar-backend`)**:
  - Segredos fora do código (variáveis `.env`, sem logs com dados sensíveis).
  - Validação estrita na borda via VineJS antes de qualquer regra de negócio (`S2077`, `S5693`).
  - Zero SQL Injection: queries via Lucid ORM com bindings tipados e eager loading (preload).
  - Tratamento de exceções com Domain Exceptions (proibido catch vazio ou engolir erros `S2486`, `S3696`).
- **Normas de Frontend (React 19 / Inertia via Context7)**:
  - Eliminação de estado redundante: valores calculados no render em vez de `useState` + `useEffect`.
  - Formulários e mutações com `useForm()` do Inertia (com error bags, dirty check e CSRF).
  - Componentes compostos (Compound Components) no estilo shadcn/ui.
- **Guardrails de Execução dos Agentes**:
  - Imutabilidade dos testes: arquivos `*.spec.ts` são Read-Only para o Coder Agent.
  - Máximo 2 tentativas de auto-cura no QA antes de escalar para aprovação humana.
