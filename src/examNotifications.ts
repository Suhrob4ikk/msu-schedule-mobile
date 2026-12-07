/**
 * Локальные уведомления: зачёты/экзамены и напоминание перед парой.
 * Работают без интернета и без Expo Push Token — через нативный планировщик.
 *
 * Когда запускать: после загрузки расписания (useFocusEffect в index.tsx).
 *
 * Два независимых вида, у каждого свой переключатель и свой канал Android,
 * чтобы человек мог оставить только то, что ему нужно. Отменяем всегда
 * только «свои» уведомления — по полю data.type.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firstName, getUserName } from './userName';
import { syncExamInbox } from './notificationHistory';
import type { ExamEntry } from './notifications/state';

// Прежние переключатели напоминаний. С 12 ноя 2026 выключателей нет (владелец: обязательная вещь) — напоминания
// о зачётах и перед парой включены у всех, старое «0» в этих ключах больше ничего не выключает.
export const NOTIF_PREF_KEY = 'notif_enabled';
export const LESSON_NOTIF_PREF_KEY = 'notif_lesson_enabled';
export const MINUTES_BEFORE_LESSON = 10;

// Блок «Уведомления» в Кабинете (7 дек 2026, владелец: частые напоминания перед парой раздражают).
// Ключи НОВЫЕ: в старых могло остаться «0» с прошлых версий, и человек молча потерял бы напоминания.
// Нет записи — как раньше: перед каждой парой и о зачётах.
export const LESSON_MODE_KEY = 'remind_lesson_mode';
export const EXAM_REMIND_KEY = 'remind_exam_on';
export type LessonMode = 'each' | 'first' | 'off';

export async function getLessonMode(): Promise<LessonMode> {
  try {
    const v = await AsyncStorage.getItem(LESSON_MODE_KEY);
    return v === 'first' || v === 'off' ? v : 'each';
  } catch { return 'each'; }
}

export async function getExamRemindOn(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(EXAM_REMIND_KEY)) !== '0'; } catch { return true; }
}

const EXAM_KEYWORDS = ['зачет', 'зачёт', 'экзамен', 'экз'];
const NOTIFICATION_CHANNEL = 'msu-exams';
const LESSON_CHANNEL = 'msu-lessons';

const DAY_OFFSETS: Record<string, number> = {
  понедельник: 0, вторник: 1, среда: 2, четверг: 3,
  пятница: 4, суббота: 5, воскресенье: 6,
};

const PAIR_TIMES: Record<string, string> = {
  I: '08:00', II: '09:45', III: '11:30', IV: '14:00', V: '15:45',
};
const PAIR_ENDS: Record<string, string> = {
  I: '09:30', II: '11:15', III: '13:00', IV: '15:30', V: '17:15',
};
const PAIR_ORDER = ['I', 'II', 'III', 'IV', 'V'];

export function isExam(lesson: { lesson_type?: string | null; subject: string }): boolean {
  const lt = (lesson.lesson_type ?? '').toLowerCase();
  const subj = lesson.subject.toLowerCase();
  return EXAM_KEYWORDS.some(kw => lt.includes(kw) || subj.includes(kw));
}

function getExamDate(lesson: { day_of_week: string; lesson_date?: string | null }, weekStart: string): Date {
  if (lesson.lesson_date) return new Date(lesson.lesson_date + 'T00:00:00');
  const d = new Date(weekStart + 'T00:00:00');
  d.setDate(d.getDate() + (DAY_OFFSETS[lesson.day_of_week] ?? 0));
  return d;
}

/** Настраивает канал Android и обработчик входящих уведомлений (вызвать один раз при старте). */
export async function setupNotifications(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL, {
      name: 'Зачёты и экзамены',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#2563EB',
    });
    // Отдельный канал: человек может отключить напоминания перед парами
    // в настройках Android, не трогая уведомления о зачётах.
    await Notifications.setNotificationChannelAsync(LESSON_CHANNEL, {
      name: 'Напоминания перед парой',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 150],
      lightColor: '#0E9B72',
    });
  }
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/** Запрашивает разрешение на уведомления. Возвращает true если разрешено. */
export async function requestNotificationPermission(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

/** Отменяет все наши запланированные напоминания о зачётах. */
export async function cancelExamReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if ((n.content.data?.type as string) === 'exam') {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
}

/** Отменяет запланированные напоминания перед парами. */
export async function cancelLessonReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    if ((n.content.data?.type as string) === 'lesson') {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
}

type LessonLike = {
  subject: string;
  day_of_week: string;
  pair_number: string;
  lesson_date?: string | null;
  room?: { name: string } | null;
};

/**
 * Ставит напоминание за 10 минут до будущих пар недели: перед каждой, только перед первой парой дня
 * или никакой — по выбору в Кабинете (LESSON_MODE_KEY).
 */
export async function scheduleLessonReminders(
  lessons: LessonLike[],
  weekStart: string,
): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return;

  // Пересобираем весь набор: расписание могло измениться
  await cancelLessonReminders();
  const mode = await getLessonMode();
  if (mode === 'off') return;
  const who = firstName(await getUserName());

  // «Только перед первой парой» — самая ранняя пара каждого дня
  const firstOfDay = new Map<string, number>();
  if (mode === 'first') {
    for (const l of lessons) {
      const d = isoDate(getExamDate(l, weekStart)), idx = PAIR_ORDER.indexOf(l.pair_number);
      if (idx < 0) continue;
      const cur = firstOfDay.get(d);
      if (cur === undefined || idx < cur) firstOfDay.set(d, idx);
    }
  }

  const now = new Date();
  const done = new Set<string>();
  for (const lesson of lessons) {
    const time = PAIR_TIMES[lesson.pair_number];
    if (!time) continue;
    if (mode === 'first') {
      const d = isoDate(getExamDate(lesson, weekStart));
      if (firstOfDay.get(d) !== PAIR_ORDER.indexOf(lesson.pair_number) || done.has(d)) continue;
      done.add(d);   // две записи одной пары (подгруппы) — одно напоминание
    }

    const day = getExamDate(lesson, weekStart);   // дата пары (та же логика)
    const [h, m] = time.split(':').map(Number);
    day.setHours(h, m, 0, 0);

    const fireAt = new Date(day.getTime() - MINUTES_BEFORE_LESSON * 60000);
    if (fireAt <= now) continue;   // пара уже началась или прошла

    const where = lesson.room?.name ? `Ауд. ${lesson.room.name}` : null;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${who ? `${who}, через` : 'Через'} ${MINUTES_BEFORE_LESSON} минут — ${lesson.subject}`,
        body: [where, `начало в ${time}`].filter(Boolean).join(' · '),
        data: { type: 'lesson' },
        sound: false,   // вибрация есть, звука нет — это подсказка, а не тревога
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireAt,
        channelId: LESSON_CHANNEL,
      },
    });
  }
}

/** Зачёт это или экзамен — для бейджа во «Входящих». */
function examKind(lesson: { lesson_type?: string | null; subject: string }): ExamEntry['kind'] {
  return /экзам|экз(?![а-яё])/i.test(`${lesson.lesson_type ?? ''} ${lesson.subject}`) ? 'Экзамен' : 'Зачёт';
}

/** Id зачёта во «Входящих»: дата, пара, предмет. Его же несёт уведомление (data.examId). */
export const examIdOf = (date: string, pair: string, subject: string) => `${date}|${pair}|${subject}`;

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Отменяет все запланированные напоминания о зачётах и ставит новые по расписанию.
 * Заодно обновляет строки зачётов во «Входящих» (src/notificationHistory.ts).
 */
export async function scheduleExamReminders(
  lessons: Array<{
    subject: string; day_of_week: string; pair_number: string; lesson_type?: string | null;
    lesson_date?: string | null; room?: { name: string } | null;
  }>,
  weekStart: string,
): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') { await syncExamInbox([]); return; }

  // Отменяем только наши напоминания о зачётах
  await cancelExamReminders();
  if (!(await getExamRemindOn())) { await syncExamInbox([]); return; }
  // Обращение по имени: «⏰ Сухроб, завтра зачёт!»
  const who = firstName(await getUserName());

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const planned: ExamEntry[] = [];

  // Экзамен на несколько пар подряд (один предмет, один день) — одно напоминание, а не по одному на пару
  // (владелец, 29 ноя 2026). Берём первую пару, время — от начала первой до конца последней.
  type Lsn = (typeof lessons)[number];
  const exams = lessons.filter(isExam).sort((a, b) =>
    getExamDate(a, weekStart).getTime() - getExamDate(b, weekStart).getTime()
    || PAIR_ORDER.indexOf(a.pair_number) - PAIR_ORDER.indexOf(b.pair_number));
  const merged: Array<{ lesson: Lsn; lastPair: string }> = [];
  for (const l of exams) {
    const prev = merged[merged.length - 1];
    const same = prev
      && prev.lesson.subject === l.subject && prev.lesson.day_of_week === l.day_of_week
      && (prev.lesson.lesson_date ?? null) === (l.lesson_date ?? null)
      && PAIR_ORDER.indexOf(l.pair_number) - PAIR_ORDER.indexOf(prev.lastPair) === 1;
    if (same) prev.lastPair = l.pair_number; else merged.push({ lesson: l, lastPair: l.pair_number });
  }

  for (const { lesson, lastPair } of merged) {
    const examDate = getExamDate(lesson, weekStart);
    if (examDate < today) continue;

    const startT = PAIR_TIMES[lesson.pair_number] ?? '';
    const multi = lastPair !== lesson.pair_number;
    const time = multi && startT && PAIR_ENDS[lastPair] ? `${startT}–${PAIR_ENDS[lastPair]}` : startT;
    const subject = lesson.subject;
    const date = isoDate(examDate);
    const examId = examIdOf(date, lesson.pair_number, subject);
    const data = { type: 'exam', examId, date, pair: lesson.pair_number };
    const pairTo = multi ? lastPair : undefined;
    // Раньше заголовок всегда говорил «зачёт» — и про экзамен тоже
    const kind = examKind(lesson).toLowerCase();
    let firstAt: number | null = null;

    // Накануне вечером в 20:00
    const eveBefore = new Date(examDate);
    eveBefore.setDate(eveBefore.getDate() - 1);
    eveBefore.setHours(20, 0, 0, 0);
    if (eveBefore > new Date()) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: who ? `⏰ ${who}, завтра ${kind}!` : `⏰ Завтра ${kind}!`,
          body: `${subject}${time ? ` в ${time}` : ''}. Готовьтесь, вы сможете! 💪`,
          data, sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: eveBefore,
          channelId: NOTIFICATION_CHANNEL,
        },
      });
      firstAt = eveBefore.getTime();
    }

    // В день экзамена в 7:00
    const dayOf = new Date(examDate);
    dayOf.setHours(7, 0, 0, 0);
    if (dayOf > new Date()) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: who ? `🍀 ${who}, сегодня ${kind}!` : `🍀 Сегодня ${kind}!`,
          body: `${subject}${time ? ` в ${time}` : ''}. Удачи вам!`,
          data, sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: dayOf,
          channelId: NOTIFICATION_CHANNEL,
        },
      });
      firstAt = firstAt ?? dayOf.getTime();
    }

    // Строка во «Входящих» — с первого напоминания. Оба уже прошли — напоминаний
    // не было, строки тоже нет (если она уже пришла раньше, её сохранит syncExamInbox).
    if (firstAt != null) {
      planned.push({
        id: examId, subject, date, pair: lesson.pair_number, time,
        room: lesson.room?.name ?? null, kind: examKind(lesson), firstAt, weekStart, ...(pairTo ? { pairTo } : {}),
      });
    }
  }
  await syncExamInbox(planned);
}
