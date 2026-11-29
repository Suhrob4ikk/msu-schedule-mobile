/**
 * Шапка 60 dp: слева кнопка «группа · неделя / дата ▾» (открывает лист
 * недели и группы), справа статус связи словами и колокольчик.
 */
import { HolidayGarland, useDecor } from '../holiday/HolidayDecor';
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useUnreadNotifCount } from '../useUnreadNotifCount';
import { Tokens, HEADER_H, GUTTER, RADIUS, TOUCH_MIN, FONT } from './tokens';
import { openNotifications } from '../notifications/nav';
import { badgeText, unreadSpoken } from '../notifications/state';
import { Txt } from './ui';
import { stampLabel } from './state';
import SkyBand, { useSky } from '../prizes/SkyBand';

export type LinkState = { kind: 'online' | 'sync' | 'offline'; text: string };

/**
 * Статус связи словами — общий для «Табло»-вкладок. stamp — время, на
 * которое актуальны данные (последняя удачная загрузка или синхронизация).
 */
export function linkState(opts: {
  syncing: boolean; offline: boolean; stamps: (Date | null | undefined)[]; now: Date;
}): LinkState {
  const stamp = opts.stamps.filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  if (opts.syncing) return { kind: 'sync', text: 'Синхронизация' };
  if (opts.offline) return { kind: 'offline', text: stamp ? `Нет сети · ${stampLabel(stamp, opts.now)}` : 'Нет сети' };
  return { kind: 'online', text: stamp ? `обновлено ${stampLabel(stamp, opts.now)}` : 'обновляется' };
}

