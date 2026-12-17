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
import { ThemeProvider } from "@/context/ThemeContext";
import AppShell from "@/layouts/AppShell";
import ErrorBoundary from "@/components/ErrorBoundary";
import RouteRing from "@/components/RouteRing";
import { Toaster } from "@/components/ui/sonner";

const Login = lazy(() => import("@/pages/Login"));
const Hub = lazy(() => import("@/pages/Hub"));
const Chat = lazy(() => import("@/pages/Chat"));
const Account = lazy(() => import("@/pages/Account"));

function RouteFallback() {
  return <RouteRing />;
}

function ProtectedRoute({ children }) {
  const { user } = useAuth();
  if (user === null) {
    return <RouteRing />;
  }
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
  return <Chat key={project || "__sans_projet__"} />;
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
              <ShellProvider>
                <ErrorBoundary>
                  <AppRoutes />
                </ErrorBoundary>
              </ShellProvider>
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
