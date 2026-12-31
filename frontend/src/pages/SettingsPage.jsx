import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Sun,
  Moon,
  Laptop,
  MapPin,
  MapPinOff,
  Info,
  HelpCircle,
  LogOut,
  ShieldCheck,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  Phone,
  Mail,
  Award,
  Trash2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getCampusGeofenceStatus } from '../utils/campusValidation';
import LogoutModal from '../components/LogoutModal';
import DeleteAccountModal from '../components/DeleteAccountModal';
import currentBuild from '../version.json';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, logout, deleteAccount } = useAuth();
  const { themeMode, setThemeMode } = useTheme();

  // Accordion expansion state: only ONE section open at a time (null = all collapsed)
  const [activeAccordion, setActiveAccordion] = useState(null);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showLocationWarningModal, setShowLocationWarningModal] = useState(false);

  // Location Access Preference (defaults to true)
  const [isLocationEnabled, setIsLocationEnabled] = useState(() => {
    return localStorage.getItem('campus_location_enabled') !== 'false';
  });

  const [geofenceInfo, setGeofenceInfo] = useState({
    isInside: true,
    distanceKm: '0.05',
    message: 'Verified within active campus 1 km zone',
  });

  // Help FAQ expansion state (inside help accordion)
  const [expandedFaq, setExpandedFaq] = useState(null);

  useEffect(() => {
    if (isLocationEnabled) {
      getCampusGeofenceStatus().then(setGeofenceInfo);
    }
  }, [isLocationEnabled]);

  // Toggle Accordion: opens clicked section and automatically collapses previously open section
  const handleToggleAccordion = (key) => {
    setActiveAccordion((prev) => (prev === key ? null : key));
  };

  // Safe Back Navigation
  const handleBackNavigation = () => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate('/menu');
    }
  };

  // Toggle Location Handler
  const handleToggleLocationClick = () => {
    if (isLocationEnabled) {
      setShowLocationWarningModal(true);
    } else {
      setIsLocationEnabled(true);
      localStorage.setItem('campus_location_enabled', 'true');
      localStorage.setItem('campus_location_granted', 'true');
      window.dispatchEvent(new CustomEvent('campus_location_toggle', { detail: { enabled: true } }));
      getCampusGeofenceStatus().then(setGeofenceInfo);
    }
  };

  const handleConfirmTurnOffLocation = () => {
    setIsLocationEnabled(false);
    localStorage.setItem('campus_location_enabled', 'false');
    setShowLocationWarningModal(false);
    window.dispatchEvent(new CustomEvent('campus_location_toggle', { detail: { enabled: false } }));
  };

  const handleConfirmLogout = () => {
    setShowLogoutModal(false);
    logout();
    navigate('/login');
  };

  const handleConfirmDeleteAccount = async (password) => {
    await deleteAccount(password);
    setShowDeleteModal(false);
    try {
      sessionStorage.setItem('campus_cafe_account_deleted_notice', 'true');
    } catch {}
    navigate('/login');
  };

  const cleanUserBadge = (typeStr) => {
    if (!typeStr) return 'Active Member';
    return typeStr.replace(/\s*\(([A-Za-z0-9_-]+)\)\s*$/, (full, id) => {
      const before = typeStr.slice(0, typeStr.lastIndexOf(full));
      return before.includes(id) ? '' : full;
    }).trim();
  };

  const appearanceOptions = [
    {
      id: 'light',
      label: 'Day Mode',
      desc: 'Light theme',
      icon: Sun,
    },
    {
      id: 'dark',
      label: 'Night Mode',
      desc: 'Dark theme',
      icon: Moon,
    },
    {
      id: 'system',
      label: 'System',
      desc: 'Device default',
      icon: Laptop,
    },
  ];

  const faqs = [
    {
      id: 'pickup_express',
      q: 'How does Pickup Express & 4-Digit OTP work?',
      a: 'Browse the menu of any campus food court or cafe and pre-order your favorite meal. Upon payment (via instant UPI or Cash on Pickup), you receive a secure 4-digit pickup code. Walk up to the express counter, present your code, and receive your hot meal without waiting in the physical queue.',
    },
    {
      id: 'timings',
      q: 'What are the official cafe operating hours?',
      a: 'Campus food outlets operate Monday through Friday from 8:00 AM to 5:00 PM, and on Saturdays from 8:00 AM to 2:00 PM. Cafes remain closed on Sundays due to the weekly college holiday.',
    },
    {
      id: 'geofence',
      q: 'Why does the app require a 1 km location radius?',
      a: 'The system is built for college students and staff across campuses. A 1 km radius boundary around the campus enables users who are approaching the campus to place orders on the way, ensuring food is hot and packed the moment they arrive.',
    },
    {
      id: 'bulk_orders',
      q: 'How do Institutional Bulk Orders & GST Invoices work?',
      a: 'Academic departments, faculty seminars, and student fests can place bulk orders (30 to 500 units) at least 1 day in advance. Once marked complete by the cafe owner, an official GST Tax Invoice containing the registered cafe seal is automatically generated for college management reimbursement.',
    },
    {
      id: 'update_details',
      q: 'Need to update your registered department, course, or contact details?',
      a: 'If you transitioned to a new semester, department, or updated your mobile number, simply reach out to your college cafe administrator or campus IT coordinator to update your institutional profile.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg text-[#1B2420] dark:text-[#FAF8F2] py-4 sm:py-6 px-3 sm:px-4 transition-colors duration-300">
      <div className="max-w-lg mx-auto space-y-3 pb-24 sm:pb-12">
        {/* Top Header Bar: Clean & Native Mobile App Standard */}
        <div className="flex items-center justify-between gap-3 px-1">
          <button
            type="button"
            onClick={handleBackNavigation}
            aria-label="Back to previous page"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer shadow-2xs active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <h1 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
            Settings & Profile
          </h1>

          <div className="w-14"></div> {/* Balance spacer */}
        </div>

        {/* ACCORDION SETTINGS LIST CONTAINER */}
        <div className="space-y-2">
          {/* 1. USER PROFILE IDENTITY ACCORDION */}
          {user && (
            <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-2xl shadow-2xs overflow-hidden transition-all">
              <button
                type="button"
                onClick={() => handleToggleAccordion('profile')}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-sm font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">
                      Profile & Identity
                    </h2>
                    <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] truncate">
                      {user.name} • {cleanUserBadge(user.userType || user.studentClass)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#176B50]/10 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B]">
                    Active
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                      activeAccordion === 'profile' ? 'rotate-90 text-[#176B50] dark:text-[#C6E56B]' : ''
                    }`}
                  />
                </div>
              </button>

              {activeAccordion === 'profile' && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60 space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center gap-3">
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.name}
                        className="w-12 h-12 rounded-xl object-cover ring-2 ring-[#176B50]/30 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#176B50] text-white font-black text-base flex items-center justify-center shrink-0 shadow-2xs">
                        {user.name?.charAt(0) || 'U'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
                          {user.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1 truncate">
                        <Mail className="w-3 h-3 shrink-0 text-[#176B50] dark:text-[#C6E56B]" />
                        <span>{user.email || user.username}</span>
                      </p>
                      {user.phone && (
                        <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1">
                          <Phone className="w-3 h-3 shrink-0 text-[#176B50] dark:text-[#C6E56B]" />
                          <span>{user.phone}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[#F4F0E6] dark:bg-[#0D211B] border border-[#E8E2D2]/80 dark:border-[#244B3F]/80 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[9.5px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6] block">
                        College Designation
                      </span>
                      <span className="text-[11.5px] font-bold text-[#176B50] dark:text-[#C6E56B] break-words">
                        {user.role === 'ADMIN'
                          ? '🛡️ Campus Administrator'
                          : user.role === 'OWNER'
                          ? '👨‍🍳 Cafe Owner & Counter Manager'
                          : `🎓 ${cleanUserBadge(user.userType || user.studentClass)}`}
                      </span>
                    </div>
                    <Award className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                  </div>

                  {/* Account Deletion (tucked inside Profile & Identity) */}
                  <div className="pt-2 border-t border-[#E8E2D2]/70 dark:border-[#244B3F]/70 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 block">
                          Delete Account
                        </span>
                        <span className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6] leading-snug block">
                          30-day recovery grace period before permanent removal.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDeleteModal(true)}
                        className="px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        <span>Delete Account</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. APP APPEARANCE ACCORDION */}
          <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-2xl shadow-2xs overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => handleToggleAccordion('appearance')}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
                  <Sun className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">
                    App Appearance
                  </h2>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] truncate">
                    Light, Dark, or System mode
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#176B50]/10 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B]">
                  {themeMode === 'light' ? 'Day Mode' : themeMode === 'dark' ? 'Night Mode' : 'System Default'}
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                    activeAccordion === 'appearance' ? 'rotate-90 text-[#176B50] dark:text-[#C6E56B]' : ''
                  }`}
                />
              </div>
            </button>

            {activeAccordion === 'appearance' && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60 space-y-2.5 animate-in fade-in duration-200">
                <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                  Select your display preference. Set to Day Mode (Light) by default.
                </p>

                {/* Sleek Horizontal Segmented Pill Selector (Compact App Store Standard) */}
                <div className="grid grid-cols-3 gap-2">
                  {appearanceOptions.map((opt) => {
                    const Icon = opt.icon;
                    const isSelected = themeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setThemeMode(opt.id)}
                        className={`py-2 px-2 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1 border ${
                          isSelected
                            ? 'bg-[#176B50] text-[#FAF8F2] border-[#176B50] shadow-2xs font-bold'
                            : 'bg-[#FAF8F2] dark:bg-[#0D211B] text-[#1B2420] dark:text-[#FAF8F2] border-[#E8E2D2] dark:border-[#244B3F] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F]'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-[#C6E56B]' : 'text-[#647369] dark:text-[#9BB2A6]'}`} />
                        <span className="text-[11px] font-bold leading-tight">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. LOCATION & CAMPUS GEOFENCE ACCORDION */}
          <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-2xl shadow-2xs overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => handleToggleAccordion('location')}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
                  {isLocationEnabled ? (
                    <MapPin className="w-4 h-4" />
                  ) : (
                    <MapPinOff className="w-4 h-4 text-rose-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">
                    Campus Geofence (1 km)
                  </h2>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] truncate">
                    {isLocationEnabled ? 'Orders allowed within 1 km' : 'Location turned off'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isLocationEnabled
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                  }`}
                >
                  {isLocationEnabled ? 'ON' : 'OFF'}
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                    activeAccordion === 'location' ? 'rotate-90 text-[#176B50] dark:text-[#C6E56B]' : ''
                  }`}
                />
              </div>
            </button>

            {activeAccordion === 'location' && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60 space-y-3 animate-in fade-in duration-200">
                {/* Compact Switch Row */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                  <div className="min-w-0 pr-2">
                    <span className="text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] block">
                      Location Verification
                    </span>
                    <span className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6]">
                      {isLocationEnabled ? 'Verified within college boundary' : 'Turned off manually'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleLocationClick}
                    aria-label="Toggle location"
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      isLocationEnabled ? 'bg-[#176B50]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                        isLocationEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Status Readout Pill */}
                <div
                  className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                    isLocationEnabled
                      ? 'bg-[#176B50]/8 dark:bg-[#176B50]/15 border-[#176B50]/25 text-[#123B32] dark:text-[#C6E56B]'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Active Campus Perimeter</span>
                    </span>
                    <span className="text-[9.5px] uppercase font-black px-1.5 py-0.5 rounded-md bg-white/70 dark:bg-black/30">
                      1 km Zone
                    </span>
                  </div>
                  <p className="text-[10.5px] leading-tight font-medium">
                    {isLocationEnabled
                      ? geofenceInfo.message || 'GPS verified: Within 1 km radius to pre-order food.'
                      : 'Location is turned off. Nearby cafes are hidden until location is re-enabled.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 4. APPLICATION INFORMATION ACCORDION */}
          <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-2xl shadow-2xs overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => handleToggleAccordion('info')}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">
                    Application Information
                  </h2>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] truncate">
                    Build, version, and platform
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#176B50]/10 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B]">
                  v2.4.0
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                    activeAccordion === 'info' ? 'rotate-90 text-[#176B50] dark:text-[#C6E56B]' : ''
                  }`}
                />
              </div>
            </button>

            {activeAccordion === 'info' && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60 space-y-3 text-[11.5px] animate-in fade-in duration-200">
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-black border border-white/10 shadow-md">
                  <img src="/logo.png" alt="Campus Cafe Official Logo" className="w-13 h-13 object-contain shrink-0" />
                  <div>
                    <h3 className="text-sm font-black text-white">Campus Cafe</h3>
                    <p className="text-[10.5px] text-[#C6E56B] font-bold">Multi-Campus Ordering Platform</p>
                    <span className="text-[9.5px] text-white/60 font-mono">Official Campus Release</span>
                  </div>
                </div>

                <div className="divide-y divide-[#E8E2D2]/60 dark:divide-[#244B3F]/60">
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-[#647369] dark:text-[#9BB2A6]">App Name</span>
                    <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">Campus Cafe</span>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-[#647369] dark:text-[#9BB2A6]">Release Version</span>
                    <span className="font-mono font-bold text-[#176B50] dark:text-[#C6E56B]">
                      v2.4.0 (Production)
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-[#647369] dark:text-[#9BB2A6]">Build Identifier</span>
                    <span className="font-mono text-[10.5px] text-slate-600 dark:text-slate-300">
                      {currentBuild?.buildId || 'CCS-20261129-131331'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-[#647369] dark:text-[#9BB2A6]">Platform</span>
                    <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                      Progressive Web App (PWA)
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 5. HELP, GUIDELINES & FAQS ACCORDION */}
          <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-2xl shadow-2xs overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => handleToggleAccordion('help')}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">
                    Help, Guidelines & FAQs
                  </h2>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] truncate">
                    Food ordering, timings & support
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#176B50]/10 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B]">
                  5 Topics
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                    activeAccordion === 'help' ? 'rotate-90 text-[#176B50] dark:text-[#C6E56B]' : ''
                  }`}
                />
              </div>
            </button>

            {activeAccordion === 'help' && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60 space-y-2 animate-in fade-in duration-200">
                <div className="space-y-1.5">
                  {faqs.map((faq) => {
                    const isFaqOpen = expandedFaq === faq.id;
                    return (
                      <div
                        key={faq.id}
                        className="rounded-xl border border-[#E8E2D2]/80 dark:border-[#244B3F]/80 bg-[#FAF8F2] dark:bg-[#0D211B] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedFaq(isFaqOpen ? null : faq.id)}
                          className="w-full p-2.5 text-left flex items-center justify-between gap-2 text-[11px] font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors cursor-pointer"
                        >
                          <span>{faq.q}</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B] shrink-0 transition-transform duration-200 ${
                              isFaqOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isFaqOpen && (
                          <div className="px-2.5 pb-2.5 pt-1 text-[10.5px] text-[#647369] dark:text-[#9BB2A6] leading-relaxed border-t border-[#E8E2D2]/50 dark:border-[#244B3F]/50 font-medium">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-2.5 rounded-xl bg-[#F4F0E6] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[10.5px] space-y-0.5">
                  <p className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                    Need to update your details or report an issue?
                  </p>
                  <p className="text-[#647369] dark:text-[#9BB2A6] leading-tight font-medium">
                    Kindly request corrections directly in this chat or inform the college IT desk.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 6. HIGHLIGHTED LOGOUT OPTION (Last Option in Settings) */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              className="w-full p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100/90 dark:hover:bg-rose-950/60 border-2 border-rose-300 dark:border-rose-800/70 shadow-sm flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0 text-left">
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <LogOut className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-black text-rose-800 dark:text-rose-300 truncate">
                    Log Out
                  </h2>
                  <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 font-medium truncate">
                    Sign out of your account on this device
                  </p>
                </div>
              </div>

              <span className="px-3.5 py-2 rounded-xl bg-rose-600 group-hover:bg-rose-700 text-white text-xs font-black shadow-xs shrink-0 flex items-center gap-1.5">
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Logout Confirmation Modal */}
      <LogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={handleConfirmLogout}
      />

      {/* Interactive Account Deletion Confirmation Modal */}
      <DeleteAccountModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleConfirmDeleteAccount}
      />

      {/* Interactive Location Turn-Off Warning Dialog */}
      {showLocationWarningModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-5 space-y-4 animate-scale text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 flex items-center justify-center mx-auto shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
                Turn Off Location Access?
              </h3>
              <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
                Turning off location will disable access to all nearby campus cafes. You will not be able to view menus or place orders until location is re-enabled.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowLocationWarningModal(false)}
                className="w-full py-2.5 px-3 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer shadow-2xs"
              >
                Keep On
              </button>

              <button
                type="button"
                onClick={handleConfirmTurnOffLocation}
                className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-md shadow-amber-600/25 transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Turn Off</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
