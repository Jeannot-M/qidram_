"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { login, type LoginState } from "@/app/admin/actions";

export default function AdminLogin() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [show, setShow] = useState(false);
  return (
    <div className="login">
      <form action={action} className="login__card">
        <span className="login__mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
            <path
              d="M5.2 3.6c0-.72.78-1.17 1.4-.81l6.4 3.7a.93.93 0 0 1 0 1.62l-6.4 3.7a.93.93 0 0 1-1.4-.81V3.6Z"
              fill="currentColor"
            />
          </svg>
        </span>
        <h1 className="login__title">Espace privé</h1>
        <p className="login__sub">Réservé à l’équipe Qidram.</p>

        <label className="login__label" htmlFor="password">
          Mot de passe
        </label>
        <div className="login__field">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            autoFocus
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "login-error" : undefined}
          />
          <button type="button" className="login__eye" onClick={() => setShow((v) => !v)} aria-pressed={show}>
            {show ? "Masquer" : "Afficher"}
          </button>
        </div>
        {state.error && (
          <p id="login-error" className="login__error" role="alert">
            {state.error}
          </p>
        )}

        <button className="login__btn" disabled={pending}>
          {pending ? "Connexion…" : "Se connecter"}
        </button>
      </form>
      <Link href="/" className="login__back">
        ← Retour au site
      </Link>
    </div>
  );
}
