import type { WikiCategory } from '@dnd/protocol';
import {
  ABILITY_NAMES,
  AREA_SHAPE_LABELS,
  AREA_SIZE_LABELS,
  CONDITIONS,
  KIND_LABELS,
  LIGHTING_LABELS,
  SKILLS,
  TERRAINS,
  type Ability,
  type AreaShape,
  type ConditionId,
  type EntryKind,
  type HealthStatus,
  type LightPresetId,
  type Lighting,
  type Skill,
  type TerrainId,
} from '@dnd/rules';

export type Locale = 'en' | 'pl';

const ABILITY_PL: Record<Ability, string> = {
  str: 'Siła',
  dex: 'Zręczność',
  con: 'Kondycja',
  int: 'Inteligencja',
  wis: 'Mądrość',
  cha: 'Charyzma',
};

const ABILITY_SHORT_PL: Record<Ability, string> = {
  str: 'SIŁ',
  dex: 'ZR',
  con: 'KON',
  int: 'INT',
  wis: 'MĄD',
  cha: 'CHA',
};

const SKILL_PL: Record<Skill, string> = {
  acrobatics: 'Akrobatyka',
  animalHandling: 'Opieka nad zwierzętami',
  arcana: 'Wiedza tajemna',
  athletics: 'Atletyka',
  deception: 'Oszustwo',
  history: 'Historia',
  insight: 'Intuicja',
  intimidation: 'Zastraszanie',
  investigation: 'Śledztwo',
  medicine: 'Medycyna',
  nature: 'Przyroda',
  perception: 'Percepcja',
  performance: 'Występy',
  persuasion: 'Perswazja',
  religion: 'Religia',
  sleightOfHand: 'Zwinne dłonie',
  stealth: 'Skradanie się',
  survival: 'Sztuka przetrwania',
};

const CONDITION_PL: Record<ConditionId, string> = {
  blinded: 'Oślepiony',
  charmed: 'Zauroczony',
  deafened: 'Ogłuszony',
  frightened: 'Przerażony',
  grappled: 'Pochwycony',
  incapacitated: 'Obezwładniony',
  invisible: 'Niewidzialny',
  paralyzed: 'Sparaliżowany',
  petrified: 'Skamieniały',
  poisoned: 'Zatruty',
  prone: 'Powalony',
  restrained: 'Unieruchomiony',
  stunned: 'Oszołomiony',
  unconscious: 'Nieprzytomny',
};

const HEALTH_STATUS_EN: Record<HealthStatus, string> = {
  healthy: 'Healthy',
  bloodied: 'Bloodied',
  down: 'Down',
};

const HEALTH_STATUS_PL: Record<HealthStatus, string> = {
  healthy: 'Zdrowy',
  bloodied: 'Zakrwawiony',
  down: 'Pokonany',
};

const TERRAIN_PL: Record<TerrainId, string> = {
  none: 'Wyczyść',
  floor: 'Podłoga',
  rock: 'Lita skała',
  difficult: 'Trudny teren',
  water: 'Woda',
};

const LIGHTING_PL: Record<Lighting, string> = {
  bright: 'Jasne (dzień)',
  dim: 'Półmrok (zmierzch)',
  dark: 'Ciemność (lochy)',
};

const AREA_SHAPE_PL: Record<AreaShape, string> = {
  sphere: 'Sfera',
  cube: 'Sześcian',
  cone: 'Stożek',
  line: 'Linia',
  cylinder: 'Walec',
  emanation: 'Emanacja',
};

const AREA_SIZE_PL: Record<AreaShape, string> = {
  sphere: 'promień',
  cube: 'bok',
  cone: 'długość',
  line: 'długość',
  cylinder: 'promień',
  emanation: 'promień',
};

const TOKEN_SIZE_EN: Record<number, string> = {
  1: 'Medium or smaller',
  2: 'Large',
  3: 'Huge',
  4: 'Gargantuan',
};

const TOKEN_SIZE_PL: Record<number, string> = {
  1: 'Średni lub mniejszy',
  2: 'Duży',
  3: 'Wielki',
  4: 'Gargantuiczny',
};

const WIKI_CAT_EN: Record<WikiCategory, string> = {
  npc: 'NPC',
  location: 'Location',
  faction: 'Faction',
  item: 'Item',
  lore: 'Lore',
  session: 'Session',
  other: 'Other',
};

const WIKI_CAT_PL: Record<WikiCategory, string> = {
  npc: 'BN',
  location: 'Lokacja',
  faction: 'Frakcja',
  item: 'Przedmiot',
  lore: 'Wiedza',
  session: 'Sesja',
  other: 'Inne',
};

