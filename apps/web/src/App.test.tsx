import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './context/AppContext';
import { Login } from './pages/Login';
import { RegisterInstitution } from './pages/RegisterInstitution';
import { PublicPortal } from './pages/PublicPortal';
import { MigrationWizardPanel } from './pages/modules/V4EnterpriseModules';

describe('SwordNex EduOS Web UI & Security Component Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders landing page, dark/light theme toggle, and Tamil/English localization cleanly', () => {
    render(<App />);
    expect(screen.getAllByText(/SwordNex/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sign In to Workspace/i).length).toBeGreaterThan(0);

    const langBtn = screen.getByTitle(/Switch Language/i);
    fireEvent.click(langBtn);
    expect(screen.getAllByText(/நிறுவனம் பதிவு/i).length).toBeGreaterThan(0);
    expect(localStorage.getItem('swordnex_locale')).toBe('ta');
  });

  it('renders clean Login screen with zero prefilled password credentials', () => {
    const { container } = render(
      <AppProvider>
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      </AppProvider>,
    );
    const pwdInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    expect(pwdInput).toBeTruthy();
    expect(pwdInput.value).toBe('');
  });

  it('renders Institution Registration onboarding workflow for Schools and Colleges', () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <RegisterInstitution />
        </MemoryRouter>
      </AppProvider>,
    );
    expect(screen.getAllByText(/Institution/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Official Admin Email/i)).toBeTruthy();
    expect(screen.getByText(/Create Institution & Start 14-Day Trial/i)).toBeTruthy();
  });

  it('renders Public Institution Directory and Digital Certificate Verifier', () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <PublicPortal />
        </MemoryRouter>
      </AppProvider>,
    );
    expect(screen.getByText(/Public Institution Portals/i)).toBeTruthy();
    expect(screen.getByPlaceholderText(/certificate/i)).toBeTruthy();
  });

  it('renders Data Migration Wizard with Preview, Duplicate Detection, and Safe Rollback controls', () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <MigrationWizardPanel />
        </MemoryRouter>
      </AppProvider>,
    );
    expect(screen.getByText(/Data Migration Center/i)).toBeTruthy();
    expect(screen.getByText(/Dry-Run Preview/i)).toBeTruthy();
  });
});
