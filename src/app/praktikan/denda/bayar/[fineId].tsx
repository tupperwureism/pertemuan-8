import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlatformWebView } from '@/components/platform-webview';
import {
  EmptyState,
  ErrorBanner,
  ErrorState,
  LoadingState,
  PrimaryButton,
} from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { DetailSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useFine, useFineTransactions } from '@/hooks/use-payments';
import { getErrorMessage } from '@/services/authService';
import {
  createPaymentTransaction,
  formatDateTimeWib,
  formatPaymentMethod,
  formatRupiah,
  syncPaymentStatus,
} from '@/services/paymentService';
import type { FineDoc, PaymentStatus, PaymentTransactionDoc } from '@/types/firebase';

export default function PayFineScreen() {
  const params = useLocalSearchParams<{ fineId?: string | string[] }>();
  const fineId = (Array.isArray(params.fineId) ? params.fineId[0] : params.fineId) ?? '';
  return <PayFineContent key={fineId} fineId={fineId} />;
}

function PayFineContent({ fineId }: { fineId: string }) {
  const { uid } = useAuth();
  const { palette } = useThemeMode();
  const { data: fine, loading: fineLoading, error: fineError, retry: retryFine } = useFine(fineId);
  const { data: transactions } = useFineTransactions(fineId, uid);

  const [creating, setCreating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [actionError, setActionError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [webViewUrl, setWebViewUrl] = useState<string | null>(null);
  const [webViewOpen, setWebViewOpen] = useState(false);
  const [webViewError, setWebViewError] = useState('');
  const [webViewReloadKey, setWebViewReloadKey] = useState(0);

  const syncedOnCloseRef = useRef<string | null>(null);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/praktikan/denda' as Href);
    }
  };

  const runSync = useCallback(async (orderId: string) => {
    const cleanId = orderId.trim();
    if (!cleanId) return;
    setSyncing(true);
    setActionError('');
    try {
      const res = await syncPaymentStatus(cleanId);
      if (res.status === 'success' || res.fineStatus === 'PAID') {
        setSyncNotice('Pembayaran berhasil diverifikasi oleh server.');
      } else if (res.status === 'failed') {
        setSyncNotice('Transaksi gagal, dibatalkan, atau kedaluwarsa. Anda dapat mencoba bayar lagi.');
      } else {
        setSyncNotice('Status transaksi masih menunggu penyelesaian di Midtrans (pending).');
      }
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSyncing(false);
    }
  }, []);

  const closeWebViewAndSync = useCallback(
    (orderIdToSync: string | null) => {
      setWebViewOpen(false);
      setWebViewError('');
      if (orderIdToSync && syncedOnCloseRef.current !== orderIdToSync) {
        syncedOnCloseRef.current = orderIdToSync;
        void runSync(orderIdToSync);
      }
    },
    [runSync],
  );

  const isWebViewModalVisible =
    webViewOpen && Boolean(webViewUrl) && fine?.status !== 'PAID';

  const handleStartPayment = async () => {
    if (!fine || creating) return;
    setCreating(true);
    setActionError('');
    setSyncNotice('');
    try {
      const created = await createPaymentTransaction(fine.id);
      syncedOnCloseRef.current = null;
      setActiveOrderId(created.orderId);
      setWebViewUrl(created.redirectUrl);
      setWebViewError('');
      setWebViewOpen(true);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setCreating(false);
    }
  };

  const handleResumeWebView = (url: string, orderId: string | null) => {
    syncedOnCloseRef.current = null;
    setActiveOrderId(orderId);
    setWebViewUrl(url);
    setWebViewError('');
    setWebViewOpen(true);
  };

  const handleWebViewMessage = (rawData: string) => {
    try {
      const payload = JSON.parse(rawData) as { type?: unknown };
      if (payload?.type === 'SNAP_FINISHED') {
        closeWebViewAndSync(activeOrderId ?? fine?.latestOrderId ?? null);
      }
    } catch {
      // Abaikan pesan non-JSON dari halaman Midtrans.
    }
  };

  const getStatusBadge = (targetFine: FineDoc, latestTx: PaymentTransactionDoc | null) => {
    const effective =
      targetFine.status === 'PAID'
        ? 'success'
        : (latestTx?.status ?? targetFine.latestPaymentStatus);
    if (effective === 'success') {
      return { label: 'Lunas (success)', bg: palette.successBg, text: palette.successInk };
    }
    if (effective === 'pending') {
      return {
        label: 'Menunggu Pembayaran (pending)',
        bg: palette.warningBg,
        text: palette.warningInk,
      };
    }
    if (effective === 'failed') {
      return { label: 'Gagal (failed)', bg: palette.dangerBg, text: palette.dangerInk };
    }
    return { label: 'Belum Dibayar', bg: palette.dangerBg, text: palette.dangerInk };
  };

  const getTxStatusBadge = (status: PaymentStatus) => {
    if (status === 'success') return { label: 'success', bg: palette.successBg, text: palette.successInk };
    if (status === 'failed') return { label: 'failed', bg: palette.dangerBg, text: palette.dangerInk };
    return { label: 'pending', bg: palette.warningBg, text: palette.warningInk };
  };

  if (fineLoading) {
    return (
      <QuestShell activeNav="denda" title="Pembayaran Denda" onBack={goBack} roleOverride="praktikan">
        <DetailSkeleton label="Memuat detail tagihan denda..." />
      </QuestShell>
    );
  }

  if (fineError) {
    return (
      <QuestShell activeNav="denda" title="Pembayaran Denda" onBack={goBack} roleOverride="praktikan">
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(fineError)} onRetry={retryFine} />
        </View>
      </QuestShell>
    );
  }

  if (!fine) {
    return (
      <QuestShell activeNav="denda" title="Pembayaran Denda" onBack={goBack} roleOverride="praktikan">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title="Tagihan tidak ditemukan"
            subtitle="Tagihan denda tersebut tidak tersedia atau Anda tidak memiliki akses."
            action={
              <PrimaryButton
                label="Kembali ke Daftar Denda"
                onPress={() => router.replace('/praktikan/denda' as Href)}
              />
            }
          />
        </View>
      </QuestShell>
    );
  }

  const txList = transactions ?? [];
  const latestTx = txList[0] ?? null;
  const currentOrderId = activeOrderId ?? latestTx?.orderId ?? fine.latestOrderId;
  const effectiveStatus =
    fine.status === 'PAID' ? 'success' : (latestTx?.status ?? fine.latestPaymentStatus);
  const badge = getStatusBadge(fine, latestTx);
  const resumeUrl =
    webViewUrl ||
    (latestTx?.status === 'pending' && latestTx.redirectUrl ? latestTx.redirectUrl : null);
  const latestSuccessTx = txList.find((tx) => tx.status === 'success') ?? null;

  return (
    <QuestShell
      activeNav="denda"
      title="Pembayaran Denda"
      subtitle={fine.sessionTitle}
      onBack={goBack}
      roleOverride="praktikan"
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={styles.topRow}>
            <View style={[styles.badge, { backgroundColor: badge.bg }]}>
              <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
            </View>
            <Text style={[styles.lateText, { color: palette.inkMuted }]}>
              Terlambat {fine.lateMinutes} menit
            </Text>
          </View>

          <Text style={[styles.sessionTitle, { color: palette.ink }]}>{fine.sessionTitle}</Text>
          <Text style={[styles.labSub, { color: palette.inkMuted }]}>
            {fine.labName || 'Laboratorium Praktikum'}
          </Text>

          <View style={[styles.summaryBox, { backgroundColor: palette.surfaceSubtle }]}>
            <View style={styles.flex1}>
              <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Tanggal tagihan</Text>
              <Text style={[styles.metaValue, { color: palette.ink }]}>
                {formatDateTimeWib(fine.issuedAt)}
              </Text>
            </View>
            <View style={styles.amountRight}>
              <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Nominal denda</Text>
              <Text style={[styles.amountLarge, { color: palette.ink }]}>
                {formatRupiah(fine.amount)}
              </Text>
            </View>
          </View>
        </View>

        {actionError ? <ErrorBanner message={actionError} /> : null}
        {syncNotice ? (
          <View
            style={[
              styles.infoBanner,
              { backgroundColor: palette.infoBg, borderColor: palette.infoBorder },
            ]}
          >
            <Text style={[styles.infoBannerText, { color: palette.infoInk }]}>{syncNotice}</Text>
          </View>
        ) : null}

        {fine.status === 'PAID' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.successBg, borderColor: palette.successBorder },
            ]}
          >
            <View style={styles.paidHeader}>
              <View style={[styles.iconCircle, { backgroundColor: palette.surface }]}>
                <MonolineIcon name="check" size={20} color={palette.successInk} animate />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.paidTitle, { color: palette.successInk }]}>
                  Pembayaran Lunas
                </Text>
                <Text style={[styles.paidSub, { color: palette.successInk }]}>
                  Diverifikasi pada{' '}
                  {formatDateTimeWib(fine.paidAt ?? latestSuccessTx?.settledAt)}
                </Text>
              </View>
            </View>

            <View style={[styles.paidMeta, { backgroundColor: palette.surface }]}>
              <Text style={[styles.metaValue, { color: palette.ink }]}>
                Nominal terbayar: {formatRupiah(fine.amount)}
              </Text>
              {latestSuccessTx?.paymentType ? (
                <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>
                  Metode bayar: {formatPaymentMethod(latestSuccessTx.paymentType)}
                </Text>
              ) : null}
              {currentOrderId ? (
                <Text style={[styles.metaLabel, { color: palette.inkMuted }]} numberOfLines={1}>
                  ID Order: {currentOrderId}
                </Text>
              ) : null}
            </View>

            <Text style={[styles.paidRule, { color: palette.successInk }]}>
              Pembayaran diverifikasi server. Status kehadiran sesi ini tetap tercatat Terlambat.
            </Text>

            <View style={styles.actionStack}>
              <PrimaryButton
                label="Lihat Riwayat Pembayaran"
                onPress={() => router.replace('/praktikan/denda?tab=riwayat' as Href)}
              />
              <PrimaryButton label="Kembali" tone="neutral" onPress={goBack} />
            </View>
          </View>
        ) : (
          <View
            style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            {effectiveStatus === 'failed' ? (
              <>
                <View style={[styles.alertPanel, { backgroundColor: palette.dangerBg }]}>
                  <Text style={[styles.alertTitle, { color: palette.dangerInk }]}>
                    Transaksi sebelumnya gagal
                  </Text>
                  <Text style={[styles.alertBody, { color: palette.dangerInk }]}>
                    Pembayaran dibatalkan atau kedaluwarsa. Buat transaksi baru untuk menyelesaikan tagihan.
                  </Text>
                </View>
                <PrimaryButton
                  label="Coba Bayar Lagi"
                  tone="accent"
                  loading={creating}
                  onPress={() => void handleStartPayment()}
                />
              </>
            ) : effectiveStatus === 'pending' ? (
              <>
                <View style={[styles.alertPanel, { backgroundColor: palette.warningBg }]}>
                  <Text style={[styles.alertTitle, { color: palette.warningInk }]}>
                    Menunggu verifikasi pembayaran
                  </Text>
                  <Text style={[styles.alertBody, { color: palette.warningInk }]}>
                    Selesaikan pembayaran di Midtrans, lalu tekan Periksa Status Pembayaran bila status belum otomatis berubah.
                  </Text>
                </View>

                <View style={styles.actionStack}>
                  {currentOrderId ? (
                    <PrimaryButton
                      label="Periksa Status Pembayaran"
                      tone="accent"
                      loading={syncing}
                      disabled={creating}
                      onPress={() => void runSync(currentOrderId)}
                    />
                  ) : null}
                  {resumeUrl ? (
                    <PrimaryButton
                      label="Lanjutkan Halaman Midtrans"
                      tone="praktikan"
                      disabled={creating || syncing}
                      onPress={() => handleResumeWebView(resumeUrl, currentOrderId)}
                    />
                  ) : null}
                  <PrimaryButton
                    label="Buat Transaksi Baru"
                    tone="neutral"
                    loading={creating}
                    disabled={syncing}
                    onPress={() => void handleStartPayment()}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.hintBody, { color: palette.inkMuted }]}>
                  Pembayaran dilakukan melalui Midtrans Sandbox. Status lunas hanya dikonfirmasi setelah verifikasi server.
                </Text>
                <PrimaryButton
                  label="Bayar via Midtrans"
                  tone="accent"
                  loading={creating}
                  onPress={() => void handleStartPayment()}
                />
              </>
            )}
          </View>
        )}

        {txList.length > 0 ? (
          <View
            style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Text style={[styles.sectionHeading, { color: palette.ink }]}>
              Riwayat Percobaan Transaksi ({txList.length})
            </Text>
            {txList.map((tx) => {
              const txMeta = getTxStatusBadge(tx.status);
              return (
                <View
                  key={tx.id}
                  style={[styles.txRow, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <View style={styles.flex1}>
                    <Text style={[styles.txOrder, { color: palette.ink }]} numberOfLines={1}>
                      {tx.orderId}
                    </Text>
                    <Text style={[styles.txSub, { color: palette.inkMuted }]}>
                      {formatDateTimeWib(tx.settledAt ?? tx.createdAt)}
                      {tx.paymentType ? ` · ${formatPaymentMethod(tx.paymentType)}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: txMeta.bg }]}>
                    <Text style={[styles.badgeText, { color: txMeta.text }]}>{txMeta.label}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={isWebViewModalVisible}
        animationType="slide"
        onRequestClose={() => closeWebViewAndSync(currentOrderId)}
      >
        <SafeAreaView
          style={[styles.webViewSafe, { backgroundColor: palette.surface }]}
          edges={['top', 'bottom']}
        >
          <View
            style={[
              styles.webViewHeader,
              { backgroundColor: palette.surface, borderBottomColor: palette.border },
            ]}
          >
            <View style={styles.flex1}>
              <Text style={[styles.webViewTitle, { color: palette.ink }]}>
                Pembayaran Midtrans
              </Text>
              {currentOrderId ? (
                <Text style={[styles.webViewSubtitle, { color: palette.inkMuted }]} numberOfLines={1}>
                  {currentOrderId}
                </Text>
              ) : null}
            </View>

            {Platform.OS === 'web' && webViewUrl ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (typeof window !== 'undefined') window.open(webViewUrl, '_blank', 'noopener');
                }}
                style={[styles.webViewActionBtn, { backgroundColor: palette.surfaceSubtle }]}
              >
                <Text style={[styles.webViewActionText, { color: palette.ink }]}>Buka Tab</Text>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={() => closeWebViewAndSync(currentOrderId)}
              style={[styles.webViewCloseBtn, { backgroundColor: palette.primaryBg }]}
            >
              <Text style={[styles.webViewCloseText, { color: palette.primaryInk }]}>
                Selesai / Tutup
              </Text>
            </Pressable>
          </View>

          {webViewError ? (
            <View style={styles.centerWrap}>
              <ErrorState
                message={webViewError}
                onRetry={() => {
                  setWebViewError('');
                  setWebViewReloadKey((prev) => prev + 1);
                }}
              />
            </View>
          ) : webViewUrl ? (
            <PlatformWebView
              key={`${webViewUrl}-${webViewReloadKey}`}
              title="Midtrans Snap"
              source={{ uri: webViewUrl }}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.webViewLoading}>
                  <LoadingState label="Memuat halaman pembayaran Midtrans..." />
                </View>
              )}
              onMessage={handleWebViewMessage}
              onShouldStartLoad={(url) => {
                if (!url || /^https?:\/\//i.test(url) || url === 'about:blank') return true;
                void Linking.canOpenURL(url).then((supported) => {
                  if (supported) void Linking.openURL(url);
                });
                return false;
              }}
              onError={(description) =>
                setWebViewError(description || 'Halaman pembayaran Midtrans gagal dimuat.')
              }
              onHttpError={(statusCode) => {
                if (statusCode >= 500) {
                  setWebViewError(`Server pembayaran merespons HTTP ${statusCode}.`);
                }
              }}
              onNavigationUrlChange={(url) => {
                if (
                  url.includes('transaction_status=settlement') ||
                  url.includes('transaction_status=capture') ||
                  url.includes('status_code=200')
                ) {
                  closeWebViewAndSync(currentOrderId);
                }
              }}
              style={styles.flex1}
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
    maxWidth: 740,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  badge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  lateText: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  sessionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 21 },
  labSub: { fontFamily: FontFamilies.sansRegular, fontSize: 13 },
  summaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  flex1: { flex: 1 },
  amountRight: { alignItems: 'flex-end' },
  metaLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  metaValue: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 13,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  amountLarge: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 20,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  infoBanner: { borderRadius: 16, borderWidth: 1, padding: 13 },
  infoBannerText: { fontFamily: FontFamilies.sansMedium, fontSize: 13, lineHeight: 19 },
  paidHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paidTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  paidSub: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  paidMeta: { borderRadius: 16, padding: 14, gap: 4 },
  paidRule: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  actionStack: { gap: 10 },
  alertPanel: { borderRadius: 16, padding: 14, gap: 4 },
  alertTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 14 },
  alertBody: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  hintBody: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 20 },
  sectionHeading: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  txRow: {
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  txOrder: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  txSub: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 11,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  webViewSafe: { flex: 1 },
  webViewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  webViewTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  webViewSubtitle: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  webViewActionBtn: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  webViewActionText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  webViewCloseBtn: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  webViewCloseText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  webViewLoading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
