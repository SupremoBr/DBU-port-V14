# Fluxos do DBU e pontos de investigação

Este guia complementa o [mapa rápido da raiz](../AGENTS.md). Para localizar as demais áreas do sistema, consulte o [índice geral](indice-do-sistema.md).

## Buscar sem despejar catálogos

Em `module/rules/data/`, alguns catálogos concentram muitos registros na mesma linha. O catálogo racial tem 23 linhas e cerca de 642 KB. No caso de Absolute Chaos, imprimir a linha inteira devolve 45.303 bytes. Listar só o ID com a linha devolve 37 bytes. São medidas do texto retornado no checkout, sem estimar tokens ou custo.

Localize o ID com `rg -onF`. Para comportamento, procure **quem chama** a função começando pelas pastas de regras, ficha e automação. Remova pastas dessa consulta quando o sintoma já indicar uma interface.

```bash
rg -onF 'r093_chaotic_majin_absolute_chaos' module/rules/data/racial-traits-v093.mjs
rg -nF 'chaosDieView093' module/rules module/sheets module/automation/scripts
```

Para inspecionar um traço específico, importe o catálogo e filtre em memória. Use o ID da raça e o ID ou nome do traço. Depois de encontrar o registro, inspecione a propriedade que interessa, como `effects`, `description` ou `source`.

```bash
node --input-type=module - majin 'Absolute Chaos' <<'JS'
import { RACIAL_TRAITS_093 } from './module/rules/data/racial-traits-v093.mjs';
const [race, key] = process.argv.slice(2);
const trait = RACIAL_TRAITS_093[race]?.find(t => t.id === key || t.name === key);
if (!trait) {
  console.error(`Traço não encontrado em ${race}`);
  process.exitCode = 1;
} else {
  const { id, name, source, automation } = trait;
  console.log({ id, name, source, automation });
}
JS
```

## Raça, sub-raça e passivas

| Sintoma | Comece aqui | Siga adiante se necessário |
| --- | --- | --- |
| Raça ausente no seletor ou valores iniciais errados | [races-v093.mjs](../module/rules/races-v093.mjs) e `raceOptions` em [character-sheet.mjs](../module/sheets/character-sheet.mjs). O seletor alterna pela verificação `uses093(system)`. | Se acontecer só em ficha nova, reaberta ou importada, verifique `system.rulesVersion` e `prepareCharacterCreation093` em [migration-v093.mjs](../module/rules/migration-v093.mjs). Para dados instalados no boot, procure `installRules093` em [config-v093.mjs](../module/rules/config-v093.mjs). |
| Sub-raça ou fator não aparece para seleção | `_getSubraceOptions` em [traits-talents.mjs](../module/sheets/character/traits-talents.mjs) ou `openRacialFactorSelector` em [racial-factors.mjs](../module/sheets/character/racial-factors.mjs). | Confirme categoria, sub-raça e elegibilidade do registro no [catálogo racial 0.9.3](../module/rules/data/racial-traits-v093.mjs). |
| Descrição está certa, mas bônus não entra no cálculo | Comece em `racialPassiveBonuses093` em [racial-passives-v093.mjs](../module/rules/racial-passives-v093.mjs) ou na [automação específica da raça](../module/racial-automation/). | No [actor.mjs](../module/documents/actor.mjs), procure pelo helper chamado e pelo atributo afetado. Para efeitos que consultam nível ou escolha, veja `racialEffectEnabled093` em [runtime-v093.mjs](../module/rules/runtime-v093.mjs). |
| Traço aparece na ficha, mas o botão não aparece ou não funciona | [racial-tracker-v093.mjs](../module/rules/racial-tracker-v093.mjs) decide o que entra no rastreador. [sheet-v093.mjs](../module/rules/sheet-v093.mjs) conecta a regra aos dados e botões da ficha. | Se só ocorrer na aba Recursos do HUD, comece em [hud-racial-resources.js](../module/automation/scripts/hud-racial-resources.js). Para erro de texto ou layout, vá direto ao template indicado no [mapa rápido](../AGENTS.md). |
| Bônus some cedo, acumula ou dispara na rodada errada | Procure primeiro a função que concede e limpa o efeito no módulo da mecânica. | Em [combat.mjs](../module/documents/combat.mjs), localize a chamada do gatilho. Compare as chaves de turno, rodada e encontro usadas no armazenamento. |
| Macro aparece para o mestre, mas falha para o jogador | Em [racial-passive-macros.js](../module/automation/scripts/core/racial-passive-macros.js), procure `racialPassiveMacroPreferences`, `saveRacialPassiveMacroPreferences`, `canRunRacialPassiveMacro` e `runRacialPassiveMacros`. | Confira se o valor vem da preferência padrão ou do usuário, se o evento foi salvo no ator e se a macro é executável no cliente do dono. Há testes em [racial-passive-macros.test.mjs](../tests/racial-passive-macros.test.mjs). |

