// Tiny visual "encryption" helper for displaying ciphertext metadata in the UI.
// NOT real cryptography — purely for the demo UI.
export function fakeCipherPreview(text: string): string {
  const chars = "ABCDEF0123456789";
  const len = Math.min(64, Math.max(16, text.length * 2));
  let out = "";
  let seed = 0;
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    out += chars[seed % chars.length];
  }
  return out.match(/.{1,4}/g)!.join(" ");
}

export function passwordStrength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["Very weak", "Weak", "Fair", "Strong", "Very strong", "Vault-grade"];
  return { score, label: labels[Math.min(score, labels.length - 1)] };
}
