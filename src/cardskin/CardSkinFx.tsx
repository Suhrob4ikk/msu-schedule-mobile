/**
 * Рисунок оформления карточки «Следующая пара» — перенос сайта (frontend/src/components/cardskin/CardSkinFx.tsx и
 * app/tablo-cardskin.css). Слой кладётся первым ребёнком карточки, под текст, нажатий не ловит. Всё случайное —
 * от постоянного зерна. Анимации — Animated с нативным драйвером; при «уменьшить движение» всё неподвижно.
 * brush — на карточке есть кнопка-палитра: правый нижний угол без узоров (владелец, 10 дек 2026).
 */
import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, G, LinearGradient as SvgGrad, Mask, Path, Pattern, Polygon, Rect, Stop } from 'react-native-svg';
import { useReduceMotion } from '../schedule/ui';
import type { CardSkinId } from './cardSkins';
import type { Tokens } from '../schedule/tokens';

const fill = StyleSheet.absoluteFill;

function rng(seed: number) {
  let r = seed;
  return () => (r = (r * 9301 + 49297) % 233280) / 233280;
}

/** Снежинка-кристалл: шесть лучей с «пёрышками» (как на сайте). */
function crystalPath(R: number): { hex: string; arm: string } {
  const arm: string[] = [], w = R * 0.045;
  arm.push(`M${-w} 0L${-w * 0.5} ${-R}L0 ${-R * 1.04}L${w * 0.5} ${-R}L${w} 0Z`);
  for (const [t, l] of [[0.24, 0.34], [0.4, 0.38], [0.56, 0.32], [0.7, 0.24], [0.83, 0.16], [0.93, 0.09]]) {
    const y = -R * t, L = R * l, bw = w * 0.75;
    for (const s of [-1, 1]) {
      const ex = s * L * Math.sin(Math.PI / 3), ey = y - L * Math.cos(Math.PI / 3);
      arm.push(`M${-bw * s * 0.2} ${y + bw}L${ex - s * bw * 0.3} ${ey + bw * 0.2}L${ex} ${ey}L${ex + s * bw * 0.2} ${ey + bw * 0.9}L${bw * s} ${y + bw * 2}Z`);
      if (l > 0.22) {
        const mx = ex * 0.58, my = y + (ey - y) * 0.58, ml = L * 0.34;
        arm.push(`M${mx} ${my}L${mx + s * ml * 0.15} ${my - ml}L${mx + s * ml * 0.38} ${my - ml * 0.9}Z`);
      }
    }
  }
  const hex = Array.from({ length: 6 }, (_, i) => {
    const a = (i * Math.PI) / 3;
    return `${i ? 'L' : 'M'}${(Math.sin(a) * R * 0.15).toFixed(1)} ${(-Math.cos(a) * R * 0.15).toFixed(1)}`;
  }).join('') + 'Z';
  return { hex, arm: arm.join(' ') };
}

function Flake({ R, x, y, rot = 0, op = 1, color }: { R: number; x: number; y: number; rot?: number; op?: number; color: string }) {
  const { hex, arm } = useMemo(() => crystalPath(R), [R]);
  return (
    <G transform={`translate(${x} ${y}) rotate(${rot})`} opacity={op} fill={color}>
      <Path d={hex} />
      {[0, 60, 120, 180, 240, 300].map(a => <Path key={a} d={arm} transform={`rotate(${a})`} />)}
    </G>
  );
}

/** Бесконечная анимация 0 → 1 (или туда-обратно); при «уменьшить движение» — стоит на still. */
function useLoop(ms: number, opts: { back?: boolean; delay?: number; still?: number; ease?: (v: number) => number } = {}): Animated.Value {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(opts.still ?? 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(opts.still ?? 0); return; }
    const t = (to: number) => Animated.timing(v, { toValue: to, duration: ms, easing: opts.ease ?? Easing.inOut(Easing.sin), useNativeDriver: true });
    const seq = opts.back ? Animated.sequence([t(1), t(0)]) : Animated.sequence([t(1), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true })]);
    const loop = Animated.loop(opts.delay ? Animated.sequence([Animated.delay(opts.delay), seq]) : seq);
    loop.start();
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, ms]);
  return v;
}

