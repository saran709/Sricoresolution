import React, { useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Breadcrumbs } from '../ui/Breadcrumbs';

export function MainLayout() {
  const mainRef = useRef<HTMLElement | null>(null);
  const location = useLocation();

  return (
    <div className="flex flex-col flex-grow w-full min-w-0 max-w-full overflow-x-clip">
      <Breadcrumbs includeSchema={false} />
      <main
        ref={mainRef}
        className="flex-grow flex flex-col relative w-full min-w-0 max-w-full overflow-x-clip"
      >
        <div
          key={location.pathname}
          className="page-fade-transition flex-grow flex flex-col w-full min-w-0 max-w-full"
        >
          <Outlet />
        </div>
      </main>
    </div>
  );
}
