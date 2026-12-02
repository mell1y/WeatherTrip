import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReactNode, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

const HINT_KEY = 'hint_ai_button_dismissed';

export type AssistantTool = {
  key: string;
  label: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
  render: () => ReactNode; // the feature's UI, shown inside the popup
};

interface Props {
  tools: AssistantTool[];
}

export function AssistantFab({ tools }: Props) {
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [showBubble, setShowBubble] = useState(false);
  const active = tools.find((t) => t.key === activeKey) ?? null;

  useEffect(() => {
    AsyncStorage.getItem(HINT_KEY)
      .then((v) => setShowBubble(v !== '1'))
      .catch(() => setShowBubble(true));
  }, []);

  const openSheet = () => {
    setOpen(true);
    if (showBubble) {
      setShowBubble(false);
      AsyncStorage.setItem(HINT_KEY, '1').catch(() => {});
    }
  };

  const close = () => {
    setOpen(false);
    setActiveKey(null);
  };

  return (
    <>
      {showBubble && (
        <Pressable
          onPress={openSheet}
          style={{ position: 'absolute', right: 76, bottom: 24, elevation: 6 }}
          className="flex-row items-center gap-1.5 rounded-full border border-brand bg-surface px-3 py-1.5 dark:bg-surface-dark"
        >
          <Text className="text-xs text-ink dark:text-ink-dark">Tap for AI help</Text>
          <Ionicons name="arrow-forward" size={14} color="#D97706" />
        </Pressable>
      )}

      {/* Small circle logo, bottom right, above the tab bar */}
      <Pressable
        onPress={openSheet}
        accessibilityLabel="Open AI assistant"
        style={{
          position: 'absolute',
          right: 16,
          bottom: 16,
          width: 52,
          height: 52,
          borderRadius: 26,
          elevation: 6,
        }}
        className="items-center justify-center bg-brand"
      >
        <Ionicons name="sparkles" size={24} color="#fff" />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <Pressable onPress={close} className="flex-1 justify-end bg-black/60">
            <Pressable
              onPress={() => {}}
              style={{ maxHeight: '88%' }}
              className="rounded-t-2xl bg-surface p-4 dark:bg-surface-dark"
            >
              <View className="mb-3 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  {active && (
                    <Pressable onPress={() => setActiveKey(null)} hitSlop={10}>
                      <Ionicons name="chevron-back" size={22} color="#D97706" />
                    </Pressable>
                  )}
                  <Text className="font-serif text-xl text-ink dark:text-ink-dark">
                    {active ? active.label : 'AI assistant'}
                  </Text>
                </View>
                <Pressable onPress={close} hitSlop={10}>
                  <Ionicons name="close" size={24} color="#9ca3af" />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                {active ? (
                  active.render()
                ) : (
                  <View className="gap-2 pb-2">
                    <Text className="mb-1 text-xs text-muted dark:text-muted-dark">
                      What do you need help with?
                    </Text>
                    {tools.map((t) => (
                      <Pressable
                        key={t.key}
                        onPress={() => setActiveKey(t.key)}
                        className="flex-row items-center gap-3 rounded-lg border border-line bg-screen p-3 dark:border-line-dark dark:bg-screen-dark"
                      >
                        <Ionicons name={t.icon} size={22} color="#D97706" />
                        <View className="flex-1">
                          <Text className="text-ink dark:text-ink-dark">{t.label}</Text>
                          <Text className="text-xs text-muted dark:text-muted-dark">{t.hint}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
                      </Pressable>
                    ))}
                  </View>
                )}
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}