O registro no catálogo, a exibição no rastreador e o bônus aplicado são verificações diferentes. Antes de concluir que uma passiva está automatizada, siga o ID até o cálculo ou até o botão que aciona o efeito. Em fichas antigas, confira a versão e a migração de IDs antes de alterar dados legados. O catálogo instalado por `installRules093` e a função `uses093` identificam os caminhos ativos da versão. Por exemplo, Absolute Chaos está marcado como `manual` no catálogo, mas o seu ID é consultado por `hasChaoticMajin093`. Essa função participa da condição que habilita Chaos Die com Internalized Chaos ativo.

### Casos que voltam com frequência

- **Majin.** Em [chaos-die-v093.mjs](../module/rules/chaos-die-v093.mjs), comece por `rollChaosDie093` para limites e rerrolagens, `chaosDieView093` para histórico e controles, `addChaosDieBonuses093` para os bônus da face e `useChanneledChaos093` para gasto de stacks. `channeledChaosAttackEffects093` é a entrada dos efeitos de rodada no ataque. Para Pure Form, Stage Null e traço temporário, procure `majinTransformationTraitGrant093` e `effectiveRacialTraitIds093` em [majin-transformations-v093.mjs](../module/rules/majin-transformations-v093.mjs). Testes em [rules093-integration.test.mjs](../tests/rules093-integration.test.mjs).
- **Bio-Android.** Em [bio-android-v093.mjs](../module/rules/bio-android-v093.mjs), `adaptationView093` cobre saldo e disponibilidade, `adaptationGain093` e `spendAdaptation093` tratam os pontos, e `combatBlueprintRound093` cobre o gatilho de rodada. Para Drain, confira `drainingAttackRound` em [validation.js](../module/automation/scripts/combat/attack/validation.js) e [publish.js](../module/automation/scripts/combat/attack/publish.js) e `Drain Life` em [techniques-v093.mjs](../module/rules/techniques-v093.mjs). Para gastar pontos em Dodge, procure `adaptationView093` em [defense-core.js](../module/automation/scripts/combat/defense-core.js). Testes em [rules093-integration.test.mjs](../tests/rules093-integration.test.mjs) e [defense-adjustments.test.mjs](../tests/defense-adjustments.test.mjs).
- **Demônio.** Em [racial-resources-v093.mjs](../module/rules/racial-resources-v093.mjs), separe a rolagem e seus efeitos (`rollPressure093`) dos contadores exibidos (`racialResourceView093`). Para as opções de Versatile Demon, procure `hasVersatileDemonChoice093` em [racial-tracker-v093.mjs](../module/rules/racial-tracker-v093.mjs). Testes em [racial-resources-v093.test.mjs](../tests/racial-resources-v093.test.mjs).
- **Saiyajin.** Se Born for Battle falhar só quando chega pelo chat ou no começo da rodada, procure `routeBattleBornRoundGrant` em [battle-born-router.js](../module/automation/scripts/battle-born-router.js). Se falhar ao gastar ou atribuir stacks na ficha, procure `battleBornCaps093` em [sheet-v093.mjs](../module/rules/sheet-v093.mjs). Testes em [battle-born-router.test.mjs](../tests/battle-born-router.test.mjs) e [hud-rules.test.mjs](../tests/hud-rules.test.mjs).

## HUD de combate

[combat-hud.js](../module/automation/scripts/combat-hud.js) preserva a API pública e registra os eventos do Foundry. Para alterações locais, abra o módulo da área afetada.

