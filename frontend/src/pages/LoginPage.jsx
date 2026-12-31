import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  GraduationCap,
  Phone,
  Briefcase,
  Hash,
  CheckCircle,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateUsername, getPasswordValidationState, getPasswordMissingMessage, formatInitCapInput, toInitCap, isInitCapValid } from '../utils/usernameValidator';
import { validateStAgnesRegisterNumber } from '../utils/campusValidation';
import CustomDropdown from '../components/CustomDropdown';

// Official Undergraduate (UG) & Postgraduate (PG) Department Sections
export const UG_DEPARTMENTS = [
  { code: 'BCA', name: 'BCA', fullName: 'Bachelor of Computer Applications' },
  { code: 'BBA', name: 'BBA', fullName: 'Bachelor of Business Administration' },
  { code: 'BSc', name: 'BSc', fullName: 'Bachelor of Science' },
  { code: 'BCom', name: 'BCom', fullName: 'Bachelor of Commerce' },
  { code: 'BA', name: 'BA', fullName: 'Bachelor of Arts' },
];

export const PG_DEPARTMENTS = [
  { code: 'MCA', name: 'MCA', fullName: 'Master of Computer Applications' },
  { code: 'MBA', name: 'MBA', fullName: 'Master of Business Administration' },
  { code: 'MSc', name: 'MSc', fullName: 'Master of Science' },
  { code: 'MCom', name: 'MCom', fullName: 'Master of Commerce' },
  { code: 'MA', name: 'MA', fullName: 'Master of Arts' },
];

export const DEPARTMENT_GROUPS = [
  {
    group: 'UG — Undergraduate Programs',
    items: UG_DEPARTMENTS.map((d) => ({
      value: d.code,
      label: `${d.code} — ${d.fullName}`,
    })),
  },
  {
    group: 'PG — Postgraduate Programs',
    items: PG_DEPARTMENTS.map((d) => ({
      value: d.code,
      label: `${d.code} — ${d.fullName}`,
    })),
  },
];

export const STAFF_TYPE_OPTIONS = [
  { value: 'Teaching', label: 'Teaching Staff (Faculty)' },
  { value: 'Non-Teaching', label: 'Non-Teaching Staff (Office & Support)' },
];

export const ACADEMIC_DEPARTMENTS = [
  'Computer Applications (MCA / BCA)',
  'Business Administration (MBA / BBA)',
  'Commerce (MCom / BCom)',
  'Physical & Biological Sciences (MSc / BSc)',
  'Arts & Humanities (MA / BA)',
  'Campus Administrative Office',
  'Library & Learning Resource Centre',
  'Campus Support & Maintenance',
];

export const FACULTY_DESIGNATIONS = [
  'Professor & Head of Department (HOD)',
  'Professor',
  'Associate Professor',
  'Assistant Professor',
  'Senior Lecturer / Guest Faculty',
];

