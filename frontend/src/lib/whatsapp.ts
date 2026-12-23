/**
 * Turns a listed phone number into the digits WhatsApp expects: country code first,
 * no "+", spaces or leading zeros. Bare 10-digit numbers are treated as Indian,
 * matching how leads are found. Returns null when the number is too short to be real.
 */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  // Listings sometimes hold several numbers ("98250 11223 / 0261 2234567"); use the first.
  const first = phone?.split(/[;,/|]/)[0];
  if (!first) return null;
  let digits = first.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * The link that opens a chat with the message already typed in.
 * Phones get wa.me, which hands over to the installed WhatsApp app; computers go
 * straight to WhatsApp Web, which is linked to the user's phone by its QR code.
 */
export function buildWhatsAppChatUrl(phoneDigits: string, text?: string): string {
  // encodeURIComponent writes spaces as %20; a "+" would show up literally in WhatsApp.
  const query = text?.trim() ? `text=${encodeURIComponent(text)}` : '';
  if (isMobileDevice()) {
    return `https://wa.me/${phoneDigits}${query ? `?${query}` : ''}`;
  }
  return `https://web.whatsapp.com/send?phone=${phoneDigits}${query ? `&${query}` : ''}`;
}
