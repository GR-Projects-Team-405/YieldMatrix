export function passwordResetSender(env = process.env) {
  return {
    apiKey: env.AUTH_RESEND_API_KEY?.trim() || env.SUPPORT_RESEND_API_KEY?.trim(),
    from: env.AUTH_EMAIL_FROM?.trim() || env.SUPPORT_EMAIL_FROM?.trim(),
  };
}

export function validateProductionConfig(env = process.env) {
  if (env.NODE_ENV !== 'production') return;
  const missing = [];
  if (!env.DATABASE_URL?.trim()) missing.push('DATABASE_URL');
  if (Buffer.byteLength(env.JWT_SECRET?.trim() || '') < 32) missing.push('JWT_SECRET (at least 32 bytes)');
  try {
    const origin = new URL(env.FRONTEND_URL);
    if (origin.origin !== env.FRONTEND_URL || origin.protocol !== 'https:') missing.push('FRONTEND_URL (HTTPS origin)');
  } catch {
    missing.push('FRONTEND_URL (HTTPS origin)');
  }
  const sender = passwordResetSender(env);
  if (!sender.apiKey) missing.push('AUTH_RESEND_API_KEY or SUPPORT_RESEND_API_KEY');
  if (!sender.from || /@resend\.dev\b/i.test(sender.from)) missing.push('AUTH_EMAIL_FROM (verified sending domain)');
  if (missing.length) throw new Error(`Production configuration required: ${missing.join(', ')}`);
}
export function demoLoginEnabled(env = process.env) {
  return env.NODE_ENV !== 'production' && env.ENABLE_DEMO_LOGIN === 'true';
}
