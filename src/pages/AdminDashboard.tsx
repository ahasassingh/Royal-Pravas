import { lazy, Suspense, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { trpc } from '@/providers/trpc';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import AdminLayout from '@/components/admin/layout/AdminLayout';
import {
  getPermittedAdminNavGroups,
  hasAdminPermission,
  resolveAdminRouteMeta,
} from '@/components/admin/layout/AdminNavigationConfig';
import {
  type AdminTabId,
  canAccessLocalTours,
} from '@/components/admin/local-tours/utils';

const DashboardOverview = lazy(
  () => import('@/components/admin/dashboard/DashboardOverview'),
);
const TripPlansListView = lazy(
  () => import('@/components/admin/dashboard/TripPlansListView'),
);
const UnifiedEnquiryInbox = lazy(
  () => import('@/components/admin/enquiries/UnifiedEnquiryInbox'),
);
const DestinationList = lazy(
  () => import('@/components/admin/local-tours/destinations/DestinationList'),
);
const DestinationWorkspace = lazy(
  () =>
    import(
      '@/components/admin/local-tours/destinations/DestinationWorkspace'
    ),
);
const AttractionsAndPlanningHub = lazy(
  () =>
    import(
      '@/components/admin/local-tours/attractions/AttractionsAndPlanningHub'
    ),
);
import LocalToursOverviewLight from '@/components/admin/local-tours/LocalToursOverviewLight';
const LocalTourItineraryBuilderLight = lazy(
  () => import('@/components/admin/local-tours/LocalTourItineraryBuilderLight'),
);
const VehicleFleetManager = lazy(
  () => import('@/components/admin/local-tours/resources/VehicleFleetManager'),
);
const VehiclePricingManager = lazy(
  () =>
    import('@/components/admin/local-tours/resources/VehiclePricingManager'),
);
const HotelsCatalogueManager = lazy(
  () =>
    import('@/components/admin/local-tours/resources/HotelsCatalogueManager'),
);
const AddonsManager = lazy(
  () => import('@/components/admin/local-tours/resources/AddonsManager'),
);
const SeasonalPricingManager = lazy(
  () =>
    import('@/components/admin/local-tours/resources/SeasonalPricingManager'),
);
const HolidayPackagesManager = lazy(
  () => import('@/components/admin/holiday-packages/HolidayPackagesManager'),
);
const UnifiedBookingsInbox = lazy(
  () => import('@/components/admin/bookings/UnifiedBookingsInbox'),
);
const TeamPermissionsManager = lazy(
  () => import('@/components/admin/administration/TeamPermissionsManager'),
);
const AdminSettingsWorkspace = lazy(
  () => import('@/components/admin/administration/AdminSettingsWorkspace'),
);
const ServiceDiagnosticsView = lazy(
  () => import('@/components/admin/administration/ServiceDiagnosticsView'),
);

type TabType = AdminTabId | 'trip_plans_list';

function AdminModuleFallback() {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 flex items-center justify-center">
      <Loader2 className="w-6 h-6 text-[#102A43] animate-spin" />
    </div>
  );
}

