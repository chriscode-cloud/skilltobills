import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  User,
  Shield,
  Bell,
  Download,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  CreditCard,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { AuthUser, setStoredUser } from "../../lib/auth";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { usePageMeta } from "../../hooks/usePageMeta";
import { useTheme } from "../../hooks/useTheme";
import { useMembership } from "../../hooks/useMembership";
import { formatCurrencyAmount } from "../../lib/membership";

interface SettingsPagesProps {
  currentUser: AuthUser;
}

export const SettingsPages: React.FC<SettingsPagesProps> = ({ currentUser }) => {
  const location = useLocation();
  const { isDark, setTheme } = useTheme();
  const { isPremium, isLifetime, membership, premiumPlan } = useMembership();

  const isProfile = location.pathname.endsWith("/profile") || location.pathname === "/settings";
  const isAccount = location.pathname.endsWith("/account");
  const isNotifications = location.pathname.endsWith("/notifications");

  usePageMeta("Student Settings", "Manage your profile, account preferences, and notification settings.", {
    noIndex: true,
  });

  // Profile Form State
  const [name, setName] = useState(currentUser.name || "");
  const [username, setUsername] = useState(currentUser.username || "");
  const [bio, setBio] = useState(currentUser.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatar || "");
  const [links, setLinks] = useState<Record<string, string>>(currentUser.links || {});
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState("");

  // Account State
  const [deletionReason, setDeletionReason] = useState("");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletionSubmitted, setDeletionSubmitted] = useState(false);
  const [exportingData, setExportingData] = useState(false);

  // Notification State
  const [emailNotifications, setEmailNotifications] = useState(
    currentUser.emailNotifications !== false
  );
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [notificationSuccess, setNotificationSuccess] = useState(false);

  const isSafeHttpUrl = (value: string): boolean => {
    const trimmed = value.trim();
    if (!trimmed) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  };

  // Save Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");
    setProfileSuccess(false);

    if (username.trim()) {
      const cleanUsername = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
        setProfileError("Username must be between 3 and 20 characters and contain only letters, numbers, and underscores.");
        return;
      }
    }

    if (!isSafeHttpUrl(avatarUrl)) {
      setProfileError("Avatar Image URL must be a valid https:// or http:// URL.");
      return;
    }
    if ((links.youtube && !isSafeHttpUrl(links.youtube)) || (links.twitter && !isSafeHttpUrl(links.twitter))) {
      setProfileError("Creator links must be valid https:// or http:// URLs.");
      return;
    }

    const sanitizedLinks: Record<string, string> = {};
    if (links.youtube?.trim()) sanitizedLinks.youtube = links.youtube.trim();
    if (links.twitter?.trim()) sanitizedLinks.twitter = links.twitter.trim();

    setSavingProfile(true);

    try {
      const updatedUser: AuthUser = {
        ...currentUser,
        name: name.trim() || currentUser.name,
        username: username.trim() ? username.trim().toLowerCase() : undefined,
        bio: bio.trim(),
        avatar: avatarUrl.trim(),
        links: sanitizedLinks,
      };

      setStoredUser(updatedUser);

      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase
          .from("profiles")
          .update({
            name: name.trim(),
            username: username.trim() ? username.trim().toLowerCase() : null,
            bio: bio.trim(),
            avatar_url: avatarUrl.trim(),
            links: sanitizedLinks,
          })
          .eq("id", currentUser.id);

        if (error) {
          if (error.code === "23505") {
            throw new Error("This username is already taken by another creator.");
          }
          throw error;
        }
      }

      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err: any) {
      setProfileError(err?.message || "Failed to save profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  // Data Export
  const handleExportData = async () => {
    setExportingData(true);
    try {
      let exportPayload: any = {
        user: currentUser,
        exportedAt: new Date().toISOString(),
      };

      if (isSupabaseConfigured && supabase) {
        const [progressRes, enrollmentsRes] = await Promise.all([
          supabase.from("user_progress").select("*").eq("user_id", currentUser.id),
          supabase.from("enrollments").select("*").eq("user_id", currentUser.id),
        ]);

        exportPayload.completedLessons = progressRes.data || [];
        exportPayload.enrollments = enrollmentsRes.data || [];
      }

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pathivo-account-data-${currentUser.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.warn("Export failed:", err);
    } finally {
      setExportingData(false);
    }
  };

  // Request Deletion
  const handleSubmitDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletionReason.trim()) return;

    try {
      if (isSupabaseConfigured && supabase) {
        await supabase.from("deletion_requests").insert({
          user_id: currentUser.id,
          email: currentUser.email,
          reason: deletionReason.trim(),
          status: "pending",
        });
      }
      setDeletionSubmitted(true);
      setShowDeleteModal(false);
    } catch (err) {
      console.warn("Deletion request failed:", err);
      setDeletionSubmitted(true);
      setShowDeleteModal(false);
    }
  };

  // Toggle Email Notifications
  const handleToggleNotifications = async (val: boolean) => {
    setEmailNotifications(val);
    setSavingNotifications(true);

    try {
      const updatedUser: AuthUser = {
        ...currentUser,
        emailNotifications: val,
      };
      setStoredUser(updatedUser);

      if (isSupabaseConfigured && supabase) {
        await supabase
          .from("profiles")
          .update({ email_notifications: val })
          .eq("id", currentUser.id);
      }

      setNotificationSuccess(true);
      setTimeout(() => setNotificationSuccess(false), 2500);
    } catch {
      // offline
    } finally {
      setSavingNotifications(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-7 animate-fade-in">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 dark:text-white tracking-tight">
          Settings &amp; Preferences
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 mt-1">
          Manage your creator profile, appearance, account export, and notification delivery.
        </p>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-zinc-800 gap-2">
        <Link
          to="/settings/profile"
          className={`pb-3 px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
            isProfile
              ? "border-slate-950 dark:border-[#D4F636] text-slate-950 dark:text-[#D4F636]"
              : "border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <User className="w-4 h-4" />
          <span>Profile</span>
        </Link>

        <Link
          to="/settings/account"
          className={`pb-3 px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
            isAccount
              ? "border-slate-950 dark:border-[#D4F636] text-slate-950 dark:text-[#D4F636]"
              : "border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Account &amp; Data</span>
        </Link>

        <Link
          to="/settings/notifications"
          className={`pb-3 px-4 text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 cursor-pointer whitespace-nowrap shrink-0 ${
            isNotifications
              ? "border-slate-950 dark:border-[#D4F636] text-slate-950 dark:text-[#D4F636]"
              : "border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Notifications</span>
        </Link>
      </div>

      {/* 1. Profile Tab */}
      {isProfile && (
        <div className="space-y-6">
          {/* Appearance Switch Card */}
          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
            <div>
              <h2 className="text-base font-bold text-slate-950 dark:text-white">Workspace Appearance</h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                Switch between bright daytime mode and low-glare dark mode across the learning academy.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 rounded-xl shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  !isDark
                    ? "bg-white text-slate-950 shadow-2xs"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isDark
                    ? "bg-[#D4F636] text-black shadow-2xs"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-6 transition-colors">
              <h2 className="text-lg font-bold text-slate-950 dark:text-white">Public Profile Information</h2>

              {profileSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Profile updated successfully.</span>
                </div>
              )}

              {profileError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>{profileError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Morgan"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-950 dark:text-white text-xs sm:text-sm outline-none focus:border-slate-500 dark:focus:border-[#D4F636] focus:bg-white dark:focus:bg-zinc-900 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    Username (unique handle)
                  </label>
                  <div className="flex items-center rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 px-3.5 py-2.5 focus-within:border-slate-500 dark:focus-within:border-[#D4F636] focus-within:bg-white dark:focus-within:bg-zinc-900 transition-colors">
                    <span className="text-slate-400 dark:text-zinc-500 text-xs mr-1 font-mono">@</span>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="alex_creator"
                      className="w-full bg-transparent text-slate-950 dark:text-white text-xs sm:text-sm outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Avatar Image URL
                </label>
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-950 dark:text-white text-xs sm:text-sm outline-none focus:border-slate-500 dark:focus:border-[#D4F636] focus:bg-white dark:focus:bg-zinc-900 transition-colors font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Bio &amp; Creator Focus
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Short-form video editor specializing in podcasts and stream repurposing..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-950 dark:text-white text-xs sm:text-sm outline-none focus:border-slate-500 dark:focus:border-[#D4F636] focus:bg-white dark:focus:bg-zinc-900 transition-colors resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-2">
                  External Creator Links
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="url"
                    placeholder="YouTube URL"
                    value={links.youtube || ""}
                    onChange={(e) => setLinks({ ...links, youtube: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-950 dark:text-white text-xs sm:text-sm outline-none focus:border-slate-500 dark:focus:border-[#D4F636] focus:bg-white dark:focus:bg-zinc-900 transition-colors"
                  />
                  <input
                    type="url"
                    placeholder="Twitter / X URL"
                    value={links.twitter || ""}
                    onChange={(e) => setLinks({ ...links, twitter: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-950 dark:text-white text-xs sm:text-sm outline-none focus:border-slate-500 dark:focus:border-[#D4F636] focus:bg-white dark:focus:bg-zinc-900 transition-colors"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="py-2.5 px-5 rounded-xl bg-[#09090B] hover:bg-zinc-800 dark:bg-[#D4F636] dark:hover:bg-[#c3e626] text-white dark:text-black font-semibold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingProfile ? "Saving Profile..." : "Save Changes"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 2. Account & Data Tab */}
      {isAccount && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-4">
            <h2 className="text-lg font-bold text-slate-950 dark:text-white">Account Details</h2>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
              <span className="text-xs text-slate-500 dark:text-zinc-400 block mb-1">Email Address</span>
              <span className="text-sm font-bold text-slate-950 dark:text-white font-mono">{currentUser.email}</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
              <span className="text-xs text-slate-500 dark:text-zinc-400 block mb-1">Role &amp; Permissions</span>
              <span className="text-xs font-mono font-bold text-slate-900 dark:text-[#D4F636]">
                {currentUser.role?.toUpperCase() || "STUDENT"}
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-slate-700 dark:text-[#D4F636]" />
                  <span>Membership &amp; Billing</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                  {isPremium
                    ? "Your Lifetime Premium membership is active across all devices with zero recurring fees."
                    : `Currently on Free Starter. Upgrade once for ${formatCurrencyAmount(
                        premiumPlan.priceAmount,
                        premiumPlan.currency
                      )} to keep Lifetime Premium forever.`}
                </p>
              </div>

              <Link
                to="/upgrade"
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  isPremium
                    ? "bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-900 dark:text-white"
                    : "bg-[#D4F636] hover:bg-[#c2e42b] text-black"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isPremium ? "View Membership" : "Upgrade to Lifetime"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                <span className="text-xs text-slate-500 dark:text-zinc-400 block mb-1">Current Plan</span>
                <span className="text-sm font-bold text-slate-950 dark:text-white">
                  {isPremium ? (isLifetime ? "Lifetime Premium" : "Premium") : "Free Starter"}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                <span className="text-xs text-slate-500 dark:text-zinc-400 block mb-1">Billing Model</span>
                <span className="text-sm font-bold text-slate-950 dark:text-white">
                  {isPremium
                    ? membership?.activatedAt
                      ? `Lifetime · Activated ${new Date(membership.activatedAt).toLocaleDateString()}`
                      : "One-Time Lifetime · Never Expires"
                    : "No subscription · $0"}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-4">
            <h2 className="text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Download className="w-5 h-5 text-slate-700 dark:text-[#D4F636]" />
              <span>Export Account Data (GDPR / Privacy Compliance)</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              Download a complete JSON export of your student profile, completed lesson records, and course enrollments.
            </p>
            <button
              type="button"
              onClick={handleExportData}
              disabled={exportingData}
              className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-900 dark:text-white font-semibold text-xs flex items-center gap-2 border border-slate-200 dark:border-zinc-700 cursor-pointer"
            >
              {exportingData ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{exportingData ? "Preparing Export..." : "Download My Data (JSON)"}</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#131317] border border-rose-200 dark:border-rose-900/50 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-4">
            <h2 className="text-lg font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <Trash2 className="w-5 h-5" />
              <span>Request Account Deletion</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              To request complete deletion of your account and all associated lesson records, submit a deletion request below. An administrator will verify and process the purge.
            </p>

            {deletionSubmitted ? (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs">
                Your deletion request has been submitted. Our team will process your request within 7 business days.
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                className="py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold text-xs border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
              >
                Request Account Deletion
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Notifications Tab */}
      {isNotifications && (
        <div className="bg-white dark:bg-[#131317] border border-slate-200/80 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-2xs space-y-6">
          <h2 className="text-lg font-bold text-slate-950 dark:text-white">Email Preferences</h2>

          {notificationSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Notification preferences saved.</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
            <div>
              <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">Curriculum &amp; Platform Updates</p>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                Receive emails when new lessons, tool guides, and exercises are released.
              </p>
            </div>
            <input
              type="checkbox"
              checked={emailNotifications}
              disabled={savingNotifications}
              onChange={(e) => handleToggleNotifications(e.target.checked)}
              className="w-5 h-5 rounded border-slate-300 dark:border-zinc-700 text-slate-950 dark:text-[#D4F636] focus:ring-slate-500 cursor-pointer shrink-0"
            />
          </div>
        </div>
      )}

      {/* Deletion Confirmation Dialog */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#131317] border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-950 dark:text-white">Confirm Account Deletion Request</h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              Please tell us why you are requesting account deletion. All progress and enrollments will be permanently purged once confirmed.
            </p>
            <form onSubmit={handleSubmitDeletion} className="space-y-4">
              <textarea
                required
                rows={3}
                value={deletionReason}
                onChange={(e) => setDeletionReason(e.target.value)}
                placeholder="Reason for deletion..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-950 dark:text-white text-xs outline-none focus:border-rose-400 resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
