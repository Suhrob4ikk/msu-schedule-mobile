/**
 * Раскрытая карточка в ленте: идёт пара / перемена (заливка accent, отсчёт,
 * прогресс) или спокойная карточка следующей пары (accent-soft).
 *
 * Отсчёт тикает здесь, раз в 30 с и при возврате из фона — перерисовывается
 * только карточка, а не вся лента. Когда отсчёт дошёл до нуля, сообщаем
 * экрану (onExpire): тот пересчитает состояние без перезагрузки.
 */
import { HolidayFrost, useDecor } from '../holiday/HolidayDecor';
import { mixHex } from '../holiday/decor';
import React, { memo, useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { Tokens, RADIUS } from './tokens';
import { Focus, blockA11y, leftParts, leftSpoken, plural, roomLines, slotsLabel } from './state';
import { Txt, KindBadge, PillDot } from './ui';
import { openRoom, openTeacher } from './LessonRow';
import HolidayCardDeco from '../holiday/HolidayCardDeco';
import { usePrizes } from '../prizes/prizes';
import { FlipCountdown, LiveWave } from '../prizes/FocusPrizes';

const TICK_MS = 30_000;

function useClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') setNow(Date.now()); });
    return () => { clearInterval(id); sub.remove(); };
  }, [active]);
  return now;
}

const SLOP = { top: 16, bottom: 16, left: 8, right: 8 };

