---
topic: "AdonisJS 7 Repository Pattern & Lucid ORM Abstraction"
tags:
  - _shared/adonisjs7/repository
  - stack/adonisjs7
  - pattern/repository
  - persistence/lucid
sources:
  - "https://docs.adonisjs.com/guides/lucid/overview"
  - "https://docs.adonisjs.com/guides/concepts/dependency_injection"
verified_by_reviewer: true
last_updated: "2026-10-28T11:21:00Z"
token_density:
  line_count: 214
  character_count: 6746
---

# AdonisJS 7 Repository Pattern & Lucid ORM Abstraction

## TL;DR / Summary
- **Objetivo**: Desacoplar a lógica de negócio (UseCases) das minúcias de persistência do Lucid ORM e do dialeto SQL (PostgreSQL, SQLite, MySQL).
- **Vantagens Principais**:
  - Testabilidade imediata: permite injetar repositórios em memória (*In-Memory Mock Repositories*) nos testes unitários sem abrir conexões com banco real.
  - Centralização de consultas complexas, eager loading (`preload`) e filtros dinâmicos.
  - Conformidade com o Princípio de Inversão de Dependência (DIP do SOLID).

---

## 1. Estrutura de Arquivos Recomendada

```
app/
├── contracts/
│   └── task_repository_contract.ts   # Interface de domínio pura
├── repositories/
│   ├── lucid_task_repository.ts      # Implementação concreta via Lucid
│   └── in_memory_task_repository.ts  # Implementação mock para testes unitários rápidos
└── providers/
    └── repository_provider.ts        # Binding no IoC Container
```

---

## 2. Contrato de Domínio (Interface ou Abstract Class)

No TypeScript e AdonisJS 7, interfaces puras não geram metadata de reflexão em tempo de compilação. Para injeção por token de classe direta no container, utiliza-se uma classe abstrata ou um token de container:

```typescript
// app/contracts/task_repository_contract.ts
import type { TaskDTO } from '#types/task'
import type KanbanCard from '#models/kanban_card'

export abstract class TaskRepositoryContract {
  abstract findById(id: number): Promise<KanbanCard | null>
  abstract listByColumn(columnId: number): Promise<KanbanCard[]>
  abstract create(data: TaskDTO): Promise<KanbanCard>
  abstract save(card: KanbanCard): Promise<void>
  abstract delete(id: number): Promise<void>
}
```

---

## 3. Implementação Concreta com Lucid ORM

```typescript
// app/repositories/lucid_task_repository.ts
import { inject } from '@adonisjs/core'
import { Database } from '@adonisjs/lucid/database'
import KanbanCard from '#models/kanban_card'
import { TaskRepositoryContract } from '#contracts/task_repository_contract'
import type { TaskDTO } from '#types/task'

@inject()
export class LucidTaskRepository implements TaskRepositoryContract {
  constructor(protected db: Database) {}

  async findById(id: number): Promise<KanbanCard | null> {
    return KanbanCard.query()
      .where('id', id)
      .preload('column')
      .preload('events', (q) => q.orderBy('createdAt', 'desc'))
      .first()
  }

  async listByColumn(columnId: number): Promise<KanbanCard[]> {
    return KanbanCard.query()
      .where('columnId', columnId)
      .orderBy('position', 'asc')
  }

  async create(data: TaskDTO): Promise<KanbanCard> {
    return KanbanCard.create({
      columnId: data.columnId,
      title: data.title,
      description: data.description ?? null,
      priority: data.priority ?? 'medium',
      progress: data.progress ?? 0,
      metadataJson: JSON.stringify(data.metadata ?? {}),
    })
  }

  async save(card: KanbanCard): Promise<void> {
    await card.save()
  }

  async delete(id: number): Promise<void> {
    const card = await KanbanCard.find(id)
    if (card) {
      await card.delete()
    }
  }
}
```

---

## 4. Registro no IoC Container (Service Provider)

```typescript
// providers/repository_provider.ts
import type { ApplicationService } from '@adonisjs/core/types'
import { TaskRepositoryContract } from '#contracts/task_repository_contract'
import { LucidTaskRepository } from '#repositories/lucid_task_repository'

export default class RepositoryProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    // Liga a classe abstrata de contrato à implementação Lucid concreta
    this.app.container.singleton(TaskRepositoryContract, (resolver) => {
      return resolver.make(LucidTaskRepository)
    })
  }
}
```

---

## 5. Consumo no UseCase via `@inject()`

```typescript
// app/use_cases/tasks/get_task_use_case.ts
import { inject } from '@adonisjs/core'
import { TaskRepositoryContract } from '#contracts/task_repository_contract'
import { ResourceNotFoundException } from '#exceptions/resource_not_found_exception'

@inject()
export class GetTaskUseCase {
  constructor(protected taskRepo: TaskRepositoryContract) {}

  async execute(id: number) {
    const task = await this.taskRepo.findById(id)

    if (!task) {
      throw new ResourceNotFoundException('Tarefa não encontrada')
    }

    return { task }
  }
}
```

---

## 6. Testabilidade: In-Memory Mock Repository

Nos testes unitários com Japa, você pode testar a lógica do UseCase sem precisar inicializar conexões de banco de dados:

```typescript
// tests/unit/get_task_use_case.spec.ts
import { test } from '@japa/runner'
import { GetTaskUseCase } from '#use_cases/tasks/get_task_use_case'
import { TaskRepositoryContract } from '#contracts/task_repository_contract'
import type KanbanCard from '#models/kanban_card'

class InMemoryTaskRepository implements TaskRepositoryContract {
  public items: KanbanCard[] = []

  async findById(id: number) {
    return this.items.find((i) => i.id === id) ?? null
  }
  async listByColumn() { return [] }
  async create() { throw new Error('Not implemented') }
  async save() {}
  async delete() {}
}

test.group('GetTaskUseCase Unit', () => {
  test('lança ResourceNotFoundException se a tarefa não existir', async ({ assert }) => {
    const mockRepo = new InMemoryTaskRepository()
    const useCase = new GetTaskUseCase(mockRepo)

    await assert.rejects(async () => {
      await useCase.execute(999)
    }, 'Tarefa não encontrada')
  })
})
```

---

## 7. DOs & DON'Ts (Anti-Patterns)

### ❌ Anti-Patterns:
- **Leaking Lucid Query Builder no Controller**: Fazer `Task.query().where(...)` espalhado em dezenas de controllers diferentes.
- **N+1 Queries**: Esquecer de carregar relacionamentos via `preload()` no repositório.
- **Regras de Negócio no Repository**: Adicionar validações de perfil, envio de e-mails ou cálculos complexos dentro do repositório (o repositório deve apenas persistir e recuperar dados).

### ✅ Best Practices:
- Utilizar **Query Scopes** no modelo Lucid (`static active = scope(...)`) e reutilizá-los dentro dos métodos de repositório.
- Suportar transações recebendo opcionalmente um cliente transacional (`trx`).
- Manter assinaturas de repositório limpas retornando entidades ou DTOs.