/** Блик-полоса, которая проходит по карточке. */
function Sweep({ ms, color, pause = 0.4 }: { ms: number; color: string; pause?: number }) {
  const v = useLoop(ms, { ease: Easing.inOut(Easing.cubic), still: 1 });
  const tx = v.interpolate({ inputRange: [0, pause, 1], outputRange: [-220, -220, 520] });
  return (
    <Animated.View style={{ position: 'absolute', top: -20, bottom: -20, width: 150, transform: [{ translateX: tx }, { rotate: '18deg' }] }}>
      <LinearGradient colors={['transparent', color, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={fill} />
    </Animated.View>
  );
}

function Grad({ colors, diag = true }: { colors: string[]; diag?: boolean }) {
  return <LinearGradient colors={colors as [string, string, ...string[]]} start={{ x: 0, y: 0 }} end={diag ? { x: 1, y: 1 } : { x: 0, y: 1 }} style={fill} />;
}

// ── Иней ──
function Frost({ dark, mini, brush }: { dark: boolean; mini: boolean; brush: boolean }) {
  const c = dark ? '#a9cdf2' : '#ffffff';
  const corner = (right: boolean) => (
    <Svg width={mini ? 78 : 130} height={mini ? 54 : 90} viewBox="0 0 130 90"
      style={{ position: 'absolute', bottom: 0, [right ? 'right' : 'left']: 0, opacity: dark ? 0.5 : 1, transform: right ? [{ scaleX: -1 }] : undefined }}>
      {!dark && <G transform="translate(0.9 0.9)">
        <Flake R={34} x={26} y={84} rot={6} color="rgba(70,130,210,0.35)" />
        <Flake R={14} x={84} y={92} rot={-16} color="rgba(70,130,210,0.3)" />
      </G>}
      <Flake R={34} x={26} y={84} rot={6} color={c} />
      <Flake R={14} x={84} y={92} rot={-16} op={0.85} color={c} />
      <Flake R={7} x={10} y={40} rot={20} op={0.7} color={c} />
    </Svg>
  );
  return (
    <>
      <Grad colors={dark ? ['rgba(190,228,255,0.20)', 'rgba(150,205,255,0.07)', 'rgba(210,240,255,0.15)'] : ['#dcefff', '#b9dbfa', '#d6ebff']} />
      <LinearGradient colors={[dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.45)', 'transparent']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '45%' }} />
      <Sweep ms={8000} color={dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.35)'} pause={0.5} />
      {corner(false)}
      {!brush && corner(true)}
    </>
  );
}

// ── Звёзды ──
function StarField({ n, seed, top, dark, mini }: { n: number; seed: number; top?: boolean; dark: boolean; mini: boolean }) {
  const list = useMemo(() => {
    const rnd = rng(seed), out: { x: number; y: number; d: number; g: number }[] = [];
    for (let i = 0; i < n; i++) {
      const x = rnd() * 100, y = top ? rnd() * 40 : rnd() * 100, d = 1 + rnd() * (top ? 1.6 : 2.2), g = Math.floor(rnd() * 3);
      if (x > 55 && y > 35 && y < 70) continue;   // не под номером аудитории
      if (x > 80 && y > 70) continue;             // не под кнопкой-палитрой
      out.push({ x, y, d: mini ? d * 0.8 : d, g });
    }
    return out;
  }, [n, seed, top, mini]);
  const a = useLoop(2600, { back: true, still: 1 }), b = useLoop(3400, { back: true, delay: 700, still: 1 }), c = useLoop(4200, { back: true, delay: 1400, still: 1 });
  const groups = [a, b, c].map(v => v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }));
  const color = dark ? '#ffffff' : '#d18a10';
  return (
    <>
      {[0, 1, 2].map(g => (
        <Animated.View key={g} pointerEvents="none" style={[fill, { opacity: groups[g] }]}>
          {list.filter(s => s.g === g).map((s, i) => (
            <View key={i} style={{ position: 'absolute', left: `${s.x}%`, top: `${s.y}%`, width: s.d, height: s.d, borderRadius: s.d, backgroundColor: color,
              shadowColor: color, shadowOpacity: 0.8, shadowRadius: 3, elevation: 0 }} />
          ))}
        </Animated.View>
      ))}
    </>
  );
}

function Shoot({ delay, top, w, dark }: { delay: number; top: string; w: number; dark: boolean }) {
  const v = useLoop(1100, { delay: 6000 + delay, ease: Easing.in(Easing.quad), still: 0 });
  const c = dark ? '#ffffff' : '#d18a10';
  return (
    <Animated.View style={{ position: 'absolute', right: -20, top: top as any, width: w, height: 2,
      opacity: v.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }),
      transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -240] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 130] }) }, { rotate: '-28deg' }] }}>
      <LinearGradient colors={[c, 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[fill, { borderRadius: 2 }]} />
    </Animated.View>
  );
}

