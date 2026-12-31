/**
 * Centralised Username & Identifier Validation System
 * 
 * Supports:
 * - Administrators: 'admin', 'campusadmin', 'administrator', 'admin_chief', 'admin@campuscafe.edu', any '*@admin'
 * - Cafe Owners: 'centralcafe', 'campuscafe', 'central_owner', 'cafeowner', 'coffeehub', 'nescafe', 'amul', any '*@cafeowner'
 * - Students & Faculty: 'alex_sharma', 'priya_patel', 'rahul_verma', 'student', 'prajwal', 'thushar', '2584204', any '@gmail.com', or any institutional username
 * - Mobile Phone: 10 Indian digits (e.g. 9812345678 or +91 9812345678)
 */

export function validateUsername(username) {
  if (!username || typeof username !== 'string') {
    return { valid: false, message: 'Please enter your username, email or phone number.' };
  }

  const raw = username.trim();
  if (!raw) {
    return { valid: false, message: 'Username or phone number cannot be empty.' };
  }

  // 0. Phone Number Validation (10 Indian digits, e.g. 9812345678 or +91 9812345678)
  const digitsOnly = raw.replace(/\D/g, '');
  if (
    (digitsOnly.length === 10 && /^[6-9]\d{9}$/.test(digitsOnly)) ||
    (digitsOnly.length === 12 && digitsOnly.startsWith('91') && /^[6-9]\d{9}$/.test(digitsOnly.slice(2)))
  ) {
    const clean10 = digitsOnly.slice(-10);
    let role = 'USER';
    let category = 'PHONE';
    if (clean10 === '9876543210' || clean10 === '9876543211') {
      role = 'ADMIN';
      category = 'ADMIN';
    } else if (clean10 === '9845012345' || clean10 === '9856123456' || clean10 === '9867234567' || clean10 === '9876123456') {
      role = 'OWNER';
      category = 'CAFE_OWNER';
    }
    return {
      valid: true,
      category,
      isPhone: true,
      role,
      phone: `+91 ${clean10}`,
      digits: clean10,
      username: `+91 ${clean10}`,
      internalEmail: `phone_${clean10}@campus-cafe-system-7ce37.firebaseapp.com`
    };
  }

  if (/\s/.test(raw)) {
    return { valid: false, message: 'Username or email cannot contain spaces.' };
  }

  const value = raw.toLowerCase();

  // 1. Admin Aliases and Suffix: [identifier]@admin, admin, campusadmin, administrator, admin_chief, etc.
  const adminAliases = [
    'admin',
    'campusadmin',
    'administrator',
    'admin_chief',
    'admin@campuscafe.edu',
    'campus.admin@gmail.com',
    'admin@cafe.edu'
  ];
  if (value.endsWith('@admin') || adminAliases.includes(value)) {
    const identifier = value.endsWith('@admin') ? value.slice(0, -'@admin'.length) : value.split('@')[0];
    return {
      valid: true,
      category: 'ADMIN',
      role: 'ADMIN',
      username: value.endsWith('@admin') ? value : `${value}@admin`,
      identifier: identifier || 'campusadmin',
      internalEmail: 'campusadmin.admin@campus-cafe-system-7ce37.firebaseapp.com'
    };
  }

  // 2. Cafe Owner Aliases and Suffix: [identifier]@cafeowner, centralcafe, campuscafe, central_owner, cafeowner, etc.
  const cafeAliases = [
    'centralcafe',
    'campuscafe',
    'central_owner',
    'cafeowner',
    'cafeowner@campuscafe.edu',
    'central.owner@gmail.com',
    'coffeehub',
    'nescafe',
    'coffee',
    'nescafe.hub@gmail.com',
    'amul',
    'amulparlour',
    'amul.parlour@gmail.com',
    'chaipoint',
    'desicanteen',
    'chai',
    'chaipoint.campus@gmail.com',
    'engg_kiosk_owner',
    'engg.kiosk@gmail.com',
    'library_cafe_owner',
    'library.cafe@gmail.com'
  ];
  if (value.endsWith('@cafeowner') || cafeAliases.includes(value)) {
    const identifier = value.endsWith('@cafeowner') ? value.slice(0, -'@cafeowner'.length) : value.split('@')[0];
    return {
      valid: true,
      category: 'CAFE_OWNER',
      role: 'OWNER',
      username: value.endsWith('@cafeowner') ? value : `${value}@cafeowner`,
      identifier: identifier || 'campuscafe',
      internalEmail: 'campuscafe.cafeowner@campus-cafe-system-7ce37.firebaseapp.com'
    };
  }

  // 3. Email Address format (e.g. @gmail.com or other institutional/personal domains)
  if (value.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return {
      valid: true,
      category: 'STUDENT_OR_FACULTY',
      role: 'USER',
      username: value,
      email: value,
      internalEmail: value
    };
  }

  // 4. Standard username or institutional register number (e.g. alex_sharma, student, prajwal, 2584204, etc.)
  if (/^[a-z0-9][a-z0-9._-]{1,}$/.test(value)) {
    return {
      valid: true,
      category: 'STUDENT_OR_FACULTY',
      role: 'USER',
      username: value,
      identifier: value,
      internalEmail: `${value}@campus-cafe-system-7ce37.firebaseapp.com`
    };
  }

  return {
    valid: false,
    message: 'Please enter a valid username, email ID, or 10-digit mobile number.'
  };
}

