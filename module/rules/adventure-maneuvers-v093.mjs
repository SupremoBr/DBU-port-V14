const adventureSource = "https://dbu-rpg.com/adventure/";
const official = "https://dbu-rpg.com/";
const once = "1/sessão";
const unlimited = "Sem limite por sessão";

function maneuver(id, name, time, limit, description, skill, specialty) {
  return { id, name, time, limit, description, skill, specialty, source: adventureSource };
}

export const adventureRestActions = {
  breather: { ...maneuver("breather", "Take a Breather", "1 hora", once, "Recupere 1/10 dos seus LP e KP máximos."), divisor: 10, activity: true },
  rest: { ...maneuver("rest", "Rest", "8 horas", once, "Recupere metade dos seus LP e KP máximos."), divisor: 2, activity: true }
};

const maneuvers = [
  ...Object.values(adventureRestActions),
  maneuver("stretch", "Stretch", "2 minutos", once, "Se entrar em combate na próxima hora, ganhe +1(T) nas rolagens de combate durante as três primeiras rodadas.", "acrobatics"),
  maneuver("pickpocket", "Pickpocket", "1 minuto", unlimited, "Dispute Thievery contra Perception ou Thievery para pegar um Basic Item. Cada tentativa contra o mesmo alvo na sessão dá −3 às próximas disputas contra ele.", "sleight_of_hand"),
  maneuver("obscure", "Obscure", "Sem custo de tempo", unlimited, "Dispute Stealth contra Perception dos presentes e de quem encontrar depois. Quem falhar ignora sua presença, o que pode permitir surpresa ou deixar você entrar mais tarde no combate.", "stealth"),
  maneuver("tune-up", "Tune Up", "4 horas", once, "Reconstrua um Vehicle ou Battle Jacket como era, usando seu Power Level atual. Use seu Scholarship Score para o Jacket Attribute caso seja maior.", "crafting", "Vehicles"),
  maneuver("full-repair", "Full Repair", "2–10 horas", once, "A cada 2 horas, restaure 1/5 dos LP máximos do Vehicle ou Battle Jacket. Para Battle Jacket, restaure também 1/5 do Ki máximo.", "crafting"),
  maneuver("recall", "Recall", "1 minuto", once, "Lembre uma informação útil sobre a especialidade de Knowledge escolhida.", "science"),
  maneuver("research", "Research", "2 horas", once, "Escolha um assunto e faça Knowledge contra a dificuldade do mestre. Sucesso dá informação útil. Na falha, pode haver apenas uma pista vaga.", "science"),
  maneuver("care", "Care", "2 horas", once, "O alvo recupera 1/4 dos LP máximos e também pode receber os benefícios de Rest sem gastar seu uso de Rest.", "medicine"),
  maneuver("gauge", "Gauge", "1 minuto", unlimited, "Dispute Clairvoyance contra Concealment de alguém que você possa sentir. Ao vencer, descubra Power Level e Alignment. Cada alvo só pode ser escolhido uma vez por sessão.", "clairvoyance"),
  maneuver("tame", "Tame", "1 dia", once, "Crie um Minion da raça Animal.", "creature_handling"),
  maneuver("power-regulation", "Power Regulation", "Sem custo de tempo", unlimited, "Ajuste os stacks de Holding Back. Ao entrar em combate, escolha se mantém ou perde esses stacks.", "concealment"),
  maneuver("profiling", "Profiling", "1 minuto", unlimited, "Dispute Intuition contra Bluff ou Intuition. O mestre fornece informações verdadeiras no sucesso e falsas na falha. Cada alvo só pode ser escolhido uma vez por sessão.", "empathy"),
  maneuver("scavenge", "Scavenge", "2 horas", once, "Faça Survival contra a dificuldade definida pelo mestre. A margem de sucesso determina os ingredientes. O total não deve exceder o número de jogadores.", "survival"),
  maneuver("scam", "Scam", "2 horas", once, "Aumente Riches em 1 por um dia.", "bluff"),
  maneuver("fraud", "Fraud", "4 horas", once, "Faça Bluff contra a dificuldade do mestre para espalhar um boato. Com 2–3 ranks pode alcançar uma cidade, com 4 um país, e com 5 um planeta.", "bluff"),
  maneuver("frighten", "Frighten", "Instantânea", unlimited, "Dispute Intimidation contra Intuition ou Intimidation de alguém que possa ver ou com quem possa falar. Sucesso aumenta Alarm em 1 por um dia. Uma tentativa por alvo na sessão. Alvos ainda sob o efeito também ficam indisponíveis.", "intimidation"),
  maneuver("befriend", "Befriend", "Instantânea", unlimited, "Dispute Persuasion contra Intuition ou Persuasion de alguém que possa ver ou com quem possa falar. Sucesso aumenta Affection em 1 por um dia. Uma tentativa por alvo na sessão. Alvos ainda sob o efeito também ficam indisponíveis.", "persuasion"),
  maneuver("mingle", "Mingle", "2 horas", once, "Busque informações em um povoado. Usos repetidos podem aumentar Affection de pessoas ou facções locais.", "persuasion"),
  maneuver("recruit", "Recruit", "1 dia", once, "Crie um Minion. O mestre decide a raça.", "persuasion")
];