function Stars({ dark, mini }: { dark: boolean; mini: boolean }) {
  const moon = dark ? '#f7e7b0' : '#d18a10';
  return (
    <>
      <LinearGradient colors={dark ? ['#0a0f2e', '#1a1450', '#2b1a4c'] : ['#ffe3bd', '#f1d9ff', '#d7e3ff']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={fill} />
      <Svg width={mini ? 16 : 22} height={mini ? 16 : 22} viewBox="0 0 22 22" style={{ position: 'absolute', left: '50%', top: '44%' }}>
        <Path d="M11 0A11 11 0 1 0 22 11A8.5 8.5 0 0 1 11 0Z" fill={moon} transform="rotate(-20 11 11)" />
      </Svg>
      <StarField n={mini ? 14 : 26} seed={7} dark={dark} mini={mini} />
      {!mini && <><Shoot delay={0} top="10%" w={110} dark={dark} /><Shoot delay={3600} top="24%" w={80} dark={dark} /></>}
    </>
  );
}

// ── Северное сияние ──
function Ribbon({ top, h, colors, ms, from, to, op }: { top: number; h: number; colors: string[]; ms: number; from: number; to: number; op: number }) {
  const v = useLoop(ms, { back: true, still: 0.5 });
  const id = colors.join('').replace(/[^a-z0-9]/gi, '');
  return (
    <Animated.View style={{ position: 'absolute', left: '-30%', width: '160%', top, height: h, opacity: op,
      transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) }, { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] }) }, { rotate: '-4deg' }] }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 10">
        <Defs>
          <SvgGrad id={`h${id}`} x1="0" y1="0" x2="1" y2="0">
            {colors.map((c, i) => <Stop key={i} offset={i / (colors.length - 1)} stopColor={c === 'transparent' ? '#000' : c} stopOpacity={c === 'transparent' ? 0 : 1} />)}
          </SvgGrad>
          <SvgGrad id={`v${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity="0" /><Stop offset="0.5" stopColor="#fff" stopOpacity="1" /><Stop offset="1" stopColor="#fff" stopOpacity="0" />
          </SvgGrad>
          <Mask id={`m${id}`}><Rect x="0" y="0" width="100" height="10" fill={`url(#v${id})`} /></Mask>
        </Defs>
        <Rect x="0" y="0" width="100" height="10" fill={`url(#h${id})`} mask={`url(#m${id})`} />
      </Svg>
    </Animated.View>
  );
}

function Aurora({ dark, mini }: { dark: boolean; mini: boolean }) {
  const s = mini ? 0.5 : 1;
  return (
    <>
      <Grad diag={false} colors={dark ? ['#041322', '#071a2c', '#0a1626'] : ['#d9f3ff', '#e9e6ff', '#f1ecff']} />
      <Ribbon top={-10 * s} h={70 * s} ms={11000} from={-30} to={26} op={dark ? 0.8 : 0.7} colors={['transparent', '#2dffa8', '#34d6ff', '#2dffa8', 'transparent']} />
      <Ribbon top={26 * s} h={60 * s} ms={14000} from={30} to={-24} op={dark ? 0.7 : 0.6} colors={['transparent', '#8a5cff', '#3df0c0', 'transparent']} />
      <Ribbon top={58 * s} h={46 * s} ms={17000} from={-14} to={28} op={dark ? 0.45 : 0.5} colors={['transparent', '#36ffb5', '#ff6fd8', 'transparent']} />
      {dark && <StarField n={mini ? 8 : 14} seed={7} top dark mini={mini} />}
    </>
  );
}