export const NON_TEACHING_DESIGNATIONS = [
  'Administrative Officer / Office Superintendent',
  'First Division Assistant (FDA) / Clerk',
  'Second Division Assistant (SDA)',
  'Technical Lab Instructor / System Admin',
  'Librarian / Assistant Librarian',
  'Accounts & Finance Officer',
  'Campus Support & Maintenance Staff',
];

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(() => {
    try {
      return localStorage.getItem('campus_cafe_has_logged_in_before') !== 'true';
    } catch {
      return true;
    }
  });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  // Campus Identity Verification: Exactly 2 categories as required ('Student' and 'Staff')
  const [userType, setUserType] = useState('Student');
  const [staffType, setStaffType] = useState(''); // 'Teaching' | 'Non-Teaching'
  const [department, setDepartment] = useState(''); // Selected from UG / PG
  const [rollNo, setRollNo] = useState(''); // 7-digit register number (students only)
  const [validationErrorField, setValidationErrorField] = useState(null);

  // Missing Password Criteria Errors in RED
  const [passwordCriteriaError, setPasswordCriteriaError] = useState(null);
  const [loginPasswordCriteriaError, setLoginPasswordCriteriaError] = useState(null);
  const [resetPasswordCriteriaError, setResetPasswordCriteriaError] = useState(null);

  // Form Field Refs for Smooth Auto-Scroll & Focus on Unfilled / Missing Sections
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const loginPasswordRef = useRef(null);
  const confirmPasswordRef = useRef(null);
  const categoryRef = useRef(null);
  const staffTypeRef = useRef(null);
  const departmentRef = useRef(null);
  const rollNoRef = useRef(null);

  // Clear all credentials helper: ensures fields are empty on logout and when switching to new registration
  const clearAllCredentialsFields = () => {
    setIdentifier('');
    setPassword('');
    setConfirmPassword('');
    setFullName('');
    setPhone('');
    setDepartment('');
    setRollNo('');
    setStaffType('');
    setErrorMsg(null);
    setPasswordCriteriaError(null);
    setLoginPasswordCriteriaError(null);
    setValidationErrorField(null);

    try {
      ['login-identifier', 'login-password', 'register-fullname', 'register-phone', 'register-email', 'register-password', 'register-confirm-password'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      const loginForm = document.getElementById('login-form');
      if (loginForm && typeof loginForm.reset === 'function') loginForm.reset();
      const regForm = document.getElementById('register-form');
      if (regForm && typeof regForm.reset === 'function') regForm.reset();
    } catch {}
  };

  // Scroll to unfilled error section helper
  const scrollToError = (ref, fieldName, message) => {
    setErrorMsg(message);
    setValidationErrorField(fieldName);
    if (ref && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        if (ref.current && ref.current.focus) {
          ref.current.focus();
        }
      }, 250);
    }
  };

  // Eye Icon Password Visibility States
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  // Forgot Password State
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState(null);
  const [resetSuccess, setResetSuccess] = useState(false);

  const [accountNotice, setAccountNotice] = useState(null);

  const { user, login, register, resetPassword } = useAuth();
  const navigate = useNavigate();

  // Ensure clean empty fields on mount (when not logged in) and on logout
  useEffect(() => {
    if (!user) {
      clearAllCredentialsFields();
    }

    const handleLogout = () => {
      clearAllCredentialsFields();
    };
    window.addEventListener('campus_cafe_user_logout', handleLogout);

    return () => {
      window.removeEventListener('campus_cafe_user_logout', handleLogout);
    };
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('campus_cafe_account_deleted_notice')) {
        setAccountNotice({
          type: 'deleted',
          message: 'Account scheduled for deletion. You have 30 days to log back in if you wish to restore it.',
        });
        sessionStorage.removeItem('campus_cafe_account_deleted_notice');
      } else if (sessionStorage.getItem('campus_cafe_restored_notice')) {
        setAccountNotice({
          type: 'restored',
          message: 'Welcome back! Your account deletion was cancelled and your account has been fully restored.',
        });
        sessionStorage.removeItem('campus_cafe_restored_notice');
      }
    } catch {}
  }, []);

  // Automatic routing based on verified account role
  const routeUser = (u) => {
    if (!u) return;
    const role = (u.role || '').toUpperCase();
    if (role === 'ADMIN') {
      navigate('/admin');
    } else if (role === 'OWNER') {
      navigate('/owner');
    } else {
      navigate('/menu');
    }
  };

  // Direct automatic routing - no redundant popups or second boxes
  useEffect(() => {
    if (user) {
      routeUser(user);
    }
  }, [user]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    setValidationErrorField(null);

    // Retrieve values from state or directly from DOM form elements (in case of browser password autofill)
    const formEl = e?.currentTarget;
    const domUsername = formEl?.elements?.username?.value || document.getElementById('login-identifier')?.value || '';
    const domPassword = formEl?.elements?.password?.value || document.getElementById('login-password')?.value || '';

    const finalIdentifier = (identifier || domUsername || '').trim();
    const finalPassword = password || domPassword || '';

    if (finalIdentifier && finalIdentifier !== identifier) {
      setIdentifier(finalIdentifier);
    }
    if (finalPassword && finalPassword !== password) {
      setPassword(finalPassword);
    }

    // 1. Centralised Username Validation
    const val = validateUsername(finalIdentifier);
    if (!val.valid) {
      setErrorMsg(val.message);
      return;
    }

    if (!finalPassword) {
      setLoginPasswordCriteriaError('Please enter your password.');
      setErrorMsg('Please enter your password.');
      return;
    }

    // Evaluate password criteria for regular accounts (min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 symbol)
    const missingLoginPwd = getPasswordMissingMessage(finalPassword);
    if (missingLoginPwd && val.category === 'STUDENT_OR_FACULTY') {
      setLoginPasswordCriteriaError(missingLoginPwd);
      return;
    }
    setLoginPasswordCriteriaError(null);

    setIsSubmitting(true);
    try {
      const loggedUser = await login(finalIdentifier, finalPassword);
      try {
        localStorage.setItem('campus_cafe_has_logged_in_before', 'true');
      } catch {}
      routeUser(loggedUser);
    } catch (err) {
      console.error('Login error:', err);
      setErrorMsg(
        err.message || 'Authentication failed. Please verify your credentials.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Structured Registration with strict sequential validation and scroll-to-empty behavior
  const handleRegisterSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setErrorMsg(null);
    setValidationErrorField(null);

    // 1. Name (Required, InitCap enforced)
    const cleanFullName = toInitCap(fullName);
    if (!cleanFullName || !isInitCapValid(cleanFullName)) {
      return scrollToError(nameRef, 'name', 'Please enter your Full Name with each word starting with a capital letter (InitCap).');
    }

    // 2. Contact Number (Required, 10 Indian digits)
    const cleanPhoneDigits = (phone || '').replace(/\D/g, '').slice(-10);
    if (!phone || !phone.trim()) {
      return scrollToError(phoneRef, 'phone', 'Please enter your Contact Number.');
    }
    if (cleanPhoneDigits.length !== 10) {
      return scrollToError(phoneRef, 'phone', 'Please enter a valid 10-digit mobile contact number.');
    }

    // 3. Email ID (Required, valid email format)
    const cleanEmail = (identifier || '').trim().toLowerCase();
    if (!cleanEmail) {
      return scrollToError(emailRef, 'email', 'Please enter your Email ID.');
    }
    const val = validateUsername(cleanEmail);
    if (!val.valid) {
      return scrollToError(emailRef, 'email', val.message || 'Please enter a valid Email ID.');
    }
    if (val.category !== 'STUDENT_OR_FACULTY' || !cleanEmail.includes('@')) {
      return scrollToError(emailRef, 'email', 'Please enter a valid personal or college email address (e.g. name@gmail.com).');
    }

    // 4. Password (Required, >=8 chars, uppercase, lowercase, number, special char)
    if (!password) {
      setPasswordCriteriaError('Please enter a Password.');
      return scrollToError(passwordRef, 'password', 'Please enter a Password.');
    }
    const missingCriteriaMsg = getPasswordMissingMessage(password);
    if (missingCriteriaMsg) {
      setPasswordCriteriaError(missingCriteriaMsg);
      return scrollToError(passwordRef, 'password', missingCriteriaMsg);
    }
    setPasswordCriteriaError(null);

    // 5. Confirm Password (Required, must match password)
    if (!confirmPassword) {
      return scrollToError(confirmPasswordRef, 'confirmPassword', 'Please re-enter your password in Confirm Password.');
    }
    if (password !== confirmPassword) {
      return scrollToError(confirmPasswordRef, 'confirmPassword', 'Passwords do not match. Please verify both passwords.');
    }

    // 6. Account Category Validation
    let collegeIdentity = '';
    let finalUserType = '';
    let isStaffMember = false;
    let isFacultyMember = false;
    let selectedDept = department;

    if (userType === 'Staff') {
      // Staff validation: Teaching or Non-Teaching
      if (!staffType) {
        return scrollToError(staffTypeRef, 'staffType', 'Please select whether you are Teaching or Non-Teaching staff.');
      }

      if (staffType === 'Teaching') {
        if (!department) {
          return scrollToError(departmentRef, 'department', 'Please select your Teaching Department from the list (UG or PG).');
        }
        finalUserType = `Teaching Staff (${department})`;
        isFacultyMember = true;
        collegeIdentity = `STAFF-${department}`;
      } else {
        // Non-Teaching: no department or ID number needed
        finalUserType = 'Non-Teaching Staff';
        isStaffMember = true;
        selectedDept = 'Non-Teaching';
        collegeIdentity = 'NON-TEACHING';
      }
    } else {
      // Student validation: Department + 7-digit register number
      if (!department) {
        return scrollToError(departmentRef, 'department', 'Please select your Department / Course from the list (UG or PG).');
      }
      if (!rollNo || !rollNo.trim()) {
        return scrollToError(rollNoRef, 'rollNo', 'Please enter your 7-digit St. Agnes College Register Number.');
      }
      const regCheck = validateStAgnesRegisterNumber(rollNo, department);
      if (!regCheck.valid) {
        return scrollToError(rollNoRef, 'rollNo', regCheck.message);
      }
      collegeIdentity = regCheck.cleanRegNo;
      finalUserType = `Student (${department} • Reg No: ${collegeIdentity})`;
    }

    // All mandatory fields verified! Proceed to account registration
    setIsSubmitting(true);
    try {
      const newUser = await register({
        name: cleanFullName,
        email: cleanEmail,
        password,
        phone: `+91 ${cleanPhoneDigits}`,
        role: 'USER',
        userType: finalUserType,
        studentClass: collegeIdentity,
        department: selectedDept,
        collegeId: collegeIdentity,
        regNumber: userType === 'Student' ? collegeIdentity : null,
        isFresher: false,
        isFaculty: isFacultyMember,
        isStaff: isStaffMember,
        isPriorityStaff: isFacultyMember || isStaffMember,
      });
      routeUser(newUser);
    } catch (err) {
      console.error('Registration error:', err);
      setErrorMsg(err.message || 'Registration failed. Please check your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setResetError(null);
    setResetPasswordCriteriaError(null);
    setResetSuccess(false);

    const val = validateUsername(resetIdentifier);
    if (!val.valid) {
      setResetError(val.message);
      return;
    }

    const missingMsg = getPasswordMissingMessage(resetNewPassword);
    if (missingMsg) {
      setResetPasswordCriteriaError(missingMsg);
      setResetError(missingMsg);
      return;
    }

    if (resetNewPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setIsResetting(true);
    try {
      await resetPassword(resetIdentifier.trim(), resetNewPassword);
      setResetSuccess(true);
      setTimeout(() => {
        setShowForgotPasswordModal(false);
        setPassword(resetNewPassword);
        setIdentifier(resetIdentifier);
      }, 2500);
    } catch (err) {
      console.error('Password reset failed:', err);
      setResetError(err.message || 'Password reset could not be completed. Check your registered identifier.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="surface-canvas h-screen h-dvh max-h-screen text-[#18181B] dark:text-[#FAF8F5] flex flex-col justify-between sm:justify-center items-center px-4 sm:px-6 py-3 sm:py-6 transition-colors relative overflow-hidden">
      {/* Background Campus Ambient Glow */}
      <div className="absolute inset-0 campus-vector-bg pointer-events-none z-0"></div>
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-5xl h-96 bg-gradient-to-b from-[#D95D24]/15 via-[#FDE6D8]/25 to-transparent blur-3xl pointer-events-none dark:from-[#D95D24]/20"></div>

      {/* Main Container */}
      <div className="w-full max-w-md z-10 flex flex-col justify-center my-auto min-h-0">
        {/* Top Control Bar */}
        <div className="w-full flex items-center justify-between mb-2 sm:mb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-black overflow-hidden flex items-center justify-center p-1 shadow-md shadow-[#176B50]/25 border border-white/10 shrink-0">
              <img src="/logo.png" alt="Campus Cafe Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <span className="font-black text-sm tracking-tight text-[#1B2420] dark:text-[#FAF8F2] block leading-tight">
                Campus Cafe
              </span>
              <span className="text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B]">
                Campus Food Ordering
              </span>
            </div>
          </div>
        </div>

        {/* Universal Login Card */}
        <div className="surface-card rounded-2xl p-5 sm:p-7 flex flex-col min-h-0">
          {/* Header */}
          <div className="text-center mb-3 sm:mb-4 shrink-0">
            <h1 className="text-xl sm:text-2xl font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
              {isRegister ? 'Join Campus Cafe' : 'Welcome Back'}
            </h1>
            <p className="text-[11px] sm:text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5 font-medium">
              {isRegister
                ? 'Create your account to pre-order food and skip queues'
                : 'Sign in to order ahead & pick up with your 4-digit OTP'}
            </p>
          </div>

          {/* Account Status Notice (Restored or Scheduled Deletion) */}
          {accountNotice && (
            <div
              className={`mb-2.5 p-2 sm:p-2.5 rounded-xl border text-xs flex items-center gap-2 animate-in fade-in duration-200 shrink-0 ${
                accountNotice.type === 'restored'
                  ? 'bg-emerald-500/10 dark:bg-emerald-950/40 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-amber-500/10 dark:bg-amber-950/40 border-amber-500/30 text-amber-800 dark:text-amber-300'
              }`}
            >
              {accountNotice.type === 'restored' ? (
                <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <div className="flex-1 font-semibold">{accountNotice.message}</div>
            </div>
          )}

          {/* Compact Error Message Alert */}
          {errorMsg && (
            <div className="mb-2.5 p-2 sm:p-2.5 rounded-xl bg-rose-500/10 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 animate-in fade-in duration-200 shrink-0">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="flex-1 font-semibold truncate">{errorMsg}</div>
            </div>
          )}

          {/* Form */}
          <form
            id={isRegister ? 'register-form' : 'login-form'}
            name={isRegister ? 'registerForm' : 'loginForm'}
            method="post"
            action="#"
            autoComplete={isRegister ? 'off' : 'on'}
            onSubmit={isRegister ? handleRegisterSubmit : handleLoginSubmit}
            className="space-y-3 sm:space-y-3.5 overflow-y-auto pr-0.5 max-h-[calc(100dvh-180px)] sm:max-h-[calc(100dvh-220px)] scrollbar-thin"
          >
            {isRegister ? (
              <>
                {/* 1. Name */}
                <div ref={nameRef}>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                    <span>1. Full Name *</span>
                    {validationErrorField === 'name' && (
                      <span className="text-[10px] text-rose-600 dark:text-rose-400 font-black">Required</span>
                    )}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="register-fullname"
                      name="reg_fullname_clean"
                      type="text"
                      autoComplete="off"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(formatInitCapInput(e.target.value));
                        if (validationErrorField === 'name') setValidationErrorField(null);
                      }}
                      placeholder="Enter your full name"
                      className={`w-full pl-10 pr-4 py-2.5 text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border transition-all text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] ${
                        validationErrorField === 'name'
                          ? 'border-rose-500 ring-2 ring-rose-500/30 animate-field-shake'
                          : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                  </div>
                </div>

                {/* 2. Contact Number */}
                <div ref={phoneRef}>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                    <span>2. Contact Number *</span>
                    <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">10-Digit Mobile</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="register-phone"
                      name="reg_phone_clean"
                      type="tel"
                      autoComplete="off"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\D/g, ''));
                        if (validationErrorField === 'phone') setValidationErrorField(null);
                      }}
                      placeholder="Enter 10-digit mobile number"
                      className={`w-full pl-10 pr-4 py-2.5 text-sm rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border transition-all text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] font-mono font-semibold ${
                        validationErrorField === 'phone'
                          ? 'border-rose-500 ring-2 ring-rose-500/30 animate-field-shake'
                          : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                  </div>
                  <p className="text-[10px] text-[#647369] dark:text-[#9BB2A6] mt-1 font-medium">
                    Used for instant 4-digit pickup OTP notifications.
                  </p>
                </div>

                {/* 3. Email ID */}
                <div ref={emailRef}>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                    <span>3. Email ID *</span>
                    <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">Gmail / College Email</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="register-email"
                      name="reg_email_clean"
                      type="email"
                      autoComplete="off"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (validationErrorField === 'email') setValidationErrorField(null);
                      }}
                      placeholder="e.g. name@gmail.com"
                      className={`w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border transition-all text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] ${
                        validationErrorField === 'email'
                          ? 'border-rose-500 ring-2 ring-rose-500/30 animate-field-shake'
                          : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                  </div>
                </div>

                {/* 4. Password */}
                <div ref={passwordRef}>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                    <span>4. Password *</span>
                    <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">8+ chars, upper, lower, number, special</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="register-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPassword(val);
                        if (passwordCriteriaError) {
                          const msg = getPasswordMissingMessage(val);
                          setPasswordCriteriaError(msg);
                        }
                        if (validationErrorField === 'password') setValidationErrorField(null);
                      }}
                      placeholder="Min 8 characters (A-Z, a-z, 0-9, symbol)"
                      className={`w-full pl-10 pr-10 py-2.5 text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border transition-all text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] ${
                        passwordCriteriaError || validationErrorField === 'password'
                          ? 'border-rose-500 ring-2 ring-rose-500/30 animate-field-shake'
                          : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647369] hover:text-[#176B50] dark:hover:text-[#C6E56B] cursor-pointer p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Red Missing Criteria Notice Directly Below Password Textbox */}
                  {passwordCriteriaError && (
                    <p className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>{passwordCriteriaError}</span>
                    </p>
                  )}

                  {/* Real-time Incomplete Password Warning Notification */}
                  {password && !passwordCriteriaError && !getPasswordValidationState(password).isValid && (
                    <div className="mt-1.5 p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 font-semibold space-y-1 animate-in fade-in">
                      <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-400">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Password Incomplete:</span>
                      </div>
                      <p className="text-[10px] leading-tight text-amber-900 dark:text-amber-200">
                        Must contain: <strong>Min 8 characters</strong>, <strong>uppercase (A-Z)</strong>, <strong>lowercase (a-z)</strong>, <strong>number (0-9)</strong>, and <strong>special character (@$!%*?&_#^~+=-)</strong>.
                      </p>
                      <div className="flex flex-wrap gap-1 pt-0.5 text-[9.5px]">
                        <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(password).hasMinLen ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                          {getPasswordValidationState(password).hasMinLen ? '✓' : '✗'} 8+ Chars
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(password).hasUpper ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                          {getPasswordValidationState(password).hasUpper ? '✓' : '✗'} Uppercase
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(password).hasLower ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                          {getPasswordValidationState(password).hasLower ? '✓' : '✗'} Lowercase
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(password).hasNumber ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                          {getPasswordValidationState(password).hasNumber ? '✓' : '✗'} Number
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(password).hasSpecial ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                          {getPasswordValidationState(password).hasSpecial ? '✓' : '✗'} Symbol
                        </span>
                      </div>
                    </div>
                  )}
                  {password && getPasswordValidationState(password).isValid && (
                    <div className="mt-1.5 p-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[10.5px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1.5 animate-in fade-in">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Password meets all security criteria (8+ chars, uppercase, lowercase, number, symbol).</span>
                    </div>
                  )}
                </div>

                {/* 5. Confirm Password */}
                <div ref={confirmPasswordRef}>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5">
                    5. Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (validationErrorField === 'confirmPassword') setValidationErrorField(null);
                      }}
                      placeholder="Re-enter your password"
                      className={`w-full pl-10 pr-10 py-2.5 text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border transition-all text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] ${
                        validationErrorField === 'confirmPassword'
                          ? 'border-rose-500 ring-2 ring-rose-500/30 animate-field-shake'
                          : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      title={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647369] hover:text-[#176B50] dark:hover:text-[#C6E56B] cursor-pointer p-1"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* 6. Account Category (Reduced to strictly 2 categories: Student & Staff) */}
                <div ref={categoryRef} className="pt-1">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                    <span>6. Category *</span>
                    <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">Student or Staff</span>
                  </label>
                  <div className="surface-subtle grid grid-cols-2 gap-1.5 p-1 rounded-[12px] border border-[rgba(24,24,27,0.08)] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setUserType('Student');
                        setStaffType('');
                        setDepartment('');
                        setRollNo('');
                        if (validationErrorField) setValidationErrorField(null);
                      }}
                      className={`py-2 px-3 text-xs rounded-[10px] cursor-pointer flex items-center justify-center gap-1.5 ${
                        userType === 'Student' ? 'nav-pill-active' : 'nav-pill-idle'
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Student</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserType('Staff');
                        setDepartment('');
                        setRollNo('');
                        if (validationErrorField) setValidationErrorField(null);
                      }}
                      className={`py-2 px-3 text-xs rounded-[10px] cursor-pointer flex items-center justify-center gap-1.5 ${
                        userType === 'Staff' ? 'nav-pill-active' : 'nav-pill-idle'
                      }`}
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>Staff</span>
                    </button>
                  </div>
                </div>

                {/* 7. Category Specific Fields */}
                {userType === 'Staff' ? (
                  <div className="space-y-3 p-3.5 rounded-2xl bg-[#F4F0E6]/80 dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                    {/* Teaching or Non-Teaching Dropdown */}
                    <div ref={staffTypeRef}>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                        <span>Staff Classification *</span>
                        {validationErrorField === 'staffType' && (
                          <span className="text-[10px] text-rose-600 dark:text-rose-400 font-black">Select Staff Type</span>
                        )}
                      </label>
                      <CustomDropdown
                        value={staffType}
                        onChange={(val) => {
                          setStaffType(val);
                          if (val === 'Non-Teaching') setDepartment('');
                          if (validationErrorField === 'staffType') setValidationErrorField(null);
                        }}
                        placeholder="-- Select Teaching or Non-Teaching --"
                        hasError={validationErrorField === 'staffType'}
                        options={STAFF_TYPE_OPTIONS}
                      />
                    </div>

                    {/* If Teaching: Department dropdown with 2 sections (UG below PG) */}
                    {staffType === 'Teaching' && (
                      <div ref={departmentRef}>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                          <span>Teaching Department *</span>
                          <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">UG / PG</span>
                        </label>
                        <CustomDropdown
                          value={department}
                          onChange={(val) => {
                            setDepartment(val);
                            if (validationErrorField === 'department') setValidationErrorField(null);
                          }}
                          placeholder="-- Select Department --"
                          hasError={validationErrorField === 'department'}
                          groups={DEPARTMENT_GROUPS}
                        />
                      </div>
                    )}

                    {/* If Non-Teaching: No further selection or ID number */}
                    {staffType === 'Non-Teaching' && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>Non-Teaching Staff verified. No department or ID number required.</span>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Student: Department dropdown (UG & PG) + 7-digit Register Number */
                  <div className="space-y-3 p-3.5 rounded-2xl bg-[#F4F0E6]/80 dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                    {/* Department Dropdown with 2 sections: UG and PG */}
                    <div ref={departmentRef}>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                        <span>Department / Degree Course *</span>
                        <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">Select UG or PG</span>
                      </label>
                      <CustomDropdown
                        value={department}
                        onChange={(val) => {
                          setDepartment(val);
                          if (validationErrorField === 'department') setValidationErrorField(null);
                        }}
                        placeholder="-- Select Department --"
                        hasError={validationErrorField === 'department'}
                        groups={DEPARTMENT_GROUPS}
                      />
                    </div>

                    {/* 7-Digit Register Number (Appears after selecting department) */}
                    <div ref={rollNoRef}>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 flex items-center justify-between">
                        <span>7-Digit Register Number *</span>
                        {department && (
                          <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-mono font-bold">
                            {department} Student ID
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <Hash className="w-4 h-4 text-[#647369] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          name="reg_rollno_clean"
                          autoComplete="off"
                          maxLength={7}
                          value={rollNo}
                          onChange={(e) => {
                            setRollNo(e.target.value.replace(/\D/g, ''));
                            if (validationErrorField === 'rollNo') setValidationErrorField(null);
                          }}
                          placeholder={department === 'MCA' ? 'e.g. 2584204' : department === 'BCA' ? 'e.g. 2265840' : 'e.g. 2461042'}
                          className={`w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-mono font-bold rounded-xl bg-white dark:bg-[#122B24] border transition-all text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-[#176B50] ${
                            validationErrorField === 'rollNo'
                              ? 'border-rose-500 ring-2 ring-rose-500/30 animate-field-shake'
                              : 'border-[#E8E2D2] dark:border-[#244B3F]'
                          }`}
                        />
                      </div>
                      <p className="text-[10px] text-[#176B50] dark:text-[#C6E56B] mt-1 font-medium">
                        {department === 'MCA'
                          ? '💡 MCA format: 2-digit year + 84 + 3 roll digits (e.g. 2584204)'
                          : department === 'BCA'
                          ? '💡 BCA format: 2-digit year + 65 + 3 roll digits (e.g. 2265840)'
                          : '💡 St. Agnes 7-digit ID (format: YYXXXXX, e.g. 2461042)'}
                      </p>
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* --- LOGIN MODE (Email/Phone + Password) --- */
              <>
                {/* Universal Identifier Input */}
                <div>
                  <label htmlFor="login-identifier" className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 cursor-pointer">
                    Email Address or Mobile Phone
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      name="username"
                      type="text"
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      onInput={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter email or 10-digit mobile number"
                      className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] dark:focus:ring-[#C6E56B]"
                    />
                  </div>
                </div>

                {/* Password Input with Eye Icon and Forgot Password */}
                <div ref={loginPasswordRef}>
                  <label htmlFor="login-password" className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5 cursor-pointer">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (loginPasswordCriteriaError) setLoginPasswordCriteriaError(null);
                      }}
                      onInput={(e) => {
                        setPassword(e.target.value);
                        if (loginPasswordCriteriaError) setLoginPasswordCriteriaError(null);
                      }}
                      placeholder="Enter your password"
                      className={`w-full pl-10 pr-10 py-2.5 text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border transition-all text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/60 dark:placeholder-[#9BB2A6]/50 focus:outline-none focus:ring-2 focus:ring-[#176B50] dark:focus:ring-[#C6E56B] ${
                        loginPasswordCriteriaError
                          ? 'border-rose-500 ring-2 ring-rose-500/30'
                          : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647369] hover:text-[#176B50] dark:hover:text-[#C6E56B] cursor-pointer p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Red Missing Criteria Warning in Login Mode */}
                  {loginPasswordCriteriaError && (
                    <p className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>{loginPasswordCriteriaError}</span>
                    </p>
                  )}

                  {/* Forgot Password Action in Login Mode */}
                  <div className="flex justify-end pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotPasswordModal(true);
                        setResetError(null);
                        setResetPasswordCriteriaError(null);
                        setResetSuccess(false);
                        setResetIdentifier(identifier);
                      }}
                      className="text-xs font-extrabold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary-brand w-full py-3.5 px-4 rounded-[10px] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#C6E56B]" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <span>{isRegister ? 'Register & Create Account' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4 text-[#C6E56B]" />
                </>
              )}
            </button>
          </form>

          {/* Toggle Register / Login */}
          <div className="mt-3 sm:mt-3.5 text-center">
            <button
              type="button"
              onClick={() => {
                clearAllCredentialsFields();
                setIsRegister(!isRegister);
              }}
              className="text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer"
            >
              {isRegister
                ? 'Already have an account? Sign In'
                : "Don't have an account? Register as Student/Faculty"}
            </button>
          </div>
        </div>

        {/* Info footer */}
        <div className="mt-2 text-center text-[10px] sm:text-[11px] text-[#647369] dark:text-[#9BB2A6] font-semibold flex flex-wrap items-center justify-center gap-1.5 shrink-0">
          <span>St. Agnes College Campus Cafe • Express 4-Digit Pickup</span>
          <span>•</span>
          <button
            type="button"
            onClick={() => {
              if (window.caches) {
                caches.keys().then((names) => {
                  for (let name of names) caches.delete(name);
                });
              }
              window.location.reload(true);
            }}
            className="text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer font-extrabold"
            title="Reload latest version and clear stale browser cache"
          >
            v2.5 (Live Sync)
          </button>
        </div>
      </div>



      {/* Forgot Password Modal */}
      {showForgotPasswordModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative">
            <button
              type="button"
              onClick={() => setShowForgotPasswordModal(false)}
              className="absolute top-5 right-5 text-[#647369] hover:text-[#1B2420] dark:hover:text-white p-1 rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Lock className="w-6 h-6" />
            </div>

            <h2 className="text-xl font-black text-center text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
              Reset Your Password
            </h2>
            <p className="text-xs text-center text-[#647369] dark:text-[#9BB2A6] mt-1 mb-4 font-medium">
              Enter your registered Gmail address or 10-digit mobile number to set a new password.
            </p>

            {resetError && (
              <div className="mb-3 p-2 sm:p-2.5 rounded-xl bg-rose-500/10 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 font-semibold truncate">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <span className="truncate">{resetError}</span>
              </div>
            )}

            {resetSuccess ? (
              <div className="p-4 rounded-2xl bg-[#176B50]/15 border border-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] text-xs space-y-2 text-center animate-in zoom-in-95">
                <CheckCircle className="w-8 h-8 text-[#176B50] dark:text-[#C6E56B] mx-auto" />
                <div className="font-black text-sm">Password Reset Successful!</div>
                <p className="opacity-90">Your new password has been saved. You can now sign in with your updated credentials.</p>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPasswordModal(false);
                    setPassword(resetNewPassword);
                  }}
                  className="mt-2 w-full py-2.5 rounded-xl bg-[#176B50] text-[#FAF8F2] font-black text-xs hover:bg-[#1B7E5F] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1">
                    Registered Email or Mobile Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="e.g. yourname@gmail.com or 10-digit phone"
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showResetNewPassword ? 'text' : 'password'}
                      required
                      value={resetNewPassword}
                      onChange={(e) => {
                        const val = e.target.value;
                        setResetNewPassword(val);
                        if (resetPasswordCriteriaError) {
                          const msg = getPasswordMissingMessage(val);
                          setResetPasswordCriteriaError(msg);
                        }
                      }}
                      placeholder="Enter new password (min. 8 characters)"
                      className={`w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-[#176B50] ${
                        resetPasswordCriteriaError ? 'border-rose-500 ring-2 ring-rose-500/30' : 'border-[#E8E2D2] dark:border-[#244B3F]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetNewPassword(!showResetNewPassword)}
                      title={showResetNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647369] hover:text-[#176B50] cursor-pointer p-1"
                    >
                      {showResetNewPassword ? <EyeOff className="w-4 h-4 text-[#176B50]" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {resetPasswordCriteriaError && (
                    <p className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 animate-in fade-in">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>{resetPasswordCriteriaError}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showResetConfirmPassword ? 'text' : 'password'}
                      required
                      value={resetConfirmPassword}
                      onChange={(e) => setResetConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm font-medium rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetConfirmPassword(!showResetConfirmPassword)}
                      title={showResetConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#647369] hover:text-[#176B50] cursor-pointer p-1"
                    >
                      {showResetConfirmPassword ? <EyeOff className="w-4 h-4 text-[#176B50]" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isResetting}
                  className="w-full py-3 rounded-2xl font-black text-xs text-[#FAF8F2] bg-[#123B32] hover:bg-[#176B50] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isResetting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#C6E56B]" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <span>Confirm & Reset Password</span>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
