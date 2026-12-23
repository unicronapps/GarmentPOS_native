import { Linking, Share } from 'react-native';
import {
  BillTemplate,
  DEFAULT_BILL_TEMPLATE,
  loadBillTemplate,
  printedLines,
} from '../storage/billTemplateStorage';
import { CustomerRecord, SaleRecord } from '../types/billing';
import { formatMoney } from './format';
import { saleItemName } from './saleItem';

export function normalizeWhatsAppPhone(phone?: string | null): string | null {
  if (!phone) {
    return null;
  }
  const digits = phone.replace(/\D/g, '');
  if (!digits) {
    return null;
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export interface VariantLabelInfo {
  productName: string;
  colour: string;
  size: string;
}

export function buildWhatsAppBillMessage(params: {
  storeName?: string | null;
  sale: SaleRecord;
  customer?: CustomerRecord | null;
  variantMap?: Map<string, VariantLabelInfo>;
  template?: BillTemplate;
}): string {
  const {
    storeName,
    sale,
    customer,
    variantMap,
    template = DEFAULT_BILL_TEMPLATE,
  } = params;
  const lines: string[] = [];

  lines.push(`*${storeName?.trim() || 'Garment POS'}*`);
  lines.push(...printedLines(template.headers));
  lines.push(`Bill #${sale.bill_no}`);

  if (sale.created_at) {
    const parsedDate = new Date(sale.created_at);
    const formattedDate = Number.isNaN(parsedDate.getTime())
      ? sale.created_at
      : parsedDate.toLocaleString();
    lines.push(`Date: ${formattedDate}`);
  }

  if (customer) {
    const custLabel = customer.name
      ? `${customer.name} (${customer.phone})`
      : customer.phone;
    lines.push(`Customer: ${custLabel}`);
  }

  const items = sale.items ?? [];
  if (items.length > 0) {
    lines.push('');
    lines.push('*Items:*');
    for (const [index, item] of items.entries()) {
      const info = variantMap?.get(item.variant_id ?? '');
      const itemLabel = info
        ? `${info.productName} (${info.colour}/${info.size})`
        : saleItemName(item, undefined, index);
      lines.push(
        `• ${itemLabel} × ${item.qty} = ${formatMoney(item.line_total)}`,
      );
    }
  }

  lines.push('');
  lines.push(`Subtotal: ${formatMoney(sale.subtotal)}`);
  if (Number(sale.discount ?? 0) > 0) {
    lines.push(`Discount: -${formatMoney(sale.discount)}`);
  }
  if (Number(sale.tax ?? 0) > 0) {
    lines.push(`Tax: ${formatMoney(sale.tax)}`);
  }
  if (Number(sale.points_redeemed ?? 0) > 0) {
    lines.push(`Points Redeemed: -${Number(sale.points_redeemed)} pts`);
  }
  lines.push(`*Total: ${formatMoney(sale.total)}*`);
  if (Number(sale.points_earned ?? 0) > 0) {
    lines.push(`Points Earned: +${Number(sale.points_earned)} pts`);
  }

  const payments = sale.payments ?? [];
  if (payments.length > 0) {
    const paymentSummary = payments
      .map(p => `${p.method.toUpperCase()} ${formatMoney(p.amount)}`)
      .join(', ');
    lines.push(`Paid: ${paymentSummary}`);
  }

  const footers = printedLines(template.footers);
  if (footers.length > 0) {
    lines.push('', ...footers);
  }

  return lines.join('\n');
}

export function buildWhatsAppUrls(
  phone: string | null,
  message: string,
): { appUrl: string; webUrl: string } {
  const encodedText = encodeURIComponent(message);
  const normalizedPhone = normalizeWhatsAppPhone(phone);

  if (normalizedPhone) {
    return {
      appUrl: `whatsapp://send?phone=${normalizedPhone}&text=${encodedText}`,
      webUrl: `https://wa.me/${normalizedPhone}?text=${encodedText}`,
    };
  }

  return {
    appUrl: `whatsapp://send?text=${encodedText}`,
    webUrl: `https://wa.me/?text=${encodedText}`,
  };
}

export async function sendBillViaWhatsApp(params: {
  storeName?: string | null;
  sale: SaleRecord;
  customer?: CustomerRecord | null;
  variantMap?: Map<string, VariantLabelInfo>;
}): Promise<void> {
  const message = buildWhatsAppBillMessage({
    ...params,
    template: await loadBillTemplate(),
  });
  const { appUrl, webUrl } = buildWhatsAppUrls(
    params.customer?.phone ?? null,
    message,
  );

  try {
    await Linking.openURL(appUrl);
    return;
  } catch {
    // Fall back to https://wa.me link if whatsapp:// scheme fails
  }

  try {
    await Linking.openURL(webUrl);
    return;
  } catch {
    // Fall back to system share sheet if neither WhatsApp nor browser can handle the link
  }

  await Share.share({ message });
}
