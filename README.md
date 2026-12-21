# Dragon Universe RPG (DBU-MRR-OLD)

**Prévia 0.9.3 — `1.0.12-rules093-alpha.105`.** Atualiza a base de regras e converte personagens com backup. Vários efeitos continuam manuais. Leia [escopo, migração e limites](RULES-0.9.3.md) antes de atualizar o mundo. Foundry v13 continua suportado; teste no aplicativo real ainda pendente.

Automatización para [Foundry VTT](https://foundryvtt.com/) de la versión clásica
del juego de rol **Dragon Universe**, creado por el equipo de
[dbu-rpg.com](https://dbu-rpg.com/).

Esta implementación se realiza **con permiso expreso de los autores del juego**.
El proyecto es completamente **gratuito, sin ánimo de lucro, hecho por fans
para fans**. Sigue las reglas oficiales del sistema clásico (d10, Tiers of
Power, Ki y transformaciones) y no distribuye textos, ilustraciones ni
contenido escaneado de los manuales — para eso, visita
[dbu-rpg.com](https://dbu-rpg.com/) y apoya a los creadores.

## Adaptación de compatibilidad v14

Este fork conserva la autoría original MRR / ArdillaTactica. Versión local `1.0.12-rules093-alpha.105`, con ajustes de API y chat para probar en Foundry v14. `verified` permanece en v13: falta validación funcional en v14. Consulte [COMPATIBILITY-V14.md](COMPATIBILITY-V14.md).

## Instalación

En Foundry VTT → **Game Systems → Install System → Manifest URL**, pega:

```
https://raw.githubusercontent.com/SupremoBr/DBU-port-V14/main/system.json
```

## Características

- Hojas de personaje y NPC adaptadas a Dragon Universe (d10, Tiers of Power).
- Sistema de Ki, Life Points, transformaciones y auras.
- Automatización racial: Saiyan, Namekian, Majin, Android, Bio-Android,
  Arcosian, Cerealian, Earthling, Neko-Majin, Neo-Tuffle, Shadow Dragon,
  Shinjin, Custom Species y rasgos legendarios/mutación/bestiales.
- Battle Jacket y módulos.
- Equipamiento con qualities y armas.
- Compendio integrado de Racial Traits.
- Localización: español.
- Compatible con Foundry VTT v12.

## Requisitos

- Foundry VTT v12 (verified).
- Las reglas oficiales del juego: consíguelas en https://dbu-rpg.com/.

## Créditos

- **Sistema y reglas**: equipo de [dbu-rpg.com](https://dbu-rpg.com/).
- **Automatización para Foundry VTT**: MRR / ArdillaTactica.
- Implementación realizada **con permiso de los autores**.

## Estado y soporte

Este es el sistema "Old" (clásico) de Dragon Universe mantenido por
MRR/ArdillaTactica. Los reportes de bugs y sugerencias sobre la
automatización en Foundry van por
[GitHub Issues](https://github.com/ArdillaTactica/dbu-mrr-old/issues). Las
dudas de reglas del juego se consultan con los autores en
[dbu-rpg.com](https://dbu-rpg.com/).

## Licencia

El **código de automatización** se publica bajo licencia MIT (ver `LICENSE`).
Las **reglas del juego** pertenecen a sus autores
([dbu-rpg.com](https://dbu-rpg.com/)) y se reproducen aquí únicamente como
mecánicas implementadas en código, con su permiso, y sin redistribuir texto ni
arte de los manuales.

## Desenvolvimento

Execute `node --test tests/*.test.mjs`. As otimizações de catálogos e a preparação da ficha estão descritas em [OPTIMIZATIONS.md](OPTIMIZATIONS.md). A versão das regras permanece a da base recebida; não inclui a migração para DBU 0.9.3.

A ficha de personagem está organizada por área em [module/sheets/character/](module/sheets/character/README.md). A classe principal mantém o ciclo de vida do Foundry.

## DBU Automation integrada

Inclui DBU Automation DEV 1.9.22, mantendo suporte ao Foundry v13. Para usar a integração, desative o módulo externo DBU Automation/DEV e dbu-auto-start e recarregue o mundo. Consulte [instalação, dados existentes e validação](module/automation/README.md).

### Conferir a origem de uma rolagem

Só o mestre vê o indicador abaixo do cabeçalho do chat. Clique nele para conferir a origem em uma notificação local. Uma imagem ou um texto igual dentro do card pode ser uma cópia.

- **Rolado neste GM** indica que o DBU gerou os dados neste cliente do mestre e o card continua intacto. O selo não verifica os bônus da ficha nem os ajustes manuais.
- **Sem validação local** inclui testes legítimos dos jogadores, resultados manuais, cards atualizados e mensagens de sessões anteriores. Isso por si só não indica fraude.

Com um mestre conectado, o jogador escolhe a técnica, os ajustes e os alvos no HUD. O mestre pode continuar em outra cena. O sistema usa os tokens da cena do ataque, verifica a permissão sobre a ficha e rola Strike e Wound no cliente do mestre. Isso inclui Throw e Exploit. A macro visual do ataque continua no cliente do jogador.

O defensor escolhe a defesa e os ajustes no card ou no painel. Nos novos ataques autenticados, o mestre processa a escolha e rola os dados de Dodge, Parry ou Power Flare. A revelação preserva a confirmação local. Recarregar o Foundry apaga o registro de origem.

Sem mestre conectado, o autor do ataque coordena o card. Cada jogador rola pela própria ficha, sem autenticação. United Attack fica disponível até a primeira defesa. O sistema revela os dados depois da última escolha, resolve Homing e Combination e aguarda as decisões de Intervene antes do dano. O dano é aplicado automaticamente após as escolhas, mesmo com o chat fechado. Se a resolução for interrompida, o dono da ficha pode usar **Aplicar dano** no card para retomá-la.

O navegador do atacante guarda os resultados pendentes até a revelação. Mantenha esse cliente conectado. Para retomar uma rolagem sem mestre após recarregar, use o mesmo navegador e perfil, com armazenamento local disponível. Se o mestre sair depois de iniciar uma rolagem autenticada, o card aguarda a reconexão dele. Cada ataque conserva seu coordenador e sua origem. O sistema não repete automaticamente um pedido sem resposta.
