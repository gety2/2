import type { BodyId } from '../astro/elements';

export interface BodyText {
  name: string;
  /** Genitive-free short label for the dock. */
  short?: string;
  fact: string;
}

export const BODY_TEXT: Record<BodyId, BodyText> = {
  sun: { name: 'Сонце', fact: 'Над краєм диска здіймаються дуги розпеченої плазми' },
  mercury: { name: 'Меркурій', fact: 'Тут один сонячний день триває два роки' },
  venus: { name: 'Венера', fact: 'Під кислотними хмарами спекотніше, ніж на Меркурії' },
  earth: { name: 'Земля', fact: 'Єдина відома планета, де вночі світяться міста' },
  mars: { name: 'Марс', fact: 'Іржава пустеля з найбільшим вулканом Сонячної системи' },
  jupiter: { name: 'Юпітер', fact: 'Велика Червона Пляма — шторм, ширший за Землю' },
  saturn: { name: 'Сатурн', fact: 'Кільця з льоду й пилу завтовшки подекуди лише кілька десятків метрів' },
  uranus: { name: 'Уран', fact: 'Котиться орбітою на боці: вісь нахилена майже на 98°' },
  neptune: { name: 'Нептун', fact: 'Тут дмуть найшвидші вітри Сонячної системи — понад 2000 км/год' },
  pluto: { name: 'Плутон', fact: 'На рівнині Спутника лежить серце з азотного льоду' },
  moon: { name: 'Місяць', fact: 'Завжди дивиться на Землю одним і тим самим боком' },
  io: { name: 'Іо', fact: 'Найвулканічніший світ Сонячної системи' },
  europa: { name: 'Європа', fact: 'Під крижаною шкаралупою ховається солоний океан' },
  ganymede: { name: 'Ганімед', fact: 'Найбільший супутник у Сонячній системі — більший за Меркурій' },
  callisto: { name: 'Каллісто', fact: 'Одне з найбільш поцяткованих кратерами тіл Сонячної системи' },
  titan: { name: 'Титан', fact: 'Тут ідуть метанові дощі й лежать вуглеводневі моря' },
  triton: { name: 'Тритон', fact: 'Кружляє навколо Нептуна у зворотний бік' },
  charon: { name: 'Харон', fact: 'Разом із Плутоном обертається навколо точки у відкритому космосі' },
};

export const SYSTEM_TEXT = { name: 'Сонячна система', fact: 'Вісім планет, карликовий Плутон і тисячі уламків — у реальних положеннях на сьогодні' };

/** Label priority: Sun > planets > Pluto > moons (lower = more important). */
export function labelPriority(id: BodyId): number {
  if (id === 'sun') return 0;
  if (id === 'pluto') return 2;
  if (['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'].includes(id)) return 1;
  return 3;
}

export const MOON_GROUPS: Array<{ planet: BodyId; moons: BodyId[] }> = [
  { planet: 'earth', moons: ['moon'] },
  { planet: 'jupiter', moons: ['io', 'europa', 'ganymede', 'callisto'] },
  { planet: 'saturn', moons: ['titan'] },
  { planet: 'neptune', moons: ['triton'] },
  { planet: 'pluto', moons: ['charon'] },
];

export const PLANET_GENITIVE: Partial<Record<BodyId, string>> = {
  earth: 'Землі', jupiter: 'Юпітера', saturn: 'Сатурна', neptune: 'Нептуна', pluto: 'Плутона',
};
