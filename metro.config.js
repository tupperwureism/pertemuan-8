const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * On Web, @react-native-firebase/firestore delegates to firebase/firestore/lite which
 * rejects onSnapshot listeners. Alias directly to the full firebase@12 modular Web SDK
 * bundled alongside @react-native-firebase/app so auth, real-time snapshots, and writes
 * work consistently across Android, iOS, and Web.
 */
const WEB_FIREBASE_ALIASES = {
  '@react-native-firebase/app': 'firebase/app',
  '@react-native-firebase/auth': 'firebase/auth',
  '@react-native-firebase/firestore': 'firebase/firestore',
};

const originalResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const targetName =
    platform === 'web' && Object.prototype.hasOwnProperty.call(WEB_FIREBASE_ALIASES, moduleName)
      ? WEB_FIREBASE_ALIASES[moduleName]
      : moduleName;

  if (originalResolveRequest) {
    return originalResolveRequest(context, targetName, platform);
  }
  return context.resolveRequest(context, targetName, platform);
};

module.exports = config;