const granted = [
  ["mind_reading", "Instant Understanding", "Mind Reading", "unique-abilities"],
  ["portal_creation", "Long Distance Portal", "Portal Creation", "unique-abilities"],
  ["precognition", "Foresight", "Precognition", "unique-abilities"],
  ["second_sight", "Magical Sight", "Second Sight", "unique-abilities"],
  ["shapeshift", "Morph", "Shapeshift", "unique-abilities"],
  ["instant_transmission", "Teleport", "Instant Transmission", "spirit-control"],
  ["hakai", "Destroy", "Hakai", "power-of-destruction"]
];

export function adventureSkillRanks(system, skill, specialty) {
  const rows = system.skillSpecialties?.[skill] || [];
  if (specialty) return Number(rows.find(row => row.name === specialty)?.rank) || 0;
  const rank = Number(system.skills?.[skill]?.rank ?? system.skills?.[skill]) || 0;
  return Math.max(rank, ...rows.map(row => Number(row.rank) || 0));
}

export function adventureManeuvers093(system, abilities, { skillNames = [], items = [] } = {}) {
  const owned = new Set(abilities.map(ability => ability.abilityKey));
  const entries = maneuvers.filter(row => !row.skill || adventureSkillRanks(system, row.skill, row.specialty) >= 2).map(row => {
    const skill = skillNames.find(entry => entry.id === row.skill)?.name || row.skill;
    return { ...row, prerequisites: skill ? `2+ ranks em ${skill}${row.specialty ? ` (${row.specialty})` : ""}` : "" };
  });
  if (adventureSkillRanks(system, "cooking") >= 2) entries.push({
    id: "cook", name: "Cozinhar", time: "1 hora", limit: unlimited, activity: true, source: official + "cooking/",
    prerequisites: "2+ ranks em Cooking", description: "Faça o teste de Cooking conforme os ingredientes e as porções."
  });
  if (owned.has("magical_materialization") || ["crafting", "medicine", "cooking"].some(skill => adventureSkillRanks(system, skill) >= 2)) entries.push({
    id: "craft", name: "Fabricar", time: "Varia por projeto", limit: once, activity: true, source: official + "crafting/",
    description: "Escolha o projeto e o Craft DC. Para Craft, é preciso ter 2+ ranks na especialidade correspondente."
  });
  entries.push({
    id: "train", name: "Treinar", time: "Definido na mesa", activity: true, source: official + "training/",
    description: "Registre objetivo, duração e recompensa ou bônus aprovado pelo mestre."
  });
  for (const [id, name, ability, source] of granted) {
    if (owned.has(id)) entries.push({
      id, name, prerequisites: ability, source: official + source + "/",
      description: `Manobra concedida por ${ability}. Consulte a fonte da habilidade e resolva com o mestre.`
    });
  }
  if (system.transformations?.some(form => form.catalogKey === "r093_big_gete_star_integration_big_gete_star_integration")) {
    for (const [id, name, time, limit, description] of [
      ["star-consume", "Star Consume", "2 dias", once, "O Big Gete Star consome um planeta próximo e absorve sua Lifeforce."],
      ["replicate-self", "Replicate Self", "1 hora", "Sem limite indicado", "Gaste 2 Lifeforce para criar um Metal Self. Controle diretamente apenas um por vez."],
      ["robot-factory", "Robot Factory", "15 minutos", "Sem limite indicado", "Gaste 1 Lifeforce para criar um Minion da raça Robot."]
    ]) entries.push({ id, name, time, limit, description, prerequisites: "Big Gete Star Integration", source: official + "big-gete-star-integration/" });
  }
  const basicItems = new Set(items.filter(item => item.system?.equipmentType === "basicItem").map(item => item.system.basicItemKey));
  const slots = system.wornApparelSlots || {};
  const scouter = items.some(item => item.system?.equipmentType === "accessory"
    && (item.system.accessoryKey ? item.system.accessoryKey === "scouter" : item.name?.trim().toLowerCase() === "scouter")
    && (item.system.worn || slots.accessory1 === item.id || slots.accessory2 === item.id));
  const equipmentSource = official + "basic-items-accessories/";
  if (basicItems.has("dragon_radar")) entries.push({ id: "item-search", name: "Item Search", prerequisites: "Dragon Radar",
    description: "Use o radar para procurar uma Dragon Ball. O radar não concede a busca de outros itens.", source: equipmentSource });
  if (scouter || basicItems.has("scout_scope")) entries.push({ id: "scan", name: "Scan",
    prerequisites: scouter ? "Scouter equipado" : "Scout Scope em mãos", description: "Use o dispositivo para examinar a força de outro personagem.",
    source: equipmentSource });
  if (basicItems.has("rice_cooker")) entries.push({ id: "cook-rice", name: "Preparar arroz", time: "1 hora", limit: once,
    prerequisites: "Rice Cooker e 1 ingrediente", description: "Gaste 1 ingrediente para criar um Snack. A panela precisa estar livre da habilidade Sealing.",
    source: equipmentSource });
  return entries;
}
