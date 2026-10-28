---
topic: "Kanban App — Integrações IA e Orquestração"
tags: ["proj-kanban","spec","integracao","ia","llm","orchestration","mcp","skills","rag"]
sources: ["user-request"]
verified_by_reviewer: false
last_updated: "2026-10-07T17:55:52.854Z"
token_density:
  line_count: 32
  character_count: 2612
---
# Integrações de IA e Orquestração (LLM Kanban)

A essência desta aplicação é servir como uma central de comando orquestrada (um HUB de IAs), permitindo que vários LLMs e provedores diferentes atuem como "membros da equipe de engenharia de software" dentro de um quadro Kanban.

## Gestão de Provedores e Contas (Providers)
- **Conexões do Usuário:** O sistema permite gerenciar chaves de API para diferentes serviços (Claude, Gemini, e futuramente locais/gratuitos via OpenCode).
- **Flexibilidade:** É possível conectar múltiplas contas do mesmo provedor.

## Contexto Rico: Dynamic Skills & RAG
Para que a IA não seja "burra" sobre o contexto do projeto ao receber uma tarefa, o orquestrador fará duas injeções críticas de inteligência:
1. **Dynamic Skills:** A depender das *Tags* da tarefa (ex: `BUG`, `FEATURE`), o sistema carrega um conjunto de "Skills" (instruções sistêmicas precisas de como resolver ou documentar aquele tipo de problema) e injeta no prompt da IA.
2. **Integração @inovan.do/obsidian-rag-tools:** O pacote MCP que você criou será integrado ao core do AdonisJS. Dessa forma, as IAs ganham como "Tools" nativas a capacidade de buscar e ler documentos do seu Obsidian RAG durante a fase de planejamento. O Agente passa a ter memória do projeto real.

## A Grande Sacada: AdonisJS como Servidor MCP (Active Hub)
A interação das IAs com o Kanban acontece em duas vias:
1. **Event-Driven (Passiva):** A tarefa cai na coluna, o worker do Adonis acorda e manda pro LLM responsável da coluna, já munido com as Skills dinâmicas e as ferramentas de RAG.
2. **MCP Server (Ativa/Autônoma):** O AdonisJS expõe ferramentas do Kanban (como `create_task`, `move_column`, `update_spec`) além do pacote RAG. Modelos inteligentes não apenas respondem texto; eles usam as ferramentas para arquitetar sozinhos, extraindo dados do Obsidian e criando os sub-cards perfeitamente no Kanban.

## Vinculação e Execução (Worker Loop)
- **Vinculação:** O usuário escolhe uma Coluna e associa a ela um Agente (Conta + Modelo).
- **Loop:** A IA analisa a tarefa, as Skills carregadas e os documentos RAG, toma ações usando as tools (Agentic Loop no BullMQ), e só finaliza quando atende o que foi pedido.
- **Gates Estratégicos:** Você aprova transições chave. Todo o intermédio é operado magicamente pelo HUB de IAs.