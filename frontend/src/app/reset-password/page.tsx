"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Lock, CheckCircle, ArrowLeft } from "lucide-react";
import { PageContainer } from "../../components/ui/PageContainer";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { InputField } from "../../components/ui/InputField";
import { authApi } from "../../lib/api";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const validate = () => {
    const next: Record<string, string> = {};
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      next.password = "Password must be at least 8 characters and include at least one letter and one number.";
    }
    if (password !== confirm) {
      next.confirm = "Passwords do not match.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (!token) {
      setErrors({ form: "Reset link is invalid or has expired." });
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({ token, password });
      setSuccess(true);
      setTimeout(() => router.replace("/demo"), 2000);
    } catch (err: unknown) {
      setErrors({ form: err instanceof Error ? err.message : "Reset link is invalid or has expired." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer maxWidth="sm">
      <Card padding="lg" className="mt-8 mb-12 animate-fadeUp">
        <div className="w-16 h-16 bg-gradient-to-br from-accent to-primary rounded-2xl flex items-center justify-center mx-auto shadow-md">
          <Lock className="text-white" size={30} />
        </div>

        <h1 className="font-display text-2xl text-primary font-bold text-center mt-4">
          Set New Password
        </h1>
        <p className="text-secondary text-sm text-center mt-1 leading-relaxed">
          Enter a new password for your account.
        </p>

        {success ? (
          <div className="mt-6 text-center space-y-4">
            <div className="bg-success/10 border border-success/20 rounded-xl px-4 py-4 text-success text-sm font-medium flex items-center justify-center gap-2">
              <CheckCircle size={18} />
              <span>Password updated. Redirecting to login…</span>
            </div>
            <Link
              href="/demo"
              className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline font-medium"
            >
              <ArrowLeft size={14} />
              Go to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {errors.form && (
              <div className="bg-danger/10 border border-danger/20 rounded-xl px-4 py-3 text-danger text-sm font-medium">
                {errors.form}
              </div>
            )}

            <InputField
              label="New Password"
              type="password"
              placeholder="Min 8 chars, one letter & one number"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrors((p) => ({ ...p, password: "", form: "" })); }}
              error={errors.password}
              leftIcon={<Lock size={16} />}
              required
            />

            <InputField
              label="Confirm Password"
              type="password"
              placeholder="Re-enter your new password"
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setErrors((p) => ({ ...p, confirm: "", form: "" })); }}
              error={errors.confirm}
              leftIcon={<Lock size={16} />}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full mt-2"
              loading={loading}
            >
              Reset Password
            </Button>

            <div className="text-center pt-2">
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline font-medium"
              >
                <ArrowLeft size={14} />
                Back to login
              </Link>
            </div>
          </form>
        )}
      </Card>
    </PageContainer>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <PageContainer maxWidth="sm">
          <Card padding="lg" className="mt-8 mb-12 text-center text-secondary text-sm">
            Loading…
          </Card>
        </PageContainer>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
