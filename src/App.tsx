import { Routes, Route } from 'react-router'
import Home from './pages/Home'
import Login from "./pages/Login"
import NotFound from "./pages/NotFound"
import AiPlanner from './pages/AiPlanner'
import Packages from './pages/Packages'
import PackageDetail from './pages/PackageDetail'
import LocalToursHome from './pages/local-tours/LocalToursHome'
import LocalTourDetail from './pages/local-tours/LocalTourDetail'
import LocalTourConfigure from './pages/local-tours/LocalTourConfigure'
import AdminDashboard from './pages/AdminDashboard'
import TripPlanningWorkspace from './pages/admin/TripPlanningWorkspace'
import About from './pages/About'
import Contact from './pages/Contact'
import PrivacyPolicy from './pages/PrivacyPolicy'
import TermsAndConditions from './pages/TermsAndConditions'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/ai-planner" element={<AiPlanner />} />
      <Route path="/packages" element={<Packages />} />
      <Route path="/packages/:id" element={<PackageDetail />} />
      <Route path="/local-tours" element={<LocalToursHome />} />
      <Route path="/local-tours/:slug" element={<LocalTourDetail />} />
      <Route path="/local-tours/:slug/configure" element={<LocalTourConfigure />} />
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/admin/trip-planning/:tripPlanId" element={<TripPlanningWorkspace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
