---
topic: "Kanban App — Especificação de Tarefas"
tags: ["proj-kanban","spec","tarefas","kanban"]
sources: ["user-request"]
verified_by_reviewer: false
last_updated: "2026-10-07T17:38:51.264Z"
token_density:
  line_count: 34
  character_count: 1975
---
# Especificação de Tarefas (Cartões)

As tarefas são a unidade central de trabalho dentro do Kanban. Para garantir que o fluxo rigoroso de desenvolvimento (com aprovações e execução assíncrona/autônoma) funcione perfeitamente, o modelo de dados de uma tarefa deve ser rico e rastreável.

## Campos da Tarefa

### Metadados Básicos e Classificação
- **Título:** Resumo do que precisa ser feito.
- **Prioridade:** Nível de urgência/impacto (ex: Baixa, Média, Alta, Crítica).
- **Tags de Categoria:** Indicam a natureza da tarefa. Exemplos: `BUG`, `FEATURE`, `CODE REVIEW`, `QUALIDADE`. Pode haver múltiplas tags.

### Atores (Responsáveis)
- **Responsável pela Execução (Assignee):** Quem (desenvolvedor ou Agente IA) assumiu a execução da tarefa.
- **Responsável pela Revisão (Reviewer):** Quem validou ou aprovou a entrega técnica da tarefa.

### Documentação (Campos em Markdown)
- **História de Usuário (User Story):** Descrição focada no negócio e no usuário final (Visão de Produto).
- **Critérios de Aceite:** Checklist ou regras exatas que determinam quando a tarefa é considerada pronta.
- **Documentação Técnica para Execução:** (Spec) O core da Coluna de Enriquecimento Técnico. Deve conter arquitetura, I/O (entradas e saídas esperadas), regras de processamento e comportamento do código. É a única coisa que o executor deve ler para agir.

### Rastreabilidade e Auditoria
- **Histórico de Interações (Log):** Um mapeamento em formato de log imutável de todo o ciclo de vida da tarefa.
  - *O que deve gravar:* Mudanças de coluna, quem moveu, data/hora.
  - *Eventos de Gate:* Registra aprovações formais ou reprovações (idas e vindas entre as colunas), garantindo total visibilidade sobre os gargalos do fluxo.