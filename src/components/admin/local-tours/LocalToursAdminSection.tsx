import { useState } from "react";
import LocalToursOverview from "./LocalToursOverview";
import LocalTourPackagesManager from "./LocalTourPackagesManager";
import LocalTourVehiclesManager from "./LocalTourVehiclesManager";
import LocalTourItineraryBuilder from "./LocalTourItineraryBuilder";
import LocalTourAttractionsManager from "./LocalTourAttractionsManager";
import LocalTourHotelsManager from "./LocalTourHotelsManager";
import LocalTourAddonsManager from "./LocalTourAddonsManager";
import LocalTourSeasonalPricingManager from "./LocalTourSeasonalPricingManager";
import LocalTourEnquiriesManager from "./LocalTourEnquiriesManager";
import LocalTourBookingsManager from "./LocalTourBookingsManager";
import type { LocalToursTabId } from "./utils";

interface LocalToursAdminSectionProps {
  activeTab: LocalToursTabId;
  onSelectTab: (tab: LocalToursTabId) => void;
}

export default function LocalToursAdminSection({
  activeTab,
  onSelectTab,
}: LocalToursAdminSectionProps) {
  const [selectedPackageId, setSelectedPackageId] = useState<number | null>(
    null,
  );
  const [openCreatePackage, setOpenCreatePackage] = useState(false);

  const handleOverviewNavigate = (
    tab: LocalToursTabId,
    options?: { openCreatePackage?: boolean },
  ) => {
    if (options?.openCreatePackage) {
      setOpenCreatePackage(true);
    }
    onSelectTab(tab);
  };

  const handleJumpToSection = (tab: LocalToursTabId, packageId: number) => {
    setSelectedPackageId(packageId);
    onSelectTab(tab);
  };

  switch (activeTab) {
    case "lt_overview":
      return <LocalToursOverview onNavigate={handleOverviewNavigate} />;
    case "lt_packages":
      return (
        <LocalTourPackagesManager
          openCreateOnMount={openCreatePackage}
          onConsumeOpenCreate={() => setOpenCreatePackage(false)}
          onJumpToSection={handleJumpToSection}
        />
      );
    case "lt_vehicles":
      return (
        <LocalTourVehiclesManager
          selectedPackageId={selectedPackageId}
          onSelectPackageId={setSelectedPackageId}
        />
      );
    case "lt_itineraries":
      return (
        <LocalTourItineraryBuilder
          selectedPackageId={selectedPackageId}
          onSelectPackageId={setSelectedPackageId}
        />
      );
    case "lt_attractions":
      return (
        <LocalTourAttractionsManager
          selectedPackageId={selectedPackageId}
          onSelectPackageId={setSelectedPackageId}
        />
      );
    case "lt_hotels":
      return (
        <LocalTourHotelsManager
          selectedPackageId={selectedPackageId}
          onSelectPackageId={setSelectedPackageId}
        />
      );
    case "lt_addons":
      return (
        <LocalTourAddonsManager
          selectedPackageId={selectedPackageId}
          onSelectPackageId={setSelectedPackageId}
        />
      );
    case "lt_pricing":
      return (
        <LocalTourSeasonalPricingManager
          selectedPackageId={selectedPackageId}
          onSelectPackageId={setSelectedPackageId}
        />
      );
    case "lt_enquiries":
      return (
        <LocalTourEnquiriesManager
          onJumpToBookings={() => onSelectTab("lt_bookings")}
        />
      );
    case "lt_bookings":
      return <LocalTourBookingsManager />;
    default:
      return <LocalToursOverview onNavigate={handleOverviewNavigate} />;
  }
}
