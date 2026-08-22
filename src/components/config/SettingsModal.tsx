import { useState, useEffect, useCallback } from 'react';
import { 
  Settings, Folder, Palette, Activity, Cpu
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ProjectsTab } from './settings/ProjectsTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { DiagnosticsTab } from './settings/DiagnosticsTab';
import { AppTab } from './settings/AppTab';
import { loadProjects as loadIndexedDBProjects, type ProjectData } from '@/lib/db';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface LocalProject {
  id: string;
  name: string;
  filePath: string;
  updatedAt: number;
  videoFilePath?: string;
}

type TabKey = 'appearance' | 'projects' | 'diagnostics' | 'app';

export function SettingsModal({ isOpen, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<TabKey>('appearance');
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<string | null>(null);

  const electronAPI = (window as any).electronAPI;

  const loadAllProjects = useCallback(async () => {
    setLoadingProjects(true);
    if (electronAPI?.listProjects) {
      try {
        const projectList = await electronAPI.listProjects();
        setProjects(projectList || []);
      } catch (err) {
        console.error('Failed to load electron projects:', err);
      } finally {
        setLoadingProjects(false);
      }
    } else {
      // Pure Web Mode: Read from IndexedDB
      try {
        const dbProjects: ProjectData[] = await loadIndexedDBProjects();
        setProjects(
          dbProjects.map((p) => ({
            id: p.id,
            name: p.name,
            filePath: `browser://${p.id}`,
            updatedAt: p.updatedAt,
          }))
        );
      } catch (err) {
        console.warn('Failed to read browser projects:', err);
      } finally {
        setLoadingProjects(false);
      }
    }
  }, [electronAPI]);

  useEffect(() => {
    if (isOpen) {
      loadAllProjects();
    }
  }, [isOpen, loadAllProjects]);

  const handleCheckForUpdates = async () => {
    if (electronAPI?.checkForUpdates) {
      setUpdateChecking(true);
      setUpdateResult(null);
      try {
        const res = await electronAPI.checkForUpdates();
        if (res.success) {
          setUpdateResult(res.updateInfo ? `New version available: ${res.updateInfo.version}` : 'Up to date');
        } else {
          setUpdateResult('Failed to check for updates');
        }
      } catch {
        setUpdateResult('Update check failed');
      } finally {
        setUpdateChecking(false);
      }
    } else {
      setUpdateResult('Running latest web version on GitHub Pages');
    }
  };

  const handleResetLocalStorage = () => {
    localStorage.clear();
    window.location.reload();
  };

  const NAV_TABS: { key: TabKey; icon: React.ReactNode; label: string; description: string }[] = [
    {
      key: 'appearance',
      icon: <Palette className="w-4 h-4" />,
      label: 'Appearance & Themes',
      description: 'Color themes, accents & units',
    },
    {
      key: 'projects',
      icon: <Folder className="w-4 h-4" />,
      label: 'Project Manager',
      description: 'Saved rides & projects',
    },
    {
      key: 'diagnostics',
      icon: <Activity className="w-4 h-4" />,
      label: 'Diagnostics',
      description: 'Sensor health & stats',
    },
    {
      key: 'app',
      icon: <Cpu className="w-4 h-4" />,
      label: 'Application',
      description: 'Info & documentation',
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="w-[90vw] max-w-[900px] h-[85vh] flex flex-col p-0 gap-0 overflow-hidden shadow-2xl rounded-xl z-50 border select-none"
        style={{
          backgroundColor: 'var(--t-bg)',
          borderColor: 'var(--t-border)',
          color: 'var(--t-text)',
        }}
        showCloseButton={true}
      >
        {/* MODAL HEADER */}
        <DialogHeader
          className="flex flex-row items-center gap-3 border-b px-6 py-4 shrink-0"
          style={{
            borderColor: 'var(--t-border)',
            backgroundColor: 'var(--t-card)',
          }}
        >
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--t-primary)]/15 border border-[var(--t-primary)]/20 shrink-0">
            <Settings className="w-4 h-4 text-[var(--t-primary)]" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <DialogTitle className="text-sm font-bold leading-none text-[var(--t-text)]">
              Settings & Preferences
            </DialogTitle>
            <DialogDescription className="text-[10px] text-[var(--t-text-muted)] mt-1 leading-none">
              Customize appearance, color themes, unit systems, and manage saved projects
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* MODAL BODY */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* SIDEBAR TABS */}
          <div
            className="w-52 border-r flex flex-col py-3 px-2 gap-1 shrink-0"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-bg-alt)',
            }}
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all duration-150 cursor-pointer border ${
                    isActive
                      ? 'border-[var(--t-primary)] bg-[var(--t-card)] text-[var(--t-text)] font-semibold shadow-xs'
                      : 'border-transparent text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
                  }`}
                >
                  <span style={{ color: isActive ? 'var(--t-primary)' : undefined }}>
                    {tab.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold leading-tight truncate">
                      {tab.label}
                    </p>
                    <p className="text-[10px] text-[var(--t-text-muted)] truncate mt-0.5">
                      {tab.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* TAB CONTENT AREA */}
          <div
            className="flex-1 overflow-y-auto min-h-0 relative flex flex-col"
            style={{ backgroundColor: 'var(--t-bg)' }}
          >
            {activeTab === 'appearance' && <AppearanceTab />}

            {activeTab === 'projects' && (
              <ProjectsTab
                projects={projects}
                loadingProjects={loadingProjects}
                setProjects={setProjects}
                onCloseSettings={onClose}
              />
            )}

            {activeTab === 'diagnostics' && <DiagnosticsTab />}

            {activeTab === 'app' && (
              <AppTab
                handleCheckForUpdates={handleCheckForUpdates}
                updateChecking={updateChecking}
                updateResult={updateResult}
                handleResetLocalStorage={handleResetLocalStorage}
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
