# Bio-Android · regras 0.9.3 · alpha.127

## Montagem da ficha

Na aba **Traits**, use **Racial Factors** para adicionar os genes. Em **Genetic Splicing · Saving Throws**, cada gene de escolha tem um seletor próprio. Fichas existentes recebem as resistências fixas ao recalcular. Escolhas pendentes ficam em branco até o dono defini-las.

- Saiyan, Arcosian, Glass, Heran, Namekian e Other permitem qualquer resistência. Yardrat permite Cognitive ou Impulsive. Neko Majin permite Cognitive ou Morale. Os outros dez fatores têm resistência fixa.
- Corporeal é a resistência base. Para cada resistência distinta, a ficha soma 1(T) e reduz o Critical Target em 1. Genes coincidentes usam a mesma proficiência. A aba principal mostra o total e o CT, usados também no Clash rápido.
- **Genetic Focus: Shinjin** exige **Shinjin Genes**. O efeito 3 acrescenta um rank em Clairvoyance, Creature Handling, Investigation, Perception e Use Magic, além dos ranks obtidos por progressão ou downtime. O efeito 4 permite Combat Recovery a partir de uma ação. Ambos respeitam a desativação da passiva.
- As escolhas ficam em `system.racialOptionSelections` por ID de gene. A aplicação dos ranks ocorre no recálculo do ator. Retirar o traço ou o pré-requisito retira a concessão. Ajustes manuais antigos sem identificação de origem permanecem na ficha. Revise compensações lançadas pelo jogador para evitar contar o mesmo bônus duas vezes.

[Bio-Android](https://dbu-rpg.com/bio-android/) · [Racial Rules](https://dbu-rpg.com/racial-rules/) · [Genetic Splicing](https://dbu-rpg.com/genetic-splicing/) · [Bio-Focus](https://dbu-rpg.com/bio-focus/)

## Automações verificadas

| Mecânica | Comportamento encontrado |
| --- | --- |
| Artificial Warrior | O efeito 4 no card do traço salva a especialização. Genetic Aggressor soma 1(T) a Strike e Wound. O efeito 5 e o Combat Blueprint usam essa escolha. |
| Adaptation Points | Limite base 3. Pursuit of Perfection e Biological Weapon aumentam o limite em 1 cada. Suppressed Genetics ativo acrescenta 1, e Perfection ativo acrescenta até 2. Há ganho por Power Up e por gatilhos da especialização uma vez por rodada. Survivor verifica se o golpe não cruzou limiar, Agility verifica Dodge bem-sucedido e Aggressor exige dano efetivo. O ganho do atacante depende das permissões de atualização de quem resolve o dano. |
| Gastos e Combat Blueprint | O ataque oferece Strike e Wound. A defesa oferece reforço da rolagem e redução de dano quando atingido. O limite e o saldo são verificados no gasto. Combat Blueprint oferece os efeitos condicionais de Aggressor, Agility e Survivor, e concede o ponto de Pursuit no início da rodada. Os gatilhos adicionais de outros genes e a troca de Power por recuperação do primeiro efeito de Blueprint exigem resolução manual. |
| Saiyan Genes | O Saving Throw está integrado. Battle Creation, seus ganhos por limiar, bônus de Combat Rolls, Surgency e Steadfast e a exceção de derrota são manuais. |
| Arcosian Genes | O Saving Throw está integrado. Tail Attack tem referência no menu de especiais. Concessão de Plating, execução do ataque de cauda, bloqueio de Suffocating e efeitos da especialização são manuais. |
| Shinjin Genes | Cognitive é automático. As reduções de 2 TP nas habilidades únicas e de 1(T) de Ki nos ataques, os bônus durante Counter Maneuvers e os efeitos de Counter Actions exigem controle manual. |
| Bio-Focus Shinjin | Ranks e mínimo de Combat Recovery integrados. O acesso a Magical Materialization, Telepathy, Telekinesis e Second Sight exige cadastro manual na ficha. O gasto opcional de 2 pontos para evitar Exploit também é manual. |
| Genetic Catalogue | A definição dos doadores com o mestre, o acesso às habilidades com pré-requisitos e o empréstimo de técnicas são manuais. A regra prevê um uso por rodada de cada modalidade. |

[Genetic Catalogue em Talents](https://dbu-rpg.com/talents/) · [Unique Abilities](https://dbu-rpg.com/unique-abilities/)

## Verificação

Os testes em [rules093-boot](../tests/rules093-boot.test.mjs) e [rules093-integration](../tests/rules093-integration.test.mjs) cobrem o modelo simulado, seleção de genes, bônus por resistência, recálculo, especialização, pontos e custo de recuperação. [defense-adjustments](../tests/defense-adjustments.test.mjs) cobre gastos defensivos. A auditoria das lacunas foi feita por leitura do código e comparação com as regras. A persistência em um mundo real e o fluxo simultâneo entre jogadores ainda precisam de validação no Foundry.
