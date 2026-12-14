import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { trpc } from '@/providers/trpc';
import { toast } from 'sonner';
import {
  LayoutDashboard,
  Users,
  Package,
  CreditCard,
  TrendingUp,
  Loader2,
  ChevronDown,
  ChevronUp,
  Phone,
  Mail,
  MapPin,
  Calendar,
  ArrowLeft,
  LogOut,
  DollarSign,
  AlertCircle,
  Clock,
  Settings as SettingsIcon,
  Plus,
  Trash2,
  Map,
  Car,
  Hotel,
  Sparkles,
  Percent,
  MessageSquare,
  ClipboardCheck,
  Upload,
} from 'lucide-react';
import {
  computeTripDurationLabel,
  uploadAdminImage,
} from '@/lib/uploadImage';
import LocalToursAdminSection from '@/components/admin/local-tours/LocalToursAdminSection';
import { LeadEnquiryDetails } from '@/components/admin/LeadEnquiryDetails';
import type { Lead } from '../../db/schema';
import {
  LEAD_STATUSES,
} from '../../contracts/trip-enquiry';
import {
  type AdminTabId,
  type LocalToursTabId,
  canAccessLocalTours,
  getDefaultAdminTab,
  getVisibleAdminTabIds,
} from '@/components/admin/local-tours/utils';

type TabType = AdminTabId;

interface SubAdminPerms {
  managePackages: boolean;
  manageBookings: boolean;
  manageLeads: boolean;
  manageLocalTours: boolean;
}

interface SubAdminRow {
  id: number;
  email: string;
  permissions?: Partial<SubAdminPerms> | null;
}

