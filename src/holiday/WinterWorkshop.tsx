/**
 * Зимняя мастерская над нижним меню. Снеговики хранятся на телефоне, покупки проверяет сервер.
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Path } from 'react-native-svg';
import { SvgXml } from 'react-native-svg';
import { useTokens } from '../schedule/tokens';
import { Txt } from '../schedule/ui';
import Coin from '../streak/Coin';
import { buyItem, coinsWord, useStreak } from '../streak/streak';
import { useHoliday } from './holidays';
import { TRUCK_BACK, TRUCK_CARGO, TRUCK_FRONT, WINTER_DRIFT, WINTER_TRUCK, winterFigure, winterFigures, type FigureId } from './winterArt';

import { DRAG_THRESHOLD, UNDO_MS, WINTER_STORAGE_KEY, freeX, readSnowmen, snowmanX, type Snowman } from './winterPlacement';

const figureName = (id: FigureId) => winterFigures.find(figure => figure.id === id)?.name ?? id;
const PRICES: Partial<Record<FigureId, number>> = { polar: 100, pom: 100, frost: 100, ears: 100, striped: 100 };
const FIGURE_W = 36;
const FIGURE_H = 48;
const HIT_H = 46;
let storageWrite = Promise.resolve();
const TAB_H = 60;              // высота нижнего меню (tabBarStyle в app/_layout.tsx)
/** На столько поднимаются экраны и плавающие карточки, пока видна мастерская. */
export const WORKSHOP_LIFT = 48;
const DRIFT_H = 22;
const ZONES = 6;
const REVEAL_MS = 1100;
const TRUCK_W = 92, TRUCK_H = 36, DRIVE_MS = 4700;
type Panel = 'menu' | 'figures' | 'build' | 'result' | null;
type Drag = Snowman & { dy: number; over: boolean };

/** Видна ли мастерская — для высоты экранов и карточек над меню. */
export function useWorkshopOn(): boolean {
  const { winter } = useHoliday();
  const st = useStreak();
  return winter && !!st?.wallet;
}

/** Запас снизу у прокрутки и плавающих кнопок экранов, пока видна мастерская (как margin-bottom у .t-main на сайте). */
export function useWorkshopLift(): number { return useWorkshopOn() ? WORKSHOP_LIFT : 0; }

/** Какие окна мастерской открыты — пока открыто окно лепки или уборки, карточки над меню прячутся (как на сайте). */
let panelOpen = false;
const subs = new Set<(v: boolean) => void>();
function setPanelOpen(v: boolean) { if (v !== panelOpen) { panelOpen = v; subs.forEach(f => f(v)); } }
export function useWorkshopPanelOpen(): boolean {
  const [v, setV] = useState(panelOpen);
  useEffect(() => { subs.add(setV); setV(panelOpen); return () => { subs.delete(setV); }; }, []);
  return v;
}

const figXml = (id: FigureId, stage = 3, key: string = id) => winterFigure(id, key, stage);

export default function WinterWorkshop() {
  const on = useWorkshopOn();
  if (!on) return null;
  return <Workshop />;
}

