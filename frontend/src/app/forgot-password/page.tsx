"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, ArrowLeft, CheckCircle } from "lucide-react";
import { PageContainer } from "../../components/ui/PageContainer";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { InputField } from "../../components/ui/InputField";
import { authApi } from "../../lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [submittedMsg, setSubmittedMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    setError("");
    setFormError("");
    setLoading(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setSubmittedMsg(res.message || "If an account exists, a reset link has been sent.");
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer maxWidth="sm">
      <Card padding="lg" className="mt-8 mb-12 animate-fadeUp">
        <div className="w-16 h-16 bg-gradient-to-br from-accent to-primary rounded-2xl flex items-center justify-center mx-auto shadow-md">
          <Mail className="text-white" size={30} />
        </div>

        <h1 className="font-display text-2xl text-primary font-bold text-center mt-4">
          Forgot Password?
        </h1>
        <p className="text-secondary text-sm text-center mt-1 leading-relaxed">
          Enter your account email and we&apos;ll send a reset link.
        </p>

        {submittedMsg ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="bg-success/10 border border-success/20 rounded-xl px-4 py-4 text-success text-sm font-medium flex items-start gap-2 text-left">
              <CheckCircle className="shrink-0 mt-0.5" size={18} />
              <span>{submittedMsg}</span>
            </div>
            <Link
              href="/demo"
              className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline font-medium"
            >
              <ArrowLeft size={14} />
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {formError && (
              <div className="bg-danger/10 border border-danger/20 rounded-xl px-4 py-3 text-danger text-sm font-medium">
                {formError}
              </div>
            )}

            <InputField
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              error={error}
              leftIcon={<Mail size={16} />}
              required
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full mt-2"
              loading={loading}
            >
              Send Reset Link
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