export default function AdminDashboard() {
  const { user, isLoading: authLoading, logout } = useAuth();
  const [selectedTab, setSelectedTab] = useState<TabType | null>(null);
  const setActiveTab = (tab: TabType) => setSelectedTab(tab);
  const [expandedLead, setExpandedLead] = useState<number | null>(null);
  const [startingLeadId, setStartingLeadId] = useState<number | null>(null);
  const [leadSearch, setLeadSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState<string>('all');
  const [leadSourceFilter, setLeadSourceFilter] = useState<string>('all');
  const [expandedBooking, setExpandedBooking] = useState<number | null>(null);

  const [newSubAdminEmail, setNewSubAdminEmail] = useState('');
  const [newSubAdminPerms, setNewSubAdminPerms] = useState<SubAdminPerms>({
    managePackages: false,
    manageBookings: false,
    manageLeads: false,
    manageLocalTours: false,
  });
  const [editingSubAdminEmail, setEditingSubAdminEmail] = useState<string | null>(null);
  const [editingSubAdminPerms, setEditingSubAdminPerms] = useState<SubAdminPerms>({
    managePackages: false,
    manageBookings: false,
    manageLeads: false,
    manageLocalTours: false,
  });

  // Package Form States
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<any | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgDestination, setPkgDestination] = useState('');
  const [pkgDuration, setPkgDuration] = useState('');
  const [pkgDepartureDate, setPkgDepartureDate] = useState('');
  const [pkgReturnDate, setPkgReturnDate] = useState('');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgConfirmationFee, setPkgConfirmationFee] = useState('');
  const [pkgAvailableSeats, setPkgAvailableSeats] = useState(20);
  const [pkgTotalSeats, setPkgTotalSeats] = useState(20);
  const [pkgHeroImage, setPkgHeroImage] = useState('');
  const [uploadingPkgHero, setUploadingPkgHero] = useState(false);
  const pkgHeroFileRef = useRef<HTMLInputElement | null>(null);
  const [pkgDescription, setPkgDescription] = useState('');
  const [pkgItinerary, setPkgItinerary] = useState<Array<{ day: number; title: string; description: string }>>([]);
  const [pkgHotelDetails, setPkgHotelDetails] = useState<Array<{ name: string; category: string; location: string }>>([]);
  const [pkgInclusions, setPkgInclusions] = useState<string[]>([]);
  const [pkgExclusions, setPkgExclusions] = useState<string[]>([]);

  const openCreatePackage = () => {
    setEditingPackage(null);
    setPkgTitle('');
    setPkgDestination('');
    setPkgDuration('');
    setPkgDepartureDate('');
    setPkgReturnDate('');
    setPkgPrice('');
    setPkgConfirmationFee('');
    setPkgAvailableSeats(20);
    setPkgTotalSeats(20);
    setPkgHeroImage('');
    setPkgDescription('');
    setPkgItinerary([{ day: 1, title: '', description: '' }]);
    setPkgHotelDetails([{ name: '', category: '', location: '' }]);
    setPkgInclusions(['']);
    setPkgExclusions(['']);
    setIsPackageModalOpen(true);
  };

  const openEditPackage = (pkg: any) => {
    setEditingPackage(pkg);
    setPkgTitle(pkg.title || '');
    setPkgDestination(pkg.destination || '');
    setPkgDuration(pkg.duration || '');
    // Ensure date values are formatted correctly for HTML date inputs (YYYY-MM-DD)
    setPkgDepartureDate(pkg.departureDate ? pkg.departureDate.split('T')[0] : '');
    setPkgReturnDate(pkg.returnDate ? pkg.returnDate.split('T')[0] : '');
    setPkgPrice(pkg.price || '');
    setPkgConfirmationFee(pkg.confirmationFee || '');
    setPkgAvailableSeats(pkg.availableSeats || 20);
    setPkgTotalSeats(pkg.totalSeats || 20);
    setPkgHeroImage(pkg.heroImage || '');
    setPkgDescription(pkg.description || '');
    setPkgItinerary(
      pkg.itinerary && Array.isArray(pkg.itinerary)
        ? pkg.itinerary.map((d: any, idx: number) => ({
            day: Number(d.day) || idx + 1,
            title: d.title || '',
            description: d.description || '',
          }))
        : [{ day: 1, title: '', description: '' }]
    );
    setPkgHotelDetails(
      pkg.hotelDetails && Array.isArray(pkg.hotelDetails)
        ? pkg.hotelDetails.map((h: any) => ({
            name: h.name || '',
            category: h.category || '',
            location: h.location || '',
          }))
        : [{ name: '', category: '', location: '' }]
    );
    setPkgInclusions(
      Array.isArray(pkg.inclusions) && pkg.inclusions.length > 0 ? pkg.inclusions : ['']
    );
    setPkgExclusions(
      Array.isArray(pkg.exclusions) && pkg.exclusions.length > 0 ? pkg.exclusions : ['']
    );
    setIsPackageModalOpen(true);
  };

  const { data: metrics, isLoading: metricsLoading, refetch: refetchMetrics } = trpc.admin.getMetrics.useQuery(undefined, {
    enabled: !!user && user.role === 'admin' && (user.isMasterAdmin || !!user.permissions?.manageBookings || !!user.permissions?.managePackages || !!user.permissions?.manageLeads),
  });
  const { data: leads, isLoading: leadsLoading, refetch: refetchLeads } = trpc.lead.list.useQuery(undefined, {
    enabled: !!user && user.role === 'admin' && (user.isMasterAdmin || !!user.permissions?.manageLeads),
  });
  const { data: bookings, isLoading: bookingsLoading, refetch: refetchBookings } = trpc.booking.list.useQuery(undefined, {
    enabled: !!user && user.role === 'admin' && (user.isMasterAdmin || !!user.permissions?.manageBookings),
  });
  const { data: packagesList, refetch: refetchPackages } = trpc.package.list.useQuery(undefined, {
    enabled: !!user && user.role === 'admin' && (user.isMasterAdmin || !!user.permissions?.managePackages),
  });
  const { data: subAdmins, isLoading: subAdminsLoading, refetch: refetchSubAdmins } = trpc.admin.listSubAdmins.useQuery(undefined, {
    enabled: !!user && !!user.isMasterAdmin,
  });
  const hasTripPlanningAccess = !!user && user.role === 'admin' && canAccessLocalTours(user);
  const tripPlanListQuery = trpc.tripPlan?.list?.useQuery(
    { page: 1, pageSize: 100 },
    { enabled: hasTripPlanningAccess },
  );
  const tripPlansList = tripPlanListQuery?.data;
  const tripPlanByLeadId = new globalThis.Map<number, { id: number; status: string }>(
    (tripPlansList?.items ?? []).map((item) => [
      item.tripPlan.leadId,
      { id: item.tripPlan.id, status: item.tripPlan.status },
    ]),
  );
  const createTripPlanMutation = trpc.tripPlan?.createFromLead?.useMutation({
    onSuccess: (res) => {
      setStartingLeadId(null);
      toast.success(
        res.created
          ? 'Trip planning workspace created!'
          : 'Opening existing trip planning workspace...',
      );
      window.location.assign(`/admin/trip-planning/${res.tripPlan.id}`);
    },
    onError: (err) => {
      setStartingLeadId(null);
      toast.error(`Failed to start planning: ${err.message}`);
    },
  });

  const createPackageMutation = trpc.package.create.useMutation({
    onSuccess: () => {
      toast.success('Package created successfully!');
      setIsPackageModalOpen(false);
      refetchPackages();
      if (refetchMetrics) refetchMetrics();
    },
    onError: (err) => {
      toast.error(`Failed to create package: ${err.message}`);
    },
  });

  const updatePackageMutation = trpc.package.update.useMutation({
    onSuccess: () => {
      toast.success('Package updated successfully!');
      setIsPackageModalOpen(false);
      refetchPackages();
    },
    onError: (err) => {
      toast.error(`Failed to update package: ${err.message}`);
    },
  });

  const deletePackageMutation = trpc.package.delete.useMutation({
    onSuccess: () => {
      toast.success('Package deleted successfully!');
      refetchPackages();
      if (refetchMetrics) refetchMetrics();
    },
    onError: (err) => {
      toast.error(`Failed to delete package: ${err.message}`);
    },
  });

  const handlePkgDepartureDateChange = (nextDeparture: string) => {
    setPkgDepartureDate(nextDeparture);
    const autoDuration = computeTripDurationLabel(nextDeparture, pkgReturnDate);
    if (autoDuration) {
      setPkgDuration(autoDuration);
    }
  };

  const handlePkgReturnDateChange = (nextReturn: string) => {
    setPkgReturnDate(nextReturn);
    const autoDuration = computeTripDurationLabel(pkgDepartureDate, nextReturn);
    if (autoDuration) {
      setPkgDuration(autoDuration);
    }
  };

  const handleHeroFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPkgHero(true);
    try {
      const url = await uploadAdminImage(file);
      setPkgHeroImage(url);
      toast.success('Hero image uploaded!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setUploadingPkgHero(false);
    }
  };

  const handlePackageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pkgDepartureDate && pkgReturnDate && pkgReturnDate < pkgDepartureDate) {
      toast.error('Return date cannot be earlier than departure date');
      return;
    }

    // Clean data before submitting
    const itineraryFiltered = pkgItinerary
      .filter((item) => item.title.trim() !== '' || item.description.trim() !== '')
      .map((item, idx) => ({ ...item, day: idx + 1 }));
    const hotelDetailsFiltered = pkgHotelDetails.filter((item) => item.name.trim() !== '');
    const inclusionsFiltered = pkgInclusions.filter((item) => item.trim() !== '');
    const exclusionsFiltered = pkgExclusions.filter((item) => item.trim() !== '');

    const data = {
      title: pkgTitle,
      destination: pkgDestination,
      duration: pkgDuration,
      departureDate: pkgDepartureDate,
      returnDate: pkgReturnDate,
      price: pkgPrice,
      confirmationFee: pkgConfirmationFee,
      availableSeats: Number(pkgAvailableSeats),
      totalSeats: Number(pkgTotalSeats),
      heroImage: pkgHeroImage || '/images/rajasthan.jpg',
      description: pkgDescription,
      itinerary: itineraryFiltered,
      hotelDetails: hotelDetailsFiltered,
      inclusions: inclusionsFiltered,
      exclusions: exclusionsFiltered,
    };

    if (editingPackage) {
      updatePackageMutation.mutate({
        id: editingPackage.id,
        ...data,
      });
    } else {
      createPackageMutation.mutate(data);
    }
  };

  const addSubAdminMutation = trpc.admin.addSubAdmin.useMutation({
    onSuccess: () => {
      toast.success('Sub-Admin added successfully!');
      setNewSubAdminEmail('');
      setNewSubAdminPerms({
        managePackages: false,
        manageBookings: false,
        manageLeads: false,
        manageLocalTours: false,
      });
      refetchSubAdmins();
    },
    onError: (err) => {
      toast.error(`Failed to add Sub-Admin: ${err.message}`);
    },
  });

  const updateSubAdminPermissionsMutation = trpc.admin.updateSubAdminPermissions.useMutation({
    onSuccess: () => {
      toast.success('Sub-Admin permissions updated!');
      setEditingSubAdminEmail(null);
      refetchSubAdmins();
    },
    onError: (err) => {
      toast.error(`Failed to update permissions: ${err.message}`);
    },
  });

  const removeSubAdminMutation = trpc.admin.removeSubAdmin.useMutation({
    onSuccess: () => {
      toast.success('Sub-Admin removed successfully!');
      refetchSubAdmins();
    },
    onError: (err) => {
      toast.error(`Failed to remove Sub-Admin: ${err.message}`);
    },
  });

  const handleAddSubAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubAdminEmail) return;
    addSubAdminMutation.mutate({
      email: newSubAdminEmail,
      permissions: newSubAdminPerms,
    });
  };

  const handleStartEditSubAdmin = (sub: SubAdminRow) => {
    setEditingSubAdminEmail(sub.email);
    setEditingSubAdminPerms({
      managePackages: Boolean(sub.permissions?.managePackages),
      manageBookings: Boolean(sub.permissions?.manageBookings),
      manageLeads: Boolean(sub.permissions?.manageLeads),
      manageLocalTours: Boolean(sub.permissions?.manageLocalTours),
    });
  };

  const handleSaveSubAdminPerms = (email: string) => {
    updateSubAdminPermissionsMutation.mutate({
      email,
      permissions: editingSubAdminPerms,
    });
  };

  const updateLeadStatus = trpc.lead.updateStatus.useMutation({
    onSuccess: () => {
      refetchLeads();
    },
  });
  const updateBookingStatus = trpc.booking.updateStatus.useMutation({
    onSuccess: () => {
      refetchBookings();
    },
  });

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#001233' }}>
        <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#001233' }}>
        <div className="text-center">
          <p className="text-[#F7FFF7] font-body mb-4">Please log in to access the admin dashboard.</p>
          <Link to="/login" className="text-[#FFD60A] hover:underline">Login</Link>
        </div>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#001233' }}>
        <div className="text-center max-w-md">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-[#F7FFF7] font-body text-lg mb-4">Access Denied</p>
          <p className="text-[#CED0CE] mb-6">You don't have permission to access the admin dashboard.</p>
          <Link to="/" className="text-[#FFD60A] hover:underline flex items-center gap-1 justify-center">
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const hasLocalToursAccess = canAccessLocalTours(user);
  const visibleTabIds = getVisibleAdminTabIds(user);
  const activeTab: TabType =
    selectedTab && visibleTabIds.includes(selectedTab)
      ? selectedTab
      : getDefaultAdminTab(user);

  const primaryTabs = [
    ...(user.isMasterAdmin || user.permissions?.manageBookings || user.permissions?.managePackages || user.permissions?.manageLeads
      ? [{ id: 'overview' as TabType, label: 'Overview', icon: LayoutDashboard }]
      : []),
    ...(user.isMasterAdmin || user.permissions?.manageLeads ? [{ id: 'leads' as TabType, label: 'Leads', icon: Users }] : []),
    ...(user.isMasterAdmin || user.permissions?.manageBookings ? [{ id: 'bookings' as TabType, label: 'Bookings', icon: CreditCard }] : []),
    ...(user.isMasterAdmin || user.permissions?.managePackages ? [{ id: 'packages' as TabType, label: 'Packages', icon: Package }] : []),
  ];

  const localToursTabs: Array<{ id: LocalToursTabId; label: string; icon: typeof LayoutDashboard }> = hasLocalToursAccess
    ? [
        { id: 'lt_overview', label: 'Local Tours Overview', icon: LayoutDashboard },
        { id: 'lt_packages', label: 'Tour Packages', icon: Map },
        { id: 'lt_vehicles', label: 'Vehicles', icon: Car },
        { id: 'lt_itineraries', label: 'Itineraries', icon: Calendar },
        { id: 'lt_attractions', label: 'Attractions & Feasibility', icon: MapPin },
        { id: 'lt_hotels', label: 'Hotels', icon: Hotel },
        { id: 'lt_addons', label: 'Add-ons', icon: Sparkles },
        { id: 'lt_pricing', label: 'Seasonal Pricing', icon: Percent },
        { id: 'lt_enquiries', label: 'Enquiries', icon: MessageSquare },
        { id: 'lt_bookings', label: 'Booking Requests', icon: ClipboardCheck },
      ]
    : [];

  const systemTabs = [
    ...(user.isMasterAdmin ? [{ id: 'sub_admins' as TabType, label: 'Sub-Admins', icon: Users }] : []),
    ...(user.isMasterAdmin ? [{ id: 'settings' as TabType, label: 'Settings', icon: SettingsIcon }] : []),
  ];

  const tabs = [...primaryTabs, ...localToursTabs, ...systemTabs];

  const statusColors: Record<string, string> = {
    new: 'bg-blue-500/20 text-blue-400',
    contacted: 'bg-yellow-500/20 text-yellow-400',
    quote_sent: 'bg-purple-500/20 text-purple-400',
    booked: 'bg-green-500/20 text-green-400',
    closed: 'bg-gray-500/20 text-gray-400',
    pending: 'bg-yellow-500/20 text-yellow-400',
    confirmed: 'bg-green-500/20 text-green-400',
    cancelled: 'bg-red-500/20 text-red-400',
    paid: 'bg-green-500/20 text-green-400',
  };

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: '#001233' }}>
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-[#F7FFF7]/10 hidden md:flex flex-col">
        <div className="p-6 border-b border-[#F7FFF7]/10">
          <Link to="/" className="flex items-center gap-2">
            <span className="font-mono-display text-[#FFD60A] text-sm tracking-[0.15em] uppercase">
              Royal Tours
            </span>
          </Link>
          <p className="text-[#CED0CE]/60 text-xs mt-1">Admin Dashboard</p>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {primaryTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-body transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#FFD60A]/10 text-[#FFD60A]'
                  : 'text-[#CED0CE] hover:bg-[#F7FFF7]/5 hover:text-[#F7FFF7]'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}

          {localToursTabs.length > 0 && (
            <div className="pt-4 mt-4 border-t border-[#F7FFF7]/10 space-y-1">
              <p className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#CED0CE]/60">
                Local Tours
              </p>
              {localToursTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-body transition-colors ${
                    activeTab === tab.id
                      ? 'bg-[#FFD60A]/10 text-[#FFD60A]'
                      : 'text-[#CED0CE] hover:bg-[#F7FFF7]/5 hover:text-[#F7FFF7]'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {systemTabs.length > 0 && (
            <div className="pt-4 mt-4 border-t border-[#F7FFF7]/10 space-y-1">
              {systemTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-body transition-colors ${
                    activeTab === tab.id
                      ? 'bg-[#FFD60A]/10 text-[#FFD60A]'
                      : 'text-[#CED0CE] hover:bg-[#F7FFF7]/5 hover:text-[#F7FFF7]'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-[#F7FFF7]/10">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 bg-[#FFD60A]/10 rounded-full flex items-center justify-center">
              <span className="text-[#FFD60A] text-xs font-bold">{user.name?.[0] || 'A'}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[#F7FFF7] text-sm font-medium truncate">{user.name || 'Admin'}</p>
              <p className="text-[#CED0CE]/60 text-xs truncate">{user.email}</p>
            </div>
          </div>
          <button
            onClick={() => logout()}
            className="w-full flex items-center gap-2 px-4 py-2 text-[#CED0CE] hover:text-red-400 text-sm transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-[#001233]/95 backdrop-blur-md border-b border-[#F7FFF7]/10 px-4 py-3 flex items-center justify-between">
        <span className="font-mono-display text-[#FFD60A] text-xs tracking-[0.15em] uppercase">Admin</span>
        <div className="flex gap-2 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-body whitespace-nowrap ${
                activeTab === tab.id ? 'bg-[#FFD60A]/10 text-[#FFD60A]' : 'text-[#CED0CE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-auto pt-16 md:pt-0">
        <div className="p-6 md:p-10 max-w-6xl mx-auto">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="flex items-center justify-between">
                <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">Dashboard Overview</h1>
                <Link to="/" className="text-[#CED0CE] hover:text-[#FFD60A] text-sm flex items-center gap-1">
                  <ArrowLeft className="w-4 h-4" />
                  Back to Site
                </Link>
              </div>

              {metricsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Leads', value: metrics?.totalLeads || 0, icon: Users, color: 'text-blue-400' },
                    { label: 'Total Bookings', value: metrics?.totalBookings || 0, icon: CreditCard, color: 'text-green-400' },
                    { label: 'Pending Requests', value: metrics?.pendingRequests || 0, icon: Clock, color: 'text-yellow-400' },
                    { label: 'Revenue (INR)', value: `₹${(metrics?.revenueCollected || 0).toLocaleString('en-IN')}`, icon: DollarSign, color: 'text-[#FFD60A]' },
                  ].map((card, index) => (
                    <div key={index} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5">
                      <div className="flex items-center justify-between mb-3">
                        <card.icon className={`w-5 h-5 ${card.color}`} />
                        <TrendingUp className="w-4 h-4 text-[#CED0CE]/40" />
                      </div>
                      <p className="font-mono-display text-[#F7FFF7] text-2xl font-bold">{card.value}</p>
                      <p className="text-[#CED0CE]/60 text-sm mt-1">{card.label}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Recent Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                  <h3 className="font-display font-bold text-[#F7FFF7] mb-4">Recent Leads</h3>
                  {leads && leads.length > 0 ? (
                    <div className="space-y-3">
                      {leads.slice(0, 5).map((lead: any) => (
                        <div key={lead.id} className="flex items-center justify-between py-2 border-b border-[#F7FFF7]/5 last:border-0">
                          <div>
                            <p className="text-[#F7FFF7] text-sm font-medium">{lead.name}</p>
                            <p className="text-[#CED0CE]/60 text-xs">{lead.destination}</p>
                          </div>
                          <span className={`text-xs px-2 py-1 rounded-full ${statusColors[lead.status] || ''}`}>
                            {lead.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#CED0CE]/60 text-sm">No leads yet</p>
                  )}
                </div>

                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                  <h3 className="font-display font-bold text-[#F7FFF7] mb-4">Recent Bookings</h3>
                  {bookings && bookings.length > 0 ? (
                    <div className="space-y-3">
                      {bookings.slice(0, 5).map((booking: any) => (
                        <div key={booking.id} className="flex items-center justify-between py-2 border-b border-[#F7FFF7]/5 last:border-0">
                          <div>
                            <p className="text-[#F7FFF7] text-sm font-medium">{booking.name}</p>
                            <p className="text-[#CED0CE]/60 text-xs">{booking.packageTitle || `Package #${booking.packageId}`}</p>
                          </div>
                          <span className={`text-xs px-2 py-1 rounded-full ${statusColors[booking.paymentStatus] || ''}`}>
                            {booking.paymentStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#CED0CE]/60 text-sm">No bookings yet</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Leads Tab */}
          {activeTab === 'leads' && (() => {
            const allLeads = (leads ?? []) as Lead[];
            const searchQuery = leadSearch.trim().toLowerCase();
            const filteredLeads = allLeads.filter((lead) => {
              if (leadStatusFilter !== 'all' && lead.status !== leadStatusFilter) {
                return false;
              }
              if (leadSourceFilter !== 'all' && lead.enquirySource !== leadSourceFilter) {
                return false;
              }
              if (!searchQuery) return true;
              const haystack = [
                lead.name,
                lead.email,
                lead.phone,
                lead.destination,
                lead.departureCity,
                lead.tripType,
                ...(lead.destinations ?? []),
              ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
              return haystack.includes(searchQuery);
            });

            return (
              <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
                      Customer Enquiries &amp; AI Leads
                    </h1>
                    <p className="text-xs text-[#CED0CE]/70 mt-1">
                      Review structured Trip Planning Enquiries and AI Trip Planner leads.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={leadSearch}
                      onChange={(e) => setLeadSearch(e.target.value)}
                      placeholder="Search name, email, city, destination..."
                      className="bg-[#001233]/70 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-[#FFD60A] w-full sm:w-64"
                    />
                    <select
                      aria-label="Filter by source"
                      value={leadSourceFilter}
                      onChange={(e) => setLeadSourceFilter(e.target.value)}
                      className="bg-[#001233]/70 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    >
                      <option value="all">All Sources</option>
                      <option value="trip_planner">Trip Planning Form</option>
                      <option value="ai_planner">AI Trip Planner</option>
                    </select>
                    <select
                      aria-label="Filter by status"
                      value={leadStatusFilter}
                      onChange={(e) => setLeadStatusFilter(e.target.value)}
                      className="bg-[#001233]/70 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    >
                      <option value="all">All Statuses</option>
                      {LEAD_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {leadsLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
                  </div>
                ) : filteredLeads.length > 0 ? (
                  <div className="space-y-3">
                    {filteredLeads.map((lead) => (
                      <div key={lead.id} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl overflow-hidden">
                        <div
                          className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-[#2B2D42]/50 transition-colors"
                          onClick={() => setExpandedLead(expandedLead === lead.id ? null : lead.id)}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
                              <p className="text-[#F7FFF7] font-semibold">{lead.name}</p>
                              <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[lead.status] || ''}`}>
                                {lead.status}
                              </span>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-[#CED0CE]">
                                {lead.enquirySource === 'trip_planner' ? 'Trip Form' : 'AI Lead'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#CED0CE]/75 text-xs sm:text-sm">
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#FFD60A]" />
                                {lead.departureCity ? `${lead.departureCity} → ` : ''}
                                {lead.destination}
                              </span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5 text-[#FFD60A]" />
                                {lead.travelDates || 'Dates TBD'}
                              </span>
                              {lead.budget && (
                                <span className="text-[#FFD60A]/90 font-medium">
                                  {lead.budget}
                                  {lead.budgetType ? ` (${lead.budgetType})` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {hasTripPlanningAccess && (() => {
                              const existingPlan = tripPlanByLeadId.get(lead.id);
                              const isStartingThis =
                                Boolean(createTripPlanMutation?.isPending) && startingLeadId === lead.id;
                              if (existingPlan) {
                                return (
                                  <Link
                                    to={`/admin/trip-planning/${existingPlan.id}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-xs bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 px-3 py-1 rounded-full hover:bg-emerald-500/25 transition-colors font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <Map className="w-3 h-3" />
                                    Continue Planning
                                  </Link>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  disabled={Boolean(createTripPlanMutation?.isPending)}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStartingLeadId(lead.id);
                                    createTripPlanMutation?.mutate({ leadId: lead.id });
                                  }}
                                  className="text-xs bg-[#FFD60A] text-[#001233] px-3 py-1 rounded-full hover:bg-[#e5c009] transition-colors font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                                >
                                  {isStartingThis ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3 h-3" />
                                  )}
                                  {isStartingThis ? 'Starting...' : 'Start Planning'}
                                </button>
                              );
                            })()}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                const statuses = [...LEAD_STATUSES];
                                const currentIdx = statuses.indexOf(
                                  lead.status as (typeof LEAD_STATUSES)[number],
                                );
                                const nextStatus = statuses[(currentIdx + 1) % statuses.length];
                                updateLeadStatus.mutate({ id: lead.id, status: nextStatus });
                              }}
                              className="text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-3 py-1 rounded-full hover:bg-[#FFD60A]/20 transition-colors"
                            >
                              Update Status
                            </button>
                            {expandedLead === lead.id ? (
                              <ChevronUp className="w-4 h-4 text-[#CED0CE]" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#CED0CE]" />
                            )}
                          </div>
                        </div>

                        {expandedLead === lead.id && (
                          <div className="px-5 pb-5">
                            <LeadEnquiryDetails lead={lead} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 bg-[#2B2D42]/30 rounded-xl border border-[#F7FFF7]/10">
                    <Users className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
                    <p className="text-[#CED0CE]/60">
                      {allLeads.length > 0 ? 'No enquiries match your filters' : 'No leads yet'}
                    </p>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Bookings Tab */}
          {activeTab === 'bookings' && (
            <div className="space-y-6">
              <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">Package Bookings</h1>

              {bookingsLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
                </div>
              ) : bookings && bookings.length > 0 ? (
                <div className="space-y-3">
                  {bookings.map((booking: any) => (
                    <div key={booking.id} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl overflow-hidden">
                      <div
                        className="p-5 flex items-center justify-between cursor-pointer hover:bg-[#2B2D42]/50 transition-colors"
                        onClick={() => setExpandedBooking(expandedBooking === booking.id ? null : booking.id)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-3 mb-1">
                            <p className="text-[#F7FFF7] font-medium">{booking.name}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[booking.paymentStatus] || ''}`}>
                              {booking.paymentStatus}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[booking.bookingStatus] || ''}`}>
                              {booking.bookingStatus}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-[#CED0CE]/60 text-sm">
                            <span>{booking.packageTitle || `Package #${booking.packageId}`}</span>
                            <span>{booking.packageDestination}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const statuses = ['pending', 'confirmed', 'cancelled'];
                              const currentIdx = statuses.indexOf(booking.bookingStatus);
                              const nextStatus = statuses[(currentIdx + 1) % statuses.length];
                              updateBookingStatus.mutate({ id: booking.id, status: nextStatus as 'pending' | 'confirmed' | 'cancelled' });
                            }}
                            className="text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-3 py-1 rounded-full hover:bg-[#FFD60A]/20 transition-colors"
                          >
                            Update
                          </button>
                          {expandedBooking === booking.id ? (
                            <ChevronUp className="w-4 h-4 text-[#CED0CE]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#CED0CE]" />
                          )}
                        </div>
                      </div>

                      {expandedBooking === booking.id && (
                        <div className="px-5 pb-5 border-t border-[#F7FFF7]/5 pt-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                            <div>
                              <p className="text-[#CED0CE]/60 mb-1">Contact</p>
                              <div className="space-y-1">
                                <p className="text-[#F7FFF7] flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-[#FFD60A]" />
                                  {booking.phone}
                                </p>
                                <p className="text-[#F7FFF7] flex items-center gap-1">
                                  <Mail className="w-3 h-3 text-[#FFD60A]" />
                                  {booking.email}
                                </p>
                              </div>
                            </div>
                            <div>
                              <p className="text-[#CED0CE]/60 mb-1">Booking Details</p>
                              <div className="space-y-1 text-[#F7FFF7]">
                                <p>Travelers: {booking.travelers}</p>
                                <p>Amount Paid: ₹{parseInt(booking.amountPaid as unknown as string).toLocaleString('en-IN')}</p>
                                {booking.razorpayPaymentId && (
                                  <p className="text-[#CED0CE]/60">Payment ID: {booking.razorpayPaymentId}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 bg-[#2B2D42]/30 rounded-xl border border-[#F7FFF7]/10">
                  <CreditCard className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
                  <p className="text-[#CED0CE]/60">No bookings yet</p>
                </div>
              )}
            </div>
          )}

          {/* Packages Tab */}
          {activeTab === 'packages' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">Active Packages</h1>
                <button
                  onClick={openCreatePackage}
                  className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-body font-semibold text-sm hover:bg-[#e6c109] transition duration-200"
                >
                  Add New Package
                </button>
              </div>

              {packagesList && packagesList.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {packagesList.map((pkg: any) => (
                    <div key={pkg.id} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <h3 className="font-display font-bold text-[#F7FFF7]">{pkg.title}</h3>
                            <p className="text-[#CED0CE]/60 text-sm flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {pkg.destination}
                            </p>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${pkg.isActive ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                            {pkg.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm mb-4">
                          <div className="text-[#CED0CE]">
                            <p>Seats: {pkg.availableSeats}/{pkg.totalSeats}</p>
                            <p>Departs: {new Date(pkg.departureDate).toLocaleDateString('en-IN')}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[#FFD60A] font-mono-display font-bold">₹{parseInt(pkg.price).toLocaleString('en-IN')}</p>
                            <p className="text-[#CED0CE]/60 text-xs">Confirmation: ₹{parseInt(pkg.confirmationFee).toLocaleString('en-IN')}</p>
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-between items-center pt-3 border-t border-[#F7FFF7]/10 mt-auto">
                        <button
                          onClick={() => openEditPackage(pkg)}
                          className="text-[#FFD60A] hover:underline text-sm font-semibold transition"
                        >
                          Edit Details
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Are you sure you want to delete "${pkg.title}"?`)) {
                              deletePackageMutation.mutate({ id: pkg.id });
                            }
                          }}
                          className="text-red-400 hover:text-red-300 hover:underline text-sm font-semibold transition"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 bg-[#2B2D42]/30 rounded-xl border border-[#F7FFF7]/10">
                  <Package className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
                  <p className="text-[#CED0CE]/60">No packages found</p>
                </div>
              )}

              {/* Package Add/Edit Modal */}
              {isPackageModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm overflow-y-auto">
                  <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-2xl p-6 text-[#F7FFF7] my-8 max-h-[90vh] overflow-y-auto shadow-2xl">
                    <h2 className="font-display font-bold text-2xl mb-6 text-[#FFD60A]">
                      {editingPackage ? 'Edit Travel Package' : 'Add Travel Package'}
                    </h2>
                    
                    <form onSubmit={handlePackageSubmit} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Package Title</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Swiss Alps Adventure"
                            value={pkgTitle}
                            onChange={(e) => setPkgTitle(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Destination</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Switzerland"
                            value={pkgDestination}
                            onChange={(e) => setPkgDestination(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Departure Date</label>
                          <input
                            type="date"
                            required
                            value={pkgDepartureDate}
                            onChange={(e) => handlePkgDepartureDateChange(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Return Date</label>
                          <input
                            type="date"
                            required
                            min={pkgDepartureDate || undefined}
                            value={pkgReturnDate}
                            onChange={(e) => handlePkgReturnDateChange(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">
                            Duration <span className="text-[11px] text-[#FFD60A]/80">(Auto from dates)</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 7 Days / 6 Nights"
                            value={pkgDuration}
                            onChange={(e) => setPkgDuration(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Price (₹)</label>
                          <input
                            type="number"
                            required
                            placeholder="185000"
                            value={pkgPrice}
                            onChange={(e) => setPkgPrice(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Confirmation Fee (₹)</label>
                          <input
                            type="number"
                            required
                            placeholder="15000"
                            value={pkgConfirmationFee}
                            onChange={(e) => setPkgConfirmationFee(e.target.value)}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Available Seats</label>
                          <input
                            type="number"
                            required
                            value={pkgAvailableSeats}
                            onChange={(e) => setPkgAvailableSeats(Number(e.target.value))}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm text-[#CED0CE] mb-1">Total Seats</label>
                          <input
                            type="number"
                            required
                            value={pkgTotalSeats}
                            onChange={(e) => setPkgTotalSeats(Number(e.target.value))}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-sm text-[#CED0CE]">Hero Image</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            placeholder="e.g. /images/switzerland.jpg or upload an image"
                            value={pkgHeroImage}
                            onChange={(e) => setPkgHeroImage(e.target.value)}
                            className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                          />
                          <input
                            ref={pkgHeroFileRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleHeroFileSelect}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingPkgHero}
                            onClick={() => pkgHeroFileRef.current?.click()}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFD60A]/15 border border-[#FFD60A]/35 text-[#FFD60A] hover:bg-[#FFD60A]/25 disabled:opacity-50 text-xs font-semibold shrink-0 transition"
                          >
                            {uploadingPkgHero ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Upload className="w-4 h-4" />
                            )}
                            {uploadingPkgHero ? 'Uploading...' : 'Upload Image'}
                          </button>
                        </div>
                        {pkgHeroImage.trim() && (
                          <div className="flex items-center gap-3 p-2 rounded-xl bg-[#001233]/40 border border-[#F7FFF7]/10">
                            <img
                              src={pkgHeroImage.trim()}
                              alt="Hero preview"
                              className="w-16 h-12 object-cover rounded-lg border border-[#F7FFF7]/10 shrink-0"
                            />
                            <span className="text-xs text-[#CED0CE]/75 truncate">
                              {pkgHeroImage.trim()}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm text-[#CED0CE] mb-1">Description</label>
                        <textarea
                          rows={3}
                          placeholder="Enter a brief luxury description..."
                          value={pkgDescription}
                          onChange={(e) => setPkgDescription(e.target.value)}
                          className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A] resize-none"
                        />
                      </div>

                      {/* Itinerary Section */}
                      <div className="border-t border-[#F7FFF7]/10 pt-4">
                        <div className="flex justify-between items-center mb-3">
                          <label className="block text-sm font-semibold text-[#FFD60A]">Tour Itinerary</label>
                          <button
                            type="button"
                            onClick={() =>
                              setPkgItinerary([
                                ...pkgItinerary,
                                { day: pkgItinerary.length + 1, title: '', description: '' },
                              ])
                            }
                            className="flex items-center gap-1 text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-2.5 py-1 rounded-lg hover:bg-[#FFD60A]/20 transition"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Day
                          </button>
                        </div>
                        <div className="space-y-3">
                          {pkgItinerary.map((dayItem, index) => (
                            <div
                              key={index}
                              className="bg-[#001233]/30 border border-[#F7FFF7]/5 rounded-xl p-3 space-y-2 relative"
                            >
                              <div className="flex justify-between items-center gap-2">
                                <span className="text-xs text-[#CED0CE] font-mono">Day {dayItem.day}</span>
                                {pkgItinerary.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = pkgItinerary.filter((_, i) => i !== index);
                                      setPkgItinerary(
                                        updated.map((item, i) => ({ ...item, day: i + 1 }))
                                      );
                                    }}
                                    className="text-red-400 hover:text-red-300 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <input
                                type="text"
                                placeholder={`Day ${dayItem.day} Title (e.g. Arrival & Leisure)`}
                                value={dayItem.title}
                                onChange={(e) => {
                                  const updated = [...pkgItinerary];
                                  updated[index].title = e.target.value;
                                  setPkgItinerary(updated);
                                }}
                                className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                              />
                              <textarea
                                rows={2}
                                placeholder={`Day ${dayItem.day} details & activities...`}
                                value={dayItem.description}
                                onChange={(e) => {
                                  const updated = [...pkgItinerary];
                                  updated[index].description = e.target.value;
                                  setPkgItinerary(updated);
                                }}
                                className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A] resize-none"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Accommodation / Hotels Section */}
                      <div className="border-t border-[#F7FFF7]/10 pt-4">
                        <div className="flex justify-between items-center mb-3">
                          <label className="block text-sm font-semibold text-[#FFD60A]">Accommodation / Hotel Details</label>
                          <button
                            type="button"
                            onClick={() =>
                              setPkgHotelDetails([
                                ...pkgHotelDetails,
                                { name: '', category: '', location: '' },
                              ])
                            }
                            className="flex items-center gap-1 text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-2.5 py-1 rounded-lg hover:bg-[#FFD60A]/20 transition"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add Hotel
                          </button>
                        </div>
                        <div className="space-y-3">
                          {pkgHotelDetails.map((hotel, index) => (
                            <div
                              key={index}
                              className="bg-[#001233]/30 border border-[#F7FFF7]/5 rounded-xl p-3 space-y-2 relative"
                            >
                              <div className="flex justify-between items-center gap-2">
                                <span className="text-xs text-[#CED0CE] font-mono">Hotel #{index + 1}</span>
                                {pkgHotelDetails.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPkgHotelDetails(pkgHotelDetails.filter((_, i) => i !== index));
                                    }}
                                    className="text-red-400 hover:text-red-300 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  type="text"
                                  placeholder="Hotel Name"
                                  value={hotel.name}
                                  onChange={(e) => {
                                    const updated = [...pkgHotelDetails];
                                    updated[index].name = e.target.value;
                                    setPkgHotelDetails(updated);
                                  }}
                                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                                />
                                <input
                                  type="text"
                                  placeholder="Category (e.g. 5 Star Luxury)"
                                  value={hotel.category}
                                  onChange={(e) => {
                                    const updated = [...pkgHotelDetails];
                                    updated[index].category = e.target.value;
                                    setPkgHotelDetails(updated);
                                  }}
                                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                                />
                                <input
                                  type="text"
                                  placeholder="Location"
                                  value={hotel.location}
                                  onChange={(e) => {
                                    const updated = [...pkgHotelDetails];
                                    updated[index].location = e.target.value;
                                    setPkgHotelDetails(updated);
                                  }}
                                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Inclusions & Exclusions Section */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#F7FFF7]/10 pt-4">
                        {/* Inclusions */}
                        <div>
                          <div className="flex justify-between items-center mb-3">
                            <label className="block text-sm font-semibold text-[#FFD60A]">Inclusions</label>
                            <button
                              type="button"
                              onClick={() => setPkgInclusions([...pkgInclusions, ''])}
                              className="flex items-center gap-1 text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-2 py-0.5 rounded-lg hover:bg-[#FFD60A]/20 transition"
                            >
                              <Plus className="w-3 h-3" /> Add
                            </button>
                          </div>
                          <div className="space-y-2">
                            {pkgInclusions.map((inclusion, index) => (
                              <div key={index} className="flex gap-2 items-center">
                                <input
                                  type="text"
                                  placeholder="Inclusion detail..."
                                  value={inclusion}
                                  onChange={(e) => {
                                    const updated = [...pkgInclusions];
                                    updated[index] = e.target.value;
                                    setPkgInclusions(updated);
                                  }}
                                  className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                                />
                                {pkgInclusions.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPkgInclusions(pkgInclusions.filter((_, i) => i !== index));
                                    }}
                                    className="text-red-400 hover:text-red-300 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Exclusions */}
                        <div>
                          <div className="flex justify-between items-center mb-3">
                            <label className="block text-sm font-semibold text-[#FFD60A]">Exclusions</label>
                            <button
                              type="button"
                              onClick={() => setPkgExclusions([...pkgExclusions, ''])}
                              className="flex items-center gap-1 text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-2 py-0.5 rounded-lg hover:bg-[#FFD60A]/20 transition"
                            >
                              <Plus className="w-3 h-3" /> Add
                            </button>
                          </div>
                          <div className="space-y-2">
                            {pkgExclusions.map((exclusion, index) => (
                              <div key={index} className="flex gap-2 items-center">
                                <input
                                  type="text"
                                  placeholder="Exclusion detail..."
                                  value={exclusion}
                                  onChange={(e) => {
                                    const updated = [...pkgExclusions];
                                    updated[index] = e.target.value;
                                    setPkgExclusions(updated);
                                  }}
                                  className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                                />
                                {pkgExclusions.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPkgExclusions(pkgExclusions.filter((_, i) => i !== index));
                                    }}
                                    className="text-red-400 hover:text-red-300 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-3 pt-4 border-t border-[#F7FFF7]/10">
                        <button
                          type="button"
                          onClick={() => setIsPackageModalOpen(false)}
                          className="border border-[#F7FFF7]/10 text-[#F7FFF7] px-5 py-2 rounded-xl hover:bg-[#F7FFF7]/5 transition text-sm font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="bg-[#FFD60A] text-[#001233] px-6 py-2 rounded-xl hover:bg-[#e6c109] transition text-sm font-semibold"
                          disabled={createPackageMutation.isPending || updatePackageMutation.isPending}
                        >
                          {createPackageMutation.isPending || updatePackageMutation.isPending ? 'Saving...' : 'Save Package'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">Admin Settings</h1>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* General Settings */}
                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                  <h3 className="font-display font-bold text-[#F7FFF7] text-lg mb-4">Notification Configurations</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">Admin Notification Email</label>
                      <input
                        type="email"
                        defaultValue="admin@royaltours.com"
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-[#F7FFF7] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">Customer Support Hotline</label>
                      <input
                        type="text"
                        defaultValue="+91 98765 43210"
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-[#F7FFF7] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* System & Mode Settings */}
                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                  <h3 className="font-display font-bold text-[#F7FFF7] text-lg mb-4">Payment & API Modes</h3>
                  <div className="space-y-4 text-sm text-[#CED0CE]">
                    <div className="flex items-center justify-between py-2 border-b border-[#F7FFF7]/5">
                      <span>Mock Razorpay Sandbox</span>
                      <span className="text-green-400 font-bold">ACTIVE (Test Mode)</span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-[#F7FFF7]/5">
                      <span>Supabase Auth</span>
                      <span className="text-green-400 font-bold">ACTIVE</span>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <span>Gemini API Model</span>
                      <span className="text-[#FFD60A] font-bold">Gemini 2.5 Flash</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* Local Tours Management Section */}
          {activeTab.startsWith('lt_') && hasLocalToursAccess && (
            <LocalToursAdminSection
              activeTab={activeTab as LocalToursTabId}
              onSelectTab={(tab) => setActiveTab(tab)}
            />
          )}

          {/* Sub-Admins Tab */}
          {activeTab === 'sub_admins' && user.isMasterAdmin && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">Manage Sub-Admins</h1>
              </div>

              {/* Add Sub-Admin Form */}
              <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                <h3 className="font-display font-bold text-[#F7FFF7] text-lg mb-4">Add Sub-Admin</h3>
                <form onSubmit={handleAddSubAdmin} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm text-[#CED0CE] mb-1">Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="subadmin@royaltours.com"
                        value={newSubAdminEmail}
                        onChange={(e) => setNewSubAdminEmail(e.target.value)}
                        className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2.5 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-5 items-end pb-2">
                      <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={newSubAdminPerms.managePackages}
                          onChange={(e) => setNewSubAdminPerms({ ...newSubAdminPerms, managePackages: e.target.checked })}
                          className="rounded border-[#F7FFF7]/10 bg-[#001233] text-[#FFD60A] focus:ring-0"
                        />
                        Manage Packages
                      </label>
                      <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={newSubAdminPerms.manageBookings}
                          onChange={(e) => setNewSubAdminPerms({ ...newSubAdminPerms, manageBookings: e.target.checked })}
                          className="rounded border-[#F7FFF7]/10 bg-[#001233] text-[#FFD60A] focus:ring-0"
                        />
                        Manage Bookings
                      </label>
                      <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={newSubAdminPerms.manageLeads}
                          onChange={(e) => setNewSubAdminPerms({ ...newSubAdminPerms, manageLeads: e.target.checked })}
                          className="rounded border-[#F7FFF7]/10 bg-[#001233] text-[#FFD60A] focus:ring-0"
                        />
                        Manage Leads
                      </label>
                      <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={newSubAdminPerms.manageLocalTours}
                          onChange={(e) => setNewSubAdminPerms({ ...newSubAdminPerms, manageLocalTours: e.target.checked })}
                          className="rounded border-[#F7FFF7]/10 bg-[#001233] text-[#FFD60A] focus:ring-0"
                        />
                        Manage Local Tours
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold px-6 py-2 rounded-xl transition-all duration-200"
                    disabled={addSubAdminMutation.isPending}
                  >
                    {addSubAdminMutation.isPending ? 'Adding...' : 'Add Sub-Admin'}
                  </button>
                </form>
              </div>

              {/* Sub-Admins List */}
              <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl overflow-hidden">
                <div className="p-6 border-b border-[#F7FFF7]/10">
                  <h3 className="font-display font-bold text-[#F7FFF7] text-lg">Active Sub-Admins</h3>
                </div>
                {subAdminsLoading ? (
                  <div className="p-12 text-center">
                    <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin mx-auto" />
                  </div>
                ) : subAdmins && subAdmins.length > 0 ? (
                  <div className="divide-y divide-[#F7FFF7]/10">
                    {(subAdmins as SubAdminRow[]).map((sub) => {
                      const isEditing = editingSubAdminEmail === sub.email;
                      const hasAnyPerm = Boolean(
                        sub.permissions?.managePackages ||
                          sub.permissions?.manageBookings ||
                          sub.permissions?.manageLeads ||
                          sub.permissions?.manageLocalTours,
                      );

                      return (
                        <div key={sub.id} className="p-6 flex flex-col gap-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <p className="text-[#F7FFF7] font-semibold">{sub.email}</p>
                              <div className="flex flex-wrap gap-2 mt-2">
                                {sub.permissions?.managePackages && (
                                  <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full">Packages</span>
                                )}
                                {sub.permissions?.manageBookings && (
                                  <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">Bookings</span>
                                )}
                                {sub.permissions?.manageLeads && (
                                  <span className="text-xs bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded-full">Leads</span>
                                )}
                                {sub.permissions?.manageLocalTours && (
                                  <span className="text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full">Local Tours</span>
                                )}
                                {!hasAnyPerm && (
                                  <span className="text-xs bg-gray-500/20 text-gray-400 px-2 py-0.5 rounded-full">No Permissions</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {!isEditing && (
                                <button
                                  type="button"
                                  onClick={() => handleStartEditSubAdmin(sub)}
                                  className="bg-[#001233]/60 border border-[#F7FFF7]/15 text-[#F7FFF7] hover:border-[#FFD60A] px-4 py-2 rounded-xl text-sm transition-all duration-200"
                                >
                                  Edit Permissions
                                </button>
                              )}
                              <button
                                type="button"
                                className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white px-4 py-2 rounded-xl text-sm transition-all duration-200"
                                disabled={removeSubAdminMutation.isPending}
                                onClick={() => {
                                  if (confirm(`Are you sure you want to remove ${sub.email}?`)) {
                                    removeSubAdminMutation.mutate({ email: sub.email });
                                  }
                                }}
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                              <div className="flex flex-wrap gap-5">
                                <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                                  <input
                                    type="checkbox"
                                    checked={editingSubAdminPerms.managePackages}
                                    onChange={(e) =>
                                      setEditingSubAdminPerms({
                                        ...editingSubAdminPerms,
                                        managePackages: e.target.checked,
                                      })
                                    }
                                    className="rounded border-[#F7FFF7]/15 bg-[#001233] text-[#FFD60A]"
                                  />
                                  Manage Packages
                                </label>
                                <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                                  <input
                                    type="checkbox"
                                    checked={editingSubAdminPerms.manageBookings}
                                    onChange={(e) =>
                                      setEditingSubAdminPerms({
                                        ...editingSubAdminPerms,
                                        manageBookings: e.target.checked,
                                      })
                                    }
                                    className="rounded border-[#F7FFF7]/15 bg-[#001233] text-[#FFD60A]"
                                  />
                                  Manage Bookings
                                </label>
                                <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                                  <input
                                    type="checkbox"
                                    checked={editingSubAdminPerms.manageLeads}
                                    onChange={(e) =>
                                      setEditingSubAdminPerms({
                                        ...editingSubAdminPerms,
                                        manageLeads: e.target.checked,
                                      })
                                    }
                                    className="rounded border-[#F7FFF7]/15 bg-[#001233] text-[#FFD60A]"
                                  />
                                  Manage Leads
                                </label>
                                <label className="flex items-center gap-2 text-[#CED0CE] cursor-pointer text-sm">
                                  <input
                                    type="checkbox"
                                    checked={editingSubAdminPerms.manageLocalTours}
                                    onChange={(e) =>
                                      setEditingSubAdminPerms({
                                        ...editingSubAdminPerms,
                                        manageLocalTours: e.target.checked,
                                      })
                                    }
                                    className="rounded border-[#F7FFF7]/15 bg-[#001233] text-[#FFD60A]"
                                  />
                                  Manage Local Tours
                                </label>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingSubAdminEmail(null)}
                                  className="px-3 py-1.5 rounded-lg border border-[#F7FFF7]/15 text-xs text-[#CED0CE] hover:text-[#F7FFF7]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={updateSubAdminPermissionsMutation.isPending}
                                  onClick={() => handleSaveSubAdminPerms(sub.email)}
                                  className="px-4 py-1.5 rounded-lg bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] text-xs font-semibold disabled:opacity-50"
                                >
                                  {updateSubAdminPermissionsMutation.isPending ? 'Saving...' : 'Save Permissions'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-12 text-center text-[#CED0CE]/60">
                    No sub-admins configured yet.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
