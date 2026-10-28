---
topic: "Diretrizes de Desenvolvimento do Rimatur"
tags: ["diretrizes","rimatur","refatoracao","boas-praticas"]
sources: ["rimatur"]
verified_by_reviewer: false
last_updated: "2026-06-23T18:55:42.010Z"
token_density:
  line_count: 35
  character_count: 2470
---
# Diretrizes de Desenvolvimento do Projeto Rimatur

Este documento registra as regras estritas de implementação acordadas para a refatoração do processamento de motoristas e desenvolvimentos futuros no projeto Rimatur.

## 1. Processamento Cru (Sem Reuso / Otimizações de Rota)
* Não deve haver compartilhamento ou reaproveitamento de motoristas ou veículos entre rotas distintas (`roteirizacao_id` diferentes).
* Cada motorista fica associado exclusivamente a uma única rota.
* Reuso do mesmo motorista é permitido apenas para a mesma rota (`roteirizacao_id`) em momentos ou dias diferentes, desde que respeitados os limites de jornada e intervalos.

## 2. Padrões de Nomenclatura
* **Idioma:** Todas as variáveis, constantes e funções auxiliares criadas devem ser obrigatoriamente nomeadas em **português** para facilitar o entendimento do time de desenvolvimento local.

## 3. Estruturas de Controle e Decisão (Regra Strict do IF e Object Literals)
* **Proibição do `else`:** O uso de `else`, `else if` ou `if else` é terminantemente **proibido** em qualquer hipótese no código novo ou refatorado.
* **Alternativas permitidas:**
  * Uso de **early returns** (retorno antecipado) para encerrar funções assim que uma condição for atendida.
  * Uso de múltiplos blocos `if` independentes caso fluxos diferentes precisem ser avaliados consecutivamente.
* **Uso de Object Literals:** Quando houver muitas condições/estruturas condicionais repetitivas (equivalente a múltiplos `if`s ou a um `switch` longo), deve-se adotar o padrão de **Object Literals** (dicionários chave-valor/chave-função) em Javascript para resolver a seleção lógica.

## 4. Jornada de Trabalho e Horas Noturnas
* A jornada de trabalho útil do motorista deve ser reduzida/corrigida se houver trabalho no período noturno (das 22h às 5h).
* O valor do desconto deve ser obtido a partir da configuração da jornada correspondente (`desconto_jornada_noturna`).
* O motorista não pode iniciar um serviço se o seu horário de término (incluindo tempo de retorno à garagem se aplicável) ultrapassar o fim da jornada útil atualizada com o desconto noturno.
* O motorista não pode realizar serviços durante o horário do seu intervalo obrigatório.
