---
topic: "Kanban App — Escopo do MVP"
tags: ["proj-kanban","spec","mvp","llm","mcp","dashboard"]
sources: ["user-request"]
verified_by_reviewer: false
last_updated: "2026-10-07T17:53:52.694Z"
token_density:
  line_count: 33
  character_count: 2616
---
# Escopo do MVP (Minimum Viable Product)

O objetivo inicial é construir o ciclo de ponta a ponta do **Kanban for LLMs** funcionando na prática, priorizando as ferramentas de alta capacidade que você já possui, sem engessar a plataforma para integrações futuras.

## 1. Integrações de IA Oficiais do MVP
No MVP, o sistema exigirá apenas que o usuário insira as chaves de API para rodar os seguintes provedores:
- **Anthropic (Claude):** Uso da sua assinatura existente para acessar modelos como Sonnet, Opus.
- **Google IA / Antigravity (Gemini):** Uso da sua assinatura para os modelos da família Gemini.

### Preparação para o Futuro (OpenCode, Ollama, etc)
O motor de integração no backend (AdonisJS) será construído utilizando o padrão de projeto *Adapter* ou *Strategy*. Isso garante plugar o **OpenCode** ou modelos gratuitos no futuro sem alterar nenhuma regra de negócio.

## 2. Servidor MCP (O Hub Autônomo)
O backend em AdonisJS 7 não será apenas uma API REST passiva. Ele funcionará como um **Servidor MCP (Model Context Protocol)**. 
- **Tools Expostas:** O sistema vai expor ferramentas (Tools) diretamente para as IAs, como `create_task`, `move_task`, `update_spec`, `add_log`.
- **Inteligência Ativa:** Modelos mais robustos e inteligentes poderão consumir esse MCP para atuar de forma proativa. Exemplo: Na fase de "Enriquecimento Técnico", o Agente pode usar a tool `create_task` para gerar as subtarefas técnicas automaticamente e movimentá-las pelo board, sem ficar travado exigindo aprovação manual a cada micro-passo. O Kanban vira um verdadeiro HUB operado pelas IAs.

## 3. Fluxo Core a ser Entregue
- **Kanban Base:** Criação de Projetos, Colunas Dinâmicas e Tarefas ricas.
- **Associação de Agente:** Interface para editar a Coluna, selecionar o Provedor (Claude/Google) e o Modelo Específico.
- **Worker (Event-Driven):** Um worker em background (ex: BullMQ) que escuta sempre que um card entra em uma coluna e dispara a requisição.
- **Gates Manuais (Aprovação):** Botão para transições críticas (macro-etapas), enquanto a execução interna (micro-passos via MCP) pode ser totalmente autônoma.
- **Painel Global em Tempo Real (Command Center):** Dashboard unificado que exibe ao vivo (via WebSockets) todas as tarefas que estão em andamento sob responsabilidade das IAs, agregando todos os projetos em uma única tela de observabilidade.