import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router";
import { Loader2 } from "lucide-react";
import Home from "./pages/Home";

const Login = lazy(() => import("./pages/Login"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AiPlanner = lazy(() => import("./pages/AiPlanner"));
const Packages = lazy(() => import("./pages/Packages"));
const PackageDetail = lazy(() => import("./pages/PackageDetail"));
const LocalToursHome = lazy(() => import("./pages/local-tours/LocalToursHome"));
const LocalTourDetail = lazy(() => import("./pages/local-tours/LocalTourDetail"));
const LocalTourConfigure = lazy(
  () => import("./pages/local-tours/LocalTourConfigure"),
);
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const TripPlanningWorkspace = lazy(
  () => import("./pages/admin/TripPlanningWorkspace"),
);
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsAndConditions = lazy(() => import("./pages/TermsAndConditions"));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F3F8FC]">
      <Loader2 className="w-7 h-7 text-[#102A43] animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/ai-planner" element={<AiPlanner />} />
        <Route path="/packages" element={<Packages />} />
        <Route path="/packages/:id" element={<PackageDetail />} />
        <Route path="/local-tours" element={<LocalToursHome />} />
        <Route path="/local-tours/:slug" element={<LocalTourDetail />} />
        <Route
          path="/local-tours/:slug/configure"
          element={<LocalTourConfigure />}
        />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route
          path="/admin/trip-planning/:tripPlanId"
          element={<TripPlanningWorkspace />}
        />
        <Route path="/admin/*" element={<AdminDashboard />} />
        <Route path="/login" element={<Login />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
