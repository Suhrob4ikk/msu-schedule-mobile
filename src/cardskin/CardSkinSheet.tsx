/**
 * Магазин оформлений карточки «Следующая пара» — шторка (как на сайте: CardSkinLayer + CardSkinShop, 10 дек 2026).
 * Открывается кнопкой-палитрой на карточке, долгим нажатием на неё и из шторки огонька («Потратить монеты»).
 * Сверху — пример карточки в выбранном оформлении, под ним «Примерить» и «Купить» / «Надеть», ниже плитки.
 * «Примерить» закрывает шторку и показывает оформление на настоящей карточке TRY_MS (8 с, полоска времени), потом
 * сама возвращает в шторку; в полоске сверху — купить или «назад» (снова шторка на том же оформлении). На устройствах владельца всё открыто.
 * Живёт на вкладке «Расписание» (ScheduleScreen).
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet from '../schedule/BottomSheet';
import FocusCard from '../schedule/FocusCard';
import { RADIUS, type Tokens } from '../schedule/tokens';
import { Txt } from '../schedule/ui';
import type { Focus, Block } from '../schedule/state';
import { PAIR_TIMES, type Lesson } from '../api';
import Coin from '../streak/Coin';
import { buyItem, coinsWord, useStreak } from '../streak/streak';
import CardSkinFx, { skinInk } from './CardSkinFx';
import {
  CARD_SKINS, TRY_MS, onOpenCardSkinPicker, openCardSkinPicker, setCardSkin, setCardSkinTry, shopId, skinOf, skinOwned,
  useCardSkin, useCardSkinTry, type CardSkinId,
} from './cardSkins';

// Пример карточки — неподвижный, как во «Внешнем виде»
const NOW = Date.UTC(2026, 9, 5, 4, 0);
const [S, E] = PAIR_TIMES.III;
const DEMO_LESSON: Lesson = {
  id: -9, subject: 'ДВ: Теория графов', lesson_type: 'Лекция', day_of_week: 'понедельник', lesson_date: null,
  pair_number: 'III', pair_time_start: S, pair_time_end: E, teacher: { id: -9, name: 'Кузнецова Е.В.' }, room: { id: -9, name: '104' }, group: null,
};
const DEMO_BLOCK: Block = { key: 'skin-demo', lessons: [DEMO_LESSON], day: 'понедельник', date: '2026-10-05', pairs: ['III'], start: S, end: E, startAt: 0, endAt: 0 };
const DEMO: Focus = {
  kind: 'doneToday', block: DEMO_BLOCK, slot: DEMO_LESSON, pill: 'Следующая · III пара', filled: false,
  countdownLabel: 'до начала', targetAt: NOW + 105 * 60_000, progressFrom: null,
};
const noop = () => {};

/** Купить (если не куплено) и надеть. '' — получилось, иначе текст ошибки. */
async function buyAndWear(id: CardSkinId, owned: boolean): Promise<string> {
  if (!owned) {
    const err = await buyItem(shopId(id));
    if (err) return err;
  }
  setCardSkin(id);
  return '';
}

function useWallet() {
  const st = useStreak();
  const free = !!st?.owner;
  return { wallet: st?.wallet ?? null, free, has: (id: CardSkinId) => skinOwned(id, st?.wallet?.owned, free) };
}

function Btn({ k, label, kind, onPress, disabled, coin }: { k: Tokens; label: string; kind: 'plain' | 'fill' | 'buy' | 'worn'; onPress?: () => void; disabled?: boolean; coin?: boolean }) {
  const bg = kind === 'fill' ? k.accent : kind === 'worn' ? k.accentSoft : kind === 'buy' ? 'rgba(242,193,78,0.2)' : k.surface2;
  const fg = kind === 'fill' ? k.onAccent : kind === 'worn' ? k.onAccentSoft : kind === 'buy' ? (k.mode === 'light' ? '#a2700e' : '#ffd27a') : k.text;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ flex: 1, minHeight: 46, borderRadius: RADIUS.md, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 6, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 })}>
      {coin && <Coin size={16} />}
      <Txt t="button" color={fg}>{label}</Txt>
    </Pressable>
  );
}

