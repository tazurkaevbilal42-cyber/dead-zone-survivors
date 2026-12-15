window.GAME_DATA = {
  HEROES: [
    {
      id: 'archer',
      name: 'ЕЛЕНА',
      role: 'Девушка-лучник',
      icon: 'bow',
      portrait: 'assets/hero_archer.jpg',
      color: '#5cc489',
      coatColor: '#3a7a59',
      baseHp: 115,
      baseSpeed: 225,
      baseRegen: 0.6,
      baseCrit: 0.22,
      baseArmor: 0,
      bonusProj: 0,
      cdMult: 1,
      startSkill: 'bow',
      passive: {
        name: 'Острый глаз',
        icon: 'eye',
        desc: 'Елена быстрее двигается и имеет +15% базовый шанс критического выстрела (x2 урона).'
      }
    },
    {
      id: 'gunner',
      name: 'МАКС',
      role: 'Стрелок с пистолетом',
      icon: 'pistol',
      portrait: 'assets/hero_gunner.jpg',
      color: '#5fa4e6',
      coatColor: '#335d8a',
      baseHp: 130,
      baseSpeed: 210,
      baseRegen: 0.7,
      baseCrit: 0.12,
      baseArmor: 0.05,
      bonusProj: 1,
      cdMult: 0.9,
      startSkill: 'pistol',
      passive: {
        name: 'Быстрая рука',
        icon: 'bolt',
        desc: 'Макс получает +1 дополнительный снаряд ко всем стрелковым навыкам и -10% к перезарядке.'
      }
    },
    {
      id: 'bruiser',
      name: 'ГРОМ',
      role: 'Силач ближнего боя',
      icon: 'hammer',
      portrait: 'assets/hero_bruiser.jpg',
      color: '#e08b55',
      coatColor: '#8c4c2b',
      baseHp: 185,
      baseSpeed: 192,
      baseRegen: 1.4,
      baseCrit: 0.1,
      baseArmor: 0.18,
      bonusProj: 0,
      cdMult: 1,
      startSkill: 'hammer',
      passive: {
        name: 'Несокрушимый',
        icon: 'shield',
        desc: 'Гром имеет повышенный запас здоровья, сильную регенерацию и 18% врождённой защиты от урона.'
      }
    }
  ],

  SKILLS: {
    bow: {
      id: 'bow',
      name: 'Выстрел из лука',
      icon: 'bow',
      tags: ['proj', 'crit', 'dmg', 'cd'],
      maxLevel: 6,
      baseDmg: 28,
      dmgPerLvl: 10,
      baseCd: 1.15,
      cdPerLvl: -0.09,
      baseCount: 1,
      countAtLvls: [3, 5],
      pierce: 2,
      desc: 'Пробивающая стрела в ближайшего зомби. Отлично работает с критами.',
      evoName: 'Ливень стрел',
      evoDesc: 'Выпускает в 2 раза больше стрел веером и пробивает всех врагов насквозь.'
    },
    pistol: {
      id: 'pistol',
      name: 'Пистолет',
      icon: 'pistol',
      tags: ['proj', 'crit', 'dmg', 'cd'],
      maxLevel: 6,
      baseDmg: 20,
      dmgPerLvl: 7,
      baseCd: 0.85,
      cdPerLvl: -0.07,
      baseCount: 2,
      countAtLvls: [3, 5],
      pierce: 0,
      desc: 'Быстрая очередь пуль в ближайших врагов с лёгким отталкиванием.',
      evoName: 'Парные стволы',
      evoDesc: 'Удваивает количество пуль и добавляет взрывной урон по области при попадании.'
    },
    hammer: {
      id: 'hammer',
      name: 'Удар кувалдой',
      icon: 'hammer',
      tags: ['area', 'dmg', 'cd', 'crit'],
      maxLevel: 6,
      baseDmg: 34,
      dmgPerLvl: 13,
      baseCd: 1.4,
      cdPerLvl: -0.1,
      baseRadius: 115,
      radPerLvl: 14,
      desc: 'Мощный круговой удар вокруг героя, сильно отбрасывающий зомби.',
      evoName: 'Сотрясение земли',
      evoDesc: 'Увеличивает радиус на 50%, бьёт дважды подряд и оглушает врагов.'
    },
    molotov: {
      id: 'molotov',
      name: 'Коктейль Молотова',
      icon: 'molotov',
      tags: ['area', 'dmg', 'cd', 'proj'],
      maxLevel: 6,
      baseDmg: 14,
      dmgPerLvl: 6,
      baseCd: 2.8,
      cdPerLvl: -0.22,
      baseCount: 1,
      countAtLvls: [3, 6],
      baseRadius: 72,
      radPerLvl: 8,
      desc: 'Бросает бутылку, поджигая землю на 3.5 секунды и нанося постоянный урон.',
      evoName: 'Напалм',
      evoDesc: 'Бросает 2 бутылки одновременно, а огонь горит ярче, шире и наносит x2 урона.'
    },
    machete: {
      id: 'machete',
      name: 'Вращающиеся мачете',
      icon: 'machete',
      tags: ['proj', 'area', 'dmg', 'crit'],
      maxLevel: 6,
      baseDmg: 18,
      dmgPerLvl: 7,
      baseCd: 0.1,
      cdPerLvl: 0,
      baseCount: 2,
      countAtLvls: [2, 4, 6],
      baseRadius: 95,
      radPerLvl: 8,
      desc: 'Клинки постоянно вращаются вокруг героя, не подпуская толпу вплотную.',
      evoName: 'Вихрь стали',
      evoDesc: 'Добавляет +2 клинка, ускоряет вращение в 1.6 раза и заметно усиливает урон.'
    },
    taser: {
      id: 'taser',
      name: 'Электрошокер',
      icon: 'taser',
      tags: ['dmg', 'cd', 'proj'],
      maxLevel: 6,
      baseDmg: 26,
      dmgPerLvl: 10,
      baseCd: 1.9,
      cdPerLvl: -0.15,
      baseCount: 3,
      countAtLvls: [2, 4, 6],
      desc: 'Цепной разряд тока, перескакивающий по нескольким ближайшим зомби.',
      evoName: 'Высокое напряжение',
      evoDesc: 'Удваивает число целей в цепи и кратковременно парализует поражённых зомби.'
    },
    drone: {
      id: 'drone',
      name: 'Боевой дрон',
      icon: 'drone',
      tags: ['proj', 'dmg', 'cd', 'crit'],
      maxLevel: 6,
      baseDmg: 16,
      dmgPerLvl: 6,
      baseCd: 0.65,
      cdPerLvl: -0.05,
      baseCount: 1,
      countAtLvls: [4],
      desc: 'Летает рядом с героем и автоматически отстреливает ближайших врагов.',
      evoName: 'Штурмовой дрон',
      evoDesc: 'Стреляет очередью из 3 лазерных импульсов и бьёт в 1.8 раза больнее.'
    },
    flashbang: {
      id: 'flashbang',
      name: 'Светошумовая волна',
      icon: 'flashbang',
      tags: ['area', 'cd', 'dmg'],
      maxLevel: 6,
      baseDmg: 22,
      dmgPerLvl: 8,
      baseCd: 3.4,
      cdPerLvl: -0.25,
      baseRadius: 155,
      radPerLvl: 18,
      desc: 'Мощная волна вокруг героя: наносит урон и сильно замедляет зомби.',
      evoName: 'Ударная граната',
      evoDesc: 'Радиус +45%, урон x2 и полностью замораживает обычных зомби на 1.5 сек.'
    }
  },

  ITEMS: [
    {
      id: 'medkit',
      name: 'Аптечка',
      icon: 'medkit',
      maxLevel: 4,
      synergyTags: [],
      statText: (lvl) => `Макс. HP +${lvl * 25}, Реген +${(lvl * 0.8).toFixed(1)}/с`,
      desc: 'Увеличивает запас здоровья и ускоряет его восстановление.'
    },
    {
      id: 'sneakers',
      name: 'Кроссовки',
      icon: 'sneakers',
      maxLevel: 4,
      synergyTags: [],
      statText: (lvl) => `Скорость бега +${lvl * 12}%`,
      desc: 'Помогает легко уворачиваться от толпы и атак боссов.'
    },
    {
      id: 'adrenaline',
      name: 'Адреналин',
      icon: 'adrenaline',
      maxLevel: 4,
      synergyTags: ['dmg'],
      statText: (lvl) => `Лайфстил: +${lvl * 1.5} HP за каждые 5 убийств`,
      desc: 'Восстанавливает здоровье за уничтожение зомби.'
    },
    {
      id: 'vest',
      name: 'Бронежилет',
      icon: 'vest',
      maxLevel: 4,
      synergyTags: [],
      statText: (lvl) => `Снижение урона +${lvl * 8}%`,
      desc: 'Защищает от укусов зомби и снарядов Тирана.'
    },
    {
      id: 'mag',
      name: 'Увел. обойма',
      icon: 'mag',
      maxLevel: 3,
      synergyTags: ['proj'],
      statText: (lvl) => `Число снарядов +${lvl}`,
      desc: 'Добавляет дополнительные стрелы, пули, клинки и бутылки.'
    },
    {
      id: 'scope',
      name: 'Коллиматор',
      icon: 'scope',
      maxLevel: 4,
      synergyTags: ['crit'],
      statText: (lvl) => `Шанс крита +${lvl * 8}%, Урон +${lvl * 10}%`,
      desc: 'Повышает точность, урон и частоту критических попаданий.'
    },
    {
      id: 'energy',
      name: 'Энергетик',
      icon: 'energy',
      maxLevel: 4,
      synergyTags: ['cd'],
      statText: (lvl) => `Перезарядка навыков -${lvl * 9}%`,
      desc: 'Ускоряет срабатывание всех твоих способностей.'
    },
    {
      id: 'bag',
      name: 'Магнитная сумка',
      icon: 'bag',
      maxLevel: 4,
      synergyTags: ['area'],
      statText: (lvl) => `Радиус подбора +${lvl * 35}%, Радиус навыков +${lvl * 10}%`,
      desc: 'Притягивает опыт и деньги издалека и расширяет область навыков.'
    }
  ],

  META_UPGRADES: [
    { id: 'hp', name: 'Макс. здоровье', max: 5, baseCost: 120, costStep: 140, perLvl: 20, unit: ' HP' },
    { id: 'regen', name: 'Регенерация', max: 5, baseCost: 120, costStep: 140, perLvl: 0.4, unit: '/с' },
    { id: 'dmg', name: 'Урон', max: 5, baseCost: 150, costStep: 180, perLvl: 8, unit: '%' },
    { id: 'speed', name: 'Скорость бега', max: 5, baseCost: 120, costStep: 150, perLvl: 6, unit: '%' },
    { id: 'cd', name: 'Перезарядка', max: 5, baseCost: 160, costStep: 190, perLvl: 5, unit: '%' },
    { id: 'pickup', name: 'Радиус подбора', max: 5, baseCost: 100, costStep: 120, perLvl: 18, unit: '%' },
    { id: 'proj', name: 'Доп. снаряды', max: 2, baseCost: 450, costStep: 650, perLvl: 1, unit: '' },
    { id: 'aegis', name: 'Второй шанс', max: 2, baseCost: 400, costStep: 600, perLvl: 1, unit: '' },
    { id: 'rerolls', name: 'Замены (реролл)', max: 4, baseCost: 130, costStep: 160, perLvl: 1, unit: '' }
  ],

  ECHELONS: [
    {
      id: 1,
      name: 'ПРОГУЛКА НА ЗАКАТЕ',
      desc: 'Комфортный режим для отдыха и знакомства с игрой.',
      hpMult: 1.0, dmgMult: 0.85, spdMult: 0.95, spawnMult: 1.0,
      durationSec: 210, slowOnHit: false, meteors: false, scoreMult: 1.0
    },
    {
      id: 2,
      name: 'НАРАСТАЮЩАЯ ВОЛНА',
      desc: 'Зомби прочнее на 25% и бьют чуть сильнее.',
      hpMult: 1.25, dmgMult: 1.1, spdMult: 1.03, spawnMult: 1.12,
      durationSec: 225, slowOnHit: false, meteors: false, scoreMult: 1.25
    },
    {
      id: 3,
      name: 'ЦЕПКАЯ ХВАТКА',
      desc: 'Удары зомби ненадолго замедляют героя.',
      hpMult: 1.45, dmgMult: 1.25, spdMult: 1.08, spawnMult: 1.2,
      durationSec: 240, slowOnHit: true, meteors: false, scoreMult: 1.5
    },
    {
      id: 4,
      name: 'БЕШЕНЫЙ ТЕМП',
      desc: 'Зомби быстрее бегают, а Тиран становится крепче.',
      hpMult: 1.75, dmgMult: 1.45, spdMult: 1.16, spawnMult: 1.3,
      durationSec: 255, slowOnHit: true, meteors: false, scoreMult: 1.85
    },
    {
      id: 5,
      name: 'АВИАУДАР',
      desc: 'На арену периодически падают горящие снаряды с предупреждением.',
      hpMult: 2.1, dmgMult: 1.65, spdMult: 1.2, spawnMult: 1.4,
      durationSec: 270, slowOnHit: true, meteors: true, scoreMult: 2.3
    },
    {
      id: 6,
      name: 'КОШМАР МЁРТВОЙ ЗОНЫ',
      desc: 'Максимум врагов, максимальный счёт для таблицы рекордов!',
      hpMult: 2.5, dmgMult: 1.9, spdMult: 1.26, spawnMult: 1.55,
      durationSec: 285, slowOnHit: true, meteors: true, scoreMult: 3.0
    }
  ],

  MINIBOSSES: [
    { id: 'fleshball', name: 'Ком плоти', icon: 'fleshball', color: '#b53838', radius: 34, hp: 780, speed: 122, dmg: 22, style: 'spin' },
    { id: 'juggernaut', name: 'Бронегромила', icon: 'juggernaut', color: '#58695e', radius: 36, hp: 1150, speed: 95, dmg: 28, style: 'charge' },
    { id: 'toxic', name: 'Токсичный гигант', icon: 'toxic', color: '#69a644', radius: 35, hp: 1450, speed: 88, dmg: 24, style: 'spit' }
  ]
};