export function StatusPill({ s, k }: { s: LinkState; k: Tokens }) {
  const offline = s.kind === 'offline';
  const dot = s.kind === 'online' ? k.statusOnline : s.kind === 'sync' ? k.statusSync : k.statusOffline;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Связь: ${s.text}`}
      style={{
        flexDirection: 'row', alignItems: 'center', columnGap: 6,
        backgroundColor: offline ? k.statusOfflineBg : 'transparent',
        borderRadius: RADIUS.pill, paddingHorizontal: offline ? 10 : 6, paddingVertical: 5,
      }}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
      <Txt t="caption" color={offline ? k.statusOffline : k.textSecondary}>{s.text}</Txt>
    </View>
  );
}

/**
 * Колокольчик 48×48 со счётчиком (ТЗ «Уведомления», BellButton): пилюля 20,
 * фон accent, 11/800, кольцо 2 dp цветом фона — рамкой, не тенью; «9+»
 * свыше 9, при 0 скрыт. active — на самом экране Уведомлений: фон
 * accent-soft, без счётчика, нажатие прокручивает ленту к началу (onPress).
 */
export function Bell({ k, active, onPress, color }: { k: Tokens; active?: boolean; onPress?: () => void; color?: string }) {
  const count = useUnreadNotifCount();
  const path = usePathname();
  const show = !active && count > 0;
  return (
    <Pressable
      onPress={onPress ?? (() => openNotifications(path))}
      accessibilityRole="button"
      accessibilityState={active ? { selected: true } : undefined}
      accessibilityLabel={count > 0 ? `Уведомления, ${unreadSpoken(count)}` : 'Уведомления'}
      style={{ width: TOUCH_MIN, height: TOUCH_MIN, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
          backgroundColor: active ? k.accentSoft : 'transparent',
        }}
      >
        <Ionicons name={active ? 'notifications' : 'notifications-outline'} size={22} color={active ? k.onAccentSoft : (color ?? k.text)} />
      </View>
      {show && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', top: 4, right: 2, minWidth: 20, height: 20, borderRadius: 10,
            paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center',
            backgroundColor: k.accent, borderWidth: 2, borderColor: k.bg,
          }}
        >
          <Txt t="captionStrong" color={k.onAccent} maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ fontFamily: FONT[800], fontSize: 11, lineHeight: 13 }}>
            {badgeText(count)}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}

export type HeaderJump = { label: string; a11y?: string; onPress: () => void };

function ScheduleHeader({ k, topInset, subtitle, subtitleLead, title, link, jump, onOpen, openLabel = 'Выбрать неделю и группу', smallSize = 12 }: {
  k: Tokens;
  /** «Сегодня» / «Эта неделя» — вместо статуса связи (вариант А: плавающая кнопка закрывала пары). */
  jump?: HeaderJump | null;
  topInset: number;
  subtitle: string;
  /** Выделенное слово перед мелкой строкой («Сейчас») — цветом accent-text. */
  subtitleLead?: string | null;
  /** Что делает нажатие на кнопку шапки — для экранного диктора. */
  openLabel?: string;
  /** Мелкая строка: 12 pt в Расписании, 13 pt в Аудиториях (по ТЗ). */
  smallSize?: 12 | 13;
  title: string;
  link: LinkState;
  onOpen: () => void;
}) {
  // приз «Живое небо» (src/prizes/SkyBand.tsx): небо фоном, надписи — по светлоте неба
  const sky = useSky();
  const decor = useDecor();
  const subColor = sky.on ? (sky.night ? '#ffffff' : '#1a2440') : k.textSecondary;
  // Вариант А «Цельная панель» (владелец, 26 ноя 2026): одна полоса, внутри без плашек. Дата — текстом
  // цвета акцента, на небе — по светлоте неба; небо заливает всю полосу с ровным краем.
  const titleColor = sky.on ? (sky.night ? '#ffffff' : '#10203f') : k.accentText;
  const rightColor = sky.on ? (sky.night ? '#ffffff' : '#10203f') : k.textSecondary;
  return (
    <View
      style={{
        paddingTop: topInset, backgroundColor: decor ? decor.top : k.surface, zIndex: decor ? 5 : undefined,
        borderBottomWidth: sky.on ? 0 : 1, borderBottomColor: k.border, overflow: sky.on ? 'hidden' : undefined,
      }}
    >
      {decor && <HolidayGarland />}
      {sky.on && <SkyBand now={sky.now} dark={k.mode !== 'light'} bg={k.bg} fade={false} />}
      <View
        style={{
          minHeight: HEADER_H + 4, flexDirection: 'row', alignItems: 'center',
          paddingLeft: GUTTER, paddingRight: GUTTER - 8, columnGap: 8,
        }}
      >
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={`${subtitleLead ?? ''}${subtitle}. ${title}. ${openLabel}`}
          style={{ flexGrow: 1, flexShrink: 1, minHeight: TOUCH_MIN, justifyContent: 'center', paddingVertical: 4 }}
        >
          <Txt t={smallSize === 13 ? 'small' : 'caption'} color={subColor} numberOfLines={1}>
            {subtitleLead ? <Txt t={smallSize === 13 ? 'smallStrong' : 'captionStrong'} color={sky.on ? subColor : k.accentText}>{subtitleLead}</Txt> : null}
            {subtitle}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 4 }}>
            <Txt t="titleCard" color={titleColor} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Txt>
            <Ionicons name="chevron-down" size={18} color={titleColor} />
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
          {jump ? (
            <Pressable
              onPress={jump.onPress}
              accessibilityRole="button"
              accessibilityLabel={jump.a11y ?? jump.label}
              style={{
                minHeight: 34, paddingHorizontal: 12, borderRadius: RADIUS.pill, flexDirection: 'row', alignItems: 'center', columnGap: 5,
                backgroundColor: sky.on ? (sky.night ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.55)') : k.accentSoft,
              }}
            >
              <Ionicons name="today-outline" size={16} color={sky.on ? titleColor : k.onAccentSoft} />
              <Txt t="labelStrong" color={sky.on ? titleColor : k.onAccentSoft}>{jump.label}</Txt>
            </Pressable>
          ) : (
            <StatusDot s={link} k={k} color={rightColor} />
          )}
          {/* на небе — цвет по светлоте неба: тёмный колокольчик в светлой теме пропадал на ночном небе */}
          <Bell k={k} color={sky.on ? rightColor : undefined} />
        </View>
      </View>
    </View>
  );
}

/** Статус связи в шапке без рамки и фона: точка и слова. */
function StatusDot({ s, k, color }: { s: LinkState; k: Tokens; color: string }) {
  const offline = s.kind === 'offline';
  const dot = s.kind === 'online' ? k.statusOnline : s.kind === 'sync' ? k.statusSync : k.statusOffline;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={`Связь: ${s.text}`} style={{ flexDirection: 'row', alignItems: 'center', columnGap: 6, paddingHorizontal: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
      <Txt t="caption" color={offline ? k.statusOffline : color} numberOfLines={1}>{s.text}</Txt>
    </View>
  );
}

export default memo(ScheduleHeader);
