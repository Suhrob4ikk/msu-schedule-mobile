/**
 * Баннер «Ответ разработчика» сверху любой вкладки — как на сайте (components/DevReplyToast.tsx): спрашивает
 * сервер (GET /user/messages/unread — из памяти, базу не будит) при запуске, при возврате в приложение и когда
 * пришёл push «dev-reply». 20 ноя 2026 (владелец: «некоторые слишком долго не смотрят»): не «один раз навсегда», а напоминает,
 * пока ответ не открыли, — при каждом запуске и при возврате не чаще раза в 10 минут (свежий push — сразу); через 20 с уходит
 * сам; нажатие — в переписку. Рядом точка на вкладке «Кабинет» (DevReplyDot).
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTokens } from '../schedule/tokens';
import { Txt } from '../schedule/ui';
import { myDeviceId, onDevReply, unreadInfo } from '../devMessages';

const SHOW_MS = 20_000;
const REMIND_EVERY_MS = 10 * 60_000;
// когда баннер показывали в последний раз (память процесса: новый запуск приложения — снова показываем)
let lastShownAt = 0;

export default function DevReplyToast() {
  const k = useTokens();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const [reply, setReply] = useState<{ text: string; n: number } | null>(null);
  const onScreen = path === '/messages';

  const check = useCallback(async (fresh = false) => {
    if (!fresh && lastShownAt && Date.now() - lastShownAt < REMIND_EVERY_MS) return;
    const dev = await myDeviceId();
    if (!dev) return;
    const info = await unreadInfo(dev);
    if (!info.unread || !info.text || info.id == null) return;
    lastShownAt = Date.now();
    setReply({ text: info.text, n: info.unread });
  }, []);

  useEffect(() => {
    void check();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void check(); });
    const off = onDevReply(() => void check(true));
    return () => { sub.remove(); off(); };
  }, [check]);

  const close = useCallback(() => {
    if (!reply) return;
    setReply(null);
  }, [reply]);

  // Открыл переписку сам — баннер больше не нужен
  useEffect(() => { if (reply && onScreen) close(); }, [reply, onScreen, close]);

  useEffect(() => {
    if (!reply || onScreen) return;
    const t = setTimeout(close, SHOW_MS);
    return () => clearTimeout(t);
  }, [reply, onScreen, close]);

  if (!reply || onScreen) return null;
  return (
    <View accessibilityLiveRegion="polite"
      style={{ position: 'absolute', top: insets.top + 10, left: 14, right: 14, zIndex: 61, elevation: 13, flexDirection: 'row', alignItems: 'center',
        borderRadius: 18, backgroundColor: k.surface, borderWidth: 1, borderColor: k.border,
        shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }}>
      <Pressable onPress={() => { close(); router.navigate('/messages'); }} accessibilityRole="button"
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', columnGap: 12, padding: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: k.accent }}>
          <Ionicons name="chatbubble-ellipses-outline" size={22} color={k.onAccent} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt t="overline" color={k.accentText}>{reply.n > 1 ? `Ответ разработчика · ${reply.n}` : 'Ответ разработчика'}</Txt>
          <Txt t="titleRow" color={k.text} numberOfLines={2}>{reply.text}</Txt>
        </View>
      </Pressable>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Закрыть"
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 }}>
        <Ionicons name="close" size={20} color={k.textSecondary} />
      </Pressable>
    </View>
  );
}
