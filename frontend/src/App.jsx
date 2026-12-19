/*
 * Quentin Unchained Forge — Copyright (C) 2026 Quentin Dumont
 *
 * Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le
 * modifier selon les termes de la GNU General Public License telle que publiée
 * par la Free Software Foundation, soit la version 3, soit (à votre choix)
 * toute version ultérieure. Il est distribué SANS AUCUNE GARANTIE.
 * Voir le fichier LICENSE ou <https://www.gnu.org/licenses/>.
 */

import React, { Suspense, lazy } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ShellProvider } from "@/context/ShellContext";
import { SessionProvider } from "@/context/SessionContext";
import { ThemeProvider } from "@/context/ThemeContext";
import AppShell from "@/layouts/AppShell";
import ErrorBoundary from "@/components/ErrorBoundary";
import RouteRing from "@/components/RouteRing";
import { Toaster } from "@/components/ui/sonner";
// Hub et Chat charges avec l'application : en lazy, React Router garde l'ancienne
// page (le hub) affichee tant que le chunk n'est pas arrive.
import Hub from "@/pages/Hub";
import Chat from "@/pages/Chat";

const Login = lazy(() => import("@/pages/Login"));

const Account = lazy(() => import("@/pages/Account"));

function RouteFallback() {
  return <RouteRing />;
}

/*
 * L'ecran d'attente n'est montre QUE tant que le serveur n'a jamais repondu.
 * Ensuite, seule une session explicitement refusee renvoie au login. Une
 * revalidation ne remplace plus l'arbre protege par un indicateur de
 * chargement : la coquille, la page projet et le fil en cours restent montes,
 * ce qui evitait de figer l'interface pendant qu'un tour tournait.
 */
function ProtectedRoute({ children }) {
  const { user, authChecked } = useAuth();
  if (!authChecked) return <RouteRing />;
  if (user === false) return <Navigate to="/login" replace />;
  return children;
}

/*
 * Un projet par URL : /chat/:project. La cle de rendu rend le montage propre a
 * chaque projet, donc changer de projet repart d'un etat neuf (conversation,
 * messages, contexte, URL de preview) au lieu d'heriter du precedent.
 */
function ChatRoute() {
  const { project } = useParams();
  // Les projets ouverts sont montes par AppShell (un onglet = une page
  // gardee en vie) ; seule la route sans projet passe encore par ici.
  if (project) return null;
  return <Chat key="__sans_projet__" />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Connexion : premiere page, sans header */}
        <Route path="/login" element={<Login />} />
        {/* Coquille : header unique monte une seule fois, contenu dessous */}
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Hub />} />
          <Route path="/chat" element={<ChatRoute />} />
          <Route path="/chat/:project" element={<ChatRoute />} />
          <Route path="/compte" element={<Account />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <>
      <div className="App">
        <BrowserRouter>
          <AuthProvider>
            <ThemeProvider>
              {/* Monte au-dessus des routes : ni key={project}, ni un
                  changement de page, ni une revalidation ne le remontent. */}
              <SessionProvider>
                <ShellProvider>
                  <ErrorBoundary>
                    <AppRoutes />
                  </ErrorBoundary>
                </ShellProvider>
              </SessionProvider>
            </ThemeProvider>
          </AuthProvider>
        </BrowserRouter>
      </div>
      {/* Hors de .App : la regle CSS `.App > * { flex: 1 }` donnerait sinon la
          moitie de la hauteur au conteneur des toasts et casserait toutes les pages. */}
      <Toaster richColors position="top-right" closeButton />
    </>
  );
}

export default App;
