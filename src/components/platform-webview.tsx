import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export interface PlatformWebViewHandle {
  postCommand: (fnName: string, ...args: unknown[]) => void;
}

export interface PlatformWebViewProps {
  title?: string;
  source: { html?: string; baseUrl?: string; uri?: string };
  userAgent?: string;
  scrollEnabled?: boolean;
  startInLoadingState?: boolean;
  renderLoading?: () => React.ReactElement;
  onMessage?: (data: string) => void;
  onError?: (description: string) => void;
  onHttpError?: (statusCode: number, description: string) => void;
  onNavigationUrlChange?: (url: string) => void;
  onShouldStartLoad?: (url: string) => boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}

function scriptCall(fnName: string, ...args: unknown[]): string {
  const serializedArgs = args.map((arg) => JSON.stringify(arg)).join(',');
  return `if (window.${fnName}) { window.${fnName}(${serializedArgs}); } true;`;
}

export const PlatformWebView = forwardRef<PlatformWebViewHandle, PlatformWebViewProps>(
  function PlatformWebView(
    {
      source,
      userAgent,
      scrollEnabled = true,
      startInLoadingState = false,
      renderLoading,
      onMessage,
      onError,
      onHttpError,
      onNavigationUrlChange,
      onShouldStartLoad,
      style,
      containerStyle,
    },
    ref,
  ) {
    const webViewRef = useRef<WebView>(null);

    useImperativeHandle(
      ref,
      () => ({
        postCommand: (fnName, ...args) => {
          webViewRef.current?.injectJavaScript(scriptCall(fnName, ...args));
        },
      }),
      [],
    );

    const handleMessage = (event: WebViewMessageEvent) => {
      onMessage?.(event.nativeEvent.data);
    };

    const webSource =
      source.html !== undefined
        ? { html: source.html, baseUrl: source.baseUrl }
        : { uri: source.uri ?? 'about:blank' };

    return (
      <WebView
        ref={webViewRef}
        source={webSource}
        originWhitelist={['*']}
        userAgent={userAgent}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={scrollEnabled}
        startInLoadingState={startInLoadingState}
        renderLoading={renderLoading}
        onMessage={handleMessage}
        onError={(event) => onError?.(event.nativeEvent.description)}
        onHttpError={(event) =>
          onHttpError?.(event.nativeEvent.statusCode, event.nativeEvent.description)
        }
        onNavigationStateChange={(navState) => {
          if (navState.url) onNavigationUrlChange?.(navState.url);
        }}
        onShouldStartLoadWithRequest={
          onShouldStartLoad ? (req) => onShouldStartLoad(req.url ?? '') : undefined
        }
        style={style}
        containerStyle={containerStyle}
      />
    );
  },
);
