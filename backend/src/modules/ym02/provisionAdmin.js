import { normalizeEmail } from '../auth/credentials.js';
import { hashPassword } from './passwords.js';

export async function provisionAdmin(db, { name, email, password }) {
  const fullName = name.trim();
  if (fullName.length < 2 || fullName.length > 150) throw new Error('Enter a name of 2–150 characters.');
  const normalizedEmail = normalizeEmail(email);
  if (password.length < 15 || password.length > 128 || password.trim().length < 15) {
    throw new Error('Enter a password of 15–128 characters, excluding leading and trailing spaces from the minimum.');
  }

  const passwordHash = await hashPassword(password);
  const { rows } = await db.query(`INSERT INTO users (name, email, role, approval_status, password_hash)
    VALUES ($1, $2, 'admin', 'approved', $3)
    ON CONFLICT (email) DO NOTHING
    RETURNING id`, [fullName, normalizedEmail, passwordHash]);
  if (!rows.length) throw new Error('That email already belongs to an account. Use a different email or the existing admin sign-in.');
  return rows[0].id;
}
