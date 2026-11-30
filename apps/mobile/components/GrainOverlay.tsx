import { ImageBackground, StyleSheet, View } from 'react-native';

// Tiled noise over the whole app. It never blocks touches.
export function GrainOverlay() {
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      <ImageBackground
        source={require('../assets/images/noise.png')}
        resizeMode="repeat"
        imageStyle={{ resizeMode: 'repeat', opacity: 0.05 }}
        style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}
      />
    </View>
  );
}