function Workshop() {
  const k = useTokens();
  const st = useStreak();
  const wallet = st?.wallet ?? null;
  const { width: W } = useWindowDimensions();
  const [reduce, setReduce] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [choice, choose] = useState<FigureId>('classic');
  const [items, setItems] = useState<Snowman[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [removed, setRemoved] = useState<Snowman | null>(null);
  const [sinking, setSinking] = useState<Drag | null>(null);
  const [popped, setPopped] = useState<FigureId | null>(null);
  const [step, setStep] = useState(0);
  const [snow, setSnow] = useState<number[]>(() => Array(ZONES).fill(0.58));
  const [driving, setDriving] = useState(false);
  // что убирает текущий проезд: участки (сугроб исчезает ровно за ковшом) и сколько снега наберётся в кузов
  const [sweep, setSweep] = useState<{
    zones: number[]; cargoIn: number[]; cargoOut: number[]; pickups: Partial<Record<FigureId, number>>;
  } | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState('');
  const truckX = useRef(new Animated.Value(-TRUCK_W)).current;
  const sink = useRef(new Animated.Value(0)).current;
  const countdown = useRef(new Animated.Value(1)).current;
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const gesture = useRef<{ item: Snowman; x: number; y: number; dropY: number; moved: boolean } | null>(null);
  const owned: FigureId[] = ['classic', ...((wallet?.owned ?? []) as FigureId[])];
  const points = wallet?.balance ?? 0;

  const panelOpen = panel !== null && panel !== 'menu';
  const placed = (id: FigureId) => items.some(item => item.id === id);
  const rider = items[0]?.id;

  useEffect(() => {
    let active = true;
    const preference = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduce(value); }).catch(() => {});
    return () => { active = false; preference.remove(); };
  }, []);
  useEffect(() => () => {
    clearTimeout(undoTimer.current);
    clearTimeout(revealTimer.current);
    truckX.stopAnimation();
    sink.stopAnimation();
    countdown.stopAnimation();
  }, [countdown, sink, truckX]);
  useEffect(() => { setPanelOpen(panelOpen || driving); return () => setPanelOpen(false); }, [driving, panelOpen]);

  useEffect(() => {
    let active = true;
    storageWrite.then(() => AsyncStorage.getItem(WINTER_STORAGE_KEY)).then(raw => {
      if (!active) return;
      const { items: saved, legacy } = readSnowmen(raw);
      setItems(saved);
      if (legacy) storageWrite = storageWrite.then(() => AsyncStorage.setItem(WINTER_STORAGE_KEY, JSON.stringify({ items: saved }))).catch(() => {});
    }).catch(() => {}).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  function saveItems(next: Snowman[]) {
    setItems(next);
    const json = JSON.stringify({ items: next });
    storageWrite = storageWrite.then(() => AsyncStorage.setItem(WINTER_STORAGE_KEY, json)).catch(() => {});
  }

  // убранный снег понемногу засыпает снова
  const canGrow = snow.some(d => d < 1);
  useEffect(() => {
    if (reduce || driving || !canGrow) return;
    let t = 0;
    const id = setInterval(() => {
      t += 1;
      if (epoch && t < 8) return;
      setSnow(cur => cur.map(d => Math.min(1, d + (epoch ? 0.12 : 0.06))));
    }, 1000);
    return () => clearInterval(id);
  }, [driving, reduce, canGrow, epoch]);

  function open(next: Panel) {
    if (driving || drag || !loaded) return;
    if (next === 'figures') {
      const available = winterFigures.filter(option => !placed(option.id));
      choose((available.find(option => owned.includes(option.id)) ?? available[0])?.id ?? choice);
    }
    setError('');
    setPanel(next);
  }

  async function build() {
    if (placed(choice)) return;
    if (!owned.includes(choice)) {
      const price = PRICES[choice] ?? 0;
      if (points < price || buying) return;
      setBuying(true); setError('');
      const err = await buyItem(choice);   // ответ сервера обновит кошелёк (useStreak)
      setBuying(false);
      if (err) setError(err); else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      return;
    }
    setStep(0);
    open('build');
  }

  function addBall() {
    if (step >= 3 || placed(choice)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const next = step + 1;
    setStep(next);
    if (next === 3) {
      const reserved = removed && removed.id !== choice ? [...items, removed] : items;
      saveItems([...items, { id: choice, x: freeX(reserved, W, FIGURE_W) }]);
      setPopped(choice);
      if (removed?.id === choice) closeUndo();
      setPanel('result');
      clearTimeout(revealTimer.current);
      revealTimer.current = setTimeout(() => setPanel(cur => cur === 'result' ? null : cur), REVEAL_MS);
    }
  }

  function closeUndo() {
    clearTimeout(undoTimer.current);
    countdown.stopAnimation();
    setRemoved(null);
  }

  function remove(item: Snowman, pose: Drag) {
    saveItems(items.filter(entry => entry.id !== item.id));
    setPopped(null);
    setRemoved(item);
    countdown.setValue(1);
    Animated.timing(countdown, { toValue: 0, duration: UNDO_MS, easing: Easing.linear, useNativeDriver: false }).start();
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setRemoved(null), UNDO_MS);
    if (reduce) return;
    sink.setValue(0);
    setSinking(pose);
    Animated.timing(sink, { toValue: 1, duration: 400, easing: Easing.in(Easing.ease), useNativeDriver: true })
      .start(({ finished }) => { if (finished) setSinking(null); });
  }

  function restore() {
    if (removed && !placed(removed.id)) {
      saveItems([...items, removed]);
      setPopped(removed.id);
      sink.stopAnimation();
      setSinking(null);
    }
    closeUndo();
  }

  function startGesture(item: Snowman, { nativeEvent }: GestureResponderEvent) {
    const { pageX, pageY, locationY } = nativeEvent;
    gesture.current = { item, x: pageX, y: pageY, dropY: pageY - locationY + HIT_H + 2, moved: false };
  }

  function dragPose(event: GestureResponderEvent, start: NonNullable<typeof gesture.current>): Drag {
    const { pageX, pageY } = event.nativeEvent;
    return {
      id: start.item.id,
      x: snowmanX(snowmanX(start.item.x, W, FIGURE_W) + (pageX - start.x) / W, W, FIGURE_W),
      dy: Math.max(0, Math.min(75, pageY - start.y)),
      over: pageY >= start.dropY,
    };
  }

  function moveGesture(event: GestureResponderEvent) {
    const start = gesture.current;
    if (!start || event.nativeEvent.touches.length !== 1) return;
    if (!start.moved) {
      if (Math.hypot(event.nativeEvent.pageX - start.x, event.nativeEvent.pageY - start.y) < DRAG_THRESHOLD) return;
      start.moved = true;
      setPanel(null);
    }
    setDrag(dragPose(event, start));
  }

  function endGesture(event: GestureResponderEvent, greet: () => void) {
    const start = gesture.current;
    gesture.current = null;
    setDrag(null);
    if (!start) return;
    if (!start.moved) { greet(); return; }
    const next = dragPose(event, start);
    if (next.over) remove(start.item, next);
    else saveItems(items.map(entry => entry.id === next.id ? { ...entry, x: next.x } : entry));
  }

  const zoneW = W / ZONES;
  /** Убрать весь снег; withFigures — и всех снеговиков. */
  function clearAll(withFigures: boolean) {
    if (driving) return;
    const selected = snow.map((d, z) => d > 0 ? z : -1).filter(z => z >= 0);
    const passengers = withFigures ? items : [];
    setPanel(null);
    if (withFigures) closeUndo();
    if (!selected.length && !passengers.length) return;
    Haptics.selectionAsync().catch(() => {});
    const finish = () => {
      setSnow(cur => cur.map((d, z) => selected.includes(z) ? 0 : d));
      setSweep(null);
      if (passengers.length) saveItems([]);
      setDriving(false);
      setEpoch(e => e + 1);
    };
    if (reduce) { finish(); return; }
    setDriving(true);
    truckX.setValue(-TRUCK_W);
    const pickups: Partial<Record<FigureId, number>> = {};
    const loads = selected.map(z => ({
      start: z * zoneW - TRUCK_W * 0.9, end: (z + 1) * zoneW - TRUCK_W * 0.9, amount: snow[z],
    }));
    for (const item of passengers) {
      const at = snowmanX(item.x, W, FIGURE_W) * W + FIGURE_W / 2 - TRUCK_W * 0.28;
      pickups[item.id] = at;
      loads.push({ start: at, end: at + (W + TRUCK_W) * 0.035, amount: 0.6 });
    }
    const total = loads.reduce((sum, load) => sum + load.amount, 0);
    const cargoIn = [...new Set([-TRUCK_W, W, ...loads.flatMap(load => [load.start, load.end])])].sort((a, b) => a - b);
    const cargoOut = cargoIn.map(x => loads.reduce((sum, load) =>
      sum + load.amount * Math.max(0, Math.min(1, (x - load.start) / (load.end - load.start))), 0) / total);
    setSweep({ zones: selected, cargoIn, cargoOut, pickups });
    Animated.timing(truckX, { toValue: W, duration: DRIVE_MS, easing: Easing.linear, useNativeDriver: false })
      .start(({ finished }) => { if (finished) finish(); });
  }

  // как на сайте: кнопки — карточки цвета поверхности, значки цветом акцента (.t-winter-access, .t-winter-menu)
  const fg = k.accentText;
  const glass = k.surface;
  const bottom = TAB_H;
  const price = PRICES[choice] ?? 0;

  return (
    <>
      {/* сугроб: шесть участков одного рисунка, у каждого своя высота */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom, height: WORKSHOP_LIFT, zIndex: 35, elevation: 35 }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: DRIFT_H }}>
          {snow.map((d, z) => {
            // участок под ковшом исчезает слева направо, ровно за снегоуборщиком
            const cut = sweep?.zones.includes(z)
              ? truckX.interpolate({ inputRange: [z * zoneW - TRUCK_W * 0.9, (z + 1) * zoneW - TRUCK_W * 0.9], outputRange: [0, zoneW + 1], extrapolate: 'clamp' })
              : null;
            const left = cut ? Animated.add(cut, z * zoneW) : z * zoneW;
            const width = cut ? Animated.subtract(zoneW + 1, cut) : zoneW + 1;
            const inner = cut ? Animated.multiply(Animated.add(cut, z * zoneW), -1) : -z * zoneW;
            return (
              <Animated.View key={z} style={{ position: 'absolute', left, width, bottom: 0, height: DRIFT_H, overflow: 'hidden' }}>
                <Animated.View style={{ position: 'absolute', left: inner, bottom: 0, width: W, height: DRIFT_H, transformOrigin: 'bottom', transform: [{ scaleY: Math.max(0.001, d) }] }}>
                  <SvgXml xml={WINTER_DRIFT} width={W} height={DRIFT_H} preserveAspectRatio="none" />
                </Animated.View>
              </Animated.View>
            );
          })}
          {driving && (
            <Animated.View style={{ position: 'absolute', left: 0, bottom: -6, width: TRUCK_W, height: TRUCK_H, transform: [{ translateX: truckX }] }}>
              <SvgXml xml={TRUCK_BACK} width={TRUCK_W} height={TRUCK_H} style={{ position: 'absolute' }} />
              {sweep && (
                <Animated.View style={{ position: 'absolute', width: TRUCK_W, height: TRUCK_H, transformOrigin: '30% 70%',
                  transform: [{ scaleY: truckX.interpolate({ inputRange: sweep.cargoIn, outputRange: sweep.cargoOut.map(v => Math.max(0.03, v)), extrapolate: 'clamp' }) }] }}>
                  <SvgXml xml={TRUCK_CARGO} width={TRUCK_W} height={TRUCK_H} />
                </Animated.View>
              )}
              <SvgXml xml={TRUCK_FRONT} width={TRUCK_W} height={TRUCK_H} style={{ position: 'absolute' }} />
            </Animated.View>
          )}
        </View>

        {items.filter(item => panel !== 'result' || item.id !== popped).map(item => (
          <StandingSnowman key={item.id} item={item} width={W} reduce={reduce} color={fg}
            pose={drag?.id === item.id ? drag : null} popped={popped === item.id}
            disabled={driving || panelOpen} truckX={truckX} pickup={sweep?.pickups[item.id]}
            start={event => startGesture(item, event)} move={moveGesture} end={endGesture}
            cancel={() => { gesture.current = null; setDrag(null); }} />
        ))}

        {sinking && !reduce && (
          <Animated.View pointerEvents="none" style={{
            position: 'absolute', left: snowmanX(sinking.x, W, FIGURE_W) * W, bottom: 2,
            zIndex: 3, elevation: 3, opacity: sink.interpolate({ inputRange: [0, 1], outputRange: [sinking.over ? 0.6 : 1, 0] }),
            transform: [
              { translateY: sink.interpolate({ inputRange: [0, 1], outputRange: [sinking.dy, sinking.dy + 40] }) },
              { scale: sink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) },
            ],
          }}>
            <SvgXml xml={figXml(sinking.id)} width={FIGURE_W} height={FIGURE_H} />
          </Animated.View>
        )}

        {!driving && !drag && loaded && (
          <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); open(panel ? null : 'menu'); }} hitSlop={6}
            accessibilityRole="button" accessibilityLabel="Зимняя мастерская" accessibilityState={{ expanded: !!panel }}
            style={{ position: 'absolute', right: 6, bottom: 2, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
              backgroundColor: glass, borderWidth: 1, borderColor: k.border, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, elevation: 3 }}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Path d="M12 2v20m-8.7-5 17.4-10m-17.4 0 17.4 10M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-.5L7 6m10 12-1-3.5 4-.5M4 14l4 .5L7 18m10-12-1 3.5 4 .5"
                stroke={fg} strokeWidth={1.65} strokeLinecap="round" />
            </Svg>
          </Pressable>
        )}

        {panel === 'menu' && (
          <View style={{ position: 'absolute', right: 56, bottom: 0, flexDirection: 'row', columnGap: 3, padding: 3, borderRadius: 14,
            backgroundColor: glass, borderWidth: 1, borderColor: k.border, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, elevation: 6 }}>
            <MenuButton label="Лепить" hint="Лепить снеговика" k={k} glass={glass} onPress={() => open('figures')}>
              <Path d="M8.2 7h7.6M9.5 7V3h5v4M8 14.3l-3-2m11 2 3-2" stroke={fg} strokeWidth={1.6} strokeLinecap="round" fill="none" />
              <Circle cx={12} cy={10.5} r={3.5} stroke={fg} strokeWidth={1.6} fill="none" />
              <Path d="M9.2 12.7a5.3 5.3 0 1 0 5.6 0M12 17v.4" stroke={fg} strokeWidth={1.6} strokeLinecap="round" fill="none" />
            </MenuButton>
            {/* «Убрать» — картинками (владелец 8 дек 2026): снегоуборщик — только снег; со снеговиком в кузове — и снеговика */}
            <TruckButton hint="Убрать снег" k={k} disabled={!snow.some(Boolean)} onPress={() => clearAll(false)} />
            {rider && <TruckButton hint="Убрать снег и снеговиков" k={k} rider={rider} onPress={() => clearAll(true)} />}
          </View>
        )}

      </View>

      {drag && (
        <View pointerEvents="none" style={{
          position: 'absolute', bottom: 0, left: 0, right: 0, height: TAB_H, zIndex: 34, elevation: 34,
          alignItems: 'center', justifyContent: 'center', borderTopWidth: drag.over ? 3 : 2,
          borderColor: k.statusOffline, backgroundColor: k.surface,
        }}>
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: k.statusOffline, opacity: drag.over ? 0.24 : 0.13 }} />
          <Txt t="smallStrong" color={drag.over ? k.text : k.statusOffline}>Отпустите — убрать</Txt>
        </View>
      )}

      {removed && !drag && !driving && !panelOpen && (
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: bottom + WORKSHOP_LIFT + 4, zIndex: 58, elevation: 58,
          flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingLeft: 12, paddingRight: 4,
          backgroundColor: k.surface, borderWidth: 1, borderColor: k.border, overflow: 'hidden' }}>
          <Txt t="small" color={k.text} style={{ flex: 1 }} accessibilityLiveRegion="polite">{figureName(removed.id)} убран</Txt>
          <Txt t="small" color={k.textSecondary}>·</Txt>
          <Pressable accessibilityRole="button" onPress={restore} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
            <Txt t="smallStrong" color={fg}>Вернуть</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Закрыть строку возврата" onPress={closeUndo}
            style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Txt t="titleCard" color={k.textSecondary}>×</Txt>
          </Pressable>
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 8, bottom: 2, height: 2, backgroundColor: fg,
            width: countdown.interpolate({ inputRange: [0, 1], outputRange: [0, W - 42] }) }} />
        </View>
      )}

      {(panel === 'figures' || panel === 'build' || panel === 'result') && (
        <View accessibilityViewIsModal style={{ position: 'absolute', left: 12, right: 12, bottom: bottom + WORKSHOP_LIFT + 8, zIndex: 60, elevation: 60,
          padding: 14, borderRadius: 20, backgroundColor: k.surface, borderWidth: 1, borderColor: k.border,
          shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, rowGap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt t="titleRow" color={k.text} style={{ flex: 1 }}>{panel === 'figures' ? 'Выберите снеговика' : 'Лепим снеговика'}</Txt>
            <Pressable onPress={() => open(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Закрыть"
              style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <Txt t="titleCard" color={k.textSecondary}>×</Txt>
            </Pressable>
          </View>
          {panel === 'figures' ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 6 }}>
                <Coin size={18} />
                <Txt t="small" color={k.textSecondary}>{points} {coinsWord(points)} · +{wallet?.per_day ?? 5} за каждый день с заходом</Txt>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
                {winterFigures.map(({ id, name }) => {
                  const sel = id === choice;
                  const onDrift = placed(id);
                  return (
                    <View key={id} style={{ width: '33.333%', padding: 4 }}>
                      <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); choose(id); setError(''); }}
                        accessibilityRole="radio" accessibilityState={{ selected: sel }} accessibilityLabel={onDrift ? name + ', на сугробе' : name}
                        style={{ alignItems: 'center', paddingVertical: 8, borderRadius: 14, borderWidth: 2,
                          borderColor: sel ? k.accent : k.border, backgroundColor: sel ? k.surface2 : 'transparent' }}>
                        <SvgXml xml={figXml(id, 3, `g${id}`)} width={36} height={48} style={{ opacity: onDrift ? 0.55 : 1 }} />
                        <Txt t="captionStrong" color={k.text}>{name}</Txt>
                        <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 3 }}>
                          {!onDrift && id !== 'classic' && !owned.includes(id) && <Coin size={12} />}
                          <Txt t="caption" color={onDrift ? fg : k.textSecondary}>{onDrift ? 'На сугробе' : id === 'classic' ? 'Бесплатно' : owned.includes(id) ? 'Открыт' : PRICES[id] ?? 0}</Txt>
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              {error ? <Txt t="small" color={k.statusOffline} accessibilityLiveRegion="polite">{error}</Txt> : null}
              {(() => {
                const has = owned.includes(choice);
                const off = placed(choice) || buying || (!has && points < price);
                const text = placed(choice) ? 'Уже на сугробе' : has ? 'Лепить' : buying ? 'Открываем…' : points < price ? `Не хватает ${price - points} ${coinsWord(price - points)}` : `Открыть за ${price} ${coinsWord(price)}`;
                return (
                  <Pressable onPress={build} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off }}
                    style={{ minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: off ? k.surface2 : k.accent }}>
                    <Txt t="button" color={off ? k.textSecondary : k.onAccent}>{text}</Txt>
                  </Pressable>
                );
              })()}
            </>
          ) : panel === 'result' ? (
            <View style={{ alignItems: 'center', rowGap: 6, paddingVertical: 6 }} accessibilityLiveRegion="polite">
              <SvgXml xml={figXml(choice, 3, 'result')} width={62} height={81} />
              <Txt t="titleRow" color={k.text}>Снеговик готов</Txt>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 14, paddingVertical: 6 }}>
              <SvgXml xml={figXml(choice, step, `b${step}`)} width={62} height={81} />
              {['Большой ком', 'Средний ком', 'Голова'].map((label, i) => (
                <Pressable key={label} onPress={addBall} disabled={i !== step} accessibilityRole="button" accessibilityLabel={label}
                  style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
                    borderWidth: i === step ? 2 : 1, borderColor: i === step ? k.accent : k.border, opacity: i < step ? 0.3 : 1 }}>
                  {i >= step && <View style={{ width: 30 - i * 5, height: 30 - i * 5, borderRadius: 15, backgroundColor: '#EAF4FF', borderWidth: 1, borderColor: '#9DBBD6' }} />}
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
    </>
  );
}


