'use client';

import { RmPageHeader } from '@/components/rm/rm-page-header';
import { RmDashboardWidgets } from '@/components/rm/dashboard-widgets';
import { RateReviewAlert } from '@/components/rm/rate-review-alert';
import { AttendanceDisputeAlert } from '@/components/rm/attendance-dispute-alert';
import { CareAlertsBanner } from '@/components/rm/care-alerts-banner';
import { NoShowAlert } from '@/components/rm/no-show-alert';

export default function RmDashboardPage() {
  return (
    <div className="page-padding">
      <RmPageHeader
        title="RM Dashboard"
        description="Pipeline oversight, verification queues, and placement performance"
      />
      <NoShowAlert />
      <CareAlertsBanner />
      <RateReviewAlert />
      <AttendanceDisputeAlert />
      <RmDashboardWidgets />
    </div>
  );
}
