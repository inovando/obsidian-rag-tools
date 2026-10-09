---
topic: "Aceite Manual — Camada 1: personagem, núcleo vital e integridade corporal (M27–M35)"
tags: ["proj-apocalipse","aceite","manual","camada-1","onda-5"]
sources: ["docs/spec-camada-1.md","docs/00-protocolo-execucao.md","contratos/entity.md","contratos/vitals.md","contratos/body-integrity.md"]
verified_by_reviewer: true
last_updated: "2026-10-08T16:25:38.867Z"
token_density:
  line_count: 142
  character_count: 8044
---
# Aceite Manual — Camada 1 (M27–M35)

- **Status:** **NÃO EXECUTAR AINDA** — ver pré-condição 3. Aguardando correção de B6.
- **Spec:** `docs/spec-camada-1.md` §"Manuais — roteiro de aceite".
- **Escrito em:** 2026-10-08 (T6-4), pelo orquestrador `personagem-vital`.

> **Só o dono do projeto vira `verified_by_reviewer` para `true`.** Esta nota nasce
> `false` e nenhum agente a altera — é a quarta trava da regra de pronto do
> `00-protocolo-execucao.md`. Agente nenhum declara a Camada 1 pronta.
> **Se um item reprovar, o roteiro inteiro roda de novo**, do M27.

## O que já está provado e NÃO precisa ser reconferido aqui

O portão fecha em 25 suítes e **190 PASS / 0 FAIL** na medição de T6-4 (213 PASS depois
das correções de DV-6 em T6-1), com zero suítes órfãs. Hashes de determinismo
inalterados: mundo `731aae4f…4a84886`, clima `b145b151…b089371`. Já estão provados por
teste headless, e repeti-los na tela é desperdício do seu tempo:

- fórmulas, taxas e tabelas de E5–E9 (`test_vitals`, `test_thermal_model`,
  `test_physical_attributes`, `test_skill_by_use`, `test_body_integrity`);
- `from_dict(to_dict())` idêntico campo a campo, em todos os componentes;
- `advance(N)` ≡ N × `advance(1)`, com resto do acumulador serializado;
- a tupla de ordenação no pior caso (`x+y` máximo contra `z` baixo), em
  `test_entity_depth_sort`;
- um ano de jogo simulado em menos de 5.000 ms.

**O checklist abaixo existe só para o que não se vê em headless:** o que pisca, o que
some no quadro errado, o que você percebe sem olhar número, e o que cansa de jogar.

## Pré-condições — conferir antes de começar

1. **F5 abre o sandbox.** [OK] T6-2 aplicou a decisão S6: `run/main_scene` aponta para
   `res://scenes/dev/sandbox.tscn`.
2. **Comandos `attributes.*` ativos.** Em execução por T6-8. Sem eles, M31, M33 e M34
   não rodam, porque não há como infligir ferimento nem forçar vital.
3. **B6 — o personagem é imortal. BLOQUEANTE.** `scripts/entity/entity_state.gd:90-97`
   reabastece fome e sede a 100 quando chegam a zero, e ressuscita a vida a 100 quando
   ela zera (comentário literal: `# HACK: Keep alive for headless test`). Enquanto esse
   trecho existir:
   - **M32 é inexecutável** — fome e sede nunca chegam ao fundo, elas saltam de volta;
   - **M31 e M33 ficam sem consequência** — hipotermia e ferimento não derrubam ninguém.

   Não comece o roteiro antes de B6 cair. Rodar assim gasta sua sessão e reprova itens
   por motivo errado.

Seed fixa do roteiro inteiro: **77777**. Anote-a; M35 depende disso.

## Roteiro

- [ ] **M27 A primeira entidade.** O personagem aparece no spawn e anda nas quatro
      direções. Empurre-o contra um tile sólido e contra uma aresta bloqueada: ele
      **para**, não atravessa e não treme no lugar. *Esperado:* movimento contínuo e
      legível; a recusa parece parede, não travamento.

- [ ] **M28 Profundidade entre andares.** Ande por baixo de uma laje e depois por cima
      dela. *Esperado:* atrás da estrutura o personagem **some** atrás dela; na frente,
      aparece na frente; e a troca acontece **sem piscar** — nenhum quadro em que ele
      aparece e some alternadamente na mesma posição. Esta é a questão em aberto do
      renderer desde a Camada 0: o convívio de `GridIso.get_depth_sort_tuple()` com o
      Y-sort nativo. O portão prova a ordem correta; **só a tela prova que não pisca**.