function StandingSnowman({ item, width, reduce, color, pose, popped, disabled, truckX, pickup, start, move, end, cancel }: {
  item: Snowman; width: number; reduce: boolean; color: string; pose: Drag | null; popped: boolean; disabled: boolean;
  truckX: Animated.Value; pickup?: number;
  start: (event: GestureResponderEvent) => void; move: (event: GestureResponderEvent) => void;
  end: (event: GestureResponderEvent, greet: () => void) => void; cancel: () => void;
}) {
  const sway = useRef(new Animated.Value(0)).current;
  const flakes = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(popped && !reduce ? 0 : 1)).current;

  useEffect(() => {
    if (popped && !reduce) {
      pop.setValue(0);
      Animated.timing(pop, { toValue: 1, duration: 570, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    } else pop.setValue(1);
    return () => pop.stopAnimation();
  }, [pop, popped, reduce]);

  function greet() {
    Haptics.selectionAsync().catch(() => {});
    flakes.setValue(0);
    if (reduce) {
      Animated.sequence([
        Animated.timing(flakes, { toValue: 0.32, duration: 1, useNativeDriver: true }),
        Animated.delay(500),
        Animated.timing(flakes, { toValue: 1, duration: 1, useNativeDriver: true }),
      ]).start();
      return;
    }
    sway.setValue(0);
    Animated.parallel([
      Animated.timing(sway, { toValue: 1, duration: 590, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(flakes, { toValue: 1, duration: 700, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ]).start();
  }

  const range = width + TRUCK_W;
  const grab = pickup === undefined ? null : truckX.interpolate({
    inputRange: [pickup - range * 0.065, pickup + range * 0.035], outputRange: [0, 1], extrapolate: 'clamp',
  });
  return (
    <View
      pointerEvents={disabled ? 'none' : 'auto'}
      accessible={!disabled} accessibilityRole="button" accessibilityLabel={figureName(item.id) + '. Поприветствовать снеговика'}
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={event => {
        if (!disabled && event.nativeEvent.actionName === 'activate') greet();
      }}
      onStartShouldSetResponder={() => !disabled}
      onResponderGrant={event => {
        sway.setValue(0);
        flakes.setValue(0);
        start(event);
      }}
      onResponderMove={move} onResponderRelease={event => end(event, greet)}
      onResponderTerminationRequest={() => false} onResponderTerminate={cancel}
      style={{
        position: 'absolute', left: snowmanX(pose?.x ?? item.x, width, FIGURE_W) * width, bottom: 2,
        width: FIGURE_W, height: HIT_H, zIndex: pose ? 8 : 0, elevation: pose ? 8 : 0,
        opacity: pose?.over ? 0.6 : 1,
        transform: [
          { translateY: (pose?.dy ?? 0) - (pose && !pose.over && !reduce ? 4 : 0) },
          { rotate: pose?.over && !reduce ? '-14deg' : '0deg' },
          { scale: pose && !reduce ? (pose.over ? 1.1 : 1.18) : 1 },
        ],
      }}>
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', bottom: 0, width: FIGURE_W, height: FIGURE_H,
        opacity: grab?.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }) ?? 1,
        transform: grab ? [
          { translateX: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [0, 3, 10, 20] }) },
          { translateY: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [0, -4, -20, -14] }) },
          { rotate: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: ['0deg', '160deg', '470deg', '720deg'] }) },
          { scale: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [1, 0.95, 0.75, 0.4] }) },
        ] : [],
      }}>
        <Animated.View style={{
          transformOrigin: 'bottom',
          transform: [
            { translateY: reduce ? 0 : pop.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
            { scale: reduce ? 1 : pop.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] }) },
            { rotate: reduce ? '0deg' : sway.interpolate({ inputRange: [0, 0.23, 0.53, 1], outputRange: ['0deg', '-10deg', '6deg', '0deg'] }) },
          ],
        }}>
          <SvgXml xml={figXml(item.id)} width={FIGURE_W} height={FIGURE_H} />
        </Animated.View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', left: -4, top: -20,
        opacity: flakes.interpolate({ inputRange: [0, 0.32, 1], outputRange: [0, 1, 0] }),
        transform: [{ translateY: reduce ? 0 : flakes.interpolate({ inputRange: [0, 1], outputRange: [7, -6] }) }],
      }}>
        <Svg width={44} height={32} viewBox="0 0 44 32">
          <Path d="M9 12v8m-4-4h8M22 4v6m-3-3h6m9 11v8m-4-4h8" stroke={color} strokeWidth={1.65} strokeLinecap="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function MenuButton({ hint, k, disabled, onPress, children }: {
  label?: string; hint: string; k: ReturnType<typeof useTokens>; glass?: string; disabled?: boolean; onPress: () => void; children: React.ReactNode;
}) {
  // только значок, как на сайте; подпись — для экранного диктора
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={hint} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? k.surface2 : 'transparent', opacity: disabled ? 0.45 : 1 })}>
      <Svg width={22} height={22} viewBox="0 0 24 24">{children}</Svg>
    </Pressable>
  );
}

function TruckButton({ hint, k, disabled, rider, onPress }: {
  hint: string; k: ReturnType<typeof useTokens>; disabled?: boolean; rider?: FigureId; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={hint} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ width: 62, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? k.surface2 : 'transparent', opacity: disabled ? 0.45 : 1 })}>
      <SvgXml xml={WINTER_TRUCK} width={54} height={21} />
      {rider && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: 0 }}>
          <SvgXml xml={figXml(rider, 3, `rider${rider}`)} width={19} height={25} />
        </View>
      )}
    </Pressable>
  );
}
