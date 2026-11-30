'use client';

import { useParams } from 'next/navigation';

import { PermissionGate } from '@/components/auth/PermissionGate';
import { REPORT_PERMISSION } from '@/interfaces/reports/report.interface';
import { ReportPage } from '@/views/reports/ReportPage';

export default function AcademicReportPage() {
  const { idEnrollment } = useParams<{ idEnrollment: string }>();

  return (
    <PermissionGate permission={REPORT_PERMISSION}>
      <ReportPage key={idEnrollment} id={Number(idEnrollment)} />
    </PermissionGate>
  );
}
