/**
 * Зимняя мастерская — как на сайте (frontend/src/components/holiday/WinterWorkshop.tsx; владелец 7 дек 2026: «всю зиму,
 * у всех»). Сугроб над нижним меню, слева слепленный снеговик (нажатие — покачивается и стряхивает снег), справа
 * снежинка — меню: «Лепить» (галерея, Классик бесплатно, остальные за монеты) и «Убрать» (провести по снегу,
 * приезжает снегоуборщик). Цены — SHOP в backend services/streak_rules.py; покупку проверяет сервер (buyItem).
 * Слепленный снеговик — только на этом телефоне (AsyncStorage winter_ws). Видна, пока зима, есть кошелёк с сервера и
 * не выключено «Праздничное оформление» / «Снег и снеговик» (useWorkshopOn). Слой прозрачный, лежит поверх экрана, как
 * на сайте; у прокрутки экранов и плавающих кнопок — запас useWorkshopLift(), сугроб экрана (HolidayNavDeco) прячется.
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, useWindowDimensions, View } from 'react-native';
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

const PRICES: Partial<Record<FigureId, number>> = { polar: 100, pom: 100, frost: 100, ears: 100, striped: 100 };
const WS_KEY = 'winter_ws';
const TAB_H = 60;              // высота нижнего меню (tabBarStyle в app/_layout.tsx)
/** На столько поднимаются экраны и плавающие карточки, пока видна мастерская. */
export const WORKSHOP_LIFT = 48;
const DRIFT_H = 22;
const ZONES = 6;
const REVEAL_MS = 1100;
const TRUCK_W = 92, TRUCK_H = 36, DRIVE_MS = 4700;
type Panel = 'menu' | 'figures' | 'build' | 'result' | null;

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
  const [reduce, setReduce] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [choice, choose] = useState<FigureId>('classic');
  const [figure, setFigure] = useState<FigureId | null>(null);
  const [step, setStep] = useState(0);
  const [snow, setSnow] = useState<number[]>(() => Array(ZONES).fill(0.58));
  const [driving, setDriving] = useState(false);
  // что убирает текущий проезд: участки (сугроб исчезает ровно за ковшом) и сколько снега наберётся в кузов
  const [sweep, setSweep] = useState<{ zones: number[]; cargoIn: number[]; cargoOut: number[] } | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState('');
  const truckX = useRef(new Animated.Value(-TRUCK_W)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const flakes = useRef(new Animated.Value(0)).current;
  const grab = useRef(new Animated.Value(0)).current;   // снегоуборщик подхватывает снеговика: 0 → 1
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const owned: FigureId[] = ['classic', ...((wallet?.owned ?? []) as FigureId[])];
  const points = wallet?.balance ?? 0;

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {}); }, []);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);
  useEffect(() => { setPanelOpen(panel !== null && panel !== 'menu'); return () => setPanelOpen(false); }, [panel]);

  // слепленный снеговик переживает перезапуск
  useEffect(() => {
    AsyncStorage.getItem(WS_KEY).then(raw => {
      const f = raw ? (JSON.parse(raw) as { figure?: FigureId | null }).figure : null;
      if (f && winterFigures.some(x => x.id === f)) setFigure(f);
    }).catch(() => {});
  }, []);
  function saveFigure(next: FigureId | null) {
    setFigure(next);
    AsyncStorage.setItem(WS_KEY, JSON.stringify({ figure: next })).catch(() => {});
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
    if (driving) return;
    setError('');
    setPanel(next);
  }

  async function build() {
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
    if (step >= 3) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const next = step + 1;
    setStep(next);
    if (next === 3) {
      saveFigure(choice);
      setPanel('result');
      timers.current.push(setTimeout(() => setPanel(cur => (cur === 'result' ? null : cur)), REVEAL_MS));
    }
  }

  function greet() {
    Haptics.selectionAsync().catch(() => {});
    flakes.setValue(0);
    if (reduce) { Animated.sequence([Animated.timing(flakes, { toValue: 0.5, duration: 1, useNativeDriver: true }), Animated.delay(500), Animated.timing(flakes, { toValue: 1, duration: 1, useNativeDriver: true })]).start(); return; }
    sway.setValue(0);
    Animated.parallel([
      Animated.timing(sway, { toValue: 1, duration: 590, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(flakes, { toValue: 1, duration: 700, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ]).start();
  }

  // выбор участков: нажатие или провести пальцем
  const zoneW = W / ZONES;
  /** Убрать весь снег; withFigure — и снеговика (владелец 8 дек 2026: выбирать участки было непонятно — два готовых выбора). */
  function clearAll(withFigure: boolean) {
    if (driving) return;
    const selected = snow.map((d, z) => (d > 0 ? z : -1)).filter(z => z >= 0);
    const remove = withFigure && figure !== null;
    setPanel(null);
    if (!selected.length && !remove) return;
    Haptics.selectionAsync().catch(() => {});
    const finish = () => {
      setSnow(cur => cur.map((d, z) => (selected.includes(z) ? 0 : d)));
      setSweep(null);
      if (remove) saveFigure(null);
      setDriving(false);
      setEpoch(e => e + 1);
    };
    if (reduce) { finish(); return; }
    setDriving(true);
    const travel = W + TRUCK_W;
    truckX.setValue(-TRUCK_W);
    // кузов наполняется по мере уборки: каждый пройденный участок добавляет свою долю (по глубине снега), снеговик — свою
    const front = (x: number) => x - TRUCK_W * 0.9;          // truckX, при котором ковш доходит до x
    const total = selected.reduce((sum, z) => sum + snow[z], 0) + (remove ? 0.6 : 0) || 1;
    const cargoIn: number[] = [-TRUCK_W], cargoOut: number[] = [0];
    let got = 0;
    const push = (x: number, v: number) => { cargoIn.push(Math.max(x, cargoIn[cargoIn.length - 1])); cargoOut.push(v / total); };
    if (remove) { const x = -TRUCK_W + travel * 0.125; push(x - 1, 0); got += 0.6; push(x, got); }
    for (const z of [...selected].sort((a, b) => a - b)) {
      push(front(z * zoneW), got);
      got += snow[z];
      push(front((z + 1) * zoneW), got);
    }
    push(W, got);
    setSweep({ zones: selected, cargoIn, cargoOut });
    // снеговик крутится, взлетает и падает в кузов (владелец 8 дек 2026), потом исчезает
    if (remove) {
      grab.setValue(0);
      Animated.sequence([
        Animated.delay(DRIVE_MS * 0.025),
        Animated.timing(grab, { toValue: 1, duration: DRIVE_MS * 0.1, easing: Easing.linear, useNativeDriver: true }),
      ]).start(() => { setFigure(null); grab.setValue(0); });
    }
    Animated.timing(truckX, { toValue: W, duration: DRIVE_MS, easing: Easing.linear, useNativeDriver: false }).start(() => finish());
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

        {figure && panel !== 'result' && (
          <Pressable onPress={greet} disabled={driving} accessibilityRole="button" accessibilityLabel="Поприветствовать снеговика"
            style={{ position: 'absolute', left: 4, bottom: 2, width: 36, height: 48 }}>
            <Animated.View style={{ width: 36, height: 48,
              opacity: grab.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
              transform: [
                { translateX: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [0, 3, 10, 20] }) },
                { translateY: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [0, -4, -20, -14] }) },
                { rotate: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: ['0deg', '160deg', '470deg', '720deg'] }) },
                { scale: grab.interpolate({ inputRange: [0, 0.3, 0.65, 1], outputRange: [1, 0.95, 0.75, 0.4] }) },
              ] }}>
              <Animated.View style={{ width: 36, height: 48, transformOrigin: 'bottom',
                transform: [{ rotate: sway.interpolate({ inputRange: [0, 0.23, 0.53, 1], outputRange: ['0deg', '-10deg', '6deg', '0deg'] }) }] }}>
                <SvgXml xml={figXml(figure, 3, 'standing')} width={36} height={48} />
              </Animated.View>
            </Animated.View>
            <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -4, top: -20, opacity: flakes.interpolate({ inputRange: [0, 0.32, 1], outputRange: [0, 1, 0] }),
              transform: [{ translateY: flakes.interpolate({ inputRange: [0, 1], outputRange: [7, -6] }) }] }}>
              <Svg width={44} height={32} viewBox="0 0 44 32">
                <Path d="M9 12v8m-4-4h8M22 4v6m-3-3h6m9 11v8m-4-4h8" stroke={fg} strokeWidth={1.65} strokeLinecap="round" />
              </Svg>
            </Animated.View>
          </Pressable>
        )}

        {!driving && (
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
            {figure && <TruckButton hint="Убрать снег и снеговика" k={k} rider={figure} onPress={() => clearAll(true)} />}
          </View>
        )}

      </View>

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
                  return (
                    <View key={id} style={{ width: '33.333%', padding: 4 }}>
                      <Pressable onPress={() => { Haptics.selectionAsync().catch(() => {}); choose(id); setError(''); }}
                        accessibilityRole="radio" accessibilityState={{ selected: sel }} accessibilityLabel={name}
                        style={{ alignItems: 'center', paddingVertical: 8, borderRadius: 14, borderWidth: 2,
                          borderColor: sel ? k.accent : k.border, backgroundColor: sel ? k.surface2 : 'transparent' }}>
                        <SvgXml xml={figXml(id, 3, `g${id}`)} width={36} height={48} />
                        <Txt t="captionStrong" color={k.text}>{name}</Txt>
                        <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 3 }}>
                          {id !== 'classic' && !owned.includes(id) && <Coin size={12} />}
                          <Txt t="caption" color={k.textSecondary}>{id === 'classic' ? 'Бесплатно' : owned.includes(id) ? 'Открыт' : PRICES[id] ?? 0}</Txt>
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              {error ? <Txt t="small" color={k.statusOffline} accessibilityLiveRegion="polite">{error}</Txt> : null}
              {(() => {
                const has = owned.includes(choice);
                const off = buying || (!has && points < price);
                const text = has ? 'Лепить' : buying ? 'Открываем…' : points < price ? `Не хватает ${price - points} ${coinsWord(price - points)}` : `Открыть за ${price} ${coinsWord(price)}`;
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
