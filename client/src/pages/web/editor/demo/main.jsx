/**
 * The editor on a made-up page ("Harbor Commons"), at /editor-preview.html of
 * the development server: to try things without touching the site. Nothing is
 * sent anywhere — every request is answered by demoAdapter, and a reload starts
 * the demo again. Not part of the production build.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createRoutesFromElements, Link, Navigate, Route, RouterProvider, useLocation } from 'react-router-dom';
import '../../../../index.css';
import api from '../../../../utils/api';
import WebEditor from '../WebEditor';
import { createDemoAdapter } from './demoAdapter';

api.defaults.adapter = createDemoAdapter();
document.documentElement.classList.remove('dark');
document.documentElement.classList.add('light');
document.documentElement.style.colorScheme = 'light';

function Demo() {
  const { search } = useLocation();
  if (new URLSearchParams(search).get('closed') !== '1') return <WebEditor demo />;
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-raised p-6">
      <div className="w-full max-w-[460px] rounded-2xl border border-border bg-surface p-8 shadow-card">
        <p className="text-xs font-semibold text-muted">Demo</p>
        <h1 className="mt-1 text-2xl font-bold text-text-base">Harbor Commons editor demo</h1>
        <p className="mb-6 mt-3 text-sm text-muted">Your changes are kept in memory for this tab only. Nothing was sent to the site or a database.</p>
        <Link to="/editor-preview.html" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">Resume editor</Link>
      </div>
    </main>
  );
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/editor-preview.html" element={<Demo />} />
      <Route path="*" element={<Navigate to="/editor-preview.html" replace />} />
    </>,
  ),
);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
