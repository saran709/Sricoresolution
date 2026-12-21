import React from 'react';
import { DashboardShell, DashboardShellProps } from '../../components/dashboard/DashboardShell';

export default function Dashboard(props: DashboardShellProps) {
  return <DashboardShell {...props} />;
}

export { DashboardShell };
