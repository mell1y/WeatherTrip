import { Ionicons } from '@expo/vector-icons';
import { Children, ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

const MONO_FIX = { paddingRight: 6, includeFontPadding: false } as const;

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text
      style={MONO_FIX}
      className="mb-2 mt-5 font-mono text-xs uppercase tracking-widest text-muted dark:text-muted-dark"
    >
      {children}
    </Text>
  );
}

/** Rounded container; rows inside get dividers automatically. */
export function Group({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-xl border border-line bg-surface dark:border-line-dark dark:bg-surface-dark">
      {Children.toArray(children).map((child, i) => (
        <View key={i} className={i > 0 ? 'border-t border-line dark:border-line-dark' : ''}>
          {child}
        </View>
      ))}
    </View>
  );
}

interface RowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
}

export function Row({ icon, title, subtitle, onPress, right, chevron, danger }: RowProps) {
  const content = (
    <View className="flex-row items-center gap-3 px-3 py-3">
      <View className="h-9 w-9 items-center justify-center rounded-full bg-screen dark:bg-screen-dark">
        <Ionicons name={icon} size={18} color={danger ? '#ef4444' : '#D97706'} />
      </View>
      <View className="flex-1">
        <Text className={`text-base ${danger ? 'text-red-500' : 'text-ink dark:text-ink-dark'}`}>
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-xs text-muted dark:text-muted-dark" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {chevron && <Ionicons name="chevron-forward" size={18} color="#9ca3af" />}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{content}</Pressable> : content;
}

export function PageHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    // mr-14 keeps clear of the floating gear
    <View style={{ height: 52 }} className="mr-14 flex-row items-center gap-3">
      <Pressable onPress={onBack} hitSlop={10} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color="#D97706" />
      </Pressable>
      <Text className="font-serif text-[24px] text-ink dark:text-ink-dark">{title}</Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`rounded-full px-4 py-1.5 ${active ? 'bg-brand' : 'bg-surface dark:bg-surface-dark'}`}
    >
      <Text className={active ? 'text-white' : 'text-muted dark:text-muted-dark'}>{label}</Text>
    </Pressable>
  );
}