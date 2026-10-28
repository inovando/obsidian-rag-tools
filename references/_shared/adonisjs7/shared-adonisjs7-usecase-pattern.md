---
topic: "AdonisJS 7 UseCase Pattern & Application Layer Design"
tags:
  - _shared/adonisjs7/use-case
  - stack/adonisjs7
  - pattern/use-case
  - clean-architecture
sources:
  - "https://docs.adonisjs.com/guides/concepts/dependency_injection"
verified_by_reviewer: true
last_updated: "2026-10-28T11:22:00Z"
token_density:
  line_count: 156
  character_count: 5561
---

# AdonisJS 7 UseCase Pattern & Application Layer Design

## TL;DR / Summary
- **Objetivo**: O padrão **UseCase** (ou *Interactor*) isola e encapsula cada operação de negócio em uma única classe com um único ponto de entrada (`execute()`).
- **Princípios Fundamentais**:
  - **Single Responsibility Principle (SRP)**: Cada UseCase realiza exclusivamente um caso de uso do sistema (`CreateCardUseCase`, `MoveCardUseCase`, `DeleteColumnUseCase`).
  - **Isolamento Total do Protocolo HTTP**: Um UseCase nunca conhece `HttpContext`, `request` ou `response`. Ele recebe DTOs primitivos puros e retorna resultados serializáveis.
  - **Injeção de Dependências**: Decorado com `@inject()` e resolvido nativamente pelo IoC Container do AdonisJS 7.
  - **Orquestração de Transações**: Controla os limites de transação (`db.transaction()`) e o disparo de eventos de domínio.

---

## 1. Anatomia Canônica de um UseCase no AdonisJS 7

```typescript
// app/use_cases/cards/move_card_use_case.ts
import { inject } from '@adonisjs/core'
import { Database } from '@adonisjs/lucid/database'
import emitter from '@adonisjs/core/services/emitter'
import KanbanCard from '#models/kanban_card'
import KanbanColumn from '#models/kanban_column'
import { ResourceNotFoundException } from '#exceptions/resource_not_found_exception'
import { KanbanTransformer, type SerializedKanbanCard } from '#transformers/kanban_transformer'
import type { MoveCardDTO } from '#validators/cards/move_card_validator'

export interface MoveCardInput extends MoveCardDTO {
  id: number
  userId?: number
}

export interface MoveCardOutput {
  card: SerializedKanbanCard
}

@inject()
export class MoveCardUseCase {
  constructor(protected db: Database) {}

  async execute(input: MoveCardInput): Promise<MoveCardOutput> {
    // 1. Cláusulas de Guarda / Validação de Existência
    const card = await KanbanCard.find(input.id)
    if (!card) {
      throw new ResourceNotFoundException('Card não encontrado')
    }

    const targetColumn = await KanbanColumn.find(input.targetColumnId)
    if (!targetColumn) {
      throw new ResourceNotFoundException('Coluna destino não encontrada')
    }

    const sourceColumnId = card.columnId
    const targetColumnId = input.targetColumnId

    // 2. Limite Transacional de Mutação
    await this.db.transaction(async (trx) => {
      card.useTransaction(trx)
      card.columnId = targetColumnId
      card.position = input.targetIndex ?? 0
      await card.save()
    })

    // 3. Disparo de Evento de Domínio Desacoplado
    await emitter.emit('card:moved', {
      cardId: card.id,
      fromColumnId: sourceColumnId,
      toColumnId: targetColumnId,
      userId: input.userId,
    })

    // 4. Retorno de DTO Puro Transformado
    return {
      card: KanbanTransformer.transformCard(card),
    }
  }
}
```

---

## 2. Como o Controller Consome o UseCase (Thin Controller)

O Controller atua como mero adaptador entre o protocolo HTTP e a camada de aplicação:

```typescript
// app/controllers/cards_controller.ts
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BaseController from '#controllers/base_controller'
import { moveCardValidator } from '#validators/cards/move_card_validator'
import { MoveCardUseCase } from '#use_cases/cards/move_card_use_case'

@inject()
export default class CardsController extends BaseController {
  constructor(protected moveCardUseCase: MoveCardUseCase) {
    super()
  }

  async move({ params, request, response, auth }: HttpContext) {
    // 1. Validação na borda com VineJS
    const payload = await request.validateUsing(moveCardValidator)

    // 2. Execução do UseCase passando DTO puro
    const result = await this.moveCardUseCase.execute({
      id: Number(params.id),
      userId: auth?.user?.id,
      ...payload,
    })

    // 3. Resposta semântica via BaseController
    return this.ok(response, result)
  }
}
```

---

## 3. Diretrizes de Projeto & Comparação

### ❌ Anti-Patterns (O que NÃO fazer):
- **Passar `HttpContext` para o UseCase**:
  ```typescript
  // ❌ PÉSSIMO: Acopla regra de negócio com o framework web
  class BadUseCase {
    async execute(ctx: HttpContext) {
      const id = ctx.params.id // Impossibilita chamar de um CLI ou Job de fila!
      ctx.response.status(200) // Mistura I/O com domínio
    }
  }
  ```
- **Monolito de Ações em uma Única Classe**:
  Criar um `CardService` gigante com 40 métodos (`create`, `update`, `move`, `archive`, `duplicate`, `share`, `import`, `export`). Dificulta manutenção, merge conflicts e quebra o SRP.
- **Instanciar com `new UseCase()`**:
  Quebra a injeção do container IoC e impede a substituição de dependências por mocks em testes.

### ✅ Best Practices (O que FAZER):
- **Uma Classe por Ação**: Cada UseCase tem um único método público `execute()`.
- **DTOs Tipados**: Declare `UseCaseInput` e `UseCaseOutput` explicitamente.
- **Cláusulas de Guarda no Topo**: Valide todas as condições de erro no início do método. Zero `else`.
- **Exceções Tipadas**: Lance `ResourceNotFoundException`, `BadRequestException` ou `UnauthorizedException`. Deixe o `HttpExceptionHandler` converter para a resposta JSON adequada.