| Sintoma ou etapa | Onde verificar |
|---|---|
| Barra, indicadores, botões e posição dos elementos | [layout.js](../module/automation/scripts/hud/layout.js) gera o HTML da barra. [dbu-hud-v2.css](../module/automation/styles/dbu-hud-v2.css) define a aparência. |
| HUD abre para o token errado ou mostra aliados incorretos | [subject.js](../module/automation/scripts/hud/subject.js) identifica o personagem e o token. [allies.js](../module/automation/scripts/hud/allies.js) verifica equipe, visibilidade e vida dos aliados. |
| Painel desatualizado, duplicado ou perdendo a rolagem da lista | [render.js](../module/automation/scripts/hud/render.js) abre, fecha e agenda atualizações. [hud-render-state.js](../module/automation/scripts/hud-render-state.js) preserva regiões, foco e rolagem. [state.js](../module/automation/scripts/hud/state.js) guarda o estado da sessão. |
| Abas, teclado, pesquisa, filtros ou retorno da tela de detalhes | [navigation.js](../module/automation/scripts/hud/navigation.js) trata a navegação. [hud-v2-menu.js](../module/automation/scripts/hud-v2-menu.js) filtra e exibe as listas. |
| Clique duplicado, comando indisponível ou Pular turno | [events.js](../module/automation/scripts/hud/events.js) conecta botões e bloqueia repetições. [actions.js](../module/automation/scripts/hud/actions.js) valida e encaminha os comandos. |
| Gastar Ki, Condição, clima ou Clash | [shortcuts.js](../module/automation/scripts/hud/shortcuts.js) abre os diálogos rápidos. [hud-clash.js](../module/automation/scripts/hud-clash.js) trata o Clash. |
| Recursos de raça ou favoritos | [hud-racial-resources.js](../module/automation/scripts/hud-racial-resources.js) define os controles raciais. [hud-favorites.js](../module/automation/scripts/hud-favorites.js) identifica os favoritos por personagem ou token. |
| Abas visíveis, arraste, escala ou preferências perdidas | [preferences.js](../module/automation/scripts/hud/preferences.js) registra as opções e monta o diálogo. [placement.js](../module/automation/scripts/hud/placement.js) calcula e salva posições. [player-preferences.js](../module/automation/scripts/core/player-preferences.js) persiste as escolhas por usuário. |

Testes em [hud-rules.test.mjs](../tests/hud-rules.test.mjs) e [hud-navigation.test.mjs](../tests/hud-navigation.test.mjs).

## Manobras padrão

[standard-actions.js](../module/automation/scripts/standard-actions.js) mantém a API usada pelo HUD, pelo painel e pelas macros. Comece nele para mudanças em eventos do Foundry ou configurações. Para uma manobra específica, abra o módulo correspondente em [standard-actions/](../module/automation/scripts/standard-actions/).

| Sintoma ou etapa | Onde verificar |
|---|---|
| Manobra ausente, custo de ações, tipo ou execução | [catalog.js](../module/automation/scripts/standard-actions/catalog.js) registra as ações e chama `runManeuverAction`. [registry.js](../module/automation/scripts/standard-actions/registry.js) resolve o tipo e filtra a disponibilidade. [providers.js](../module/automation/scripts/standard-actions/providers.js) reúne os modificadores externos. |
| Escolha de manobras, prévia e favoritos | [menu.js](../module/automation/scripts/standard-actions/menu.js) monta as janelas. [catalog.js](../module/automation/scripts/standard-actions/catalog.js) lê e salva os favoritos padrão. |
| Power Up e duração dos stacks | [power-up.js](../module/automation/scripts/standard-actions/power-up.js) calcula os limites, aplica os stacks e resolve a expiração. |
| Combat Recovery e remoção de condições | [recovery.js](../module/automation/scripts/standard-actions/recovery.js) trata a recuperação em combate. [priority.js](../module/automation/scripts/standard-actions/priority.js) reúne custos e escolha de condições. Para descanso de aventura, use [scripts/recovery.js](../module/automation/scripts/recovery.js). |
| Transferência de Ki e Miracle Empowerment | [empower.js](../module/automation/scripts/standard-actions/empower.js) seleciona aliados e trata a transferência e o efeito temporário. |
| Grapple, Pin, Launch e respostas de escape | [grapple.js](../module/automation/scripts/standard-actions/grapple.js) inicia as manobras e recebe as respostas. [grapple-state.js](../module/automation/scripts/standard-actions/grapple-state.js) vincula os participantes, mantém as condições e valida movimento. |
| Clash, Disarm e Thrust | [clash.js](../module/automation/scripts/standard-actions/clash.js) prepara Strike e Dodge e processa os confrontos pendentes. |
| Throw, dano de colisão e Toss | [throw.js](../module/automation/scripts/standard-actions/throw.js) calcula o dano e trata o objeto arremessado. |
| Movimento, destino e Exploit | [movement.js](../module/automation/scripts/standard-actions/movement.js) calcula o custo e valida o destino. [chat.js](../module/automation/scripts/standard-actions/chat.js) liga os botões de movimento e Grapple. [exploit.js](../module/automation/scripts/standard-actions/exploit.js) registra e resolve oportunidades. |
| Command, Power Drain e Blockade | [commands.js](../module/automation/scripts/standard-actions/commands.js) prepara a solicitação. [linked.js](../module/automation/scripts/standard-actions/linked.js) valida os participantes e executa a ação. |
| Quem pode alterar a ficha ou responder ao jogador | [authority.js](../module/automation/scripts/standard-actions/authority.js) decide entre atualização local e pedido ao mestre. [socket-handler.js](../module/automation/scripts/standard-actions/socket-handler.js) valida o remetente e processa pedidos e respostas pelo [canal de combate](../module/automation/scripts/core/authorized-request.js). |
| Troca de turno, bônus temporários ou limpeza | [timers.js](../module/automation/scripts/standard-actions/timers.js) processa a transição e a limpeza. [buffs.js](../module/automation/scripts/standard-actions/buffs.js) atualiza bônus gerados e temporizadores. [context.js](../module/automation/scripts/standard-actions/context.js) resolve atores, tokens, alcance e alvos. |