// ── Голограмма ── (перелив сам и за пальцем: FocusCard двигает holoX)
export const holoX = new Animated.Value(0.3);
function Holo({ dark, mini, brush }: { dark: boolean; mini: boolean; brush: boolean }) {
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) return;
    const t = (to: number) => Animated.timing(holoX, { toValue: to, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([t(1), t(0)]));
    loop.start();
    return () => loop.stop();
  }, [reduce]);
  const { hex, arm } = useMemo(() => crystalPath(80), []);
  return (
    <>
      <View style={[fill, { backgroundColor: dark ? '#14151b' : '#f5f6fa' }]} />
      <Animated.View style={{ position: 'absolute', top: '-60%', bottom: '-60%', left: '-100%', width: '300%', opacity: dark ? 0.3 : 0.45,
        transform: [{ translateX: holoX.interpolate({ inputRange: [0, 1], outputRange: [60, -60] }) }, { rotate: '25deg' }] }}>
        <LinearGradient colors={['#ff6ad5', '#c774e8', '#ad8cff', '#8795e8', '#94d0ff', '#7fffd4', '#fff47f', '#ff6ad5', '#c774e8', '#ad8cff', '#94d0ff', '#7fffd4', '#fff47f', '#ff6ad5']}
          start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={fill} />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', top: -20, bottom: -20, width: '40%',
        transform: [{ translateX: holoX.interpolate({ inputRange: [0, 1], outputRange: [-80, 320] }) }, { rotate: '20deg' }] }}>
        <LinearGradient colors={['transparent', dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.45)', 'transparent']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={fill} />
      </Animated.View>
      {!mini && (
        <Svg width={170} height={170} viewBox="-85 -85 170 170" style={{ position: 'absolute', right: -44, bottom: brush ? 48 : -30, opacity: 0.22 }}>
          <G rotation={10} fill={dark ? '#ffffff' : '#7d86a6'}>
            <Path d={hex} />
            {[0, 60, 120, 180, 240, 300].map(a => <Path key={a} d={arm} transform={`rotate(${a})`} />)}
          </G>
        </Svg>
      )}
    </>
  );
}

// ── Тёплый свитер ──
const FLAKE_PX = ['0001000', '1001001', '0101010', '0011100', '1110111', '0011100', '0101010', '1001001', '0001000'];
const DEER_PX = ['0000000101', '0000000111', '1000000110', '0111111110', '0111111100', '0100000100', '0100000100'];
export const KNIT = {
  light: { bg: '#f7efe3', k2: '#e5d4bc', k3: '#b3243a', text: '#2a1a12', text2: '#6f5a4c', ink: '#b3243a', pill: 'rgba(120,60,30,0.10)' },
  dark: { bg: '#6b1624', k2: '#4d0e17', k3: '#f3e7d6', text: '#fbf3e8', text2: '#e7cfc6', ink: '#fbf3e8', pill: 'rgba(255,255,255,0.16)' },
};
function Knit({ dark, mini }: { dark: boolean; mini: boolean }) {
  const p = dark ? KNIT.dark : KNIT.light;
  const px = (rows: string[], ox: number, oy: number, s: number) =>
    rows.flatMap((r, y) => [...r].map((v, x) => v === '1' ? <Rect key={`${ox}-${x}-${y}`} x={ox + x * s} y={oy + y * s} width={s - 0.6} height={s - 0.6} rx={0.8} /> : null));
  const band = useMemo(() => Array.from({ length: 6 }, (_, i) => i % 2 ? px(DEER_PX, 12 + i * 62, 8, 3.4) : px(FLAKE_PX, 20 + i * 62, 4, 3.4)), []);   // eslint-disable-line react-hooks/exhaustive-deps
  const zig = useMemo(() => Array.from({ length: 48 }, (_, i) => <Rect key={i} x={i * 8} y={i % 2 ? 4 : 0} width={7.4} height={3.4} rx={0.8} />), []);
  return (
    <>
      <View style={[fill, { backgroundColor: p.bg }]} />
      <Svg style={[fill, { opacity: 0.8 }]} width="100%" height="100%">
        <Defs>
          <Pattern id="knitp" width="10" height="12" patternUnits="userSpaceOnUse">
            <Ellipse cx="2.6" cy="6" rx="2.2" ry="5.5" fill={p.k2} />
            <Ellipse cx="7.4" cy="6" rx="2.2" ry="5.5" fill={p.k2} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#knitp)" />
      </Svg>
      <Svg width="100%" height={mini ? 6 : 10} viewBox="0 0 380 10" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', top: mini ? 4 : 8 }}>
        <G fill={p.k3}>{zig}</G>
      </Svg>
      <Svg width="100%" height={mini ? 20 : 40} viewBox="0 0 380 40" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', bottom: mini ? 2 : 6 }}>
        <G fill={p.k3}>{band}</G>
      </Svg>
    </>
  );
}

