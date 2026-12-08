/**
 * Новые функции (9 ноя 2026) — как на сайте (frontend/src/lib/newFeatures.ts).
 *
 * Каждая функция описывается здесь один раз: что умеет и как пользоваться. Код функции спрашивает
 * `useFeatureOn(id)` и без «да» себя не показывает. При первом открытии — один раз окно с инструкцией
 * (`NewFeatureSheet`, подключено в app/_layout.tsx) «Новое в приложении».
 * «Ранний доступ» (на 7 дней раньше за 30 дней с заходом или «Следопыта») убран 10 дек 2026 — владелец: «бесполезна».
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { usePathname } from 'expo-router';
import { dushanbeNow, isoOf } from './holiday/holidays';
import { useTokens } from './schedule/tokens';
import { Txt } from './schedule/ui';
import BottomSheet from './schedule/BottomSheet';
import { Button } from './profile/rows';

export type NewFeature = { id: string; title: string; what: string; steps: string[]; allFrom: string };

const SEEN_KEY = 'features_seen';
export const NEW_FEATURE_TEST_KEY = 'new_feature_test';

/** Список новых функций (пример записи — в frontend/src/lib/newFeatures.ts). */
export const FEATURES: NewFeature[] = [];

const DEMO: NewFeature = {
  id: '_demo', title: 'Сводка дня', what: 'Утром одной карточкой: изменения, окна и свободные аудитории.',
  steps: ['Откройте «Расписание» — карточка сверху', 'Нажмите на окно между парами — покажем свободные аудитории'],
  allFrom: '2999-01-01',
};

function stateOf(f: NewFeature): 'all' | null {
  return isoOf(dushanbeNow()) >= f.allFrom ? 'all' : null;
}

export function useFeatureOn(id: string): boolean {
  const f = FEATURES.find(x => x.id === id);
  return !!f && stateOf(f) !== null;
}

let showTest: (() => void) | null = null;
/** «Тестовый режим» → «Показать окно «Новое»» — пример, ничего не включает. */
export function showNewFeatureDemo(): void { showTest?.(); }

export function NewFeatureSheet() {
  const k = useTokens();
  const path = usePathname();
  const [show, setShow] = useState<{ f: NewFeature } | null>(null);

  useEffect(() => { showTest = () => setShow({ f: DEMO }); return () => { showTest = null; }; }, []);

  useEffect(() => {
    if (show || path === '/onboarding') return;
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const [[, gid], [, raw]] = await AsyncStorage.multiGet(['selected_group_id', SEEN_KEY]);
        if (!gid) return;
        const seen = new Set<string>(raw ? JSON.parse(raw) : []);
        for (const f of FEATURES) {
          if (seen.has(f.id)) continue;
          if (stateOf(f) && alive) { setShow({ f }); return; }
        }
      } catch { /* нет хранилища */ }
    }, 1500);
    return () => { alive = false; clearTimeout(t); };
  }, [path, show]);

  const close = async () => {
    const id = show?.f.id;
    setShow(null);
    if (!id || id === DEMO.id) return;
    try {
      const raw = await AsyncStorage.getItem(SEEN_KEY);
      await AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...(raw ? JSON.parse(raw) : []), id])]));
    } catch { /* нет хранилища */ }
  };

  return (
    <BottomSheet visible={!!show} onClose={() => void close()} k={k} label={show?.f.title ?? 'Новое'}
      header={show ? (
        <View style={{ paddingBottom: 6 }}>
          <Txt t="overline" color={k.accentText}>Новое в приложении</Txt>
          <Txt t="sheetTitle" color={k.text} style={{ marginTop: 2 }}>{show.f.title}</Txt>
        </View>
      ) : null}>
      {show ? (
        <View style={{ rowGap: 14, paddingBottom: 12 }}>
          <Txt t="body" color={k.text}>{show.f.what}</Txt>
          <View style={{ backgroundColor: k.accentSoft, borderRadius: 14, padding: 12, rowGap: 4 }}>
            <Txt t="overline" color={k.onAccentSoft}>Как пользоваться</Txt>
            {show.f.steps.map((s, i) => <Txt key={i} t="body" color={k.text}>{`${i + 1}. ${s}`}</Txt>)}
          </View>
          <Button k={k} primary title="Понятно" onPress={() => void close()} />
        </View>
      ) : null}
    </BottomSheet>
  );
}
