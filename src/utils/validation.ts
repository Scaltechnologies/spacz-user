export function validateMobileNumber(value: string): string | null {
  if (!value.trim()) return 'Mobile number is required';
  if (!/^\d{10}$/.test(value.trim())) return 'Enter a valid 10-digit mobile number';
  return null;
}

/** Indian mobile number without the country code: 10 digits starting with 6-9. */
export function validateIndianMobile(value: string): string | null {
  const error = validateMobileNumber(value);
  if (error) return error;
  return /^[6-9]/.test(value.trim()) ? null : 'Enter a valid 10-digit mobile number';
}

export function validateOtp(value: string, length = 6): string | null {
  if (!value.trim()) return 'OTP is required';
  if (!new RegExp(`^\\d{${length}}$`).test(value.trim())) return `Enter the ${length}-digit OTP`;
  return null;
}

export function validateEmail(value: string): string | null {
  if (!value.trim()) return 'Email is required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Enter a valid email address';
  return null;
}

export function validateFullName(value: string): string | null {
  if (!value.trim()) return 'Full name is required';
  if (value.trim().length < 2) return 'Full name is too short';
  return null;
}

/** Parses a DD-MM-YYYY date as typed in the app into ISO YYYY-MM-DD, or null when invalid. */
export function parseDisplayDate(value: string): string | null {
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

export function validateRequired(value: string, fieldLabel: string): string | null {
  if (!value.trim()) return `${fieldLabel} is required`;
  return null;
}

/** "Email or phone number" field: a valid email, or a 10-digit mobile number (an optional +91 is allowed). */
export function validateEmailOrPhone(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Email or phone number is required';
  if (trimmed.includes('@')) return validateEmail(trimmed);
  const digits = trimmed.replace(/[\s-]/g, '').replace(/^\+91/, '');
  if (!/^\d{10}$/.test(digits)) return 'Enter a valid email or 10-digit phone number';
  return null;
}

/** Splits an "email or phone" value into the field the backend expects. */
export function toEmailOrPhone(value: string): { email: string | null; phone: string | null } {
  const trimmed = value.trim();
  return trimmed.includes('@')
    ? { email: trimmed.toLowerCase(), phone: null }
    : { email: null, phone: trimmed.replace(/[\s-]/g, '') };
}

export function validatePin(value: string): string | null {
  if (!value) return 'PIN is required';
  if (!/^\d{4}$/.test(value)) return 'PIN must be exactly 4 digits';
  return null;
}