Testes em [standard-actions.test.mjs](../tests/standard-actions.test.mjs), [priority-maneuvers.test.mjs](../tests/priority-maneuvers.test.mjs) e [movement-calculator.test.mjs](../tests/movement-calculator.test.mjs).

## Fluxo de ataque

A ficha e o HUD chamam `attack(context)` em [attack.js](../module/automation/scripts/attack.js). Esse arquivo mantém a exportação de `chooseAttackTargets` e coordena os módulos abaixo. Comece pela etapa em que o problema aparece.

| Sintoma ou etapa | Onde verificar |
|---|---|
| Ataque pelo HUD do jogador e confirmação pelo mestre | [gm-request.js](../module/automation/scripts/combat/attack/gm-request.js) confere o remetente, o token e as escolhas. [roll-origin.mjs](../module/helpers/roll-origin.mjs) mantém a confirmação local durante a defesa e a revelação. |
| Combate entre cenas e defesa pelo mestre | [token-identity.js](../module/automation/scripts/core/token-identity.js) resolve cena, token e combate. [request-context.js](../module/automation/scripts/combat/attack/request-context.js) recompõe Throw e Exploit. [gm-defense.js](../module/automation/scripts/combat/gm-defense.js) envia a escolha do defensor e confere a origem dos dados. |
| Ataque sem mestre | [combat-coordinator.js](../module/automation/scripts/core/combat-coordinator.js) identifica o autor do card. [player-rolls.js](../module/automation/scripts/core/player-rolls.js) guarda os dados ocultos. [player-damage.js](../module/automation/scripts/combat/player-damage.js) trata dano, Defense Wall e confirmação pelo dono após Intervene. |
| Ataque ausente ou preso ao Energy Charge | [sources.js](../module/automation/scripts/combat/attack/sources.js) filtra referências e técnicas, inclusive a origem exigida pelo tracker. |
| Campo, valor inicial ou leitura de uma escolha | [dialog.js](../module/automation/scripts/combat/attack/dialog.js) abre a janela e captura os valores anteriores à rolagem. |
| Seleção de tokens, cena, Surging ou área | [targets.js](../module/automation/scripts/combat/attack/targets.js) confirma os alvos e chama [area-attack.js](../module/automation/scripts/area-attack.js). |
| Requisitos da técnica, arma, Called Shot, Combat Blueprint ou Draining Attack | [validation.js](../module/automation/scripts/combat/attack/validation.js) verifica a origem antes dos alvos e calcula os efeitos depois da seleção. |
| Ki, Wager, Capacity ou Channeled Chaos | [costs.js](../module/automation/scripts/combat/attack/costs.js) verifica o saldo antes do registro. O pagamento de Ki continua no card revelado. |
| Fórmulas extras, Tier ou pontos de adaptação | [modifiers.js](../module/automation/scripts/combat/attack/modifiers.js) prepara os bônus de Strike e Wound e separa a fórmula manual para repetições. |
| Registro na rodada ou rolagem nativa | [tracker.js](../module/automation/scripts/combat/attack/tracker.js) chama `_onRollTrackerAttack` em [combat-tracker.mjs](../module/sheets/character/combat-tracker.mjs). |
| Críticos, botches, Diminishing ou categoria final | [rolls.js](../module/automation/scripts/combat/attack/rolls.js) usa os dados nativos e resolve os modificadores do perfil. |
| Dados para defesa, Homing, Combination ou macros | [data.js](../module/automation/scripts/combat/attack/data.js) monta o objeto completo do ataque. |
| Resultado revelado ou card de defesa | [reveal.js](../module/automation/scripts/combat/attack/reveal.js) prepara o resultado privado. [card.js](../module/automation/scripts/combat/attack/card.js) chama `sealRoll` antes de enviar os dados públicos para o chat. |
| Consumo, estorno ou falha ao publicar | [publish.js](../module/automation/scripts/combat/attack/publish.js) revalida a rodada, desconta recursos raciais e cria a mensagem. |
| GIF, descrição ou macro visual | [visuals.js](../module/automation/scripts/combat/attack/visuals.js) lê as configurações e executa o visual após a publicação. |
| Formatação compartilhada | [common.js](../module/automation/scripts/combat/attack/common.js) concentra escape de HTML, sinais, limites numéricos e categorias de dano. |

