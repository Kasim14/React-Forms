import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { Loader2 } from "lucide-react";
import AuthProvider from "./components/auth/AuthProvider.jsx";
import ProtectedRoute from "./components/auth/ProtectedRoute.jsx";

/*
 * lazy(): each page becomes its own JavaScript file, downloaded only when visited.
 * Respondents opening /f/… download the survey, never the dashboard or builder.
 */
const AdminLayout = lazy(() => import("./components/layout/AdminLayout.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const NewForm = lazy(() => import("./pages/NewForm.jsx"));
const FormBuilder = lazy(() => import("./pages/FormBuilder.jsx"));
const FormPreview = lazy(() => import("./pages/FormPreview.jsx"));
const FormResponses = lazy(() => import("./pages/FormResponses.jsx"));
const PublicSurvey = lazy(() => import("./pages/PublicSurvey.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));

function PageLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-brand-500" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* ---------- Public: respondents, no account, no session check ---------- */}
        <Route path="/f/:slug" element={<PublicSurvey />} />

        {/* ---------- Everything that needs to know who's signed in ---------- */}
        <Route element={<AuthProvider />}>
          <Route path="/login" element={<Login />} />

          {/* Signed-in admins only */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AdminLayout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/forms/:id/responses" element={<FormResponses />} />
            </Route>
            <Route path="/forms/new" element={<NewForm />} />
            <Route path="/forms/:id/edit" element={<FormBuilder />} />
            <Route path="/forms/:id/preview" element={<FormPreview />} />
          </Route>
        </Route>

        {/* ---------- Anything else ---------- */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}