import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotionPref } from '@/hooks/use-reduced-motion-pref';

export type MonolineIconName =
  | 'calendar'
  | 'clock'
  | 'radar'
  | 'check'
  | 'history'
  | 'document'
  | 'wallet'
  | 'map'
  | 'classes'
  | 'labs'
  | 'users'
  | 'sun'
  | 'moon'
  | 'search'
  | 'logout'
  | 'sync'
  | 'bell'
  | 'back'
  | 'plus'
  | 'adjust'
  | 'alert'
  | 'inbox'
  | 'chevronRight';

/**
 * Sistem ikon monoline geometris murni (terinspirasi dari referensi Reticulas diseno).
 * Menggunakan View + border + react-native-reanimated (hanya transform & opacity)
 * agar berjalan ringan 60fps tanpa dependensi SVG/Lottie tambahan.
 */
export function MonolineIcon({
  name,
  size = 20,
  color = '#18181B',
  animate = false,
}: {
  name: MonolineIconName;
  size?: number;
  color?: string;
  animate?: boolean;
}) {
  const reducedMotion = useReducedMotionPref();
  const shouldAnimate = animate && !reducedMotion;
  const stroke = Math.max(1.6, Math.round((size / 11) * 10) / 10);

  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  const swing = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (!shouldAnimate) {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      cancelAnimation(swing);
      cancelAnimation(pop);
      spin.value = 0;
      pulse.value = 0;
      swing.value = 0;
      pop.value = 1;
      return;
    }

    if (name === 'clock' || name === 'sync') {
      spin.value = withRepeat(
        withTiming(360, { duration: name === 'clock' ? 2400 : 1200, easing: Easing.linear }),
        -1,
        false,
      );
    } else if (name === 'radar') {
      pulse.value = withRepeat(
        withTiming(1, { duration: 1300, easing: Easing.out(Easing.cubic) }),
        -1,
        false,
      );
    } else if (name === 'bell') {
      swing.value = withRepeat(
        withSequence(
          withTiming(10, { duration: 180, easing: Easing.out(Easing.quad) }),
          withTiming(-10, { duration: 220, easing: Easing.inOut(Easing.quad) }),
          withTiming(6, { duration: 180, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 180 }),
          withTiming(0, { duration: 900 }),
        ),
        -1,
        false,
      );
    } else if (name === 'check') {
      pop.value = 0.72;
      pop.value = withSpring(1, { damping: 12, stiffness: 190 });
    }

    return () => {
      cancelAnimation(spin);
      cancelAnimation(pulse);
      cancelAnimation(swing);
      cancelAnimation(pop);
    };
  }, [name, pop, pulse, shouldAnimate, spin, swing]);

  const handRotateStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));

  const radarRingStyle = useAnimatedStyle(() => ({
    opacity: 1 - pulse.value * 0.9,
    transform: [{ scale: 0.55 + pulse.value * 0.75 }],
  }));

  const bellSwingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${swing.value}deg` }],
  }));

  const checkPopStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));

  const box = { width: size, height: size };

  switch (name) {
    case 'calendar':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.78,
              height: size * 0.72,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: size * 0.16,
              marginTop: size * 0.1,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: '100%',
                height: stroke,
                backgroundColor: color,
                marginTop: size * 0.22,
              }}
            />
          </View>
          <View
            style={{
              position: 'absolute',
              top: size * 0.08,
              left: size * 0.28,
              width: stroke,
              height: size * 0.18,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.08,
              right: size * 0.28,
              width: stroke,
              height: size * 0.18,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
        </View>
      );

    case 'clock':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.82,
              height: size * 0.82,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Animated.View style={[styles.center, { width: size * 0.6, height: size * 0.6 }, handRotateStyle]}>
              <View
                style={{
                  position: 'absolute',
                  top: size * 0.08,
                  width: stroke,
                  height: size * 0.24,
                  backgroundColor: color,
                  borderRadius: 2,
                }}
              />
            </Animated.View>
            <View
              style={{
                position: 'absolute',
                left: '50%',
                width: size * 0.2,
                height: stroke,
                backgroundColor: color,
                borderRadius: 2,
              }}
            />
          </View>
        </View>
      );

    case 'radar':
      return (
        <View style={[styles.center, box]}>
          <Animated.View
            style={[
              {
                position: 'absolute',
                width: size * 0.88,
                height: size * 0.88,
                borderRadius: 999,
                borderWidth: stroke,
                borderColor: color,
              },
              shouldAnimate ? radarRingStyle : { opacity: 0.38 },
            ]}
          />
          <View
            style={{
              width: size * 0.56,
              height: size * 0.56,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: size * 0.22,
                height: size * 0.22,
                borderRadius: 999,
                backgroundColor: color,
              }}
            />
          </View>
        </View>
      );

    case 'check':
      return (
        <Animated.View style={[styles.center, box, checkPopStyle]}>
          <View
            style={{
              width: size * 0.82,
              height: size * 0.82,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: size * 0.38,
                height: size * 0.2,
                borderLeftWidth: stroke * 1.1,
                borderBottomWidth: stroke * 1.1,
                borderColor: color,
                transform: [{ rotate: '-45deg' }, { translateY: -size * 0.03 }],
              }}
            />
          </View>
        </Animated.View>
      );

    case 'history':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.78,
              height: size * 0.78,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              borderLeftColor: 'transparent',
              transform: [{ rotate: '-20deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: size * 0.28,
              width: stroke,
              height: size * 0.24,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: '50%',
              width: size * 0.18,
              height: stroke,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
        </View>
      );

    case 'document':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.68,
              height: size * 0.82,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: size * 0.14,
              justifyContent: 'center',
              paddingHorizontal: size * 0.12,
              gap: size * 0.12,
            }}
          >
            <View style={{ height: stroke, backgroundColor: color, borderRadius: 2 }} />
            <View style={{ height: stroke, width: '72%', backgroundColor: color, borderRadius: 2 }} />
            <View style={{ height: stroke, width: '54%', backgroundColor: color, borderRadius: 2 }} />
          </View>
        </View>
      );

    case 'wallet':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.82,
              height: size * 0.64,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: size * 0.16,
              justifyContent: 'center',
              alignItems: 'flex-end',
              paddingRight: size * 0.12,
            }}
          >
            <View
              style={{
                width: size * 0.24,
                height: size * 0.18,
                borderRadius: size * 0.08,
                borderWidth: stroke,
                borderColor: color,
              }}
            />
          </View>
        </View>
      );

    case 'map':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.56,
              height: size * 0.56,
              borderRadius: 999,
              borderBottomRightRadius: 2,
              borderWidth: stroke,
              borderColor: color,
              transform: [{ rotate: '45deg' }, { translateY: -size * 0.05 }],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: size * 0.18,
                height: size * 0.18,
                borderRadius: 999,
                backgroundColor: color,
              }}
            />
          </View>
        </View>
      );

    case 'classes':
      return (
        <View style={[styles.center, box, { gap: size * 0.1 }]}>
          <View style={{ flexDirection: 'row', gap: size * 0.1 }}>
            <View
              style={{
                width: size * 0.34,
                height: size * 0.34,
                borderWidth: stroke,
                borderColor: color,
                borderRadius: size * 0.08,
              }}
            />
            <View
              style={{
                width: size * 0.34,
                height: size * 0.34,
                borderWidth: stroke,
                borderColor: color,
                borderRadius: size * 0.08,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: size * 0.1 }}>
            <View
              style={{
                width: size * 0.34,
                height: size * 0.34,
                borderWidth: stroke,
                borderColor: color,
                borderRadius: size * 0.08,
              }}
            />
            <View
              style={{
                width: size * 0.34,
                height: size * 0.34,
                borderWidth: stroke,
                borderColor: color,
                borderRadius: 999,
              }}
            />
          </View>
        </View>
      );

    case 'labs':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.78,
              height: size * 0.64,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: size * 0.12,
              flexDirection: 'row',
              alignItems: 'flex-end',
              justifyContent: 'space-evenly',
              paddingBottom: size * 0.12,
            }}
          >
            <View style={{ width: stroke, height: size * 0.18, backgroundColor: color }} />
            <View style={{ width: stroke, height: size * 0.34, backgroundColor: color }} />
            <View style={{ width: stroke, height: size * 0.24, backgroundColor: color }} />
          </View>
        </View>
      );

    case 'users':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.3,
              height: size * 0.3,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              marginBottom: size * 0.06,
            }}
          />
          <View
            style={{
              width: size * 0.66,
              height: size * 0.28,
              borderTopLeftRadius: size * 0.24,
              borderTopRightRadius: size * 0.24,
              borderWidth: stroke,
              borderBottomWidth: 0,
              borderColor: color,
            }}
          />
        </View>
      );

    case 'sun':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.42,
              height: size * 0.42,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
          {[0, 45, 90, 135].map((deg) => (
            <View
              key={deg}
              style={{
                position: 'absolute',
                width: size * 0.84,
                height: stroke,
                transform: [{ rotate: `${deg}deg` }],
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ width: size * 0.12, height: stroke, backgroundColor: color, borderRadius: 2 }} />
              <View style={{ width: size * 0.12, height: stroke, backgroundColor: color, borderRadius: 2 }} />
            </View>
          ))}
        </View>
      );

    case 'moon':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.64,
              height: size * 0.64,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              borderRightColor: 'transparent',
              borderTopColor: 'transparent',
              transform: [{ rotate: '15deg' }],
            }}
          />
        </View>
      );

    case 'search':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.56,
              height: size * 0.56,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              transform: [{ translateX: -size * 0.08 }, { translateY: -size * 0.08 }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: size * 0.14,
              bottom: size * 0.2,
              width: size * 0.28,
              height: stroke,
              backgroundColor: color,
              borderRadius: 2,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );

    case 'logout':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.56,
              height: size * 0.72,
              borderWidth: stroke,
              borderRightWidth: 0,
              borderColor: color,
              borderTopLeftRadius: size * 0.12,
              borderBottomLeftRadius: size * 0.12,
              transform: [{ translateX: -size * 0.08 }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: size * 0.14,
              width: size * 0.36,
              height: stroke,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: size * 0.14,
              width: size * 0.2,
              height: size * 0.2,
              borderTopWidth: stroke,
              borderRightWidth: stroke,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      );

    case 'sync':
      return (
        <Animated.View style={[styles.center, box, handRotateStyle]}>
          <View
            style={{
              width: size * 0.72,
              height: size * 0.72,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              borderTopColor: 'transparent',
            }}
          />
        </Animated.View>
      );

    case 'bell':
      return (
        <Animated.View style={[styles.center, box, bellSwingStyle]}>
          <View
            style={{
              width: size * 0.62,
              height: size * 0.58,
              borderWidth: stroke,
              borderColor: color,
              borderTopLeftRadius: size * 0.3,
              borderTopRightRadius: size * 0.3,
              borderBottomLeftRadius: size * 0.08,
              borderBottomRightRadius: size * 0.08,
            }}
          />
          <View
            style={{
              width: size * 0.78,
              height: stroke,
              backgroundColor: color,
              borderRadius: 2,
              marginTop: 1,
            }}
          />
          <View
            style={{
              width: size * 0.16,
              height: size * 0.12,
              borderBottomLeftRadius: 999,
              borderBottomRightRadius: 999,
              backgroundColor: color,
            }}
          />
        </Animated.View>
      );

    case 'back':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.38,
              height: size * 0.38,
              borderLeftWidth: stroke,
              borderBottomWidth: stroke,
              borderColor: color,
              transform: [{ rotate: '45deg' }, { translateX: size * 0.06 }],
            }}
          />
        </View>
      );

    case 'chevronRight':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.34,
              height: size * 0.34,
              borderTopWidth: stroke,
              borderRightWidth: stroke,
              borderColor: color,
              transform: [{ rotate: '45deg' }, { translateX: -size * 0.04 }],
            }}
          />
        </View>
      );

    case 'plus':
      return (
        <View style={[styles.center, box]}>
          <View style={{ width: size * 0.64, height: stroke, backgroundColor: color, borderRadius: 2 }} />
          <View
            style={{
              position: 'absolute',
              width: stroke,
              height: size * 0.64,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
        </View>
      );

    case 'adjust':
      return (
        <View style={[styles.center, box, { gap: size * 0.14 }]}>
          <View style={{ width: size * 0.72, height: stroke, backgroundColor: color, borderRadius: 2 }} />
          <View style={{ width: size * 0.72, height: stroke, backgroundColor: color, borderRadius: 2 }} />
          <View
            style={{
              position: 'absolute',
              top: size * 0.27,
              left: size * 0.24,
              width: size * 0.2,
              height: size * 0.2,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              backgroundColor: 'transparent',
            }}
          />
          <View
            style={{
              position: 'absolute',
              bottom: size * 0.27,
              right: size * 0.24,
              width: size * 0.2,
              height: size * 0.2,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              backgroundColor: 'transparent',
            }}
          />
        </View>
      );

    case 'alert':
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.82,
              height: size * 0.82,
              borderRadius: 999,
              borderWidth: stroke,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
              gap: size * 0.08,
            }}
          >
            <View style={{ width: stroke, height: size * 0.28, backgroundColor: color, borderRadius: 2 }} />
            <View style={{ width: stroke, height: stroke, backgroundColor: color, borderRadius: 999 }} />
          </View>
        </View>
      );

    case 'inbox':
    default:
      return (
        <View style={[styles.center, box]}>
          <View
            style={{
              width: size * 0.78,
              height: size * 0.66,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: size * 0.14,
              justifyContent: 'flex-end',
              padding: size * 0.12,
            }}
          >
            <View
              style={{
                width: '100%',
                height: stroke,
                backgroundColor: color,
                borderRadius: 2,
              }}
            />
          </View>
        </View>
      );
  }
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
