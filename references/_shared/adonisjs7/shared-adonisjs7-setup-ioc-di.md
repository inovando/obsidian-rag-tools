---
topic: "AdonisJS 6/7 Setup, IoC & Dependency Injection"
tags:
  - _shared/adonisjs7/ioc-di
  - stack/adonisjs7
sources: ["https://docs.adonisjs.com/guides/installation", "https://docs.adonisjs.com/guides/ioc-container", "https://docs.adonisjs.com/guides/dependency-injection"]
verified_by_reviewer: true
last_updated: "2026-06-18T14:10:00Z"
token_density:
  line_count: 91
  character_count: 3998
---

# AdonisJS 6/7 Setup, IoC & Dependency Injection

## TL;DR / Summary
- **Core Purpose**: AdonisJS 6/7 is a modern, TypeScript-first MVC framework that leverages native ESM, type-safe configuration, and a constructor-based Dependency Injection (DI) system managed by an IoC Container.
- **Key Takeaways**:
  - **IoC Container**: Resolves dependencies automatically using TypeScript metadata.
  - **Dependency Injection**: Utilizes the `@inject` decorator to perform dependency lookup at runtime.
  - **Type-safe Config**: Uses standard TypeScript config files validated at runtime by a schema-backed Env parser.

## Core Architecture & Concepts
- **IoC Container**: The engine managing the lifecycle of applications services. Allows swapping implementations (bind, singleton, alias).
- **TypeScript & ESM First**: Compiles directly via SWC/TSC, utilizing native Node.js ES Modules.
- **Env Validation**: Uses `@adonisjs/env` to define and validate environment variables at startup, preventing start if required variables are missing.
- **Dependency Injection (DI)**: Constructor dependencies are inspected using TypeScript `emitDecoratorMetadata` and automatically resolved.

## Technical Implementation & API Syntax

### IoC Container and DI Service
File: `app/services/payment_service.ts`
```typescript
import { inject } from '@adonisjs/core'

export class StripeGateway {
  public async charge(amount: number) {
    return { success: true, transactionId: `ch_${amount}` }
  }
}

// @inject decorator resolves StripeGateway argument automatically
@inject()
export class PaymentService {
  constructor(protected gateway: StripeGateway) {}

  public async processPayment(amount: number) {
    return this.gateway.charge(amount)
  }
}
```

File: `app/controllers/payments_controller.ts`
```typescript
import { inject } from '@adonisjs/core'
import { PaymentService } from '#services/payment_service'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class PaymentsController {
  constructor(protected paymentService: PaymentService) {}

  public async store({ request, response }: HttpContext) {
    const amount = request.input('amount')
    const result = await this.paymentService.processPayment(amount)
    return response.ok(result)
  }
}
```

### Config and Env Validation
File: `start/env.ts`
```typescript
import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  DB_HOST: Env.schema.string({ format: 'host' }),
})
```

## Common Gotchas & Edge Cases
- **Decorator Metadata Missing**: Constructor injection requires `emitDecoratorMetadata` and `experimentalDecorators` enabled in `tsconfig.json`. Otherwise, injection will fail with resolution errors.
- **Interface Resolution**: The IoC container cannot resolve TypeScript interfaces directly at runtime since interface type information is erased. Inject concrete classes or use token binding.
- **Circular Dependencies**: When two classes inject each other, it results in circular loops. Use lazy container resolution (`container.make`) to break circular references.

## Verification & Review
- Reviewed by: Reviewer Agent (reviewer_m3)
- Verification Steps: Validated against official AdonisJS 6/7 container and TypeScript configuration docs. Verified injection and runtime Env validation rules. Checked decorator configurations, IoC type safety limitations with interfaces, circular dependency strategies, and checked frontmatter compliance.