Testes rápidos em [attack-flow.test.mjs](../tests/attack-flow.test.mjs). Para o fluxo completo, rode `node --test --test-name-pattern="an automated attack publishes" tests/rules093-integration.test.mjs`.

## Diferenciar regra, armazenamento e apresentação

| Sintoma | Onde conferir |
| --- | --- |
| TP ou Ki calculado incorretamente | [v093.mjs](../module/rules/v093.mjs) contém `signatureModifierTP093` e trata `freeRanks`. Parta de `techniqueKiCost093` em [techniques-v093.mjs](../module/rules/techniques-v093.mjs) para o custo de uso. Se o erro for preencher ou preservar ranks gratuitos, procure `freeRanks` em [techniques.mjs](../module/sheets/character/techniques.mjs). Testes em [rules093.test.mjs](../tests/rules093.test.mjs). |
| Saldo do recurso muda errado, mas o HUD mostra o saldo salvo | Comece na função de atualização da regra. Estado de Chaos Die, Adaptation e recursos raciais 0.9.3 fica em `system.rules093State` no [modelo de personagem](../module/data-models/character.mjs). Contadores legados podem ficar em `tracking`; confira a chave que a função realmente lê antes de editar a persistência. |
| Opção desaparece ao trocar de jogador ou reabrir o Foundry | [player-preferences.js](../module/automation/scripts/core/player-preferences.js) concentra preferências do HUD e confirmação de alvos. Para favoritos da aba Favoritos, comece em [hud-favorites.js](../module/automation/scripts/hud-favorites.js) e localize a chave usada pelo botão em questão. |
| Resultado de ataque correto, mas o card não explica a soma | [roll-breakdown.mjs](../module/helpers/roll-breakdown.mjs) formata a decomposição. Veja `rollBreakdownHTML` no chamador em [reveal.js](../module/automation/scripts/combat/attack/reveal.js) ou [defense-core.js](../module/automation/scripts/combat/defense-core.js). O fallback para cards nativos está em [dbu-old.mjs](../dbu-old.mjs). |
| Clima aparece no HUD, mas não muda o combate | [region-environment-v093.mjs](../module/rules/region-environment-v093.mjs) calcula efeitos. [region-environment-foundry.mjs](../module/rules/region-environment-foundry.mjs) fornece o contexto de região e aplica gatilhos. Testes em [battle-regions.test.mjs](../tests/battle-regions.test.mjs). |
| Botão no card não resolve condição, Homing ou Combination | Comece no módulo específico em [scripts/combat](../module/automation/scripts/combat/). Para a condição aplicada depois do ataque, veja [attack-follow-up.js](../module/automation/scripts/combat/attack-follow-up.js). Testes em [attack-follow-up.test.mjs](../tests/attack-follow-up.test.mjs) e [attack-profiles-v093.test.mjs](../tests/attack-profiles-v093.test.mjs). |

## Verificação curta por sintoma

Use o teste que cruza a integração afetada. [rules093-boot.test.mjs](../tests/rules093-boot.test.mjs) cobre registro e inicialização. [rules093-migration.test.mjs](../tests/rules093-migration.test.mjs) cobre conversão de dados legados. [hud-rules.test.mjs](../tests/hud-rules.test.mjs) cobre regras de composição do HUD. Para um arquivo de integração grande, selecione pelo nome da mecânica.

```bash
node --test --test-name-pattern='Chaos Die|Channeled Chaos' tests/rules093-integration.test.mjs
node --test --test-name-pattern='Homing' tests/attack-profiles-v093.test.mjs
```

Confira o total de testes executados para confirmar que o filtro encontrou os casos. Para layout, confira o trecho renderizado nas larguras afetadas. Para diferenças entre mestre e jogador, valide o fluxo nas duas permissões quando houver um mundo disponível. Os testes automatizados com documentos simulados complementam essa verificação.

## Rotas por sintoma

As rotas abaixo cobrem as integrações até a alpha.152. Em cada rota, abra primeiro a função citada. Consulte o próximo arquivo quando a entrada, o cálculo ou a persistência divergirem entre superfícies.

### Recursos e transformações