const KIND_PL: Record<EntryKind, string> = {
  page: 'Strona kampanii',
  condition: 'Stan',
  rule: 'Zasada',
  mastery: 'Mistrzostwo broni',
  property: 'Cecha broni',
  skill: 'Umiejętność',
  'damage-type': 'Typ obrażeń',
  school: 'Szkoła magii',
  alignment: 'Charakter',
  language: 'Język',
  spell: 'Zaklęcie',
  monster: 'Potwór',
  'magic-item': 'Magiczny przedmiot',
  weapon: 'Broń',
  armor: 'Pancerz',
  gear: 'Ekwipunek',
  poison: 'Trucizna',
  class: 'Klasa',
  subclass: 'Podklasa',
  feature: 'Zdolność klasowa',
  species: 'Rasa',
  lineage: 'Pochodzenie',
  trait: 'Cecha rasowa',
  background: 'Przeszłość',
  feat: 'Atut',
};

const KIND_SHORT_EN: Record<EntryKind, string> = {
  ...KIND_LABELS,
  page: 'Page',
  feature: 'Feature',
  trait: 'Trait',
  mastery: 'Mastery',
  property: 'Property',
  school: 'School',
};

const KIND_SHORT_PL: Record<EntryKind, string> = {
  ...KIND_PL,
  page: 'Strona',
  feature: 'Zdolność',
  trait: 'Cecha',
  mastery: 'Mistrzostwo',
  property: 'Cecha broni',
  school: 'Szkoła',
  'magic-item': 'Mag. przedmiot',
};

const LIGHT_PRESET_PL: Record<LightPresetId, string> = {
  candle: 'Świeca',
  torch: 'Pochodnia',
  lamp: 'Lampa',
  lantern: 'Latarnia z przesłoną',
  light: 'Światło (sztuczka)',
  'dancing-lights': 'Tańczące światła (sztuczka)',
  'produce-flame': 'Wytworzenie płomienia (sztuczka)',
  'flame-blade': 'Płomienne ostrze (zaklęcie)',
  'continual-flame': 'Wieczny płomień (zaklęcie)',
  daylight: 'Światło dnia (zaklęcie)',
  'fire-shield': 'Tarcza ognia (zaklęcie)',
  sunbeam: 'Słoneczny promień (zaklęcie)',
  custom: 'Własne',
};

export function createDndTerms(locale: Locale) {
  const pl = locale === 'pl';
  return {
    ability: (id: Ability) => (pl ? ABILITY_PL[id] : ABILITY_NAMES[id]),
    abilityShort: (id: Ability) => (pl ? ABILITY_SHORT_PL[id] : id.toUpperCase()),
    skill: (id: Skill) => (pl ? SKILL_PL[id] : SKILLS[id].name),
    condition: (id: string) => (pl ? (CONDITION_PL[id as ConditionId] ?? CONDITIONS[id as ConditionId]?.name ?? id) : (CONDITIONS[id as ConditionId]?.name ?? id)),
    healthStatus: (status: HealthStatus) => (pl ? HEALTH_STATUS_PL[status] : HEALTH_STATUS_EN[status]),
    terrain: (id: TerrainId) => (pl ? TERRAIN_PL[id] : (TERRAINS.find((t) => t.id === id)?.label ?? id)),
    lighting: (l: Lighting) => (pl ? LIGHTING_PL[l] : LIGHTING_LABELS[l]),
    areaShape: (s: AreaShape) => (pl ? AREA_SHAPE_PL[s] : AREA_SHAPE_LABELS[s]),
    areaSize: (s: AreaShape) => (pl ? AREA_SIZE_PL[s] : AREA_SIZE_LABELS[s]),
    tokenSize: (size: number) => (pl ? (TOKEN_SIZE_PL[size] ?? String(size)) : (TOKEN_SIZE_EN[size] ?? String(size))),
    wikiCategory: (c: WikiCategory) => (pl ? WIKI_CAT_PL[c] : WIKI_CAT_EN[c]),
    entryKind: (k: EntryKind) => (pl ? KIND_PL[k] : KIND_LABELS[k]),
    entryKindShort: (k: EntryKind) => (pl ? KIND_SHORT_PL[k] : KIND_SHORT_EN[k]),
    lightPreset: (id: LightPresetId, fallback: string) => (pl ? (LIGHT_PRESET_PL[id] ?? fallback) : fallback),
  };
}

export type DndTerms = ReturnType<typeof createDndTerms>;
