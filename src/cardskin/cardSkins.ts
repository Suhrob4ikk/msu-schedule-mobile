/**
 * Оформления карточки «Следующая пара» — как на сайте (frontend/src/lib/cardSkins.ts, 10 дек 2026).
 * «Обычная» и «Иней» бесплатно, остальные — за монеты огонька (цены = CARDS в backend services/streak_rules.py,
 * покупка — та же /user/streak/buy, что у снеговиков, id `card_<id>`). Надетое — `card_skin` в AsyncStorage;
 * примерка — только в памяти и только TRY_MS, потом снова шторка (владелец: «достаточно показать, как будет выглядеть»). Магазин — шторка с кнопки-палитры на карточке
 * (CardSkinSheet.tsx); «Потратить монеты» в шторке огонька открывает её на вкладке «Расписание».
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type CardSkinId = 'none' | 'frost' | 'aurora' | 'stars' | 'holo' | 'knit' | 'crystal';

export interface CardSkin { id: CardSkinId; name: string; price: number; about: string }

export const CARD_SKINS: CardSkin[] = [
  { id: 'none', name: 'Обычная', price: 0, about: 'Как всегда' },
  { id: 'frost', name: 'Иней', price: 0, about: 'Ледяное стекло и снежинки в углах' },
  { id: 'aurora', name: 'Северное сияние', price: 150, about: 'Ленты сияния переливаются по верху' },
  { id: 'stars', name: 'Звездопад', price: 150, about: 'Звёзды, месяц и падающие звёзды' },
  { id: 'holo', name: 'Голограмма', price: 150, about: 'Радужная фольга, перелив за пальцем' },
  { id: 'knit', name: 'Тёплый свитер', price: 150, about: 'Вязаный узор со снежинками и оленями' },
  { id: 'crystal', name: 'Ледяной кристалл', price: 150, about: 'Грани льда ловят свет' },
];

export const shopId = (id: CardSkinId) => `card_${id}`;
export const skinOf = (id: CardSkinId) => CARD_SKINS.find(s => s.id === id) ?? CARD_SKINS[0];
/** Куплено ли (бесплатные — всегда; на устройствах владельца всё открыто для проверки). */
export const skinOwned = (id: CardSkinId, owned: string[] | undefined, free: boolean) =>
  free || skinOf(id).price === 0 || !!owned?.includes(shopId(id));

const KEY = 'card_skin';
let worn: CardSkinId = 'none';
let trying: CardSkinId | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());
const valid = (v: string | null): v is CardSkinId => !!v && CARD_SKINS.some(s => s.id === v);

AsyncStorage.getItem(KEY).then(v => { if (valid(v) && v !== worn) { worn = v; emit(); } }).catch(() => {});

export function setCardSkin(id: CardSkinId): void {
  worn = id;
  trying = null;
  emit();
  (id === 'none' ? AsyncStorage.removeItem(KEY) : AsyncStorage.setItem(KEY, id)).catch(() => {});
}

/** Сколько длится примерка на настоящей карточке. */
export const TRY_MS = 8000;

export function setCardSkinTry(id: CardSkinId | null): void { trying = id; emit(); }

function useSkinState<T>(read: () => T): T {
  const [v, setV] = useState(read);
  useEffect(() => { const f = () => setV(read()); listeners.add(f); f(); return () => { listeners.delete(f); }; }, [read]);
  return v;
}
const readWorn = () => worn;
const readTry = () => trying;
const readShown = () => trying ?? worn;
export const useCardSkin = () => useSkinState(readWorn);
export const useCardSkinTry = () => useSkinState(readTry);
/** Что рисовать на карточке: примерка важнее надетого. */
export const useCardSkinShown = () => useSkinState(readShown);

// Открыть шторку-магазин (кнопка-палитра, долгое нажатие, «Потратить монеты»). Если вкладку «Расписание» ещё не
// открывали, запрос ждёт, пока шторка появится. look — какое оформление показать первым (возврат из примерки).
type Opener = (look?: CardSkinId) => void;
const openers = new Set<Opener>();
let pending: { look?: CardSkinId } | null = null;
export function openCardSkinPicker(look?: CardSkinId): void {
  if (openers.size) openers.forEach(f => f(look)); else pending = { look };
}
export function onOpenCardSkinPicker(f: Opener): () => void {
  openers.add(f);
  if (pending) { const p = pending; pending = null; f(p.look); }
  return () => { openers.delete(f); };
}
