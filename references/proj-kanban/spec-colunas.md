---
topic: "Kanban App — Especificação de Colunas"
tags: ["proj-kanban","spec","colunas","pipeline","kanban","llm"]
sources: ["user-request"]
verified_by_reviewer: false
last_updated: "2026-10-07T17:41:49.997Z"
token_density:
  line_count: 30
  character_count: 2146
---
# Especificação de Colunas, Pipelines e Agentes

A mecânica do Kanban gira em torno das Colunas e de como as tarefas fluem entre elas. Com a evolução do escopo, o sistema funciona não apenas como um gerenciador visual, mas como um **Orquestrador de Agentes Autônomos (Kanban for LLMs)**, onde as colunas agem como filas de execução para modelos de Inteligência Artificial.

## Estrutura de uma Coluna
Para suportar o conceito de orquestração autônoma e pipelines dinâmicos, o modelo de uma Coluna define:
- **Nome/Título:** Identificador amigável (ex: Refinamento Técnico).
- **Ordem:** Posição no quadro.
- **Responsável Autônomo (Agente/LLM):** A coluna permite configurar qual provedor e qual modelo de IA (ex: Claude 3.5 Sonnet, GPT-4o) será o responsável por executar as tarefas daquela etapa.
- **Regras e Gatilhos de Pipeline:**
  - **Gatilho de Entrada (Automação):** Ao arrastar (ou mover) uma tarefa para esta coluna, o backend dispara o payload da tarefa para o Agente responsável de forma automática.
  - **Gates de Saída (Aprovação):** Bloqueios que exigem intervenção humana antes que a tarefa siga adiante. É a garantia de que, mesmo sendo autônomo, o Agente não vai alocar recursos nas próximas fases sem a validação do Usuário.

## Integração Dinâmica com o Template de Tecnologia
Esse modelo brilha no template padrão de desenvolvimento:
- **Exploração:** Inbox aberto.
- **Refinamento e Planejamento:** Um Agente focado em Negócios atua refinando a ideia. **Saída:** Exige Aprovação Humana (Product Owner).
- **Refinamento Técnico:** Agente focado em Arquitetura atua. **Saída:** Exige Aprovação Humana (Tech Lead).
- **Enriquecimento Técnico:** Agente Especialista em Spec cria as tarefas técnicas. Requer revisão até maturação.
- **Executando:** Agente Executor de Código (ex: Claude Code) consome a Spec perfeita, gera a solução e documenta a conclusão.