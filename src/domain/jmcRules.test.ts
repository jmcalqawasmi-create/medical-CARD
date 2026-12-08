import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNUAL_SUBSCRIPTION_JOD,
  buildQrPayload,
  calculateDiscountedPrice,
  calculateSubscriptionExpiry,
  computeFinancialSummary,
  isCardActive,
  parseQrPayload,
  validateBankTransferInput,
  validateOfferInput,
} from './jmcRules';

test('annual subscription fee is strictly 20 JOD and expiry adds 365 days', () => {
  assert.equal(ANNUAL_SUBSCRIPTION_JOD, 20);
  const expiry = calculateSubscriptionExpiry('2026-01-01T00:00:00.000Z');
  assert.equal(expiry, '2027-01-01T00:00:00.000Z');
});

test('electronic card active check enforces status and expiry', () => {
  const now = new Date('2026-06-01T00:00:00.000Z');
  assert.equal(
    isCardActive({ status: 'active', expiresAt: '2027-01-01T00:00:00.000Z' }, now),
    true
  );
  assert.equal(
    isCardActive({ status: 'suspended', expiresAt: '2027-01-01T00:00:00.000Z' }, now),
    false
  );
  assert.equal(
    isCardActive({ status: 'active', expiresAt: '2026-05-01T00:00:00.000Z' }, now),
    false
  );
});

test('discount price calculation rounds cleanly to 2 decimal places', () => {
  const result = calculateDiscountedPrice(75, 30);
  assert.equal(result.savedAmount, 22.5);
  assert.equal(result.finalPrice, 52.5);
});

test('QR payload builds and parses both QR strings and card numbers', () => {
  const payload = buildQrPayload('JMC-2026-1001', 'tok-abc123');
  assert.equal(payload, 'JMC-CARD|JMC-2026-1001|tok-abc123');

  const parsedQr = parseQrPayload(payload);
  assert.equal(parsedQr.valid, true);
  assert.equal(parsedQr.lookupMode, 'qr');
  assert.equal(parsedQr.cardNumber, 'JMC-2026-1001');
  assert.equal(parsedQr.qrToken, 'tok-abc123');

  const parsedNumber = parseQrPayload('jmc-2026-1001');
  assert.equal(parsedNumber.valid, true);
  assert.equal(parsedNumber.lookupMode, 'cardNumber');
  assert.equal(parsedNumber.cardNumber, 'JMC-2026-1001');

  const invalid = parseQrPayload('RANDOM-TEXT');
  assert.equal(invalid.valid, false);
});

test('bank transfer validation rejects wrong amount or missing receipt', () => {
  const bad = validateBankTransferInput({
    bankName: 'البنك العربي',
    transferReference: '12',
    senderName: 'أحمد',
    amountJod: 15,
    receiptImageUrl: '',
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length, 3);

  const good = validateBankTransferInput({
    bankName: 'البنك العربي',
    transferReference: 'TR-998812',
    senderName: 'أحمد القواسمي',
    amountJod: 20,
    receiptImageUrl: 'data:image/png;base64,abc',
  });
  assert.equal(good.valid, true);
});

test('offer validation enforces valid discount range and positive price', () => {
  const bad = validateOfferInput({
    title: 'عرض',
    specialty: '',
    description: 'قصير',
    discountPercent: 95,
    originalPriceJod: 0,
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length, 5);
});

test('financial summary aggregates approved 20 JOD subscriptions and citizen savings', () => {
  const summary = computeFinancialSummary(
    [
      {
        id: 's1',
        citizenId: 'u1',
        citizenName: 'زيد',
        citizenPhone: '079',
        nationalId: '999',
        amountJod: 20,
        bankName: 'البنك العربي',
        transferReference: 'REF1',
        senderName: 'زيد',
        transferDate: '2026-10-01',
        receiptImageUrl: 'x',
        status: 'approved',
        reviewedAt: '2026-10-02T10:00:00.000Z',
        createdAt: '2026-10-01T10:00:00.000Z',
      },
      {
        id: 's2',
        citizenId: 'u2',
        citizenName: 'سارة',
        citizenPhone: '078',
        nationalId: '998',
        amountJod: 20,
        bankName: 'بنك الإسكان',
        transferReference: 'REF2',
        senderName: 'سارة',
        transferDate: '2026-11-01',
        receiptImageUrl: 'x',
        status: 'pending',
        createdAt: '2026-11-01T10:00:00.000Z',
      },
    ],
    [
      {
        id: 'r1',
        cardId: 'c1',
        cardNumber: 'JMC-2026-1001',
        citizenId: 'u1',
        citizenName: 'زيد',
        clinicId: 'cl1',
        clinicName: 'مركز الشفاء',
        offerId: 'o1',
        offerTitle: 'فحص شامل',
        originalAmountJod: 50,
        discountPercent: 40,
        finalAmountJod: 30,
        savedAmountJod: 20,
        redeemedAt: '2026-10-05T12:00:00.000Z',
      },
    ],
    [
      {
        id: 'c1',
        citizenId: 'u1',
        citizenName: 'زيد',
        nationalId: '999',
        governorate: 'عمان',
        cardNumber: 'JMC-2026-1001',
        qrToken: 'tok1',
        qrPayload: 'JMC-CARD|JMC-2026-1001|tok1',
        status: 'active',
        issuedAt: '2026-10-02T10:00:00.000Z',
        expiresAt: '2027-10-02T10:00:00.000Z',
      },
    ],
    [
      {
        id: 'cl1',
        name: 'مركز الشفاء',
        specialty: 'طب عام',
        governorate: 'عمان',
        address: 'شارع المدينة المنورة',
        phone: '065550000',
        licenseNumber: 'MED-1',
        status: 'active',
        createdAt: '2026-09-01T00:00:00.000Z',
      },
    ],
    [
      {
        id: 'o1',
        clinicId: 'cl1',
        clinicName: 'مركز الشفاء',
        specialty: 'طب عام',
        governorate: 'عمان',
        title: 'فحص شامل',
        description: 'فحص مخبري شامل',
        discountPercent: 40,
        originalPriceJod: 50,
        discountedPriceJod: 30,
        status: 'approved',
        createdAt: '2026-09-10T00:00:00.000Z',
      },
    ],
    new Date('2026-12-01T00:00:00.000Z')
  );

  assert.equal(summary.totalCollectedJod, 20);
  assert.equal(summary.pendingVerificationJod, 20);
  assert.equal(summary.totalCitizenSavingsJod, 20);
  assert.equal(summary.activeCardsCount, 1);
  assert.equal(summary.monthlySeries.length, 1);
  assert.equal(summary.topClinics[0]?.clinicId, 'cl1');
});