/**
 * Standard Password Policy for registration / updates:
 * Minimum 8 characters, at least 1 uppercase, 1 lowercase, 1 digit, 1 special character.
 */
export function validatePassword(password) {
  if (!password || typeof password !== 'string') return false;
  const pattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&_#^~+=-])[A-Za-z\d@$!%*?&_#^~+=-]{8,}$/;
  return pattern.test(password);
}

export function getPasswordValidationState(password) {
  const p = typeof password === 'string' ? password : '';
  const hasMinLen = p.length >= 8;
  const hasUpper = /[A-Z]/.test(p);
  const hasLower = /[a-z]/.test(p);
  const hasNumber = /\d/.test(p);
  const hasSpecial = /[@$!%*?&_#^~+=-]/.test(p);
  const isValid = hasMinLen && hasUpper && hasLower && hasNumber && hasSpecial;

  const missing = [];
  if (!hasMinLen) missing.push('min 8 characters');
  if (!hasUpper) missing.push('an uppercase letter (A-Z)');
  if (!hasLower) missing.push('a lowercase letter (a-z)');
  if (!hasNumber) missing.push('a number (0-9)');
  if (!hasSpecial) missing.push('a special character (@$!%*?&_#^~+=-)');

  return {
    isValid,
    hasMinLen,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    missing,
    warning: missing.length > 0
      ? `Password incomplete: Must include ${missing.join(', ')}.`
      : null,
  };
}

/**
 * Evaluates password criteria and returns the exact missing criteria in human-friendly wording.
 * E.g., for "praj@1234" -> "Include atleast 1 uppercase character"
 * Returns null if all requirements are met.
 */
export function getPasswordMissingMessage(password) {
  const p = typeof password === 'string' ? password : '';
  if (!p) {
    return 'Please enter a password with atleast 8 characters, 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character.';
  }

  const hasMinLen = p.length >= 8;
  const hasUpper = /[A-Z]/.test(p);
  const hasLower = /[a-z]/.test(p);
  const hasNumber = /\d/.test(p);
  const hasSpecial = /[@$!%*?&_#^~+=-]/.test(p);

  if (hasMinLen && hasUpper && hasLower && hasNumber && hasSpecial) {
    return null;
  }

  const missing = [];
  if (!hasMinLen) missing.push('atleast 8 characters');
  if (!hasUpper) missing.push('atleast 1 uppercase character');
  if (!hasLower) missing.push('atleast 1 lowercase character');
  if (!hasNumber) missing.push('atleast 1 number');
  if (!hasSpecial) missing.push('atleast 1 special character');

  if (missing.length === 1) {
    return `Include ${missing[0]}`;
  } else if (missing.length === 2) {
    return `Include ${missing[0]} and ${missing[1]}`;
  } else {
    const last = missing.pop();
    return `Include ${missing.join(', ')}, and ${last}`;
  }
}

/**
 * Preserves spaces while typing and formats every word to InitCap (First Letter Uppercase, rest lowercase).
 */
export function formatInitCapInput(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\S+/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

/**
 * Normalizes a name to clean InitCap (trimmed, collapsed single spaces, each word capitalized).
 */
export function toInitCap(value) {
  if (typeof value !== 'string') return '';
  const collapsed = value.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';
  return formatInitCapInput(collapsed);
}

/**
 * Checks whether a non-empty string strictly follows InitCap formatting.
 */
export function isInitCapValid(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) return false;
  return trimmed === toInitCap(trimmed);
}


