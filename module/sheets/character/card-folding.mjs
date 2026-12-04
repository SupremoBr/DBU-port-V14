const foldedByActor = new Map();
const cardSelector = '[data-dbu-fold-key]';
const listSelector = '[data-dbu-fold-list]';

export function bindCardFolding(root, actor) {
  if (!root?.querySelectorAll) return;
  const actorKey = actor.uuid ?? actor;
  const folded = foldedByActor.get(actorKey) ?? new Set();

  function setCard(card, closed) {
    const { dbuFoldKey: key, dbuFoldName: name } = card.dataset;
    if (closed) folded.add(key);
    else folded.delete(key);
    card.toggleAttribute('data-dbu-folded', closed);
    const button = card.querySelector('[data-dbu-fold-card]');
    button.setAttribute('aria-expanded', String(!closed));
    button.setAttribute('aria-label', `${closed ? 'Expandir' : 'Recolher'} ${name}`);
    button.title = button.getAttribute('aria-label');
  }

  function updateList(list) {
    const cards = Array.from(list.querySelectorAll(cardSelector));
    const button = list.querySelector('[data-dbu-fold-all]');
    if (!button) return;
    const hasOpenCard = cards.some(card => !folded.has(card.dataset.dbuFoldKey));
    button.hidden = !cards.length;
    button.setAttribute('aria-expanded', String(hasOpenCard));
    button.textContent = hasOpenCard ? 'Recolher tudo' : 'Expandir tudo';
  }

  for (const list of root.querySelectorAll(listSelector)) {
    for (const card of list.querySelectorAll(cardSelector)) setCard(card, folded.has(card.dataset.dbuFoldKey));
    updateList(list);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest?.('[data-dbu-fold-card], [data-dbu-fold-all]');
    const list = button?.closest(listSelector);
    if (!list) return;
    const card = button.closest(cardSelector);
    if (card) setCard(card, !folded.has(card.dataset.dbuFoldKey));
    else {
      const close = button.getAttribute('aria-expanded') === 'true';
      for (const row of list.querySelectorAll(cardSelector)) setCard(row, close);
    }
    if (folded.size) foldedByActor.set(actorKey, folded);
    else foldedByActor.delete(actorKey);
    updateList(list);
  });
}
