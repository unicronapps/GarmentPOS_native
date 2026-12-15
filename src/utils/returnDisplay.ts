import { ReturnRefundMethod, ReturnRecord } from '../types/billing';

export function resolveReturnMethod(ret: ReturnRecord): ReturnRefundMethod {
  if (ret.refund_method) {
    return ret.refund_method;
  }
  if (ret.payment || (ret.payments && ret.payments.length > 0)) {
    return 'cash';
  }
  return 'points';
}

export function resolveReturnAmount(ret: ReturnRecord): number {
  if (ret.refund_amount !== undefined && ret.refund_amount !== null) {
    const parsed = Number(ret.refund_amount);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return (ret.items ?? []).reduce(
    (sum, item) => sum + Number(item.refund_amount ?? 0),
    0,
  );
}