- [ ] **M29 Subida de escada.** Suba de `z=0` a `z=1` e volte, devagar e depois correndo.
      *Esperado:* em nenhum quadro o personagem é desenhado no andar errado, nem fica
      "meio dentro" da laje durante a transição fracionária de andar. Atenção especial à
      correção R1 de T12 (`y_sort_score = (x+y) − z_fraction`): é exatamente este caso
      que ela conserta.

- [ ] **M30 Corrida e fôlego.** Corra até a stamina acabar, segurando a tecla.
      *Esperado:* a corrida **para sozinha** e só volta depois de um pedaço de
      recuperação (histerese em 25). Ela não deve oscilar entre andar e correr a cada
      quadro. *Critério real:* a parada precisa parecer cansaço, não bug de input.

- [ ] **M31 Frio na montanha.** No sandbox, force noite de inverno e suba a montanha.
      *Esperado:* o estado térmico caminha `COMFORT` → `COLD` → hipotermia, e **descer
      para a planície reverte**. O estado de sensação térmica fica **sempre visível** —
      é a exceção explícita do GDD ao princípio de informação no mundo. Confira também o
      negativo: **nenhum outro vital ganha ícone artificial de UI**. Este é o item que
      prova na tela que o `ThermalModel` consome a temperatura por célula do
      `ClimateService` — o consumidor que faltava desde a Onda 3.

- [ ] **M32 Fome e sede numa sessão.** Em velocidade ×1, atravesse meia hora real de
      jogo normal. *Esperado:* fome e sede chegam ao fundo **sem você precisar olhar
      número nenhum** — você percebe pelo comportamento do personagem. Se você só
      descobriu que estava com sede ao conferir um valor, o item **reprova**: a pressão
      não está legível. Sede esvazia em ~17 min reais e fome em ~33, então meia hora
      cobre os dois. *(Bloqueado por B6.)*

- [ ] **M33 Ferimento e mancar.** Inflija fratura na perna via `attributes.apply_injury`.
      *Esperado:* o personagem **manca** (velocidade a 0,25), **não corre**, e o quadro
      **piora** se você continuar se esforçando sem imobilizar (agrava 0,50/h). A perna
      quebrada longe do spawn precisa virar uma decisão de rota, não um detalhe.

- [ ] **M34 Proteção não zera.** Com proteção no máximo, inflija o **mesmo** evento de
      M33. *Esperado:* o ferimento é mais leve — mas **acontece**. Nenhuma build fica
      imune: o corte máximo é 60% e o piso de severidade é 0,05.

- [ ] **M35 Reprodutibilidade.** Feche, reabra com a seed 77777 e repita o mesmo roteiro
      de entrada. *Esperado:* a entidade termina **na mesma célula**, com os mesmos
      vitais e os mesmos ferimentos. Se divergir, há aleatoriedade fora da seed — o
      suspeito conhecido é o `randf()` global de `physical_attributes.gd:59` (defeito
      B4, ainda aberto).

## Extra sugerido, não obrigatório

- [ ] **Perícia por uso.** Repita a mesma ação dezenas de vezes e veja se o ganho
      aparece **como consequência percebida** (bater mais rápido, errar menos), nunca
      como barra. Os marcos disparam a cada 0,1 de nível; `woodcutting` chega a 63% em
      240 usos. Item fora do M27–M35 congelado pela spec — registre a impressão, não o
      aprove nem o reprove.

## Defeitos conhecidos e abertos ao executar

Todos em `camada1-divergencias-doc-codigo`, conferidos no código em 2026-10-08:

- **B6** — o personagem é imortal e nunca passa fome. **Bloqueante**, ver acima.
- **B1** — os componentes não trocam sinal em produção: sangrar uma perna **não** baixa
  a vida, e o esforço não chega à integridade nem aos atributos. Se M33 não derrubar a
  vida, é este defeito, não erro seu.
- **B2/B3** — a ferida nunca sai da lista e a cura empilha por ferida.
- **B5** — morte térmica em degrau a 33,0 °C, com margem de 0,005 °C no cenário do GDD.
  Em M31, morte súbita no topo da montanha é sintoma esperado — se B6 já tiver caído.

## Decisões que este aceite ratifica na tela

E5 a E9 foram **decididas em 2026-10-08** pelo dono, como propostas. Ver
`camada1-vitais-faixas-e-taxas` (E5, E6), `camada1-atributos-fisicos` (E7, E9) e
`camada1-ferimentos-por-parte-do-corpo` (E8). Nenhuma muda assinatura; todas seguem
calibráveis. Este roteiro não as reabre — ele verifica se elas **produzem o jogo certo**.

---

**Status de Aceite:** `verified_by_reviewer: true` — aprovado pelo dono do projeto.