| Sintoma | Entrada → regra → estado | Teste focado |
| --- | --- | --- |
| Pressão ofensiva não dispara ou defesa, Steadfast e Makyan não oferecem a escolha | [attack.js](../module/automation/scripts/attack.js) dispara após publicar o ataque. [power-up.js](../module/automation/scripts/standard-actions/power-up.js) oferece Makyan. [sheet-v093.mjs](../module/rules/sheet-v093.mjs) resolve Steadfast. [demon-triggers-v093.mjs](../module/rules/demon-triggers-v093.mjs) cria e liga o card privado. [racial-resources-v093.mjs](../module/rules/racial-resources-v093.mjs) valida o gatilho e aplica o resultado em `system.rules093State.racialResources`, incluindo `pressureTriggers` para evitar repetir o mesmo ataque. `pressureTiming093` guarda a rodada, o turno e o combatente ao abrir a escolha. `pressureTimingMatches093` confere essa referência antes da solicitação, na recepção pelo GM e antes da aplicação. | [racial-resources-v093.test.mjs](../tests/racial-resources-v093.test.mjs) e [roll-origin.test.mjs](../tests/roll-origin.test.mjs) |
| Denizen deixou de somar +1 ou Steadfast não recuperou recursos | `denizenPressureBonus093` em [racial-resources-v093.mjs](../module/rules/racial-resources-v093.mjs) lê `attackSources[].attackerUuid` gravado por [attack-follow-up.js](../module/automation/scripts/combat/attack-follow-up.js) e a relação de oponente em [combat-teams.js](../module/automation/scripts/combat-teams.js). `steadfastDemonicRecovery093` é chamada na rolagem original e na substituição por Pressure. O checkbox de Denizen cobre condições inseridas manualmente. | [racial-resources-v093.test.mjs](../tests/racial-resources-v093.test.mjs) |
| Power, Fatigue ou DR somem antes da hora | [combat.mjs](../module/documents/combat.mjs) recebe `_onStartTurn(combatant)` do Foundry e passa o ator exato a `updateRacialTurn093`. [round-hooks.js](../module/automation/scripts/core/round-hooks.js) avança simultaneamente os trackers das fichas. Os limites de Pressure usam `roundKey`. Os stacks e o DR usam o turno individual. | Em [racial-resources-v093.test.mjs](../tests/racial-resources-v093.test.mjs), procure `all sheets advance together`. |
| Holding Back mudou, mas Patience, Warm Up, Revealed ou uma reação da Form ficaram errados | `promptHoldingBack` em [holding-back-v093.mjs](../module/rules/holding-back-v093.mjs) recebe o total desejado. `holdingTransition`, `holdingFormEntryUpdates`, `holdingRoundUpdates` e `holdingTurnUpdates` em [holding-back-effects-v093.mjs](../module/rules/holding-back-effects-v093.mjs) calculam a mudança. [holding-back-actions.js](../module/automation/scripts/holding-back-actions.js) resolve os botões de reação. Stacks reais ficam em `tracking.holdingBackStacks`, Patience em `tracking.patienceStacks` e permissões temporárias em `rules093State.holdingEffects`. `holdingCount` lê os stacks salvos para o contador, gastos e transições reais. `holdingCountForRules` zera a contagem de posse durante Revealed. `effectiveHoldingCount` também zera durante Warm Up e alimenta os cálculos dos efeitos proporcionais aos stacks. Para o Tier e os atributos derivados, veja [actor.mjs](../module/documents/actor.mjs). | [hud-rules.test.mjs](../tests/hud-rules.test.mjs), filtro `Holding Back`. |
| Explosive Power ou Revealed altera o ataque | [attack/dialog.js](../module/automation/scripts/combat/attack/dialog.js) oferece os controles. [gm-request.js](../module/automation/scripts/combat/attack/gm-request.js) valida a estrutura da escolha. [validation.js](../module/automation/scripts/combat/attack/validation.js) calcula Energy Charges, [costs.js](../module/automation/scripts/combat/attack/costs.js) calcula Revealed por Ki, e [publish.js](../module/automation/scripts/combat/attack/publish.js) desconta ou estorna Revealed. Para o contador de Power Explosion entre turnos, veja `holdingTurnUpdates`. | [hud-rules.test.mjs](../tests/hud-rules.test.mjs) e [attack-flow.test.mjs](../tests/attack-flow.test.mjs) |
| Form ativa sem Ki Multiplier ou checkbox ausente | [tab-transformations.hbs](../templates/actor/parts/tab-transformations.hbs) usa `kiMultiplierControl093`. [sheet-v093.mjs](../module/rules/sheet-v093.mjs) persiste `transformations[].kiMultiplierSetting093` na ativação atual e `transformationMeta.enteredViaManeuver093` na entrada via manobra. Os dois campos constam de [character.mjs](../module/data-models/character.mjs). `kiMultiplierEligible093` em [transformations-v093.mjs](../module/rules/transformations-v093.mjs) exclui Null Stage. [actor.mjs](../module/documents/actor.mjs) deriva Ki máximo e Capacity. Entrada via HUD passa por [transformations.js](../module/automation/scripts/transformations.js) e `_onRollTrackerTransform`. | [rules093-boot.test.mjs](../tests/rules093-boot.test.mjs), filtros `Pure Form` e `Internalized Chaos`. |
| Breakthrough aumentou o custo em Ki | [tab-main.hbs](../templates/actor/parts/tab-main.hbs) salva `combatTabState.resourceUsage.encounter.breakthrough`. [actor.mjs](../module/documents/actor.mjs) calcula o Tier ativo. [v093.mjs](../module/rules/v093.mjs) exporta `kiCostTier` e [combat-data.mjs](../module/sheets/character/combat-data.mjs) prepara custos das fontes de ataque. Siga o consumidor do custo específico antes de alterar o Tier global. | [rules093-boot.test.mjs](../tests/rules093-boot.test.mjs), filtro `Breakthrough`. |

