/**
 * Праздничное оформление вокруг расписания — части для экранов (рисунки — src/holiday/decor.ts, как на сайте):
 * фон экрана (`HolidayBackdrop`), гирлянда под шапкой (`HolidayGarland`), украшение над нижним меню
 * (`HolidayNavDeco`), шапочка над активной вкладкой (`HolidayHat`), орнамент у дня недели (`HolidayOrn`),
 * иней в нижних углах карточки «Следующая пара» (`HolidayFrost`). Нажатия не ловят. Без праздника — ничего.
 */
import { useWorkshopOn } from './WinterWorkshop';
import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useTokens } from '../schedule/tokens';
import { useHoliday } from './holidays';
import { decorFor, frostSvg, type Decor } from './decor';

/** Оформление текущего праздника для текущей темы; null — праздника нет (или выключен во «Внешнем виде»). */
export function useDecor(): Decor | null {
  const { holiday } = useHoliday();
  const k = useTokens();
  return holiday ? decorFor(holiday.scene, k.mode !== 'light') : null;
}

/** Фон экрана — первым ребёнком корневого View экрана. */
export const HolidayBackdrop = memo(function HolidayBackdrop() {
  const d = useDecor();
  if (!d) return null;
  return <LinearGradient pointerEvents="none" colors={d.bg.colors} locations={d.bg.locations} style={StyleSheet.absoluteFill} />;
});

/** Полоса из повторяющихся кусков по 360 dp (как background repeat-x на сайте): лампочки не растягиваются. */
function Strip({ xml, height }: { xml: string; height: number }) {
  const { width } = useWindowDimensions();
  const n = Math.ceil(width / 360) + 1;
  return (
    <View style={{ flexDirection: 'row', height, overflow: 'hidden' }}>
      {Array.from({ length: n }, (_, i) => <SvgXml key={i} xml={xml} width={360} height={height} />)}
    </View>
  );
}

/** Гирлянда — в самом низу шапки, свисает на 18 dp ниже неё (родитель — шапка, position relative). */
// Лампочки меняют цвет (9 дек 2026, владелец, как на сайте): поверх нижнего слоя плавно проявляется следующий вариант
// палитры, потом он становится нижним. Шаг — 2,6 с; при «уменьшить движение» в системе — не мигает.
// 9 дек 2026, владелец: «лучше плавно» — переход почти всё время шага, с мягким началом и концом
const GAR_STEP = 3200, GAR_FADE = 2600;
export const HolidayGarland = memo(function HolidayGarland() {
  const d = useDecor();
  const all = d ? [d.gar, ...d.garCycle] : [];
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); }, []);
  const cycles = all.length > 1 && !still;
  useEffect(() => {
    if (!cycles) return;
    let alive = true;
    const t = setInterval(() => {
      Animated.timing(fade, { toValue: 1, duration: GAR_FADE, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
        if (!finished || !alive) return;
        setI(n => n + 1);   // верхний слой гасим уже после перерисовки нижнего (эффект ниже) — без мигания
      });
    }, GAR_STEP);
    return () => { alive = false; clearInterval(t); fade.stopAnimation(); };
  }, [cycles, fade]);
  // нижний слой уже стал тем же цветом, что верхний, — теперь верхний можно спрятать
  useEffect(() => { const r = requestAnimationFrame(() => fade.setValue(0)); return () => cancelAnimationFrame(r); }, [i, fade]);
  if (!d) return null;
  const n = all.length;
  // стеклянные лампочки (Новый год) крупнее — как на сайте: 36 px, свисают на 29 ниже шапки
  const garH = d.garCycle.length ? 36 : 24, garDrop = d.garCycle.length ? 29 : 18;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: -garDrop, height: garH, zIndex: 5, elevation: 5 }}>
      <Strip xml={all[i % n]} height={garH} />
      {cycles && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <Strip xml={all[(i + 1) % n]} height={garH} />
        </Animated.View>
      )}
    </View>
  );
});

/** Сугроб / трава / лента над нижним меню. bottom — высота меню. */
export const HolidayNavDeco = memo(function HolidayNavDeco({ bottom }: { bottom: number }) {
  const d = useDecor();
  const ws = useWorkshopOn();   // зимой там свой сугроб — мастерская (как .t-bottom::before на сайте)
  if (!d || ws) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottom - 1, height: 26, zIndex: 30, elevation: 30 }}>
      <Strip xml={d.nav} height={26} />
    </View>
  );
});

/** Шапочка (или цветок, звезда…) над значком активной вкладки — кладётся рядом со значком. */
export function HolidayHat() {
  const d = useDecor();
  if (!d) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: -7, left: 12, width: 22, height: 18 }}>
      <SvgXml xml={d.hat} width={22} height={18} />
    </View>
  );
}

/** Орнамент по бокам названия дня (размер — от шрифта названия). */
export function HolidayOrn({ size }: { size: number }) {
  const d = useDecor();
  if (!d) return null;
  return <SvgXml xml={d.orn} width={size} height={size} style={{ marginHorizontal: size * 0.42 }} />;
}

/** Новый год: иней в нижних углах карточки «Следующая пара» — первым ребёнком карточки. */
/** Иней по нижним углам карточки «Следующая / идущая пара» (Новый год). light — на заливке цветом акцента (идущая пара):
 *  светлый узор в обеих темах, иначе голубые линии теряются (2 дек 2026, как на сайте). */
export function HolidayFrost({ radius, light = false, noRight = false }: { radius: number; light?: boolean; noRight?: boolean }) {
  const { holiday } = useHoliday();
  const k = useTokens();
  if (holiday?.scene !== 'ny') return null;
  const dark = light || k.mode !== 'light';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
      <SvgXml xml={frostSvg(dark)} width={70} height={70} style={{ position: 'absolute', left: 0, bottom: 0 }} />
      {/* noRight — справа кнопка-палитра оформлений: под ней узоров нет (владелец, 10 дек 2026) */}
      {!noRight && <SvgXml xml={frostSvg(dark, true)} width={70} height={70} style={{ position: 'absolute', right: 0, bottom: 0 }} />}
    </View>
  );
}
