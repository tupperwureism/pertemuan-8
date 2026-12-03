import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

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

export const PlatformWebView = forwardRef<PlatformWebViewHandle, PlatformWebViewProps>(
  function PlatformWebView(
    { title = 'Konten Web', source, onMessage, onError, style, containerStyle },
    ref,
  ) {
    const iframeRef = useRef<HTMLIFrameElement | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        postCommand: (fnName, ...args) => {
          iframeRef.current?.contentWindow?.postMessage({ __rnwvCmd: fnName, args }, '*');
        },
      }),
      [],
    );

    useEffect(() => {
      if (!onMessage) return;
      const listener = (event: MessageEvent) => {
        const payload = event.data as { __rnwv?: boolean; data?: string } | null;
        if (payload && payload.__rnwv && typeof payload.data === 'string') {
          onMessage(payload.data);
        }
      };
      window.addEventListener('message', listener);
      return () => window.removeEventListener('message', listener);
    }, [onMessage]);

    return (
      <View style={[styles.wrap, containerStyle, style]}>
        <iframe
          ref={iframeRef}
          title={title}
          srcDoc={source.html}
          src={source.html ? undefined : source.uri}
          onError={() => onError?.('Konten web tidak dapat dimuat.')}
          style={{
            border: 'none',
            width: '100%',
            height: '100%',
            display: 'block',
            backgroundColor: 'transparent',
          }}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  wrap: { flex: 1, overflow: 'hidden' },
});