### Barra, ficha e recursos

- **Botões fixos do HUD.** Procure o atributo `data-dbu-hud-action` em [hud/layout.js](../module/automation/scripts/hud/layout.js), siga o handler em [hud/actions.js](../module/automation/scripts/hud/actions.js) e abra [hud/shortcuts.js](../module/automation/scripts/hud/shortcuts.js) para Estados, Condição e Gastar Ki. Estados atualiza `system.combatStates`, incluindo níveis e `surgingFocus`. As regras ficam em [states-v093.mjs](../module/rules/states-v093.mjs).
- **Surge.** O botão fixo chama `chooseSurge` em [maneuvers.js](../module/automation/scripts/maneuvers.js). A janela escolhe Healing ou Power e o custo extra. `_onUseSurge` em [combat-resources.mjs](../module/sheets/character/combat-resources.mjs) envia a escolha ao GM por [sheet-rolls.js](../module/automation/scripts/sheet-rolls.js) ou resolve localmente. [surge-resolution.js](../module/automation/scripts/surge-resolution.js) serializa por ficha, valida encontro, usos e custo, e aplica os recursos junto do registro em `resourceUsage.encounter["surge:maneuver"]`. Testes em [defense-adjustments.test.mjs](../tests/defense-adjustments.test.mjs) e [roll-origin.test.mjs](../tests/roll-origin.test.mjs).
- **Controle duplicado ou ausente em Recursos.** Comece em [hud-racial-resources.js](../module/automation/scripts/hud-racial-resources.js). O agrupamento de recursos e os respectivos callbacks são montados juntos. As abas Ações e Especiais seguem [hud-v2-menu.js](../module/automation/scripts/hud-v2-menu.js). A ficha usa componentes Handlebars separados. Testes de HUD em [hud-rules.test.mjs](../tests/hud-rules.test.mjs).

### Ataque e defesa

- **Long Range ou vantagens temporárias.** A janela em [attack/dialog.js](../module/automation/scripts/combat/attack/dialog.js) usa `attackChoice` e chama `temporaryAttack` e `applyAttackRange` de [temporary.js](../module/automation/scripts/combat/attack/temporary.js). Elas reconstroem a fonte transitória e reaproveitam os cálculos de Attack Ref quando já existe `targetRange`. [tracker.js](../module/automation/scripts/combat/attack/tracker.js) passa a fonte recomposta à ficha. [gm-request.js](../module/automation/scripts/combat/attack/gm-request.js) recebe nomes e seleções e recompõe as fórmulas com a ficha do ator. **Enhanced Fist** entra pelo mesmo caminho, e o rank final de Power Shot segue para a defesa. Testes em [rules093-integration.test.mjs](../tests/rules093-integration.test.mjs), filtro `Long Range`.
- **Crítico a 1 do CT.** `nearCritical` e `defenseCritical` em [character-options-v093.mjs](../module/rules/character-options-v093.mjs) consultam `rules093State.attackUses`. [attack/rolls.js](../module/automation/scripts/combat/attack/rolls.js) usa no ataque e [defense-core.js](../module/automation/scripts/combat/defense-core.js) nas reações. A ficha usa o mesmo gatilho. `_critExtraFormula` em [combat-math.mjs](../module/sheets/character/combat-math.mjs) calcula o dado por tipo. Teste em [character-options093.test.mjs](../tests/character-options093.test.mjs).
- **Block com escudo.** [attack/card.js](../module/automation/scripts/combat/attack/card.js) e [combat-panel.js](../module/automation/scripts/combat-panel.js) oferecem a opção. `blockShields093` em [weapon-state.mjs](../module/helpers/weapon-state.mjs) valida escudos empunhados. [defense-adjustments.js](../module/automation/scripts/combat/defense-adjustments.js) seleciona o escudo, [defense-core.js](../module/automation/scripts/combat/defense-core.js) rola, e `finishDefense` em [private-rolls.js](../module/automation/scripts/core/private-rolls.js) compara os totais na revelação. Um Block bem-sucedido mantém o impacto pendente com `damageDefense: "block"`. Na aplicação do dano, `applyShieldImpact093` altera `item.system.weaponLPDamage`. Teste em [gm-defense.test.mjs](../tests/gm-defense.test.mjs), filtro `Block`.

