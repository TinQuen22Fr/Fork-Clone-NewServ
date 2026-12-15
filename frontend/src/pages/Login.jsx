/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

import React, { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import RouteRing from "@/components/RouteRing";
import sparks from "@/components/hub/sparks";
import { useAuth } from "@/context/AuthContext";
import fondLogin from "@/assets/login/fond-login.jpg";

export default function Login() {
  const { user, error, setError, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, _setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const dust = useMemo(() => sparks(9, 4.2), []);

  if (switching) {
    return <RouteRing />;
  }

  if (user && user !== false && user !== null) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const ok =
      mode === "login"
        ? await login(email, password)
        : await register(email, password, name);
    setLoading(false);
    if (ok) {
      setSwitching(true);
      await new Promise((r) => setTimeout(r, 1000));
      navigate("/");
    }
  };

  return (
    <div className="qf-theme qf-login">
      {/* Gauche : le visuel */}
      <section
        className="qf-login-visuel"
        style={{ backgroundImage: `url(${fondLogin})` }}
        data-testid="login-hero-image"
      >
        <p className="qf-login-accroche">
          <span className="qf-login-nom">Quentin</span>. Zero filters. Zero
          dollars. Pure raw intelligence at your fingertips.
        </p>
        <div className="qf-login-pied">
          <span className="qf-login-eclair">⚡</span>{" "}
          QUENTIN_UNCHAINED_ZERODOLLAR_FORGE
        </div>
      </section>

      {/* Droite : l'accès, halo et étincelles du bas du hub */}
      <section className="qf-login-acces">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {dust.map((s, i) => (
            <span key={i} className="qf-spark" style={s} />
          ))}
        </div>

        <div className="qf-login-bloc">
          <h1>Connexion</h1>
          <p className="qf-login-chapo">
            Identifiez-vous pour avoir accès à l&apos;outil de Vibe&nbsp;Coding et
            l&apos;ouvrir.
          </p>

          <form onSubmit={onSubmit}>
            {mode === "register" && (
              <div className="qf-login-champ">
                <label htmlFor="register-name-input">Nom</label>
                <input
                  id="register-name-input"
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="votre_alias"
                  data-testid="register-name-input"
                />
              </div>
            )}

            <div className="qf-login-champ">
              <label htmlFor="auth-email-input">Adresse e-mail</label>
              <input
                id="auth-email-input"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.fr"
                required
                data-testid="auth-email-input"
              />
            </div>

            <div className="qf-login-champ">
              <label htmlFor="auth-password-input">Mot de passe</label>
              <input
                id="auth-password-input"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                data-testid="auth-password-input"
              />
            </div>

            {error && (
              <div className="qf-login-erreur" data-testid="auth-error">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="qf-login-bouton"
              disabled={loading}
              data-testid="auth-submit-btn"
            >
              {loading ? "Connexion…" : "Se connecter"}
            </button>
          </form>

          <div className="qf-login-restreint">
            Accès restreint aux administrateurs
          </div>
        </div>
      </section>
    </div>
  );
}
