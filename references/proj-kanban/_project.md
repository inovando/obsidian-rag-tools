---
topic: Kanban App — Especificação de Fluxo e Projeto
tags:
  - proj-kanban
  - meta/project
  - kanban
  - workflow
sources:
  - user-request
verified_by_reviewer: false
last_updated: '2026-10-07T17:39:19.589Z'
token_density:
  line_count: 64
  character_count: 3875
---
# Projeto: Kanban App (Developer & AI Workflow)

## Visão Geral
Aplicação web para gerenciamento de tarefas estruturada em quadros Kanban (um por projeto). O diferencial do sistema é o foco na jornada de especificação e desenvolvimento, com colunas configuráveis, mas partindo de um padrão (template) rigoroso voltado à tecnologia, que embasa a execução por desenvolvedores e agentes de IA com o máximo de assertividade.

## Fluxo Padrão (Template de Tecnologia)

O template base organiza o fluxo de trabalho em etapas evolutivas de abstração, impondo "gates" (barreiras de aprovação) para garantir a qualidade antes da execução.

### Coluna 1: Exploração (Discovery)
- **Objetivo:** Levantamento de requisitos de negócio e funcionalidades de maneira não técnica (visão de produto/ideia).
- **Comportamento:** Funciona como a entrada (inbox) bruta do que se deseja fazer no projeto.

### Coluna 2: Refinamento e Planejamento
- **Objetivo:** Refinar as tarefas da fase de exploração, melhorando o requisito sob a ótica de negócio de maneira aprofundada.
- **Regra de Transição:** Bloqueio ativo. A tarefa só segue para a próxima coluna com a **aprovação explícita do Usuário (Product Owner/Você)**.

### Coluna 3: Refinamento Técnico
- **Objetivo:** Traduzir os requisitos de negócio aprovados em lógica e arquitetura técnica agnóstica (sem considerar linguagem, framework ou código fonte).
- **Regra de Transição:** Bloqueio ativo. O refinamento da lógica e da abordagem técnica depende de **nova aprovação do Usuário** para avançar.

### Coluna 4: Enriquecimento Técnico
- **Objetivo:** Derivar a tarefa principal em tarefas técnicas granulares para cada ponto mapeado no refinamento técnico.
- **Regra de Transição:** Revisão contínua. As tarefas não avançam até que o escopo técnico proposto esteja 100% maduro e atenda a todos os requisitos arquitetônicos definidos.

### Coluna 5: Executando (Doing)
- **Objetivo:** Identificar claramente quais tarefas técnicas estão sendo desenvolvidas e por quem (desenvolvedor ou Agente de IA).
- **Padrão Rigoroso de Qualidade (Definition of Ready):** Quem for executar não deve precisar de contexto externo. A tarefa deve ser autocontida e incluir obrigatoriamente:
  - **Spec:** Especificação clara do que deve ser feito.
  - **Critérios de Aceite:** Regras explícitas de conclusão.
  - **Entradas e Saídas (I/O):** Exemplos práticos ("Como o dado A deve entrar", "Qual o comportamento durante o processamento", "Como deve sair").

---

## Princípios Arquiteturais e Dinâmica do Sistema
- **Quadros:** Relacionamento 1:1 com os Projetos.
- **Colunas Dinâmicas com Regras:** Embora customizáveis, as colunas suportam mecânicas de **Gates de Aprovação** atrelados a papéis/usuários específicos.
- **Isolamento de Contexto na Execução:** O foco principal da fase final é produzir documentação granular ("Enriquecimento Técnico") que zere a ambiguidade na fase de "Execução".

## Stack Tecnológica Oficial (Consolidada)
- **Monólito Moderno Unificado:** AdonisJS 7 + Inertia.js (React + Tailwind CSS + shadcn/ui) em porta única (`3333`).
- **Orquestração Assíncrona & Filas:** BullMQ + Redis.
- **Servidor MCP:** Model Context Protocol ativo desacoplado (`bin/mcp.ts` ou SSE).
- **RAG & Dynamic Skills:** `@inovan.do/obsidian-rag-tools` com provider desacoplado.

## Detalhamentos Individuais
As sub-especificações foram mapeadas separadamente para manter a organização:
- [[proj-kanban/spec-tarefas]]: Estrutura completa de campos da Tarefa, Histórico e Documentação Técnica.
- [[proj-kanban/spec-colunas]]: Modelo de Pipeline dinâmico e regras de transição.