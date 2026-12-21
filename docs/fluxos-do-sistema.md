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