function Shop({ k, initial, onClose }: { k: Tokens; initial?: CardSkinId; onClose: () => void }) {
  const worn = useCardSkin();
  const { wallet, free, has } = useWallet();
  const [look, setLook] = useState<CardSkinId>(initial ?? worn);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);   // покупка — со второго нажатия (владелец: «вдруг случайно нажму»)
  const [error, setError] = useState('');
  const shown = skinOf(look);
  const owned = has(shown.id);
  const on = worn === shown.id;
  const short = !owned && (!wallet || wallet.balance < shown.price);

  async function act() {
    setError('');
    if (on || busy || short) return;
    if (!owned && !sure) { setSure(true); return; }
    setBusy(true);
    const err = await buyAndWear(shown.id, owned);
    setBusy(false);
    setSure(false);
    if (err) setError(err); else onClose();
  }

  return (
    <View style={{ paddingTop: 8, rowGap: 12 }}>
      <View pointerEvents="none">
        <FocusCard focus={DEMO} k={k} onPress={noop} onExpire={noop} stillAt={NOW} skin={shown.id} />
      </View>
      <View>
        <Txt t="titleCard" color={k.text}>{shown.name}</Txt>
        <Txt t="small" color={k.textSecondary}>{shown.about}</Txt>
      </View>
      <View style={{ flexDirection: 'row', columnGap: 8 }}>
        {!on && shown.id !== 'none' && <Btn k={k} label="Примерить" kind="plain" onPress={() => { setCardSkinTry(shown.id); onClose(); }} />}
        <Btn k={k} kind={on ? 'worn' : owned ? 'fill' : 'buy'} coin={!on && !owned && !busy} disabled={busy || on || short} onPress={act}
          label={busy ? 'Покупаем…' : on ? 'Надето' : owned ? 'Надеть' : sure ? `Да, купить за ${shown.price}` : `Купить за ${shown.price}`} />
      </View>
      {sure && !owned && wallet && (
        <Txt t="caption" color={k.textSecondary}>
          Спишется {shown.price} {coinsWord(shown.price)}, останется {wallet.balance - shown.price}
        </Txt>
      )}
      {short && wallet && (
        <Txt t="caption" color={k.textSecondary}>
          Не хватает {shown.price - wallet.balance} {coinsWord(shown.price - wallet.balance)} — монеты дают за дни с заходом и достижения
        </Txt>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }} accessibilityRole="radiogroup">
        {CARD_SKINS.map(s => {
          const sel = s.id === shown.id;
          const ink = s.id !== 'none' ? skinInk(s.id, k) : null;
          return (
            <View key={s.id} style={{ width: '33.333%', padding: 4 }}>
              <Pressable onPress={() => { setError(''); setSure(false); setLook(s.id); }} accessibilityRole="radio" accessibilityState={{ checked: sel }} accessibilityLabel={s.name}
                style={{ padding: 5, rowGap: 4, borderRadius: 16, backgroundColor: k.bg, borderWidth: 2, borderColor: sel ? k.accent : 'transparent' }}>
                <View style={{ height: 62, borderRadius: 12, overflow: 'hidden', backgroundColor: ink ? 'transparent' : k.accentSoft, paddingHorizontal: 10, paddingTop: s.id === 'knit' ? 10 : 8 }}>
                  <CardSkinFx id={s.id} k={k} mini radius={12} />
                  <Txt t="labelStrong" color={ink ? ink.fg : k.text} style={{ fontSize: 18, lineHeight: 22 }}>11:30</Txt>
                </View>
                <Txt t="captionStrong" color={k.text} numberOfLines={2}>{s.name}</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 3 }}>
                  {!has(s.id) && <Coin size={12} />}
                  <Txt t="caption" color={k.textSecondary} style={{ fontSize: 11 }}>
                    {worn === s.id ? 'Надето' : has(s.id) ? (s.price && !free ? 'Куплено' : 'Бесплатно') : String(s.price)}
                  </Txt>
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
      <Txt t="small" color={error ? k.typeExamText : k.textSecondary}>
        {error || (free ? 'Режим проверки: все оформления открыты бесплатно — у студентов они покупаются за монеты.'
          : wallet ? `У вас ${wallet.balance} ${coinsWord(wallet.balance)}. Монеты дают за дни с заходом и достижения; купленное остаётся навсегда. Видно у следующей пары, пока она не началась.`
          : 'Монеты дают за дни с заходом — загляните завтра, и можно будет покупать.')}
      </Txt>
    </View>
  );
}

/** Полоска примерки сверху экрана: «назад» — снова шторка на том же оформлении, справа — купить / надеть. */
function TryBar({ k, top }: { k: Tokens; top: number }) {
  const trying = useCardSkinTry();
  const { wallet, has } = useWallet();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);   // покупка — со второго нажатия (владелец: «вдруг случайно нажму»)
  const busyRef = useRef(false);   // идёт покупка или ждём «Да, купить» — не уводить в шторку
  busyRef.current = busy || sure;
  const [error, setError] = useState('');
  const time = useRef(new Animated.Value(1)).current;
  useEffect(() => { setError(''); setSure(false); }, [trying]);
  // Показали — и обратно в шторку на том же оформлении
  useEffect(() => {
    if (!trying) return;
    time.setValue(1);
    Animated.timing(time, { toValue: 0, duration: TRY_MS, easing: Easing.linear, useNativeDriver: true }).start();
    const t = setTimeout(() => { if (busyRef.current) return; setCardSkinTry(null); openCardSkinPicker(trying); }, TRY_MS);
    return () => { clearTimeout(t); time.stopAnimation(); };
  }, [trying, time]);
  if (!trying) return null;
  const s = skinOf(trying);
  const owned = has(s.id);
  const short = !owned && (!wallet || wallet.balance < s.price);
  const back = () => { setCardSkinTry(null); openCardSkinPicker(s.id); };
  async function take() {
    if (busy || short) return;
    if (!owned && !sure) { setSure(true); time.stopAnimation(); return; }
    setBusy(true);
    setSure(false);
    const err = await buyAndWear(s.id, owned);
    setBusy(false);
    setError(err);
  }
  return (
    <View style={{ position: 'absolute', top, left: 12, right: 12, zIndex: 50, elevation: 12, flexDirection: 'row', alignItems: 'center', columnGap: 6,
      paddingVertical: 8, paddingLeft: 4, paddingRight: 8, borderRadius: 18, backgroundColor: k.surface, borderWidth: 1, borderColor: k.border,
      shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, opacity: sure ? 0 : 1 }}>
        <Animated.View style={{ height: 3, backgroundColor: k.accent, transformOrigin: 'left', transform: [{ scaleX: time }] }} />
      </View>
      <Pressable onPress={back} hitSlop={6} accessibilityRole="button" accessibilityLabel="Вернуться к оформлениям"
        style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="chevron-back" size={22} color={k.text} />
      </Pressable>
      <Pressable onPress={back} style={{ flex: 1, minWidth: 0 }} accessibilityRole="button" accessibilityLabel={`Примерка: ${s.name}. Вернуться к оформлениям`}>
        <Txt t="labelStrong" color={k.text} numberOfLines={1}>Примерка · {s.name}</Txt>
        <Txt t="caption" color={k.textSecondary} numberOfLines={2}>
          {error || (sure ? `Спишется ${s.price} ${coinsWord(s.price)} — нажмите ещё раз` : short && wallet ? `Не хватает ${s.price - wallet.balance} — копите монеты огоньком` : 'Видно у следующей пары, пока она не началась')}
        </Txt>
      </Pressable>
      <Pressable onPress={take} disabled={busy || short} accessibilityRole="button" accessibilityLabel={owned ? 'Надеть' : `Купить за ${s.price}`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', columnGap: 5, paddingHorizontal: 14, minHeight: 40, borderRadius: RADIUS.md,
          backgroundColor: owned ? k.accent : 'rgba(242,193,78,0.2)', opacity: busy || short ? 0.55 : pressed ? 0.8 : 1 })}>
        {!owned && !sure && <Coin size={15} />}
        <Txt t="button" color={owned ? k.onAccent : k.mode === 'light' ? '#a2700e' : '#ffd27a'}>{busy ? '…' : owned ? 'Надеть' : sure ? 'Да, купить' : String(s.price)}</Txt>
      </Pressable>
    </View>
  );
}

export default function CardSkinSheet({ k, topInset }: { k: Tokens; topInset: number }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<CardSkinId | undefined>();
  useEffect(() => onOpenCardSkinPicker(l => { setLook(l); setOpen(true); }), []);
  const close = () => setOpen(false);
  return (
    <>
      <TryBar k={k} top={topInset + 8} />
      <BottomSheet visible={open} onClose={close} k={k} label="Оформление карточки"
        header={<Txt t="sheetTitle" color={k.text} style={{ paddingVertical: 4 }}>Оформление карточки</Txt>}>
        <Shop key={look ?? 'worn'} k={k} initial={look} onClose={close} />
      </BottomSheet>
    </>
  );
}
