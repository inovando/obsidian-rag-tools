---
topic: "Diretrizes de Clean Code e Otimização de Relatório de Passageiros"
tags: ["clean-code","sonar","performance","guidelines"]
sources: ["https://git.inovan.do/rimatur/api-portal-rimatur/-/merge_requests/2503","https://git.inovan.do/rimatur/next-portal-rimatur/-/merge_requests/2380"]
verified_by_reviewer: false
last_updated: "2026-09-22T14:55:32.550Z"
token_density:
  line_count: 22
  character_count: 1859
---
# Diretrizes de Clean Code e Otimização de Relatório de Passageiros

## 1. Diretrizes de Código Obrigatórias
- **Importações no Topo**: NUNCA declarar `import`, `require` ou chamadas `use()` do AdonisJS dentro do corpo de funções, métodos ou escopos locais. Todas as dependências devem ser declaradas obrigatoriamente no topo do arquivo.
- **Ausência de Comentários**: NUNCA adicionar ou subir comentários inline, blocos explicativos no código ou trechos de código comentados. O código deve ser estritamente limpo e autoexplicativo por meio de boa estruturação e nomenclatura clara de funções e variáveis.
- **Complexidade Cognitiva Sonar**: Manter a pontuação de complexidade cognitiva de todas as funções estritamente abaixo ou igual a 15 (Sonar limit: 15).

## 2. Solução e Otimização do Relatório de Passageiros
- **Batch Querying**: Substituído o padrão N+1 por consultas em lote via `whereIn` e mapeamento em memória (`Map`).
- **Hoisting de `.toJSON()`**: A chamada `.toJSON()` do Adonis Lucid ORM foi movida para fora dos loops de iteração de passageiros, reduzindo o tempo de CPU por rota de 5.97s para 70ms.
- **Fila Assíncrona Bull JS**: Implementada fila de processamento assíncrono com Redis para geração de relatórios volumosos em segundo plano e polling via React Query no frontend.
- **Higienização de Dados**: O campo `matricula` teve as aspas simples iniciais salvas no banco removidas via `.replace(/^'+/, '').trim()`.