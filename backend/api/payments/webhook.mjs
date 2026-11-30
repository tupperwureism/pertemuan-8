import { FieldValue, getAdminDb } from '../../lib/firebaseAdmin.mjs';
import { sendExpoPush } from '../../lib/expoPush.mjs';
import { mapMidtransStatus, verifyMidtransSignature } from '../../lib/midtrans.mjs';

function bodyOf(req) {
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body ?? {};
}

export async function applyPaymentStatus(orderId, payload) {
  const adminDb = getAdminDb();
  const transactionRef = adminDb.collection('paymentTransactions').doc(orderId);
  const mappedStatus = mapMidtransStatus(payload.transaction_status, payload.fraud_status);

  const result = await adminDb.runTransaction(async (transaction) => {
    const transactionSnap = await transaction.get(transactionRef);
    if (!transactionSnap.exists) {
      throw Object.assign(new Error('Transaksi pembayaran tidak ditemukan.'), { status: 404 });
    }
    const payment = transactionSnap.data();
    const fineRef = adminDb.collection('fines').doc(payment.fineId);
    const fineSnap = await transaction.get(fineRef);
    if (!fineSnap.exists) {
      throw Object.assign(new Error('Tagihan transaksi tidak ditemukan.'), { status: 404 });
    }
    const fine = fineSnap.data();

    // Transaksi yang sudah sukses bersifat final; webhook duplikat tidak boleh menurunkannya.
    if (payment.status === 'success') {
      return {
        status: payment.status,
        fineStatus: fine.status,
        fineId: payment.fineId,
        sessionId: payment.sessionId,
        praktikanUid: payment.praktikanUid,
        notifyKind: null,
      };
    }

    // Denda dapat sudah dibayar oleh order lain. Order lama yang kemudian gagal tetap ditutup,
    // tetapi status denda tidak boleh diturunkan dan pengguna tidak perlu menerima push gagal.
    if (fine.status === 'PAID') {
      if (mappedStatus === 'failed' && payment.status !== 'failed') {
        transaction.update(transactionRef, {
          status: 'failed',
          paymentType: payload.payment_type ?? payment.paymentType ?? null,
          midtransTransactionId:
            payload.transaction_id ?? payment.midtransTransactionId ?? null,
          midtransTransactionStatus:
            payload.transaction_status ?? payment.midtransTransactionStatus ?? null,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      return {
        status: mappedStatus === 'failed' ? 'failed' : payment.status,
        fineStatus: 'PAID',
        fineId: payment.fineId,
        sessionId: payment.sessionId,
        praktikanUid: payment.praktikanUid,
        notifyKind: null,
      };
    }

    const changed = payment.status !== mappedStatus;
    const isFirstPendingConfirmation = mappedStatus === 'pending'
      && payload.transaction_status === 'pending'
      && !payment.midtransTransactionStatus;
    const notifyKind = changed ? mappedStatus : (isFirstPendingConfirmation ? 'pending' : null);

    // Tidak ada perubahan status atau metadata konfirmasi pertama: webhook ini idempoten.
    if (!changed && !isFirstPendingConfirmation) {
      return {
        status: payment.status,
        fineStatus: fine.status,
        fineId: payment.fineId,
        sessionId: payment.sessionId,
        praktikanUid: payment.praktikanUid,
        notifyKind: null,
      };
    }

    const paymentUpdate = {
      status: mappedStatus,
      paymentType: payload.payment_type ?? null,
      midtransTransactionId: payload.transaction_id ?? null,
      midtransTransactionStatus: payload.transaction_status ?? null,
      updatedAt: FieldValue.serverTimestamp(),
      ...(mappedStatus === 'success' ? { settledAt: FieldValue.serverTimestamp() } : {}),
    };
    transaction.update(transactionRef, paymentUpdate);

    const fineUpdate = {
      latestOrderId: orderId,
      latestPaymentStatus: mappedStatus,
      updatedAt: FieldValue.serverTimestamp(),
      ...(mappedStatus === 'success'
        ? { status: 'PAID', paidAt: FieldValue.serverTimestamp() }
        : {}),
    };
    transaction.update(fineRef, fineUpdate);

    return {
      status: mappedStatus,
      fineStatus: mappedStatus === 'success' ? 'PAID' : fine.status,
      fineId: payment.fineId,
      sessionId: payment.sessionId,
      praktikanUid: payment.praktikanUid,
      notifyKind,
    };
  });

  if (result.notifyKind) {
    const messages = {
      success: {
        title: 'Pembayaran Denda Berhasil',
        body: 'Pembayaran Anda telah diverifikasi. Tagihan sekarang berstatus lunas.',
        type: 'PAYMENT_SUCCESS',
      },
      pending: {
        title: 'Pembayaran Menunggu Penyelesaian',
        body: 'Metode pembayaran sudah dibuat di Midtrans. Selesaikan pembayaran sebelum batas waktu berakhir.',
        type: 'PAYMENT_FAILED',
      },
      failed: {
        title: 'Pembayaran Denda Belum Selesai',
        body: 'Pembayaran gagal, dibatalkan, atau kedaluwarsa. Silakan periksa dan coba bayar kembali.',
        type: 'PAYMENT_FAILED',
      },
    };
    const message = messages[result.notifyKind];
    await sendExpoPush(result.praktikanUid, {
      title: message.title,
      body: message.body,
      data: {
        type: message.type,
        fineId: result.fineId,
        orderId,
        sessionId: result.sessionId,
      },
    });
  }

  return result;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const payload = bodyOf(req);
    if (!verifyMidtransSignature(payload)) {
      return res.status(403).json({ error: 'Signature webhook tidak valid.' });
    }
    const orderId = payload.order_id;
    const result = await applyPaymentStatus(orderId, payload);
    return res.status(200).json({ ok: true, orderId, status: result.status });
  } catch (error) {
    console.error('[payments/webhook]', error);
    return res.status(error.status ?? 500).json({
      error: error.status ? error.message : 'Gagal memproses webhook pembayaran.',
    });
  }
}
