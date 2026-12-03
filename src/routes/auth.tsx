import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, Field, SubmitButton } from "@/components/AuthShell";
import { authErrorMessage, useLang } from "@/lib/i18n";
import { emailSchema, fullNameSchema, passwordSchema, safeRedirect } from "@/lib/account-rules";
import { authRedirectUrl } from "@/lib/auth-redirect";

type Mode = "signin" | "signup" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) =>
    z
      .object({
        mode: z.enum(["signin", "signup", "forgot"]).optional(),
        redirect: z.string().optional(),
      })
      .parse({
        mode: s["mode"],
        redirect: typeof s["redirect"] === "string" ? s["redirect"] : undefined,
      }),
  head: () => ({
    meta: [
      { title: "Connexion — Algorea Bazaar" },
      {
        name: "description",
        content: "Connectez-vous ou créez votre compte client Algorea Bazaar.",
      },
      { property: "og:title", content: "Connexion — Algorea Bazaar" },
      { property: "og:description", content: "Espace client Algorea Bazaar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

type Errs = Partial<Record<"email" | "password" | "full_name", string>>;

function AuthPage() {
  const { lang, setLang, t } = useLang();
  const a = t.auth;
  const search = Route.useSearch();
  const navigate = useNavigate();
  const mode: Mode = search.mode ?? "signin";
  const target = safeRedirect(search.redirect);

  const [errors, setErrors] = useState<Errs>({});
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setErrors({});
    setFormError("");
    setNotice("");
  }, [mode]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: target, replace: true });
    });
  }, [navigate, target]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "");
    const errs: Errs = {};
    if (!emailSchema.safeParse(v("email")).success) errs.email = a.errEmail;
    if (mode !== "forgot" && !passwordSchema.safeParse(v("password")).success)
      errs.password = a.errPassword;
    if (mode === "signup") {
      if (f.get("accept_terms") !== "on") {
        setFormError(a.errTerms);
        return;
      }
      const fullName = v("full_name").trim();
      if (!fullNameSchema.safeParse(fullName).success || fullName.split(/\s+/).length < 2)
        errs.full_name = a.errName;
    }
    setErrors(errs);
    setFormError("");
    setNotice("");
    if (Object.keys(errs).length) return;

    setBusy(true);
    const email = v("email").trim();
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: v("password"),
        });
        if (error) return setFormError(authErrorMessage(a, error));
        navigate({ to: target, replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password: v("password"),
          options: {
            emailRedirectTo: authRedirectUrl("/account"),
            data: {
              full_name: v("full_name").trim(),
              phone: v("phone").trim(),
              accepted_terms: true,
              terms_version: "2026-11-08-v5",
              terms_language: lang,
            },
          },
        });
        if (error) return setFormError(authErrorMessage(a, error));
        if (data.session) navigate({ to: "/account", replace: true });
        else {
          setVerificationEmail(email);
          setNotice(a.checkEmail);
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: authRedirectUrl("/reset-password"),
        });
        if (error && (error.status === 429 || error.code === "over_email_send_rate_limit"))
          return setFormError(a.errRate);
        setNotice(a.resetSent);
      }
    } catch {
      setFormError(a.errGeneric);
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    if (!verificationEmail || busy) return;
    setBusy(true);
    setFormError("");
    setNotice("");
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: verificationEmail,
        options: { emailRedirectTo: authRedirectUrl("/account") },
      });
      if (error) setFormError(authErrorMessage(a, error));
      else setNotice(a.verificationResent);
    } catch {
      setFormError(a.errGeneric);
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === "signup" ? a.signUpTitle : mode === "forgot" ? a.forgotTitle : a.signInTitle;
  const submit = mode === "signup" ? a.signUp : mode === "forgot" ? a.sendReset : a.signIn;

  return (
    <AuthShell
      lang={lang}
      setLang={setLang}
      title={title}
      topContent={
        mode === "signin" ? (
          <Link
            to="/auth"
            search={{ mode: "signup", redirect: search.redirect }}
            className="block w-full rounded-xl border-2 border-coral bg-coral/10 px-4 py-3 text-center text-lg font-extrabold text-coral shadow-sm transition-colors hover:bg-coral hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2"
          >
            {a.signUp}
          </Link>
        ) : undefined
      }
    >
      <form key={mode} onSubmit={onSubmit} noValidate className="space-y-4">
        {mode === "signup" && (
          <>
            <Field
              id="full_name"
              label={a.fullName}
              autoComplete="name"
              maxLength={120}
              error={errors.full_name}
            />
          </>
        )}
        <Field
          id="email"
          label={a.email}
          type="email"
          dir="ltr"
          autoComplete="email"
          maxLength={255}
          error={errors.email}
        />
        {mode !== "forgot" && (
          <Field
            id="password"
            label={a.password}
            type="password"
            dir="ltr"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            maxLength={72}
            error={errors.password}
          />
        )}
        {mode === "signup" && (
          <label
            htmlFor="accept_terms"
            className="flex items-start gap-2 text-sm leading-6 text-muted-foreground"
          >
            <input
              id="accept_terms"
              name="accept_terms"
              type="checkbox"
              aria-required="true"
              className="mt-1 size-4 shrink-0 accent-coral"
            />
            <span>
              {a.acceptTermsPrefix}{" "}
              <Link to="/terms" className="font-semibold text-coral underline underline-offset-2">
                {a.termsLink}
              </Link>
              .
            </span>
          </label>
        )}
        {formError && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {formError}
          </p>
        )}
        {notice && (
          <div role="status" className="space-y-3 rounded-lg bg-secondary p-3 text-sm">
            <p>{notice}</p>
            {mode === "signup" && verificationEmail && (
              <button
                type="button"
                onClick={() => void resendVerification()}
                disabled={busy}
                className="font-semibold text-coral underline underline-offset-2 disabled:opacity-60"
              >
                {busy ? a.loading : a.verificationResend}
              </button>
            )}
          </div>
        )}
        <SubmitButton busy={busy} label={submit} busyLabel={a.loading} />
      </form>

      <div className="mt-6 space-y-2 text-center text-sm">
        {mode === "signin" && (
          <p>
            <Link to="/auth" search={{ mode: "forgot" }} className="text-coral hover:underline">
              {a.forgot}
            </Link>
          </p>
        )}
        {mode !== "signin" && (
          <p>
            {a.haveAccount}{" "}
            <Link
              to="/auth"
              search={{ mode: "signin", redirect: search.redirect }}
              className="font-semibold text-coral hover:underline"
            >
              {a.signIn}
            </Link>
          </p>
        )}
      </div>
    </AuthShell>
  );
}
