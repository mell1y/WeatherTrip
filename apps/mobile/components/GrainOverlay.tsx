import { ImageBackground, StyleSheet } from 'react-native';

// Tiled noise over the whole app. It never blocks touches.
export function GrainOverlay() {
  return (
    <ImageBackground
      source={require('../assets/images/noise.png')}
      resizeMode="repeat"
      imageStyle={{ resizeMode: 'repeat', opacity: 0.05 }}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    />
  );
}