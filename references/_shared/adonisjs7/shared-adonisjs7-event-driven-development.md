---
topic: "AdonisJS 7 Event-Driven Development (EDD) & Asynchronous Architecture"
tags:
  - _shared/adonisjs7/events
  - stack/adonisjs7
  - architecture/event-driven
  - pattern/observer
sources:
  - "https://docs.adonisjs.com/guides/digging_deeper/emitter"
verified_by_reviewer: true
last_updated: "2026-10-28T11:23:00Z"
token_density:
  line_count: 170
  character_count: 5259
---

# AdonisJS 7 Event-Driven Development (EDD) & Asynchronous Architecture

## TL;DR / Summary
- **Objetivo**: O desenvolvimento orientado a eventos (**Event-Driven Development - EDD**) desacopla a lógica primária de negócio (síncrona e crítica) dos seus efeitos secundários (auditoria, notificações, webhooks, métricas, disparo de agentes autônomos).
- **Vantagens Principais**:
  - **Latência Reduzida**: A requisição do usuário ou chamada de API responde imediatamente após a mutação principal, sem esperar I/O de terceiros.
  - **Single Responsibility (SRP)**: O UseCase não precisa conhecer e-mails, Slack, WebSocket ou pipelines de agentes. Ele apenas anuncia que uma transição de estado ocorreu (`emitter.emit()`).
  - **Resiliência**: Falhas em listeners secundários não abortam operações de banco já commitadas.

---

## 1. Definição Tipada de Eventos

No AdonisJS 7, você pode utilizar **Eventos Baseados em Strings com Tipagem Global** ou **Eventos Baseados em Classes**:

### Abordagem A: Interface Augmentation (`types/events.ts`)
```typescript
// types/events.ts
import type KanbanCard from '#models/kanban_card'

declare module '@adonisjs/core/types' {
  interface EventsList {
    'card:created': { card: KanbanCard; createdBy: string }
    'card:moved': { cardId: number; fromColumnId: number; toColumnId: number; userId?: number }
    'agent:task_completed': { taskId: number; agentName: string; tokensUsed: number }
  }
}
```

### Abordagem B: Class-based Events (`app/events/card_moved_event.ts`)
```typescript
// app/events/card_moved_event.ts
import { BaseEvent } from '@adonisjs/core/events'

export default class CardMovedEvent extends BaseEvent {
  constructor(
    public readonly cardId: number,
    public readonly fromColumnId: number,
    public readonly toColumnId: number,
    public readonly userId?: number
  ) {
    super()
  }
}
```

---

## 2. Emissão de Eventos dentro do UseCase

Os eventos devem ser emitidos **após** a conclusão bem-sucedida da transação no banco de dados:

```typescript
// app/use_cases/cards/move_card_use_case.ts
import { inject } from '@adonisjs/core'
import emitter from '@adonisjs/core/services/emitter'
import CardMovedEvent from '#events/card_moved_event'

@inject()
export class MoveCardUseCase {
  async execute(input: MoveCardInput) {
    // 1. Executa transação no banco
    await this.db.transaction(async (trx) => {
      // ... mutação das posições e colunas ...
    })

    // 2. Notifica o ecossistema após commit seguro
    await emitter.emit(new CardMovedEvent(card.id, sourceCol, targetCol, input.userId))

    return { card }
  }
}
```

---

## 3. Listeners Dedicados e Desacoplados

Cada efeito colateral possui sua própria classe de listener em `app/listeners/`:

```typescript
// app/listeners/record_task_audit_listener.ts
import { inject } from '@adonisjs/core'
import TaskEvent from '#models/task_event'
import type CardMovedEvent from '#events/card_moved_event'

@inject()
export default class RecordTaskAuditListener {
  async handle(event: CardMovedEvent) {
    await TaskEvent.create({
      cardId: event.cardId,
      agentName: 'System / EventBus',
      eventType: 'card_moved',
      payloadJson: JSON.stringify({
        fromColumnId: event.fromColumnId,
        toColumnId: event.toColumnId,
        userId: event.userId,
      }),
    })
  }
}
```

```typescript
// app/listeners/trigger_ai_agent_listener.ts
import { inject } from '@adonisjs/core'
import type CardMovedEvent from '#events/card_moved_event'

@inject()
export default class TriggerAIAgentListener {
  async handle(event: CardMovedEvent) {
    // Se movido para 'In Progress', aciona o agente Claude/Gemini em background
    if (event.toColumnId === COLUMN_IN_PROGRESS_ID) {
      // Disparo não bloqueante de tarefa autônoma
    }
  }
}
```

---

## 4. Registro no Ponto de Entrada (`start/events.ts`)

```typescript
// start/events.ts
import emitter from '@adonisjs/core/services/emitter'
import CardMovedEvent from '#events/card_moved_event'
import RecordTaskAuditListener from '#listeners/record_task_audit_listener'
import TriggerAIAgentListener from '#listeners/trigger_ai_agent_listener'

emitter.listen(CardMovedEvent, [
  RecordTaskAuditListener,
  TriggerAIAgentListener,
])
```

---

## 5. Boas Práticas de Transacionalidade (Transactional Outbox)

### ⚠️ Armadilha Comum:
Emitir eventos antes de commitar a transação:
```typescript
// ❌ ANTI-PATTERN:
await db.transaction(async (trx) => {
  await card.save()
  await emitter.emit(new CardMovedEvent(...)) // Perigo! Listener roda, mas o commit pode falhar!
})
```

### ✅ Prática Recomendada:
- Emitir eventos **sempre fora/após** o bloco `db.transaction(...)`.
- Para sistemas com garantias estritas de entrega (*at-least-once*), salvar o evento em uma tabela `outbox_events` na mesma transação e ter um worker lendo e emitindo para o Redis/RabbitMQ.
