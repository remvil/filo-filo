// What the player sees of the saved scene: a line on the start screen and a card in the menu.
import { t } from './i18n.js';

const $ = id => document.getElementById(id);

export function setupSave(saves, { waiting, onBack }) {
  const card = document.createElement('button'), name = document.createElement('b'), about = document.createElement('span');
  card.id = 'kept';
  card.append(name, about);
  $('patches').append(card);
  let emptied = false;               // "start empty" was just pressed

  function paint() {
    name.textContent = t('save.back');
    about.textContent = t('save.back.about');
    card.hidden = !saves.kept;
    const key = waiting() ? (saves.has ? 'save.safe' : '') : saves.has ? 'save.found' : emptied && saves.kept ? 'save.emptied' : '';
    $('savedNote').hidden = !key;
    $('savedText').textContent = key ? t(key) : '';
    $('startEmpty').textContent = t('save.empty');
    $('startEmpty').hidden = key !== 'save.found';
  }
  $('startEmpty').onclick = () => { saves.setAside(); emptied = true; paint(); };
  card.onclick = () => onBack();

  paint();
  return { paint() { emptied = false; paint(); }, relabel: paint };
}
