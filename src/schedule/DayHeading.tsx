/**
 * Большое название дня по центру («Среда») и под ним мелко дата и число пар.
 * При прокрутке уменьшается и гаснет, уходя вверх; следом приходит название
 * следующего дня. Общее для Расписания и расписания педагога.
 */
import { HolidayOrn } from '../holiday/HolidayDecor';
import React, { useMemo } from 'react';
import { Animated, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DAYS_ORDER } from '../api';
import { Tokens } from './tokens';
import { Txt } from './ui';

/** Высота, на которой название успевает уменьшиться и погаснуть. */
const FADE_RANGE = 72;

export const dayPaddingTop = (k: Tokens) => 12 + k.dayGap * 2;

export default function DayHeading({ k, dayIndex, sub, a11y, accent, scrollY, top, exam = null, examPast = false }: {
  k: Tokens;
  dayIndex: number;
  /** «7 октября · завтра · 2 пары» */
  sub: string;
  a11y: string;
  accent: boolean;
  /** Прокрутка ленты; без неё (постраничный режим) название всегда целое. */
  scrollY?: Animated.Value;
  /** Положение дня в ленте — координата, не размер. */
  top: number | null;
  /** Плашка экзамена: «Экзамен · через 3 дня» (examChipText). */
  exam?: string | null;
  examPast?: boolean;
}) {
  const style = useMemo(() => {
    if (!scrollY || top == null) return null;
    const from = top + 8; // при открытии день стоит на top — название ещё целое
    const range = (out: number[]) => scrollY.interpolate({ inputRange: [from, from + FADE_RANGE], outputRange: out, extrapolate: 'clamp' });
    return { opacity: range([1, 0]), transform: [{ scale: range([1, 0.7]) }, { translateY: range([0, -10]) }] };
  }, [top, scrollY]);
  const name = DAYS_ORDER[dayIndex];
  return (
    <Animated.View
      accessible
      accessibilityRole="header"
      accessibilityLabel={a11y}
      style={[{ alignItems: 'center', paddingHorizontal: 4, paddingBottom: 6 + k.dayHeaderPad }, style]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <HolidayOrn size={21} />
        <Txt t="display" color={accent ? k.accentText : k.text} style={{ fontSize: 32, lineHeight: 38, letterSpacing: 0, textAlign: 'center' }}>
          {name.charAt(0).toUpperCase() + name.slice(1)}
        </Txt>
        <HolidayOrn size={21} />
      </View>
      <Txt t="small" color={k.textSecondary} style={{ textAlign: 'center', marginTop: 2 }}>{sub}</Txt>
      {exam && (
        <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 6, marginTop: 6, paddingHorizontal: 12, paddingVertical: 4,
          borderRadius: 999, backgroundColor: k.typeExamBg, opacity: examPast ? 0.6 : 1 }}>
          <Ionicons name="school-outline" size={15} color={k.typeExamText} />
          <Txt t="captionStrong" color={k.typeExamText}>{exam}</Txt>
        </View>
      )}
    </Animated.View>
  );
}
