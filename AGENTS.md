# Mapa do sistema DBU para Foundry

Comece pelo arquivo da área que o pedido altera. Abra os pontos de integração só quando o comportamento precisar chegar à ficha, ao HUD, ao chat ou ao combate. Para localizar um ID em `module/rules/data/`, use `rg -onF` para evitar imprimir linhas que contêm dezenas de registros. Nos arquivos de código, busque pelo nome canônico, ID ou função antes de abrir o trecho relevante. O [índice geral](docs/indice-do-sistema.md) identifica cópias antigas, catálogos duplicados e entradas do sistema por área. O [guia de fluxos](docs/fluxos-do-sistema.md) mostra como isolar um registro e investigar passivas e recursos por sintoma.

Pesquise a partir do checkout Git do sistema. Se o pedido for sobre a ficha, comece no template ou no método da aba. Se for sobre o HUD, comece no menu ou no script que atende o botão. Se a mesma regra falhar nas duas interfaces, procure a implementação compartilhada. Use as pastas de release, pesquisa e instalação para tarefas que dependam delas.

## Rotas de investigação

Use a [tabela de sintomas](docs/fluxos-do-sistema.md#rotas-por-sintoma) para localizar a entrada, o cálculo, o estado salvo e o teste da mesma mecânica. Comece pela função indicada e procure seus chamadores com `rg -nF 'nomeDaFuncao' module tests`. Quando o problema for de duração, identifique primeiro qual evento deveria mudar o estado. Começo de rodada, começo do próprio turno e novo encontro são fluxos distintos.

| Pedido menciona | Rota |
| --- | --- |
| Demonic Pressure, Fatigue, Patience, Warm Up, Holding Back ou Ki Multiplier | [Recursos e transformações](docs/fluxos-do-sistema.md#recursos-e-transformações) |
| Surge, Condição, Estados, Gastar Ki ou presets da barra | [Barra, ficha e recursos](docs/fluxos-do-sistema.md#barra-ficha-e-recursos) |
| Long Range, vantagens temporárias, Enhanced Fist ou Block | [Ataque e defesa](docs/fluxos-do-sistema.md#ataque-e-defesa) |
| Lucky, selo de origem ou rolagem que saiu no cliente errado | [Rolagem e autoridade](docs/fluxos-do-sistema.md#rolagem-e-autoridade) |

## Raças, traços e talentos

| O que mudar | Onde começar |
| --- | --- |
| Raça na seleção, atributos ou valores iniciais 0.9.3 | [races-v093.mjs](module/rules/races-v093.mjs). Para fichas antigas ou importadas, [migration-v093.mjs](module/rules/migration-v093.mjs). |
| Nome, descrição, opções ou requisitos de um traço racial | [Catálogo racial 0.9.3](module/rules/data/racial-traits-v093.mjs). [catalogs-v093.mjs](module/rules/catalogs-v093.mjs) reúne o catálogo. |
| Bônus passivo ou contador racial | [racial-passives-v093.mjs](module/rules/racial-passives-v093.mjs) para bônus 0.9.3, [racial-resources-v093.mjs](module/rules/racial-resources-v093.mjs) para recursos e [racial-tracker-v093.mjs](module/rules/racial-tracker-v093.mjs) para rastreadores. Se a raça tiver implementação própria, veja [module/racial-automation/](module/racial-automation/). |
| Majin, Chaos Die, Channeled Chaos ou Pure Form | [chaos-die-v093.mjs](module/rules/chaos-die-v093.mjs) para rolagens, bônus e stacks. [majin-transformations-v093.mjs](module/rules/majin-transformations-v093.mjs) para formas e traços concedidos. |
| Bio-Android, Drain, Adaptation Points ou Combat Blueprint | [bio-android-v093.mjs](module/rules/bio-android-v093.mjs). Para o ataque, confira requisitos em [validation.js](module/automation/scripts/combat/attack/validation.js) e débito ou devolução em [publish.js](module/automation/scripts/combat/attack/publish.js). Para a defesa, veja [defense-core.js](module/automation/scripts/combat/defense-core.js). |
| Talento ou bônus passivo de talento | [Catálogo de talentos 0.9.3](module/rules/data/talents-v093.mjs) para os dados e [talent-passives-v093.mjs](module/rules/talent-passives-v093.mjs) para efeitos. |
| Configuração de macros de passivas raciais | [racial-passive-macros.js](module/automation/scripts/core/racial-passive-macros.js). |
| Visual ou botão do recurso racial | [hud-racial-resources.js](module/automation/scripts/hud-racial-resources.js) para o HUD. Na ficha, [racial-resources-v093.hbs](templates/actor/parts/racial-resources-v093.hbs) e [combat-racial-bonuses.hbs](templates/actor/parts/combat-racial-bonuses.hbs). Para a aba de traços e talentos, [traits-talents.mjs](module/sheets/character/traits-talents.mjs). |

Exemplo. Para ajustar o bônus de uma face do Chaos Die, procure a face em `chaos-die-v093.mjs`. Abra a interface se o texto exibido ou os botões precisarem mudar. Confira o fluxo de turno em [combat.mjs](module/documents/combat.mjs) se o problema envolver a duração ou o gatilho do bônus.

## Outras áreas recorrentes

| O que mudar | Onde começar |
| --- | --- |
| Transformações, escolhas e aspectos | [transformations-v093.mjs](module/rules/transformations-v093.mjs) e [transformation-aspects-v093.mjs](module/rules/transformation-aspects-v093.mjs). Para o menu de entrada, [transformations.js](module/automation/scripts/transformations.js). |
| Custo de TP/Ki, vantagens ou perfis | [v093.mjs](module/rules/v093.mjs) para TP e ranks gratuitos, [techniques-v093.mjs](module/rules/techniques-v093.mjs) para custo de Ki, [profiles-v093.mjs](module/rules/profiles-v093.mjs) para perfis e [techniques.mjs](module/sheets/character/techniques.mjs) para edição na ficha. |
| Manobras padrão, movimento e Grapple | [standard-actions.js](module/automation/scripts/standard-actions.js) mantém a API e os eventos do Foundry. Use o [mapa de manobras](docs/fluxos-do-sistema.md#manobras-padr%C3%A3o) para localizar a regra, o card ou o pedido ao mestre. |
| Ataque, defesa ou card de rolagem | [attack.js](module/automation/scripts/attack.js) coordena o ataque. Use o [mapa por etapa](docs/fluxos-do-sistema.md#fluxo-de-ataque) para abrir só o módulo necessário. Para defesa e dados, veja [defense-core.js](module/automation/scripts/combat/defense-core.js) ou [roll-breakdown.mjs](module/helpers/roll-breakdown.mjs). Para Homing e Combination, vá direto aos respectivos módulos em [scripts/combat/](module/automation/scripts/combat/). |
| Selo de origem das rolagens do mestre | [roll-origin.mjs](module/helpers/roll-origin.mjs) mantém a confirmação local. Os eventos do chat ficam em [dbu-old.mjs](dbu-old.mjs). Use `sendLocalRoll` ou `createLocalRollCard` apenas para dados recém-rolados neste cliente. |
| Condições, clima e gravidade da cena | [attack-conditions-v093.mjs](module/rules/attack-conditions-v093.mjs) para condições de ataque, [region-environment-v093.mjs](module/rules/region-environment-v093.mjs) para os efeitos de ambiente e [region-environment-foundry.mjs](module/rules/region-environment-foundry.mjs) para regiões do Foundry. |
| HUD, abas, favoritos ou configurações do jogador | [combat-hud.js](module/automation/scripts/combat-hud.js) para os eventos do Foundry, [mapa do HUD](docs/fluxos-do-sistema.md#hud-de-combate) para a barra e os controles, [hud-v2-menu.js](module/automation/scripts/hud-v2-menu.js) para as listas, [hud-favorites.js](module/automation/scripts/hud-favorites.js) para favoritos, [player-preferences.js](module/automation/scripts/core/player-preferences.js) para preferências e [dbu-hud-v2.css](module/automation/styles/dbu-hud-v2.css) para estilos. |
| Aventura, descanso ou painel do mestre | [adventure-maneuvers-v093.mjs](module/rules/adventure-maneuvers-v093.mjs), [recovery.js](module/automation/scripts/recovery.js) ou [gm-panel.js](module/automation/scripts/gm-panel.js). |
| Ficha de planeta | [planet.mjs](module/data-models/planet.mjs) para regras e armazenamento, [planet-sheet.mjs](module/sheets/planet-sheet.mjs) para ações, [planet.hbs](templates/actor/planet.hbs) para layout e [dbu-planet.css](styles/dbu-planet.css) para estilos. |
| Registro de tipos e compatibilidade do Foundry | [system.json](system.json), [dbu-old.mjs](dbu-old.mjs) e [foundry-compat.mjs](module/helpers/foundry-compat.mjs). |

## Validação

Comece pelo teste da área. Para passivas e recursos raciais, procure em [racial-resources-v093.test.mjs](tests/racial-resources-v093.test.mjs), [racial-passive-macros.test.mjs](tests/racial-passive-macros.test.mjs) ou pelo nome da mecânica em `tests/`. Para dados 0.9.3 e registro de fichas, veja [rules093-boot.test.mjs](tests/rules093-boot.test.mjs).

Rode o teste escolhido com `node --test caminho/do-teste.test.mjs`. Use `node --test tests/*.test.mjs` para publicação ou quando a alteração atravessar áreas. Se mover um ponto de entrada, ajuste o link neste mapa.
