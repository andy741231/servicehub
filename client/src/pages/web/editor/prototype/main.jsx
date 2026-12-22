import React from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createRoutesFromElements, Link, Navigate, Route, RouterProvider, useLocation } from 'react-router-dom';
import '../../../../index.css';
import api from '../../../../utils/api';
import WebEditor from '../WebEditor';
import { createPrototypeAdapter } from './prototypeAdapter';

// This document is a sandbox: every API call stays inside the adapter's
// module-instance state and a reload resets the demo.
api.defaults.adapter = createPrototypeAdapter();
document.documentElement.classList.remove('dark');
document.documentElement.classList.add('light');
document.documentElement.style.colorScheme = 'light';

function PrototypeRoute() {
  const { search } = useLocation();
  if (new URLSearchParams(search).get('closed') === '1') {
    return (
      <main className="prototype-closed">
        <div className="prototype-closed-card">
          <span className="prototype-badge">Prototype</span>
          <h1>Harbor Commons editor demo</h1>
          <p>The editor saved your changes in memory for this tab only. Nothing was sent to the site or a database.</p>
          <Link to="/editor-preview.html" className="prototype-resume">Resume editor</Link>
        </div>
      </main>
    );
  }
  return <WebEditor prototype />;
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/editor-preview.html" element={<PrototypeRoute />} />
      <Route path="*" element={<Navigate to="/editor-preview.html" replace />} />
    </>,
  ),
);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
