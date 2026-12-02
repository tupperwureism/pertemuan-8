import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorState, PrimaryButton } from '@/components/screen-kit';
import { QuestShell } from '@/components/ui/quest-shell';
import { ListSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useMyFines, useMyPaymentTransactions } from '@/hooks/use-payments';
import { getErrorMessage } from '@/services/authService';
import {
  formatDateTimeWib,
  formatPaymentMethod,
  formatRupiah,
} from '@/services/paymentService';
import type { FineDoc, PaymentStatus, PaymentTransactionDoc } from '@/types/firebase';

type ActiveTab = 'tagihan' | 'riwayat';

export default function PraktikanFinesScreen() {
  const params = useLocalSearchParams<{ tab?: string | string[] }>();
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const [tabOverride, setTabOverride] = useState<{
    param: string | undefined;
    tab: ActiveTab;
  } | null>(null);
  const activeTab: ActiveTab =
    tabOverride && tabOverride.param === rawTab
      ? tabOverride.tab
      : rawTab === 'riwayat'
        ? 'riwayat'
        : 'tagihan';

  const { uid } = useAuth();
  const { palette } = useThemeMode();
  const {
    data: finesData,
    loading: finesLoading,
    error: finesError,
    retry: retryFines,
  } = useMyFines(uid);
  const {
    data: transactionsData,
    loading: txLoading,
    error: txError,
    retry: retryTx,
  } = useMyPaymentTransactions(uid);

  const [searchQuery, setSearchQuery] = useState('');

  const fines = useMemo(() => finesData ?? [], [finesData]);
  const transactions = useMemo(() => transactionsData ?? [], [transactionsData]);

  const filteredFines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return fines;
    return fines.filter(
      (f) =>
        f.sessionTitle.toLowerCase().includes(q) ||
        (f.labName ?? '').toLowerCase().includes(q),
    );
  }, [fines, searchQuery]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (t) =>
        t.sessionTitle.toLowerCase().includes(q) ||
        t.orderId.toLowerCase().includes(q) ||
        (t.labName ?? '').toLowerCase().includes(q),
    );
  }, [searchQuery, transactions]);

  const summary = useMemo(() => {
    let unpaidTotal = 0;
    let unpaidCount = 0;
    let paidTotal = 0;
    let paidCount = 0;

    fines.forEach((fine) => {
      if (fine.status === 'PAID') {
        paidTotal += fine.amount;
        paidCount += 1;
      } else {
        unpaidTotal += fine.amount;
        unpaidCount += 1;
      }
    });

    return { unpaidTotal, unpaidCount, paidTotal, paidCount };
  }, [fines]);

  const getFineBadge = (fine: FineDoc) => {
    if (fine.status === 'PAID' || fine.latestPaymentStatus === 'success') {
      return { label: 'Lunas (success)', bg: palette.successBg, text: palette.successInk };
    }
    if (fine.latestPaymentStatus === 'pending') {
      return {
        label: 'Menunggu Pembayaran (pending)',
        bg: palette.warningBg,
        text: palette.warningInk,
      };
    }
    if (fine.latestPaymentStatus === 'failed') {
      return { label: 'Gagal (failed)', bg: palette.dangerBg, text: palette.dangerInk };
    }
    return { label: 'Belum Dibayar', bg: palette.dangerBg, text: palette.dangerInk };
  };

  const getTxBadge = (status: PaymentStatus) => {
    if (status === 'success') {
      return { label: 'Berhasil (success)', bg: palette.successBg, text: palette.successInk };
    }
    if (status === 'failed') {
      return { label: 'Gagal (failed)', bg: palette.dangerBg, text: palette.dangerInk };
    }
    return { label: 'Menunggu (pending)', bg: palette.warningBg, text: palette.warningInk };
  };

  const tabControl = (
    <View style={styles.tabPillsRow} accessibilityRole="tablist">
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: activeTab === 'tagihan' }}
        onPress={() => setTabOverride({ param: rawTab, tab: 'tagihan' })}
        style={[
          styles.tabPill,
          {
            backgroundColor: activeTab === 'tagihan' ? palette.primaryBg : palette.surface,
            borderColor: activeTab === 'tagihan' ? palette.primaryBg : palette.border,
          },
        ]}
      >
        <Text
          style={[
            styles.tabPillText,
            { color: activeTab === 'tagihan' ? palette.primaryInk : palette.inkMuted },
          ]}
        >
          Tagihan ({fines.length})
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: activeTab === 'riwayat' }}
        onPress={() => setTabOverride({ param: rawTab, tab: 'riwayat' })}
        style={[
          styles.tabPill,
          {
            backgroundColor: activeTab === 'riwayat' ? palette.primaryBg : palette.surface,
            borderColor: activeTab === 'riwayat' ? palette.primaryBg : palette.border,
          },
        ]}
      >
        <Text
          style={[
            styles.tabPillText,
            { color: activeTab === 'riwayat' ? palette.primaryInk : palette.inkMuted },
          ]}
        >
          Riwayat Bayar ({transactions.length})
        </Text>
      </Pressable>
    </View>
  );

  const isLoadingTab = activeTab === 'tagihan' ? finesLoading : txLoading;

  return (
    <QuestShell
      activeNav="denda"
      title="Denda & Pembayaran"
      subtitle="Tagihan keterlambatan dan riwayat transaksi Midtrans"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari sesi, lab, atau ID order..."
      topControls={tabControl}
      roleOverride="praktikan"
    >
      {isLoadingTab ? (
        <ListSkeleton label="Memuat data denda dan transaksi..." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View
              style={[
                styles.summaryCard,
                {
                  backgroundColor:
                    summary.unpaidCount > 0 ? palette.warningBg : palette.surface,
                  borderColor:
                    summary.unpaidCount > 0 ? palette.warningBorder : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.summaryLabel,
                  {
                    color:
                      summary.unpaidCount > 0 ? palette.warningInk : palette.inkMuted,
                  },
                ]}
              >
                Total Tunggakan ({summary.unpaidCount})
              </Text>
              <Text
                style={[
                  styles.summaryAmount,
                  {
                    color: summary.unpaidCount > 0 ? palette.warningInk : palette.ink,
                  },
                ]}
              >
                {formatRupiah(summary.unpaidTotal)}
              </Text>
            </View>

            <View
              style={[
                styles.summaryCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.summaryLabel, { color: palette.inkMuted }]}>
                Sudah Dibayar ({summary.paidCount})
              </Text>
              <Text style={[styles.summaryAmount, { color: palette.successInk }]}>
                {formatRupiah(summary.paidTotal)}
              </Text>
            </View>
          </View>

          {activeTab === 'tagihan' ? (
            finesError ? (
              <ErrorState message={getErrorMessage(finesError)} onRetry={retryFines} />
            ) : filteredFines.length === 0 ? (
              <EmptyState
                icon="✓"
                title={
                  fines.length === 0
                    ? 'Tidak ada tagihan denda'
                    : 'Tagihan tidak ditemukan'
                }
                subtitle={
                  fines.length === 0
                    ? 'Hadir sebelum batas toleransi keterlambatan agar tetap bebas denda.'
                    : 'Ubah kata kunci pencarian.'
                }
                action={
                  fines.length === 0 ? (
                    <PrimaryButton
                      label="Kembali ke Jadwal"
                      onPress={() => router.replace('/jadwal' as Href)}
                    />
                  ) : undefined
                }
              />
            ) : (
              <View style={styles.listStack}>
                {filteredFines.map((fine) => {
                  const badge = getFineBadge(fine);
                  const isUnpaid = fine.status === 'UNPAID';
                  return (
                    <View
                      key={fine.id}
                      style={[
                        styles.card,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.cardTopRow}>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.text }]}>
                            {badge.label}
                          </Text>
                        </View>
                        <Text style={[styles.lateText, { color: palette.inkMuted }]}>
                          Terlambat {fine.lateMinutes} menit
                        </Text>
                      </View>

                      <View>
                        <Text style={[styles.cardTitle, { color: palette.ink }]}>
                          {fine.sessionTitle}
                        </Text>
                        <Text style={[styles.cardSubtitle, { color: palette.inkMuted }]}>
                          {fine.labName || 'Laboratorium Praktikum'}
                        </Text>
                      </View>

                      <View
                        style={[styles.metaBox, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <View style={styles.flex1}>
                          <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>
                            Tanggal tagihan
                          </Text>
                          <Text style={[styles.metaValue, { color: palette.ink }]}>
                            {formatDateTimeWib(fine.issuedAt)}
                          </Text>
                        </View>
                        <View style={styles.amountRight}>
                          <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>
                            Nominal
                          </Text>
                          <Text style={[styles.amountValue, { color: palette.ink }]}>
                            {formatRupiah(fine.amount)}
                          </Text>
                        </View>
                      </View>

                      <PrimaryButton
                        label={isUnpaid ? 'Bayar Sekarang' : 'Lihat Rincian Pembayaran'}
                        tone={isUnpaid ? 'accent' : 'neutral'}
                        onPress={() => router.push(`/praktikan/denda/bayar/${fine.id}` as Href)}
                      />
                    </View>
                  );
                })}
              </View>
            )
          ) : txError ? (
            <ErrorState message={getErrorMessage(txError)} onRetry={retryTx} />
          ) : filteredTransactions.length === 0 ? (
            <EmptyState
              icon="inbox"
              title="Belum ada riwayat pembayaran"
              subtitle="Transaksi pembayaran Midtrans Anda tersimpan permanen di sini."
            />
          ) : (
            <View style={styles.listStack}>
              {filteredTransactions.map((tx: PaymentTransactionDoc) => {
                const badge = getTxBadge(tx.status);
                const txTime = formatDateTimeWib(tx.settledAt ?? tx.createdAt);
                return (
                  <Pressable
                    key={tx.id}
                    accessibilityRole="button"
                    onPress={() => router.push(`/praktikan/denda/bayar/${tx.fineId}` as Href)}
                    style={({ pressed }) => [
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.cardTopRow}>
                      <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                      <Text style={[styles.amountValue, { color: palette.ink }]}>
                        {formatRupiah(tx.amount)}
                      </Text>
                    </View>

                    <Text style={[styles.cardTitle, { color: palette.ink }]}>{tx.sessionTitle}</Text>
                    <View style={[styles.txBox, { backgroundColor: palette.surfaceSubtle }]}>
                      <Text style={[styles.txLine, { color: palette.inkSoft }]}>
                        Waktu: {txTime}
                      </Text>
                      {tx.paymentType ? (
                        <Text style={[styles.txLine, { color: palette.inkSoft }]}>
                          Metode: {formatPaymentMethod(tx.paymentType)}
                        </Text>
                      ) : null}
                      <Text style={[styles.txMono, { color: palette.inkMuted }]} numberOfLines={1}>
                        Order: {tx.orderId}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  tabPillsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tabPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  tabPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  summaryRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  summaryCard: {
    flex: 1,
    minWidth: 160,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 4,
  },
  summaryLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  summaryAmount: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 23,
    fontVariant: ['tabular-nums'],
  },
  listStack: { gap: 12 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  cardTopRow: {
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
  cardTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  cardSubtitle: { fontFamily: FontFamilies.sansRegular, fontSize: 12, marginTop: 2 },
  metaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  flex1: { flex: 1 },
  amountRight: { alignItems: 'flex-end' },
  metaLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  metaValue: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 13,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  amountValue: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 17,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  txBox: { borderRadius: 14, padding: 12, gap: 4 },
  txLine: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  txMono: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  pressed: { opacity: 0.85 },
});
