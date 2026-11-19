/**
 * Точка на вкладке «Кабинет», пока есть непрочитанный ответ разработчика (20 ноя 2026, как на сайте —
 * components/DevReplyDot.tsx). Спрашивает сервер (из памяти, базу не будит) при запуске, возврате в приложение, push
 * «dev-reply» и смене экрана (ушёл из переписки — ответ уже прочитан).
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useTokens } from '../schedule/tokens';
import { myDeviceId, onDevReply, unreadInfo } from '../devMessages';

export default function DevReplyDot() {
  const k = useTokens();
  const path = usePathname();
  const [n, setN] = useState(0);
  const check = useCallback(async () => {
    const dev = await myDeviceId();
    if (dev) setN((await unreadInfo(dev)).unread);
  }, []);
  useEffect(() => { void check(); }, [check, path]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void check(); });
    const off = onDevReply(() => void check());
    return () => { sub.remove(); off(); };
  }, [check]);
  if (n <= 0) return null;
  return (
    <View pointerEvents="none" accessibilityLabel="Новый ответ разработчика"
      style={{ position: 'absolute', top: -2, left: -4, width: 11, height: 11, borderRadius: 6, backgroundColor: '#ef4444',
        borderWidth: 2, borderColor: k.surface }} />
  );
}