function FocusCard({ focus, k, onPress, onExpire, stillAt, exam = null }: {
  focus: Focus;
  /** Экзамен / зачёт (examSpan): карточка цвета экзамена, время — сразу на все его пары (вариант А, 30 ноя 2026). */
  exam?: { word: string; until: string; pairs: string; count: number } | null;
  k: Tokens;
  onPress: () => void;
  onExpire: () => void;
  /** Неподвижная карточка (предпросмотр во «Внешнем виде»): время замерло на
   *  этом моменте — ни тикера отсчёта, ни пульсации точки. */
  stillAt?: number;
}) {
  const { block, slot, filled } = focus;
  const decor = useDecor();   // праздник: карточка и плашка цветом праздника (не у идущей пары)
  const prizes = usePrizes();   // призы за достижения: «Волна» и «Табло» (src/prizes)
  const still = stillAt != null;
  const clock = useClock(focus.targetAt != null && !still);
  const now = stillAt ?? clock;
  const leftMs = focus.targetAt != null ? focus.targetAt - now : null;

  useEffect(() => {
    if (!still && leftMs != null && leftMs <= 0) onExpire();
  }, [still, leftMs, onExpire]);

  const fg = filled ? k.onAccent : k.text;
  const fg2 = filled ? k.onAccent : k.textSecondary;
  const ex = exam && !filled ? exam : null;   // идущий экзамен — как идущая пара (заливка акцентом)
  const roomColor = filled ? k.onAccent : ex ? k.typeExamText : k.onAccentSoft;
  const pill = exam ? (filled ? `Идёт ${exam.word.toLowerCase()}` : `${exam.word} · ${exam.pairs}`) : focus.pill;
  const l = block.lessons[0];
  const rooms = roomLines(l.room?.name);
  const slots = slotsLabel(block);
  const parts = leftMs != null ? leftParts(Math.max(0, leftMs)) : null;

  const progress = focus.progressFrom != null && focus.targetAt != null
    ? Math.min(1, Math.max(0, (now - focus.progressFrom) / (focus.targetAt - focus.progressFrom)))
    : null;
  // «Волна» вместо полоски прогресса: идущая пара (и перемена перед следующей) наполняется светом
  const wave = progress != null && filled && prizes.frame !== 'off' && !still;

  const status = leftMs != null
    ? `${focus.pill.toLowerCase()}, ${focus.countdownLabel} ${leftSpoken(Math.max(0, leftMs))}`
    : focus.pill.toLowerCase();

  // Части карточки: при нескольких аудиториях они раскладываются по-другому (ниже)
  const timeBlock = (
    <View>
      <Txt t="display" color={fg} numberOfLines={1}>{block.start}</Txt>
      <Txt t="label" color={fg2} style={{ marginTop: 4 }}>до {exam && exam.count > 1 ? `${exam.until} · ${exam.count} ${plural(exam.count, 'пара', 'пары', 'пар')}` : block.end}</Txt>
    </View>
  );
  const roomsEl = (
    <Pressable
      onPress={() => openRoom(slot)}
      disabled={!l.room}
      hitSlop={8}
      accessibilityRole={l.room ? 'link' : 'text'}
      accessibilityLabel={l.room ? `Аудитория ${l.room.name}, открыть во вкладке «Ауд.»` : 'Аудитория не указана'}
      style={{ alignItems: 'flex-end', marginLeft: 'auto', minHeight: 48, justifyContent: rooms.length > 1 ? 'flex-start' : 'flex-end' }}
    >
      <Txt t="overline" color={fg2}>{rooms.length > 1 ? 'Аудитории' : 'Аудитория'}</Txt>
      {rooms.length
        ? rooms.map(r => <Txt key={r} t="display" color={roomColor} numberOfLines={1} style={{ textAlign: 'right' }}>{r}</Txt>)
        : <Txt t="display" color={roomColor}>—</Txt>}
    </Pressable>
  );
  const subjectEl = <Txt t="titleCard" color={fg} style={{ marginTop: 10 }}>{l.subject}</Txt>;
  const metaEl = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6, marginTop: 8 }}>
      <KindBadge type={l.lesson_type} k={k} onAccent={filled} />
      {l.teacher && (
        <Pressable
          onPress={() => openTeacher(l)}
          hitSlop={SLOP}
          accessibilityRole="link"
          accessibilityLabel={`Расписание преподавателя ${l.teacher.name}`}
        >
          <Txt t="label" color={fg2}>{l.teacher.name}</Txt>
        </Pressable>
      )}
    </View>
  );
  const slotsEl = slots ? <Txt t="caption" color={fg2} style={{ marginTop: 6 }}>{slots}</Txt> : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={blockA11y(block, status)}
      style={{
        backgroundColor: filled ? k.accent : ex ? k.typeExamBg : decor ? mixHex(decor.acc, k.surface, k.mode === 'light' ? 0.13 : 0.22) : k.accentSoft,
        borderWidth: !filled && !ex && decor ? 1 : 0,
        borderColor: decor ? mixHex(decor.acc, k.surface, k.mode === 'light' ? 0.28 : 0.35) : 'transparent',
        borderRadius: RADIUS.lg,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: progress != null && !wave ? 0 : 14,
        overflow: 'hidden',
      }}
    >
      {/* «Волна» — под содержимым, первым ребёнком (приз, src/prizes/FocusPrizes.tsx) */}
      {wave && <LiveWave from={focus.progressFrom!} to={focus.targetAt!} />}
      {/* иней и на идущей паре — светлый на заливке (2 дек 2026, владелец: «хочу так же с узорами») */}
      <HolidayFrost radius={RADIUS.lg} light={filled} />
      <HolidayCardDeco place="focus" radius={RADIUS.lg} />
      {/* 1. Пилюля и отсчёт */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 6 }}>
        <View
          style={{
            flexDirection: 'row', alignItems: 'center', columnGap: 6,
            backgroundColor: filled ? k.accentChip : k.surface,
            borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 4,
          }}
        >
          {filled && <PillDot color={k.onAccent} pulse={focus.kind === 'live' && !still} />}
          <Txt t="captionStrong" color={filled ? k.onAccent : ex ? k.typeExamText : k.onAccentSoft}>
            {pill}
          </Txt>
        </View>
        {parts && prizes.flip && !still && focus.targetAt != null ? (
          <FlipCountdown targetAt={focus.targetAt} label={focus.countdownLabel ?? ''} color={fg} />
        ) : parts && (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 4, marginLeft: 'auto' }}>
            <Txt t="label" color={fg}>{focus.countdownLabel}</Txt>
            {parts.lessThanMinute ? (
              <Txt t="labelStrong" color={fg}>меньше минуты</Txt>
            ) : parts.parts.map(p => (
              <View key={p.u} style={{ flexDirection: 'row', alignItems: 'baseline', columnGap: 3 }}>
                <Txt t="countdown" color={fg} numberOfLines={1}>{p.n}</Txt>
                <Txt t="label" color={fg}>{p.u}</Txt>
              </View>
            ))}
          </View>
        )}
      </View>

      {rooms.length > 1 ? (
        // Несколько аудиторий: первая — на уровне времени, остальные спускаются
        // вниз, на пустое место рядом с предметом (владелец, 7 окт 2026)
        <View style={{ flexDirection: 'row', columnGap: 12, marginTop: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ marginTop: 14 }}>{timeBlock}</View>
            {subjectEl}
            {metaEl}
            {slotsEl}
          </View>
          {roomsEl}
        </View>
      ) : (
        <>
          {/* 2. Начало слева, аудитория справа; при крупном шрифте аудитория уходит вниз */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 12, rowGap: 6, marginTop: 10 }}>
            {timeBlock}
            {roomsEl}
          </View>
          {subjectEl}
          {metaEl}
          {slotsEl}
        </>
      )}

      {/* 5. Прогресс — только в живых состояниях, во всю ширину */}
      {progress != null && !wave && (
        <View style={{ height: 4, marginTop: 14, marginHorizontal: -16, backgroundColor: k.accentChip }}>
          <View style={{ height: 4, width: `${progress * 100}%`, backgroundColor: k.onAccent }} />
        </View>
      )}
    </Pressable>
  );
}

export default memo(FocusCard);