export default function AdminDashboard() {
  const { user, isLoading: authLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const routeMeta = resolveAdminRouteMeta(location.pathname);
  const activeTab: TabType = routeMeta.legacyTab;
  const [selectedItineraryPkgId, setSelectedItineraryPkgId] = useState<
    number | null
  >(null);

  const dashboardSummaryQuery = trpc.admin.getDashboardSummary.useQuery(
    undefined,
    {
      enabled: Boolean(user && user.role === 'admin'),
      staleTime: 30_000,
    },
  );

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA]">
        <Loader2 className="w-8 h-8 text-[#102A43] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] p-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center max-w-sm w-full space-y-3">
          <p className="text-[#102A43] font-semibold text-sm">
            Please log in to access the admin dashboard.
          </p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#FFC928] text-[#102A43] text-xs font-bold"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] p-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 text-center max-w-md w-full space-y-3">
          <AlertCircle className="w-10 h-10 text-[#DC2626] mx-auto" />
          <p className="text-[#102A43] font-bold text-base">Access Denied</p>
          <p className="text-xs text-[#475569]">
            You do not have permission to access the Royal Pravas admin dashboard.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#102A43] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Website
          </Link>
        </div>
      </div>
    );
  }

  const hasLocalToursAccess = canAccessLocalTours(user);
  const navGroups = getPermittedAdminNavGroups(user);
  const hasCurrentRouteAccess = hasAdminPermission(user, routeMeta.permission);
  const attentionCount =
    dashboardSummaryQuery.data?.attentionItems?.length ?? 0;

  return (
    <AdminLayout
      groups={navGroups}
      activeGroupId={routeMeta.groupId}
      groupLabel={routeMeta.groupLabel}
      itemLabel={routeMeta.itemLabel}
      userName={user.name || 'Admin'}
      userRoleLabel={user.isMasterAdmin ? 'Master Admin' : 'Team Member'}
      isMasterAdmin={Boolean(user.isMasterAdmin)}
      attentionCount={attentionCount}
      onLogout={() => logout()}
    >
      {!hasCurrentRouteAccess ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center max-w-lg mx-auto space-y-4">
          <AlertCircle className="w-10 h-10 text-[#B45309] mx-auto" />
          <h1 className="rp-admin-heading font-bold text-xl text-[#102A43]">
            Access Restricted
          </h1>
          <p className="text-sm text-[#475569]">
            You do not have permission to view {routeMeta.itemLabel}.
          </p>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold"
          >
            Return to Dashboard
          </Link>
        </div>
      ) : (
        <Suspense fallback={<AdminModuleFallback />}>
          {activeTab === 'overview' && (
            <DashboardOverview userName={user.name || 'Admin'} />
          )}

          {activeTab === 'trip_plans_list' && hasLocalToursAccess && (
            <TripPlansListView />
          )}

          {activeTab === 'enquiries_unified' && (
            <UnifiedEnquiryInbox key="all" initialScope="all" />
          )}
          {activeTab === 'leads' && (
            <UnifiedEnquiryInbox key="leads" initialScope="leads" />
          )}
          {activeTab === 'lt_enquiries' && hasLocalToursAccess && (
            <UnifiedEnquiryInbox key="local_tours" initialScope="local_tours" />
          )}

          {activeTab === 'lt_overview' && hasLocalToursAccess && (
            <LocalToursOverviewLight />
          )}
          {(activeTab === 'lt_destinations' || activeTab === 'lt_packages') &&
            hasLocalToursAccess && <DestinationList />}
          {activeTab === 'lt_destination_workspace' && hasLocalToursAccess && (
            <DestinationWorkspace />
          )}
          {activeTab === 'lt_itineraries' && hasLocalToursAccess && (
            <LocalTourItineraryBuilderLight
              selectedPackageId={selectedItineraryPkgId}
              onSelectPackageId={(id) => setSelectedItineraryPkgId(id)}
            />
          )}
          {activeTab === 'lt_attractions' && hasLocalToursAccess && (
            <AttractionsAndPlanningHub />
          )}

          {activeTab === 'lt_vehicles' && hasLocalToursAccess && (
            <VehicleFleetManager
              onOpenVehiclePricing={() => navigate('/admin/pricing/vehicles')}
            />
          )}
          {activeTab === 'lt_vehicle_pricing' && hasLocalToursAccess && (
            <VehiclePricingManager />
          )}
          {activeTab === 'lt_hotels' && hasLocalToursAccess && (
            <HotelsCatalogueManager key="catalogue" initialSection="catalogue" />
          )}
          {activeTab === 'lt_hotel_rates' && hasLocalToursAccess && (
            <HotelsCatalogueManager
              key="assignments"
              initialSection="assignments"
            />
          )}
          {activeTab === 'lt_addons' && hasLocalToursAccess && <AddonsManager />}
          {activeTab === 'lt_pricing' && hasLocalToursAccess && (
            <SeasonalPricingManager />
          )}

          {activeTab === 'packages' &&
            (user.isMasterAdmin || user.permissions?.managePackages) && (
              <HolidayPackagesManager />
            )}
          {activeTab === 'bookings_unified' && (
            <UnifiedBookingsInbox key="bookings-all" initialScope="all" />
          )}
          {activeTab === 'bookings' &&
            (user.isMasterAdmin || user.permissions?.manageBookings) && (
              <UnifiedBookingsInbox
                key="bookings-holidays"
                initialScope="holiday_bookings"
              />
            )}
          {activeTab === 'lt_bookings' && hasLocalToursAccess && (
            <UnifiedBookingsInbox
              key="bookings-local-tours"
              initialScope="local_tour_bookings"
            />
          )}

          {activeTab === 'sub_admins' && user.isMasterAdmin && (
            <TeamPermissionsManager
              masterAdminEmail={user.email}
              masterAdminName={user.name}
            />
          )}
          {activeTab === 'settings' && user.isMasterAdmin && (
            <AdminSettingsWorkspace />
          )}
          {activeTab === 'admin_diagnostics' && user.isMasterAdmin && (
            <ServiceDiagnosticsView />
          )}
        </Suspense>
      )}
    </AdminLayout>
  );
}