// ── Ледяной кристалл ──
function Crystal({ dark }: { dark: boolean }) {
  const polys = useMemo(() => {
    const rnd = rng(11), W = 420, H = 200, cols = 7, rows = 4, P: [number, number][] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const edge = i === 0 || j === 0 || i === cols || j === rows;
      P.push([i * W / cols + (edge ? 0 : (rnd() - 0.5) * 40), j * H / rows + (edge ? 0 : (rnd() - 0.5) * 30)]);
    }
    const at = (i: number, j: number) => P[j * (cols + 1) + i];
    const out: { pts: string; k: number; blue: boolean }[] = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      for (const t of rnd() > 0.5 ? [[a, b, d], [a, d, c]] : [[a, b, c], [b, d, c]]) {
        const cx = (t[0][0] + t[1][0] + t[2][0]) / 3 / W, cy = (t[0][1] + t[1][1] + t[2][1]) / 3 / H;
        const edgeK = Math.min(1, Math.hypot(cx - 0.45, cy - 0.5) * 1.6);   // в середине спокойнее — там текст
        out.push({ pts: t.map(p => p.map(v => v.toFixed(1)).join(',')).join(' '), k: rnd() * (0.35 + edgeK), blue: rnd() <= 0.3 });
      }
    }
    return out;
  }, []);
  return (
    <>
      <Grad colors={dark ? ['#0c2342', '#12365d', '#0d2848'] : ['#cfe6fc', '#a9d0f5', '#c6e1fb']} />
      <Svg style={fill} width="100%" height="100%" viewBox="0 0 420 200" preserveAspectRatio="none">
        {polys.map((p, i) => (
          <Polygon key={i} points={p.pts} fill={p.blue ? (dark ? '#7fc4ff' : '#6fb0ec') : '#ffffff'}
            fillOpacity={dark ? 0.02 + p.k * 0.1 : 0.06 + p.k * 0.45} stroke="#ffffff" strokeOpacity={dark ? 0.07 : 0.85} strokeWidth={1} />
        ))}
      </Svg>
      <Sweep ms={6000} color="rgba(255,255,255,0.18)" />
    </>
  );
}

function CardSkinFx({ id, k, mini = false, brush = false, radius }: { id: CardSkinId; k: Tokens; mini?: boolean; brush?: boolean; radius: number }) {
  if (id === 'none') return null;
  const dark = k.mode !== 'light';
  const border = id === 'frost' ? (dark ? 'rgba(190,230,255,0.28)' : 'rgba(255,255,255,0.9)')
    : id === 'aurora' ? (dark ? 'rgba(120,255,200,0.12)' : 'rgba(60,160,140,0.2)')
    : id === 'stars' ? (dark ? 'rgba(170,150,255,0.15)' : 'rgba(170,140,220,0.2)')
    : id === 'holo' ? (dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)')
    : id === 'crystal' ? (dark ? 'rgba(170,220,255,0.25)' : 'rgba(120,180,240,0.35)') : 'transparent';
  return (
    <View pointerEvents="none" style={[fill, { borderRadius: radius, overflow: 'hidden' }]}>
      {id === 'frost' && <Frost dark={dark} mini={mini} brush={brush} />}
      {id === 'aurora' && <Aurora dark={dark} mini={mini} />}
      {id === 'stars' && <Stars dark={dark} mini={mini} />}
      {id === 'holo' && <Holo dark={dark} mini={mini} brush={brush} />}
      {id === 'knit' && <Knit dark={dark} mini={mini} />}
      {id === 'crystal' && <Crystal dark={dark} />}
      <View style={[fill, { borderRadius: radius, borderWidth: 1, borderColor: border }]} />
    </View>
  );
}

export default memo(CardSkinFx);

/** Цвета текста карточки поверх оформления: свитер — свои, остальные — из темы; плашка — полупрозрачная. */
export function skinInk(id: CardSkinId, k: Tokens): { fg: string; fg2: string; room: string; pill: string; pillText: string } {
  if (id === 'knit') {
    const p = k.mode !== 'light' ? KNIT.dark : KNIT.light;
    return { fg: p.text, fg2: p.text2, room: p.ink, pill: p.pill, pillText: p.text };
  }
  return { fg: k.text, fg2: k.textSecondary, room: k.onAccentSoft, pill: 'rgba(127,140,160,0.2)', pillText: k.text };
}

/** Значок палитры — тот же, что на сайте. */
export function PaletteIcon({ color, size = 18 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3.2a8.8 8.8 0 0 0 0 17.6c1.05 0 1.75-.75 1.75-1.65 0-.45-.18-.85-.48-1.15a1.62 1.62 0 0 1-.45-1.15c0-.92.76-1.65 1.7-1.65h1.98a4.75 4.75 0 0 0 4.75-4.75c0-3.9-4.05-7.25-9.25-7.25Z"
        stroke={color} strokeWidth={1.9} strokeLinejoin="round" />
      {[[7.4, 11.3], [9.9, 7.4], [14.6, 7.4], [17.1, 11.1]].map(([cx, cy]) => (
        <Path key={cx} d={`M${cx - 1.25} ${cy}a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0`} fill={color} />
      ))}
    </Svg>
  );
}