### Rolagem e autoridade

- **Selo amarelo em uma rolagem de ficha ou HUD.** [sheet-rolls.js](../module/automation/scripts/sheet-rolls.js) registra os handlers do GM para Surge, Clash, perícia comum e Fallen Idol. [roll-request.js](../module/automation/scripts/core/roll-request.js) resolve a ficha ou token, verifica permissão e entrega as escolhas. Pressure e Steadfast normal usam `registerRacialRequests` em [sheet-v093.mjs](../module/rules/sheet-v093.mjs). Para ataque e defesa, siga [gm-request.js](../module/automation/scripts/combat/attack/gm-request.js) e [gm-defense.js](../module/automation/scripts/combat/gm-defense.js). Use [roll-origin.mjs](../module/helpers/roll-origin.mjs) apenas para registrar dados realmente rolados pelo GM que está publicando.
- **Lucky não apareceu ou gastou o uso cedo.** `luckyRoll` em [lucky-roll.js](../module/automation/scripts/core/lucky-roll.js) decide elegibilidade, oferece a escolha no cliente do dono, troca o d10 e grava `rules093State.luckyRound`. A chamada precisa ocorrer depois do dado inicial e antes de calcular sucesso, crítico ou dano. Homing e Combination entram por [roll-score.js](../module/automation/scripts/combat/roll-score.js) e `followUpCriticals` em [attack/effects.js](../module/automation/scripts/combat/attack/effects.js). [combat-roll-wait.js](../module/automation/scripts/core/combat-roll-wait.js) renova a espera de ataque ou defesa quando chega uma nova escolha de Lucky autenticada do GM selecionado. O `combatRequestId` é acrescentado pelo GM em `lucky-choice` e liga a escolha à solicitação que a originou. Chaos Die é d6 e usa a própria rerrolagem em [chaos-die-v093.mjs](../module/rules/chaos-die-v093.mjs). Teste em [hud-rules.test.mjs](../tests/hud-rules.test.mjs), filtro `Lucky`, e [combat-roll-wait.test.mjs](../tests/combat-roll-wait.test.mjs) para os prazos.

### Estado e duração

| Duração ou origem | Onde conferir |
| --- | --- |
| Rodada compartilhada | `roundKey(actor, combat)` em [racial-resources-v093.mjs](../module/rules/racial-resources-v093.mjs), documento [combat.mjs](../module/documents/combat.mjs) e `_onCombatNewRound` em [combat-rounds.mjs](../module/sheets/character/combat-rounds.mjs). Exemplos: limites de Pressure e Lucky, ganho de Patience. |
| Turno individual | `_onStartTurn` e `_onEndTurn` em [combat.mjs](../module/documents/combat.mjs). Exemplos: Power/Fatigue, DR de Resilience, Warm Up e regeneração de Forms com Holding Back. |
| Encontro | `racialEncounterReset093` e `clearCombatRacialResources093` em [racial-resources-v093.mjs](../module/rules/racial-resources-v093.mjs), além de `_onCombatNewEncounter` da ficha. Exemplos: Makyan, Patience, marcadores de Holding Back e Breakthrough. |
| Ativação atual da Form | `_onTransformationCheckChange` e `_activateTransformationAtIndex` em [sheet-v093.mjs](../module/rules/sheet-v093.mjs). O registro de entrada via manobra dura enquanto a Form permanece ativa. |
| Prova local no chat | [roll-origin.mjs](../module/helpers/roll-origin.mjs) mantém a confirmação em memória no GM que rolou. No histórico recarregado, consulte a origem da rolagem sem presumir que a prova local continua disponível. |

Para conferir se a busca encontrou o ponto certo, compare a condição que controla o botão, a condição que valida a execução e o campo que efetivamente é gravado. Em atualização que cruza vários pontos de entrada, valide pelo menos o caminho da ficha, o HUD e a execução pelo GM quando houver rolagem autenticada.
